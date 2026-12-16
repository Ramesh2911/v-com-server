const router = require('express').Router();
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { VENDOR_RESTRICTION_MSG } = require('../../utils/vendorMessages');
const { assertNotSuspended } = require('../../middlewares/vendorSuspension');
const { sendSuccess, sendPaginated } = require('../../utils/response');
const { authMiddleware } = require('../../middlewares/auth');
const { getPagination } = require('../../utils/pagination');
const { writeAudit } = require('../../utils/audit');
const { notify } = require('../../utils/notify');
const { WASTE_STATUSES } = require('./categories.const');
const { serializeWaste, commentOut } = require('./helpers');

router.use(authMiddleware);

const requireVendor = (req, res, next) => {
  if (!req.user.vendor) return next(ApiError.forbidden('No provider account found for this user'));
  if (req.user.vendor.status === 'blacklisted') return next(ApiError.forbidden(VENDOR_RESTRICTION_MSG));
  next();
};

router.use(requireVendor);

/* ============ My assigned waste requests ============ */

router.get('/requests', asyncHandler(async (req, res) => {
  const vendorId = req.user.vendor.id;
  const { page, limit, offset } = getPagination(req.query);
  let where = 'WHERE w.assigned_vendor_id = ?';
  const params = [vendorId];
  if (req.query.status) {
    const st = String(req.query.status).toUpperCase();
    if (!WASTE_STATUSES.includes(st)) throw ApiError.badRequest('Invalid status');
    where += ' AND w.status = ?';
    params.push(st);
  }
  if (req.query.search) {
    const q = `%${String(req.query.search)}%`;
    where += ' AND (w.request_code LIKE ? OR w.description LIKE ? OR u.name LIKE ?)';
    params.push(q, q, q);
  }
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM waste_requests w JOIN users u ON u.id = w.user_id ${where}`,
    params
  );
  const [rows] = await pool.query(
    `SELECT w.*, u.name AS customer_name, u.phone AS customer_phone
       FROM waste_requests w JOIN users u ON u.id = w.user_id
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
  const vendorId = req.user.vendor.id;
  const [rows] = await pool.query(
    'SELECT * FROM waste_requests WHERE id = ? AND assigned_vendor_id = ?',
    [id, vendorId]
  );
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

/* ============ Submit / update estimation ============ */

router.post('/requests/:id/estimate', assertNotSuspended, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const vendorId = req.user.vendor.id;
  const [rows] = await pool.query(
    'SELECT * FROM waste_requests WHERE id = ? AND assigned_vendor_id = ?',
    [id, vendorId]
  );
  if (!rows.length) throw ApiError.notFound('Waste request not found');
  const row = rows[0];
  if (!['ASSIGNED', 'ESTIMATED'].includes(row.status)) {
    throw ApiError.badRequest(`Cannot submit estimation in status "${row.status}"`);
  }

  const b = req.body || {};
  const materialPrice = Number(b.material_price);
  const pickupCharge = b.pickup_charge === undefined || b.pickup_charge === '' ? 0 : Number(b.pickup_charge);
  const transportCharge = b.transport_charge === undefined || b.transport_charge === '' ? 0 : Number(b.transport_charge);
  if (Number.isNaN(materialPrice) || materialPrice < 0) throw ApiError.badRequest('material_price must be a positive number');
  if (Number.isNaN(pickupCharge) || pickupCharge < 0) throw ApiError.badRequest('pickup_charge must be a positive number');
  if (Number.isNaN(transportCharge) || transportCharge < 0) throw ApiError.badRequest('transport_charge must be a positive number');
  const total = Math.round((materialPrice + pickupCharge + transportCharge) * 100) / 100;
  const note = String(b.note || '').trim() || null;

  const [result] = await pool.query(
    `INSERT INTO waste_estimates (request_id, vendor_id, material_price, pickup_charge, transport_charge, total, note)
     VALUES (?,?,?,?,?,?,?)`,
    [id, vendorId, materialPrice, pickupCharge, transportCharge, total, note]
  );
  await pool.query(
    "UPDATE waste_requests SET status = 'ESTIMATED', estimate_total = ? WHERE id = ?",
    [total, id]
  );

  await notify({
    userId: row.user_id, type: 'support', title: `Estimation ready ${row.request_code}`,
    body: `Total: INR ${total}. Accept the estimate to schedule pickup.`,
    data: { request_code: row.request_code },
  });
  await writeAudit({
    actor: req.user, action: 'waste.estimate.create', entity: 'waste_estimates', entityId: result.insertId,
    details: { request_code: row.request_code, total }, req,
  });

  const [[updated]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  sendSuccess(res, await serializeWaste(updated, { withCustomer: true }), 'Estimation submitted', 201);
}));

/* ============ Mark completed (after advance confirmed) ============ */

router.post('/requests/:id/complete', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const vendorId = req.user.vendor.id;
  const [rows] = await pool.query(
    'SELECT * FROM waste_requests WHERE id = ? AND assigned_vendor_id = ?',
    [id, vendorId]
  );
  if (!rows.length) throw ApiError.notFound('Waste request not found');
  const row = rows[0];
  if (row.status !== 'ADVANCE_CONFIRMED') {
    throw ApiError.badRequest(`Cannot complete in status "${row.status}" (advance payment must be confirmed first)`);
  }
  await pool.query(
    "UPDATE waste_requests SET status = 'COMPLETED', completed_at = NOW() WHERE id = ?",
    [id]
  );
  await notify({
    userId: row.user_id, type: 'support', title: `Waste collected ${row.request_code}`,
    body: 'Waste materials have been collected. Thank you!',
    data: { request_code: row.request_code },
  });
  await writeAudit({
    actor: req.user, action: 'waste.request.complete', entity: 'waste_requests', entityId: id,
    details: { request_code: row.request_code }, req,
  });
  const [[updated]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  sendSuccess(res, await serializeWaste(updated, { withCustomer: true }), 'Waste request completed');
}));

/* ============ Comments ============ */

router.get('/requests/:id/comments', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [[own]] = await pool.query(
    'SELECT id FROM waste_requests WHERE id = ? AND assigned_vendor_id = ?',
    [id, req.user.vendor.id]
  );
  if (!own) throw ApiError.notFound('Waste request not found');
  const [rows] = await pool.query(
    `SELECT c.*, u.name AS author_name FROM waste_comments c
       LEFT JOIN users u ON u.id = c.author_id
      WHERE c.request_id = ? ORDER BY c.created_at ASC, c.id ASC`,
    [id]
  );
  sendSuccess(res, rows.map(commentOut), 'Comments fetched successfully');
}));

