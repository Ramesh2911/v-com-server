const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../../config/db');
const env = require('../../config');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess, sendPaginated } = require('../../utils/response');
const { authMiddleware, optionalAuth } = require('../../middlewares/auth');
const { getPagination } = require('../../utils/pagination');
const { writeAudit } = require('../../utils/audit');
const {
  istParts,
  getConfig,
  isServiceOpenNow,
  isDoctorAvailableNow,
  isUnlocked,
  serializeDoctor,
} = require('./helpers');
const { cashfreeEnabled, createOrder, getOrder, verifyWebhookSignature } = require('./cashfree');

const doctor = express.Router();

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

/* ---------- GET /consult/config — fee, window, open state, disclaimers ---------- */
doctor.get(
  '/config',
  asyncHandler(async (req, res) => {
    const cfg = await getConfig();
    const parts = istParts();
    const isOpenNow = isServiceOpenNow(cfg, parts);
    sendSuccess(
      res,
      {
        ...cfg,
        is_open_now: isOpenNow,
        current_time: parts.time,
        current_weekday: parts.weekday,
      },
      'Consult config fetched'
    );
  })
);

/* ---------- GET /consult/doctors — list + specialisation filters ---------- */
doctor.get(
  '/doctors',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const cfg = await getConfig();
    const parts = istParts();
    const { page, limit, offset } = getPagination(req.query);

    let where = "WHERE d.is_active = 1";
    const params = [];
    if (req.query.q) {
      where += ' AND (d.name LIKE ? OR d.specialisation LIKE ? OR d.affiliation LIKE ?)';
      const like = `%${String(req.query.q).trim()}%`;
      params.push(like, like, like);
    }
    if (req.query.specialisation) {
      where += ' AND d.specialisation = ?';
      params.push(String(req.query.specialisation).trim());
    }
    if (req.query.location) {
      where += ' AND d.locations LIKE ?';
      params.push(`%${String(req.query.location).trim()}%`);
    }
    if (req.query.online_only === '1' || req.query.online_only === 'true') {
      where += ' AND d.is_online = 1';
    }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM doctors d ${where}`, params);
    const [rows] = await pool.query(
      `SELECT d.* FROM doctors d ${where} ORDER BY d.is_online DESC, d.rating_avg DESC, d.id ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const userId = req.user ? req.user.id : null;
    const items = [];
    for (const r of rows) {
      const unlocked = await isUnlocked(userId, r.id);
      items.push(serializeDoctor(r, { unlocked, cfg, parts }));
    }

    const [specRows] = await pool.query(
      "SELECT DISTINCT specialisation FROM doctors WHERE is_active = 1 ORDER BY specialisation ASC"
    );
    const specialisations = specRows.map((s) => s.specialisation);

    res.status(200).json({
      success: true,
      message: 'Doctors fetched',
      data: {
        items,
        specialisations,
        is_open_now: isServiceOpenNow(cfg, parts),
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit)),
          hasNext: page * limit < total,
          hasPrev: page > 1,
        },
      },
    });
  })
);

/* ---------- GET /consult/doctors/:id — detail + unlock flag ---------- */
doctor.get(
  '/doctors/:id',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const [[row]] = await pool.query('SELECT * FROM doctors WHERE id = ? AND is_active = 1', [req.params.id]);
    if (!row) throw ApiError.notFound('Doctor not found');
    const cfg = await getConfig();
    const parts = istParts();
    const unlocked = await isUnlocked(req.user ? req.user.id : null, row.id);
    sendSuccess(
      res,
      {
        ...serializeDoctor(row, { unlocked, cfg, parts }),
        service_open_now: isServiceOpenNow(cfg, parts),
      },
      'Doctor fetched'
    );
  })
);

