const router = require('express').Router();
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess, sendPaginated } = require('../../utils/response');
const { authMiddleware } = require('../../middlewares/auth');
const { requirePermission } = require('../../middlewares/rbac');
const { getPagination } = require('../../utils/pagination');
const { writeAudit } = require('../../utils/audit');
const { notify } = require('../../utils/notify');
const { WASTE_STATUSES, byId } = require('./categories.const');
const { serializeWaste, commentOut } = require('./helpers');

router.use(authMiddleware, requirePermission('waste.view'));

/* ============ REQUESTS ============ */

router.get('/requests', asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  let where = 'WHERE 1=1';
  const params = [];
  if (req.query.status) {
    const st = String(req.query.status).toUpperCase();
    if (!WASTE_STATUSES.includes(st)) throw ApiError.badRequest('Invalid status');
    where += ' AND w.status = ?';
    params.push(st);
  }
  if (req.query.search) {
    const q = `%${String(req.query.search)}%`;
    where += ' AND (w.request_code LIKE ? OR w.description LIKE ? OR u.name LIKE ? OR u.phone LIKE ? OR w.contact_phone LIKE ?)';
    params.push(q, q, q, q, q);
  }
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM waste_requests w JOIN users u ON u.id = w.user_id ${where}`,
    params
  );
  const [rows] = await pool.query(
    `SELECT w.*, u.name AS customer_name, u.phone AS customer_phone,
            v.business_name AS vendor_name
       FROM waste_requests w
       JOIN users u ON u.id = w.user_id
       LEFT JOIN vendors v ON v.id = w.assigned_vendor_id
      ${where} ORDER BY w.created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const items = [];
  for (const r of rows) {
    const s = await serializeWaste(r, { withCustomer: true });
    s.customer = { name: r.customer_name, phone: r.customer_phone, email: s.customer ? s.customer.email : null };
    items.push(s);
  }
  sendPaginated(res, { items, total, page, limit, message: 'Waste requests fetched successfully' });
}));

router.get('/requests/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw ApiError.badRequest('Valid id required');
  const [rows] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  if (!rows.length) throw ApiError.notFound('Waste request not found');
  const payload = await serializeWaste(rows[0], { withCustomer: true });
  const [comments] = await pool.query(
    `SELECT c.*, u.name AS author_name FROM waste_comments c
       LEFT JOIN users u ON u.id = c.author_id
      WHERE c.request_id = ? ORDER BY c.created_at ASC, c.id ASC`,
    [id]
  );
  payload.comments = comments.map(commentOut);
  sendSuccess(res, payload, 'Waste request fetched successfully');
}));

router.patch('/requests/:id/assign', requirePermission('waste.manage'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  if (!rows.length) throw ApiError.notFound('Waste request not found');
  const row = rows[0];
  if (row.status !== 'REQUESTED') throw ApiError.badRequest(`Cannot assign in status "${row.status}"`);

  const vendorId = Number(req.body.vendor_id);
  if (!Number.isInteger(vendorId) || vendorId < 1) throw ApiError.badRequest('vendor_id is required');
  const [[vendor]] = await pool.query("SELECT id, user_id FROM vendors WHERE id = ? AND status = 'approved'", [vendorId]);
  if (!vendor) throw ApiError.notFound('Active vendor not found');

  await pool.query(
    "UPDATE waste_requests SET assigned_vendor_id = ?, status = 'ASSIGNED', assigned_at = NOW() WHERE id = ?",
    [vendorId, id]
  );
  await notify({
    userId: row.user_id, type: 'support', title: `Waste request ${row.request_code} assigned`,
    body: 'A vendor has been assigned to your waste collection request.',
    data: { request_code: row.request_code },
  });
  if (vendor.user_id) {
    await notify({
      userId: vendor.user_id, type: 'support', title: `New waste request ${row.request_code}`,
      body: 'Please survey the site and submit your estimation.',
      data: { request_code: row.request_code },
    });
  }
  await writeAudit({
    actor: req.user, action: 'waste.request.assign', entity: 'waste_requests', entityId: id,
    details: { vendor_id: vendorId, request_code: row.request_code }, req,
  });
  const [[updated]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  sendSuccess(res, await serializeWaste(updated, { withCustomer: true }), 'Vendor assigned');
}));

