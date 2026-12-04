const express = require('express');
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess } = require('../../utils/response');
const { writeAudit } = require('../../utils/audit');
const { hasPermission, requireAnyPermission } = require('../../middlewares/rbac');
const { authMiddleware } = require('../../middlewares/auth');
const { MODULES, MODULE_KEYS, trackerItem } = require('./serialize');

const router = express.Router();

router.use(authMiddleware);

const ALL_PERMS = ['modules.all', ...new Set(MODULE_KEYS.map((k) => MODULES[k].permission))];

const VALID_STATUS = ['ALL', 'PENDING_ADMIN', 'APPROVED', 'REJECTED'];

/* GET /admin/post-requests?module=&status= — unified review list */
router.get('/', requireAnyPermission(...ALL_PERMS), asyncHandler(async (req, res) => {
  const moduleF = String(req.query.module || 'ALL').trim().toUpperCase();
  const statusF = String(req.query.status || 'ALL').trim().toUpperCase();
  if (moduleF !== 'ALL' && !MODULE_KEYS.includes(moduleF)) {
    throw ApiError.badRequest('module must be ALL, SOS, EVENT, OFFER, HR_JOB, STAY_BOOKING, ADMISSION, LEGAL or SCRAP');
  }
  if (!VALID_STATUS.includes(statusF)) {
    throw ApiError.badRequest('status must be ALL, PENDING_ADMIN, APPROVED or REJECTED');
  }

  const keys = moduleF === 'ALL' ? MODULE_KEYS : [moduleF];
  const items = [];
  for (const k of keys) {
    const [rows] = await pool.query(`SELECT * FROM \`${MODULES[k].table}\` ORDER BY created_at DESC`);
    for (const r of rows) {
      if (!r.request_status) continue; // non-submission rows (seeds) have no workflow status
      items.push(trackerItem(k, r));
    }
  }

  const counts = { total: items.length, approved: 0, pending: 0, rejected: 0 };
  for (const it of items) {
    if (it.status === 'APPROVED') counts.approved += 1;
    else if (it.status === 'REJECTED') counts.rejected += 1;
    else counts.pending += 1;
  }

  const list = statusF === 'ALL' ? items : items.filter((i) => i.status === statusF);
  list.sort((a, b) => String(b.requested_at || '').localeCompare(String(a.requested_at || '')));

  res.status(200).json({
    success: true,
    message: 'Post requests retrieved',
    counts,
    data: list,
  });
}));

/* PATCH /admin/post-requests/:module/:id — approve / reject */
router.patch('/:module/:id', asyncHandler(async (req, res) => {
  const mod = String(req.params.module || '').trim().toUpperCase();
  if (!MODULE_KEYS.includes(mod)) {
    throw ApiError.badRequest('Unknown module');
  }
  const m = MODULES[mod];
  if (!hasPermission(req.user, m.permission) && !hasPermission(req.user, 'modules.all')) {
    throw ApiError.forbidden(`Missing permission: ${m.permission}`);
  }

  const raw = String(req.params.id || '').trim();
  if (!raw || raw.length > 40) throw ApiError.notFound('Post request not found');
  // int-pk modules accept prefixed tracker ids (of-12) or raw ids (12); string-pk PKs already include the prefix
  const pk = m.pk === 'int' && raw.startsWith(m.prefix) ? raw.slice(m.prefix.length) : raw;
  if (m.pk === 'int' && !/^\d+$/.test(pk)) throw ApiError.notFound('Post request not found');

  const body = req.body || {};
  const status = String(body.status || '').trim().toUpperCase();
  if (status !== 'APPROVED' && status !== 'REJECTED') {
    throw ApiError.badRequest('status must be APPROVED or REJECTED');
  }
  const rejection_reason = body.rejection_reason === undefined || body.rejection_reason === null
    ? null
    : String(body.rejection_reason).trim().slice(0, 500) || null;
  const admin_remark = body.admin_remark === undefined || body.admin_remark === null
    ? null
    : String(body.admin_remark).trim().slice(0, 500) || null;

  const [rows] = await pool.query(`SELECT * FROM \`${m.table}\` WHERE id = ?`, [pk]);
  if (!rows.length) throw ApiError.notFound('Post request not found');
  const row = rows[0];

  const finalReason = status === 'REJECTED' ? rejection_reason : null;
  await pool.query(
    `UPDATE \`${m.table}\`
        SET request_status = ?, rejection_reason = ?, admin_remark = ?, reviewed_at = NOW()
      WHERE id = ?`,
    [status, finalReason, admin_remark, pk]
  );

  // live visibility flip for gated modules
  if (mod === 'SOS') {
    await pool.query('UPDATE vendor_sos_categories SET is_active = ? WHERE id = ?', [status === 'APPROVED' ? 1 : 0, pk]);
  } else if (mod === 'EVENT') {
    await pool.query('UPDATE events SET status = ? WHERE id = ?', [status === 'APPROVED' ? 1 : 0, pk]);
  } else if (mod === 'STAY_BOOKING') {
    await pool.query('UPDATE hotel_properties SET status = ? WHERE id = ?', [status === 'APPROVED' ? 'active' : 'inactive', pk]);
  } else if (mod === 'OFFER') {
    await pool.query('UPDATE vendor_offers SET is_verified = ? WHERE id = ?', [status === 'APPROVED' ? 1 : 0, pk]);
  }

  await writeAudit({
    actor: req.user,
    action: status === 'APPROVED' ? 'post_request.approve' : 'post_request.reject',
    entity: m.table,
    entityId: pk,
    details: { module: mod, status, admin_remark },
    req,
  });

  const [[updated]] = await pool.query(`SELECT * FROM \`${m.table}\` WHERE id = ?`, [pk]);
  sendSuccess(
    res,
    trackerItem(mod, updated),
    status === 'APPROVED' ? 'Post request approved' : 'Post request rejected'
  );
}));

module.exports = router;
