const router = require('express').Router();
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess } = require('../../utils/response');
const { authMiddleware } = require('../../middlewares/auth');
const { generateTicketNo } = require('../../utils/ticketNo');
const { notify, notifyMany, staffWithPermission } = require('../../utils/notify');
const { writeAudit } = require('../../utils/audit');

router.use(authMiddleware);

// same contract as technicians module (requireTechnician is not exported there)
const requireTechnician = asyncHandler(async (req, res, next) => {
  const [rows] = await pool.query(
    `SELECT t.*, v.business_name
       FROM technicians t
       JOIN vendors v ON v.id = t.vendor_id
      WHERE t.user_id = ?`,
    [req.user.id]
  );
  if (!rows.length) throw ApiError.forbidden('No technician account linked to this user');
  if (rows[0].status !== 'active') {
    throw ApiError.forbidden('Your technician account is not active. Please contact your Service Provider.', {
      status: rows[0].status,
    });
  }
  req.technician = rows[0];
  next();
});

const Q_SELECT = `
  SELECT q.*, r.ticket_no AS request_ticket, r.title AS request_title, r.status AS request_status,
         r.customer_id,
         v.business_name AS vendor_name,
         t.name AS technician_name
    FROM quotations q
    JOIN requests r ON r.id = q.request_id
    JOIN vendors v ON v.id = q.vendor_id
    LEFT JOIN technicians t ON t.id = q.technician_id`;

const round2 = (n) => Math.round(n * 100) / 100;

function calcAmounts(items, taxRate, discount) {
  const parsed = items.map((it, idx) => {
    const quantity = parseFloat(it.quantity) || 1;
    const rate = parseFloat(it.rate) || 0;
    return {
      item_name: it.item_name,
      description: it.description || null,
      quantity,
      unit: it.unit || 'unit',
      rate,
      amount: round2(quantity * rate),
      sort_order: idx,
    };
  });
  const subtotal = round2(parsed.reduce((s, i) => s + i.amount, 0));
  const tr = parseFloat(taxRate) || 0;
  const taxAmount = round2((subtotal * tr) / 100);
  const disc = parseFloat(discount) || 0;
  const total = round2(subtotal + taxAmount - disc);
  return { parsed, subtotal, taxRate: tr, taxAmount, discount: disc, total };
}

async function withItems(rows) {
  if (!rows.length) return rows;
  const ids = rows.map((r) => r.id);
  const [items] = await pool.query(
    'SELECT * FROM quotation_items WHERE quotation_id IN (?) ORDER BY sort_order, id',
    [ids]
  );
  return rows.map((r) => ({ ...r, items: items.filter((i) => i.quotation_id === r.id) }));
}