router.patch('/requests/:id/status', requirePermission('waste.manage'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  if (!rows.length) throw ApiError.notFound('Waste request not found');
  const status = String(req.body.status || '').toUpperCase();
  if (!['CANCELLED', 'COMPLETED'].includes(status)) {
    throw ApiError.badRequest('status must be CANCELLED or COMPLETED (use assign/advance endpoints for other transitions)');
  }
  const reason = status === 'CANCELLED' ? String(req.body.reason || '').trim().slice(0, 500) || null : null;
  await pool.query(
    `UPDATE waste_requests SET status = ?, cancellation_reason = ?, cancelled_at = IF(? = 'CANCELLED', NOW(), cancelled_at),
            completed_at = IF(? = 'COMPLETED', NOW(), completed_at) WHERE id = ?`,
    [status, reason, status, status, id]
  );
  await writeAudit({
    actor: req.user, action: 'waste.request.status', entity: 'waste_requests', entityId: id,
    details: { status, request_code: rows[0].request_code }, req,
  });
  const [[updated]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  sendSuccess(res, await serializeWaste(updated, { withCustomer: true }), 'Status updated');
}));

/* ============ ADVANCES (confirm / reject) ============ */

router.patch('/advances/:id', requirePermission('waste.manage'), asyncHandler(async (req, res) => {
  const advanceId = Number(req.params.id);
  const [[advance]] = await pool.query('SELECT * FROM waste_advances WHERE id = ?', [advanceId]);
  if (!advance) throw ApiError.notFound('Advance payment not found');
  if (advance.status !== 'submitted') throw ApiError.badRequest('Advance payment already processed');

  const status = String(req.body.status || '').toLowerCase();
  if (!['confirmed', 'rejected'].includes(status)) throw ApiError.badRequest('status must be confirmed or rejected');

  await pool.query(
    'UPDATE waste_advances SET status = ?, confirmed_by = ?, confirmed_at = NOW() WHERE id = ?',
    [status, status === 'confirmed' ? req.user.id : null, advanceId]
  );
  const nextStatus = status === 'confirmed' ? 'ADVANCE_CONFIRMED' : 'SCHEDULED';
  await pool.query('UPDATE waste_requests SET status = ? WHERE id = ?', [nextStatus, advance.request_id]);

  const [[reqRow]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [advance.request_id]);
  await notify({
    userId: reqRow.user_id, type: 'support',
    title: `Advance payment ${status} ${reqRow.request_code}`,
    body: status === 'confirmed'
      ? 'Your advance payment is confirmed. The vendor will arrange pickup.'
      : 'Your advance payment proof was rejected. Please resubmit with a valid proof.',
    data: { request_code: reqRow.request_code },
  });
  await writeAudit({
    actor: req.user, action: `waste.advance.${status}`, entity: 'waste_advances', entityId: advanceId,
    details: { request_code: reqRow.request_code, amount: Number(advance.amount) }, req,
  });
  sendSuccess(res, null, `Advance payment ${status}`);
}));

/* ============ COMMENTS ============ */

router.post('/requests/:id/comments', requirePermission('waste.manage'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [[own]] = await pool.query('SELECT id FROM waste_requests WHERE id = ?', [id]);
  if (!own) throw ApiError.notFound('Waste request not found');
  const body = String(req.body.body || '').trim();
  if (!body) throw ApiError.badRequest('body is required');
  const [result] = await pool.query(
    "INSERT INTO waste_comments (request_id, author_id, author_type, body) VALUES (?,?,'admin',?)",
    [id, req.user.id, body.slice(0, 2000)]
  );
  const [[row]] = await pool.query(
    `SELECT c.*, u.name AS author_name FROM waste_comments c
       LEFT JOIN users u ON u.id = c.author_id WHERE c.id = ?`,
    [result.insertId]
  );
  sendSuccess(res, commentOut(row), 'Comment added', 201);
}));

/* ============ PRICE CARD MASTER ============ */

const priceOut = (r) => {
  const cat = byId(r.category_id);
  return {
    id: r.id,
    category_id: Number(r.category_id),
    category_name: cat ? cat.name : null,
    material: r.material,
    price: Number(r.price),
    pickup_charge: Number(r.pickup_charge),
    transport_charge: Number(r.transport_charge),
    is_active: Boolean(Number(r.is_active)),
  };
};