router.post('/requests/:id/comments', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [[own]] = await pool.query(
    'SELECT id FROM waste_requests WHERE id = ? AND assigned_vendor_id = ?',
    [id, req.user.vendor.id]
  );
  if (!own) throw ApiError.notFound('Waste request not found');
  const body = String(req.body.body || '').trim();
  if (!body) throw ApiError.badRequest('body is required');
  const [result] = await pool.query(
    "INSERT INTO waste_comments (request_id, author_id, author_type, body) VALUES (?,?,'vendor',?)",
    [id, req.user.id, body.slice(0, 2000)]
  );
  const [[row]] = await pool.query(
    `SELECT c.*, u.name AS author_name FROM waste_comments c
       LEFT JOIN users u ON u.id = c.author_id WHERE c.id = ?`,
    [result.insertId]
  );
  sendSuccess(res, commentOut(row), 'Comment added', 201);
}));

/* ============ Price card reference ============ */

router.get('/prices', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, category_id, material, price, pickup_charge, transport_charge
       FROM waste_prices WHERE is_active = 1 ORDER BY category_id, material`
  );
  sendSuccess(res, rows.map((r) => ({
    id: r.id,
    category_id: Number(r.category_id),
    material: r.material,
    price: Number(r.price),
    pickup_charge: Number(r.pickup_charge),
    transport_charge: Number(r.transport_charge),
  })), 'Waste price card retrieved successfully');
}));

module.exports = router;