// technician submits a site-visit estimate (awaiting admin markup)
router.post(
  '/',
  requireTechnician,
  asyncHandler(async (req, res) => {
    const t = req.technician;
    const { request_id, tax_rate, discount, notes, valid_until } = req.body;
    let items = req.body.items;
    if (typeof items === 'string') items = JSON.parse(items);
    if (!Array.isArray(items) || !items.length) throw ApiError.badRequest('items required');
    if (items.some((it) => !it.item_name || !String(it.item_name).trim())) {
      throw ApiError.badRequest('every item needs item_name');
    }
    if (!request_id) throw ApiError.badRequest('request_id required');

    const [reqRows] = await pool.query(
      `SELECT r.* FROM requests r
        JOIN request_technicians rt ON rt.request_id = r.id AND rt.technician_id = ?
       WHERE r.id = ?`,
      [t.id, request_id]
    );
    if (!reqRows.length) throw ApiError.notFound('Request not assigned to you');
    const request = reqRows[0];
    if (['completed', 'closed', 'cancelled'].includes(request.status)) {
      throw ApiError.badRequest(`Request is ${request.status}, no longer open for estimates`);
    }

    const [jobs] = await pool.query(
      'SELECT id, site_visited_at FROM jobs WHERE request_id = ? ORDER BY id DESC LIMIT 1',
      [request_id]
    );
    if (!jobs.length || !jobs[0].site_visited_at) {
      throw ApiError.badRequest('Mark site visit first — an estimate needs a completed site visit');
    }

    const amounts = calcAmounts(items, tax_rate, discount);

    // a newer estimate supersedes any older site-estimate still awaiting action
    await pool.query(
      `UPDATE quotations SET status = 'rejected'
        WHERE request_id = ? AND source = 'site_visit' AND status IN ('pending_admin','pending_customer')`,
      [request_id]
    );

    const ticketNo = await generateTicketNo(pool, 'quotation');
    const [result] = await pool.query(
      `INSERT INTO quotations
         (ticket_no, request_id, vendor_id, technician_id, source, site_visit_at,
          subtotal, tax_rate, tax_amount, discount, total_amount, base_amount,
          markup_percent, markup_amount, notes, valid_until, status)
       VALUES (?, ?, ?, ?, 'site_visit', ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'pending_admin')`,
      [
        ticketNo, request_id, t.vendor_id, t.id, jobs[0].site_visited_at,
        amounts.subtotal, amounts.taxRate, amounts.taxAmount, amounts.discount,
        amounts.total, amounts.total, notes || null, valid_until || null,
      ]
    );
    for (const it of amounts.parsed) {
      await pool.query(
        `INSERT INTO quotation_items (quotation_id, item_name, description, quantity, unit, rate, amount, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [result.insertId, it.item_name, it.description, it.quantity, it.unit, it.rate, it.amount, it.sort_order]
      );
    }

    await pool.query(`UPDATE requests SET status = 'quoted' WHERE id = ?`, [request_id]);
    await pool.query(
      `INSERT INTO request_status_history (request_id, status, note, changed_by) VALUES (?, 'quoted', ?, ?)`,
      [request_id, `Site estimate ${ticketNo} submitted for markup review`, req.user.id]
    );

    const staff = await staffWithPermission('quotations.manage');
    await notifyMany(staff, {
      type: 'quotation',
      title: `Site estimate ${ticketNo} awaiting markup review`,
      body: `Request ${request.ticket_no} — technician ${t.name}`,
      data: { ticket_no: ticketNo, request_ticket: request.ticket_no, status: 'pending_admin' },
    });

    await writeAudit({
      actor: req.user, action: 'estimate.create', entity: 'quotations',
      entityId: result.insertId, details: { ticket_no: ticketNo, request_id }, req,
    });
    sendSuccess(
      res,
      { id: result.insertId, ticket_no: ticketNo, status: 'pending_admin', total_amount: amounts.total },
      'Estimate submitted for admin review',
      201
    );
  })
);

router.get(
  '/',
  requireTechnician,
  asyncHandler(async (req, res) => {
    let where = 'WHERE q.technician_id = ?';
    const params = [req.technician.id];
    if (req.query.status) {
      where += ' AND q.status = ?';
      params.push(req.query.status);
    }
    const [rows] = await pool.query(
      `${Q_SELECT} ${where} ORDER BY q.created_at DESC LIMIT 100`,
      params
    );
    sendSuccess(res, await withItems(rows));
  })
);

router.get(
  '/:id',
  requireTechnician,
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `${Q_SELECT} WHERE (q.id = ? OR q.ticket_no = ?) AND q.technician_id = ?`,
      [req.params.id, req.params.id, req.technician.id]
    );
    if (!rows.length) throw ApiError.notFound('Estimate not found');
    sendSuccess(res, (await withItems(rows))[0]);
  })
);

// technician withdraws their own estimate while still awaiting admin markup
router.post(
  '/:id/withdraw',
  requireTechnician,
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `${Q_SELECT} WHERE (q.id = ? OR q.ticket_no = ?) AND q.technician_id = ?`,
      [req.params.id, req.params.id, req.technician.id]
    );
    if (!rows.length) throw ApiError.notFound('Estimate not found');
    const q = rows[0];
    if (q.status !== 'pending_admin') {
      throw ApiError.badRequest('Only estimates awaiting admin markup can be withdrawn');
    }
    await pool.query(`UPDATE quotations SET status = 'withdrawn' WHERE id = ?`, [q.id]);
    await pool.query(
      `INSERT INTO request_status_history (request_id, status, note, changed_by) VALUES (?, ?, ?, ?)`,
      [q.request_id, 'quoted', `Estimate ${q.ticket_no} withdrawn by technician`, req.user.id]
    );
    await writeAudit({
      actor: req.user, action: 'estimate.withdraw', entity: 'quotations',
      entityId: q.id, details: { ticket_no: q.ticket_no }, req,
    });
    sendSuccess(res, null, 'Estimate withdrawn');
  })
);

module.exports = router;