const parsePriceBody = (b) => {
  const category = byId(b.category_id);
  if (!category) throw ApiError.badRequest('Invalid category_id');
  const material = String(b.material || '').trim();
  if (!material) throw ApiError.badRequest('material is required');
  if (material.length > 120) throw ApiError.badRequest('material must be 120 characters or fewer');
  const price = Number(b.price);
  const pickupCharge = b.pickup_charge === undefined || b.pickup_charge === '' ? 0 : Number(b.pickup_charge);
  const transportCharge = b.transport_charge === undefined || b.transport_charge === '' ? 0 : Number(b.transport_charge);
  if (Number.isNaN(price) || price < 0) throw ApiError.badRequest('price must be a positive number');
  if (Number.isNaN(pickupCharge) || pickupCharge < 0) throw ApiError.badRequest('pickup_charge must be a positive number');
  if (Number.isNaN(transportCharge) || transportCharge < 0) throw ApiError.badRequest('transport_charge must be a positive number');
  const isActive = b.is_active === undefined || b.is_active === '' ? 1 : Number(b.is_active) ? 1 : 0;
  return { categoryId: category.id, material, price, pickupCharge, transportCharge, isActive };
};

router.get('/prices', asyncHandler(async (req, res) => {
  const where = [];
  const params = [];
  if (req.query.category_id) {
    where.push('category_id = ?');
    params.push(Number(req.query.category_id));
  }
  const [rows] = await pool.query(
    `SELECT * FROM waste_prices ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY category_id, material`,
    params
  );
  sendSuccess(res, rows.map(priceOut), 'Waste prices retrieved successfully');
}));

router.post('/prices', requirePermission('waste.manage'), asyncHandler(async (req, res) => {
  const { categoryId, material, price, pickupCharge, transportCharge, isActive } = parsePriceBody(req.body || {});
  const [result] = await pool.query(
    'INSERT INTO waste_prices (category_id, material, price, pickup_charge, transport_charge, is_active) VALUES (?,?,?,?,?,?)',
    [categoryId, material, price, pickupCharge, transportCharge, isActive]
  );
  await writeAudit({ actor: req.user, action: 'waste.price.create', entity: 'waste_prices', entityId: result.insertId, details: { material }, req });
  const [[row]] = await pool.query('SELECT * FROM waste_prices WHERE id = ?', [result.insertId]);
  sendSuccess(res, priceOut(row), 'Waste price created', 201);
}));

router.patch('/prices/:id', requirePermission('waste.manage'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [[existing]] = await pool.query('SELECT * FROM waste_prices WHERE id = ?', [id]);
  if (!existing) throw ApiError.notFound('Waste price not found');
  const b = req.body || {};
  const parsed = parsePriceBody({
    category_id: b.category_id !== undefined ? b.category_id : existing.category_id,
    material: b.material !== undefined ? b.material : existing.material,
    price: b.price !== undefined ? b.price : existing.price,
    pickup_charge: b.pickup_charge !== undefined ? b.pickup_charge : existing.pickup_charge,
    transport_charge: b.transport_charge !== undefined ? b.transport_charge : existing.transport_charge,
    is_active: b.is_active !== undefined ? b.is_active : existing.is_active,
  });
  await pool.query(
    'UPDATE waste_prices SET category_id = ?, material = ?, price = ?, pickup_charge = ?, transport_charge = ?, is_active = ? WHERE id = ?',
    [parsed.categoryId, parsed.material, parsed.price, parsed.pickupCharge, parsed.transportCharge, parsed.isActive, id]
  );
  await writeAudit({ actor: req.user, action: 'waste.price.update', entity: 'waste_prices', entityId: id, req });
  const [[row]] = await pool.query('SELECT * FROM waste_prices WHERE id = ?', [id]);
  sendSuccess(res, priceOut(row), 'Waste price updated');
}));

router.delete('/prices/:id', requirePermission('waste.manage'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [result] = await pool.query('DELETE FROM waste_prices WHERE id = ?', [id]);
  if (!result.affectedRows) throw ApiError.notFound('Waste price not found');
  await writeAudit({ actor: req.user, action: 'waste.price.delete', entity: 'waste_prices', entityId: id, req });
  sendSuccess(res, null, 'Waste price deleted');
}));

module.exports = router;