/* ---------- POST /consult/payments/order — create Cashfree order ---------- */
doctor.post(
  '/payments/order',
  authMiddleware,
  orderLimiter,
  asyncHandler(async (req, res) => {
    const cfg = await getConfig();
    const parts = istParts();
    if (!isServiceOpenNow(cfg, parts)) {
      throw ApiError.forbidden(cfg.closed_message);
    }
    const doctorId = Number((req.body || {}).doctor_id);
    if (!doctorId) throw ApiError.badRequest('doctor_id is required');

    const [[doc]] = await pool.query('SELECT * FROM doctors WHERE id = ? AND is_active = 1', [doctorId]);
    if (!doc) throw ApiError.notFound('Doctor not found');
    if (!doc.is_online) throw ApiError.badRequest('Doctor is currently offline');
    if (!isDoctorAvailableNow(doc, cfg, parts)) throw ApiError.forbidden('Doctor is not available at this time');

    const already = await isUnlocked(req.user.id, doc.id);
    if (already) throw ApiError.conflict('Calling already unlocked for this doctor');

    const { fee } = cfg;
    const { orderId, paymentSessionId } = await createOrder({
      amount: fee.total,
      userId: req.user.id,
      phone: req.user.phone,
      email: req.user.email,
      note: `V-COM Consult a Doctor - Dr. ${doc.name}`,
      notifyUrl: env.cashfree.notifyUrl || undefined,
    });

    const [result] = await pool.query(
      `INSERT INTO doctor_payments
         (user_id, doctor_id, order_id, payment_session_id, base_amount, gst_amount, total_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [req.user.id, doc.id, orderId, paymentSessionId, fee.base, fee.gst, fee.total]
    );
    await writeAudit({
      actor: req.user,
      action: 'doctor.payment.order',
      entity: 'doctor_payments',
      entityId: result.insertId,
      details: { doctor_id: doc.id, order_id: orderId, total: fee.total },
      req,
    });

    sendSuccess(
      res,
      {
        payment_id: result.insertId,
        order_id: orderId,
        payment_session_id: paymentSessionId,
        base_amount: fee.base,
        gst_amount: fee.gst,
        total_amount: fee.total,
        gst_percent: fee.gst_percent,
        doctor: { id: doc.id, name: doc.name },
      },
      'Payment order created',
      201
    );
  })
);

/* ---------- POST /consult/payments/verify — confirm with Cashfree ---------- */
const settleOrder = async (orderId, userId) => {
  const [[payment]] = await pool.query('SELECT * FROM doctor_payments WHERE order_id = ?', [orderId]);
  if (!payment) throw ApiError.notFound('Payment order not found');
  if (userId != null && payment.user_id !== userId) throw ApiError.forbidden('Not your payment order');

  if (payment.status === 'paid') {
    return { status: 'paid', call_unlocked: true, already: true, payment };
  }

  const order = await getOrder(orderId);
  const status = String(order.order_status || '').toUpperCase();
  const paymentInfo = Array.isArray(order.payments) && order.payments.length ? order.payments[0] : null;

  if (status === 'PAID') {
    await pool.query(
      `UPDATE doctor_payments
          SET status = 'paid', payment_id = ?, method = ?, paid_at = NOW()
        WHERE id = ?`,
      [paymentInfo?.payment_id || null, paymentInfo?.payment_method || null, payment.id]
    );
    await writeAudit({
      actor: { id: payment.user_id },
      action: 'doctor.payment.paid',
      entity: 'doctor_payments',
      entityId: payment.id,
      details: { order_id: orderId, payment_id: paymentInfo?.payment_id || null },
    });
    return { status: 'paid', call_unlocked: true, payment };
  }
  if (status === 'FAILED' || status === 'EXPIRED' || status === 'CANCELLED') {
    const mapped = status === 'EXPIRED' ? 'expired' : 'failed';
    await pool.query('UPDATE doctor_payments SET status = ? WHERE id = ?', [mapped, payment.id]);
    return { status: mapped, call_unlocked: false, payment };
  }
  return { status: 'pending', call_unlocked: false, payment, message: 'Payment not completed yet' };
};

doctor.post(
  '/payments/verify',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const orderId = String((req.body || {}).order_id || '').trim();
    if (!orderId) throw ApiError.badRequest('order_id is required');
    const result = await settleOrder(orderId, req.user.id);
    sendSuccess(
      res,
      {
        status: result.status,
        call_unlocked: result.call_unlocked,
        doctor_id: result.payment.doctor_id,
        order_id: orderId,
      },
      result.status === 'paid' ? 'Payment verified — calling enabled' : result.message || 'Payment status checked'
    );
  })
);

/* ---------- POST /consult/payments/webhook — Cashfree notify_url (backup) ---------- */
doctor.post(
  '/payments/webhook',
  asyncHandler(async (req, res) => {
    const signature = req.get('x-webhook-signature') || req.get('X-Webhook-Signature') || '';
    const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body || {});
    if (env.cashfree.webhookPublicKey && !verifyWebhookSignature(raw, signature)) {
      throw ApiError.unauthorized('Invalid webhook signature');
    }
    const body = req.body || {};
    const type = body.data?.type || body.type || '';
    const orderId = body.data?.payment?.order_id || body.data?.order?.order_id || '';
    if (orderId && /SUCCESS/i.test(String(type))) {
      const paymentId = body.data?.payment?.payment_id || null;
      const method = body.data?.payment?.payment_method || null;
      await pool.query(
        `UPDATE doctor_payments
            SET status = 'paid', payment_id = COALESCE(payment_id, ?), method = COALESCE(method, ?), paid_at = NOW()
          WHERE order_id = ? AND status <> 'paid'`,
        [paymentId, method, orderId]
      );
    }
    sendSuccess(res, { received: true }, 'Webhook processed');
  })
);

module.exports = doctor;
