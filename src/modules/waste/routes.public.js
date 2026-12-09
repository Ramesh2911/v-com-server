const router = require('express').Router();
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess, sendPaginated } = require('../../utils/response');
const { getPagination } = require('../../utils/pagination');
const { authMiddleware } = require('../../middlewares/auth');
const { writeAudit } = require('../../utils/audit');
const { notify } = require('../../utils/notify');
const { scrapPhotoUpload, uploadScrapPhoto } = require('../../middlewares/upload');
const { WASTE_CATEGORIES, byId } = require('./categories.const');
const {
  getSetting, notifyWasteStaff, generateWasteCode, serializeWaste, commentOut,
} = require('./helpers');

/* ================= GET /categories ================= */
router.get('/categories', asyncHandler(async (req, res) => {
  sendSuccess(res, WASTE_CATEGORIES, 'Waste categories retrieved successfully');
}));

/* ================= GET /prices (public price card) ================= */
router.get('/prices', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, category_id, material, price, pickup_charge, transport_charge
       FROM waste_prices WHERE is_active = 1 ORDER BY category_id, material`
  );
  const items = rows.map((r) => {
    const cat = byId(r.category_id);
    return {
      id: r.id,
      category_id: Number(r.category_id),
      category_name: cat ? cat.name : null,
      category_code: cat ? cat.code : null,
      material: r.material,
      price: Number(r.price),
      pickup_charge: Number(r.pickup_charge),
      transport_charge: Number(r.transport_charge),
    };
  });
  sendSuccess(res, items, 'Waste price card retrieved successfully');
}));

/* ================= POST /requests (create ticket) ================= */
router.post(
  '/requests',
  authMiddleware,
  scrapPhotoUpload.single('photo'),
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const category = byId(b.category_id);
    if (!category) throw ApiError.badRequest('Invalid category_id');

    const description = String(b.description || '').trim();
    if (!description) throw ApiError.badRequest('description is required');

    const pickupAddress = String(b.pickup_address || '').trim();
    if (!pickupAddress) throw ApiError.badRequest('pickup_address is required');

    const contactPhone = String(b.contact_phone || '').replace(/\D/g, '');
    if (!/^\d{10}$/.test(contactPhone)) throw ApiError.badRequest('contact_phone must be a 10-digit mobile number');

    const latitude = b.latitude !== undefined && b.latitude !== '' && b.latitude !== null ? Number(b.latitude) : null;
    const longitude = b.longitude !== undefined && b.longitude !== '' && b.longitude !== null ? Number(b.longitude) : null;
    if (latitude != null && (Number.isNaN(latitude) || latitude < -90 || latitude > 90)) {
      throw ApiError.badRequest('Invalid latitude');
    }
    if (longitude != null && (Number.isNaN(longitude) || longitude < -180 || longitude > 180)) {
      throw ApiError.badRequest('Invalid longitude');
    }

    let photoUrl = null;
    if (req.file) photoUrl = await uploadScrapPhoto(req.file);

    const code = await generateWasteCode();
    const [result] = await pool.query(
      `INSERT INTO waste_requests
        (request_code, user_id, category_id, description, quantity_note, pickup_address,
         latitude, longitude, contact_phone, photo_url, special_instructions, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'REQUESTED')`,
      [
        code,
        req.user.id,
        category.id,
        description,
        String(b.quantity_note || '').trim().slice(0, 160) || null,
        pickupAddress,
        latitude,
        longitude,
        contactPhone,
        photoUrl,
        String(b.special_instructions || '').trim() || null,
      ]
    );

    await notifyWasteStaff(
      `Waste request ${code}`,
      `${category.name} - ${description.slice(0, 120)}`,
      { request_code: code, waste_id: result.insertId }
    );
    await writeAudit({
      actor: req.user,
      action: 'waste.request.create',
      entity: 'waste_requests',
      entityId: result.insertId,
      details: { request_code: code, category: category.code },
      req,
    });

    const [[row]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [result.insertId]);
    res.status(201);
    sendSuccess(res, await serializeWaste(row), 'Waste collection request submitted. Our team will assign a vendor shortly.', 201);
  })
);

/* ================= GET /my-requests ================= */
router.get('/my-requests', authMiddleware, asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const [[{ total }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM waste_requests WHERE user_id = ?',
    [req.user.id]
  );
  const [rows] = await pool.query(
    'SELECT * FROM waste_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?',
    [req.user.id, limit, offset]
  );
  const items = [];
  for (const r of rows) items.push(await serializeWaste(r));
  sendPaginated(res, { items, total, page, limit, message: 'Waste requests fetched successfully' });
}));

/* ================= GET /requests/:id/track (owner) ================= */
router.get('/requests/:id/track', authMiddleware, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw ApiError.badRequest('Valid id required');
  const [rows] = await pool.query('SELECT * FROM waste_requests WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!rows.length) throw ApiError.notFound('Waste request not found');

  const payload = await serializeWaste(rows[0]);
  payload.payment = {
    upi_id: await getSetting('waste_upi_id', 'vcom@upi'),
    advance_percent: Number(await getSetting('waste_advance_percent', '50')),
  };
  sendSuccess(res, payload, 'Waste request tracked successfully');
}));

/* ================= POST /requests/:id/schedule (accept estimate) ================= */
router.post('/requests/:id/schedule', authMiddleware, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM waste_requests WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!rows.length) throw ApiError.notFound('Waste request not found');
  const row = rows[0];
  if (row.status !== 'ESTIMATED') throw ApiError.badRequest(`Cannot schedule in status "${row.status}"`);

  const preferredDate = String(req.body.preferred_date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) throw ApiError.badRequest('preferred_date must be YYYY-MM-DD');
  const today = new Date().toISOString().slice(0, 10);
  if (preferredDate < today) throw ApiError.badRequest('preferred_date cannot be in the past');

  await pool.query(
    "UPDATE waste_requests SET status = 'SCHEDULED', scheduled_date = ? WHERE id = ?",
    [preferredDate, id]
  );
  if (row.assigned_vendor_id) {
    const [[v]] = await pool.query('SELECT user_id FROM vendors WHERE id = ?', [row.assigned_vendor_id]);
    if (v) {
      await notify({
        userId: v.user_id, type: 'support', title: `Waste pickup scheduled ${row.request_code}`,
        body: `Pickup date: ${preferredDate}`, data: { request_code: row.request_code },
      });
    }
  }
  await writeAudit({
    actor: req.user, action: 'waste.request.schedule', entity: 'waste_requests', entityId: id,
    details: { preferred_date: preferredDate }, req,
  });

  const [[updated]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  sendSuccess(res, await serializeWaste(updated), 'Pickup scheduled. Please complete the advance payment.');
}));

/* ================= POST /requests/:id/advance (payment proof) ================= */
router.post(
  '/requests/:id/advance',
  authMiddleware,
  scrapPhotoUpload.single('proof'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await pool.query('SELECT * FROM waste_requests WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (!rows.length) throw ApiError.notFound('Waste request not found');
    const row = rows[0];
    if (row.status !== 'SCHEDULED') throw ApiError.badRequest(`Cannot submit advance payment in status "${row.status}"`);

    const utr = String(req.body.utr || '').trim();
    if (!utr) throw ApiError.badRequest('utr is required (UPI transaction reference)');
    if (utr.length > 60) throw ApiError.badRequest('utr must be 60 characters or fewer');
    if (!req.file) throw ApiError.badRequest('proof (payment screenshot) is required');
    const proofUrl = await uploadScrapPhoto(req.file);

    if (row.estimate_total == null) throw ApiError.internal('Estimate missing for this request');
    const percent = Number(await getSetting('waste_advance_percent', '50'));
    const amount = Math.ceil(Number(row.estimate_total) * (percent / 100));

    const [result] = await pool.query(
      `INSERT INTO waste_advances (request_id, amount, utr, proof_url, status)
       VALUES (?,?,?,?, 'submitted')`,
      [id, amount, utr, proofUrl]
    );
    await pool.query("UPDATE waste_requests SET status = 'ADVANCE_SUBMITTED' WHERE id = ?", [id]);

    await notifyWasteStaff(
      `Advance payment submitted ${row.request_code}`,
      `INR ${amount} - UTR ${utr}`,
      { request_code: row.request_code, advance_id: result.insertId }
    );
    await writeAudit({
      actor: req.user, action: 'waste.advance.submit', entity: 'waste_advances', entityId: result.insertId,
      details: { request_code: row.request_code, amount, utr }, req,
    });

    const [[updated]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
    sendSuccess(res, await serializeWaste(updated), 'Advance payment proof submitted. Confirmation pending.', 201);
  })
);

/* ================= Comments ================= */
router.get('/requests/:id/comments', authMiddleware, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [[own]] = await pool.query('SELECT id FROM waste_requests WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!own) throw ApiError.notFound('Waste request not found');
  const [rows] = await pool.query(
    `SELECT c.*, u.name AS author_name FROM waste_comments c
       LEFT JOIN users u ON u.id = c.author_id
      WHERE c.request_id = ? ORDER BY c.created_at ASC, c.id ASC`,
    [id]
  );
  sendSuccess(res, rows.map(commentOut), 'Comments fetched successfully');
}));

router.post('/requests/:id/comments', authMiddleware, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [[own]] = await pool.query('SELECT id FROM waste_requests WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!own) throw ApiError.notFound('Waste request not found');
  const body = String(req.body.body || '').trim();
  if (!body) throw ApiError.badRequest('body is required');
  const [result] = await pool.query(
    "INSERT INTO waste_comments (request_id, author_id, author_type, body) VALUES (?,?,'customer',?)",
    [id, req.user.id, body.slice(0, 2000)]
  );
  const [[row]] = await pool.query(
    `SELECT c.*, u.name AS author_name FROM waste_comments c
       LEFT JOIN users u ON u.id = c.author_id WHERE c.id = ?`,
    [result.insertId]
  );
  sendSuccess(res, commentOut(row), 'Comment added', 201);
}));

/* ================= POST /requests/:id/cancel ================= */
router.post('/requests/:id/cancel', authMiddleware, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await pool.query('SELECT * FROM waste_requests WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!rows.length) throw ApiError.notFound('Waste request not found');
  const row = rows[0];
  const cancellable = ['REQUESTED', 'ASSIGNED', 'ESTIMATED', 'SCHEDULED'];
  if (!cancellable.includes(row.status)) {
    throw ApiError.conflict(`Request cannot be cancelled in status "${row.status}"`);
  }
  const reason = String(req.body.reason || '').trim().slice(0, 500) || null;
  await pool.query(
    "UPDATE waste_requests SET status = 'CANCELLED', cancellation_reason = ?, cancelled_at = NOW() WHERE id = ?",
    [reason, id]
  );
  await writeAudit({
    actor: req.user, action: 'waste.request.cancel', entity: 'waste_requests', entityId: id,
    details: { request_code: row.request_code }, req,
  });
  const [[updated]] = await pool.query('SELECT * FROM waste_requests WHERE id = ?', [id]);
  sendSuccess(res, await serializeWaste(updated), 'Waste request cancelled');
}));

module.exports = router;
