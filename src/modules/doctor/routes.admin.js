const router = require('express').Router();
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess, sendPaginated } = require('../../utils/response');
const { authMiddleware } = require('../../middlewares/auth');
const { requirePermission } = require('../../middlewares/rbac');
const { getPagination } = require('../../utils/pagination');
const { writeAudit } = require('../../utils/audit');
const { toPublicUrl } = require('../../middlewares/upload');
const { serializeDoctor } = require('./helpers');

router.use(authMiddleware, requirePermission('doctors.view'));

const DAYS_RE = /^([0-6])(,[0-6])*$/;
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;
const PHONE_RE = /^\+?\d{10,15}$/;

const parseDoctorBody = (b, existing = null) => {
  const name = (b.name !== undefined ? String(b.name) : existing?.name || '').trim();
  const specialisation = (b.specialisation !== undefined ? String(b.specialisation) : existing?.specialisation || '').trim();
  const qualifications = (b.qualifications !== undefined ? String(b.qualifications) : existing?.qualifications || '').trim();
  const phone = (b.phone !== undefined ? String(b.phone) : existing?.phone || '').trim();
  if (!name) throw ApiError.badRequest('name is required');
  if (!specialisation) throw ApiError.badRequest('specialisation is required');
  if (!qualifications) throw ApiError.badRequest('qualifications is required');
  if (!PHONE_RE.test(phone.replace(/\s/g, ''))) throw ApiError.badRequest('phone must be 10-15 digits');

  let availableDays = existing?.available_days ?? null;
  if (b.available_days !== undefined) {
    if (b.available_days === null || b.available_days === '') availableDays = null;
    else if (!DAYS_RE.test(String(b.available_days))) {
      throw ApiError.badRequest('available_days must be comma-separated weekday numbers 0-6');
    } else availableDays = String(b.available_days);
  }
  let availableFrom = existing?.available_from ?? null;
  let availableTo = existing?.available_to ?? null;
  if (b.available_from !== undefined) {
    if (b.available_from === null || b.available_from === '') availableFrom = null;
    else if (!TIME_RE.test(String(b.available_from))) throw ApiError.badRequest('available_from must be HH:MM');
    else availableFrom = String(b.available_from).slice(0, 5);
  }
  if (b.available_to !== undefined) {
    if (b.available_to === null || b.available_to === '') availableTo = null;
    else if (!TIME_RE.test(String(b.available_to))) throw ApiError.badRequest('available_to must be HH:MM');
    else availableTo = String(b.available_to).slice(0, 5);
  }

  const num = (v, d) => (v === undefined || v === null || v === '' ? d : Number(v));
  return {
    name,
    photo_url: b.photo_url !== undefined ? b.photo_url || null : existing?.photo_url ?? null,
    specialisation,
    qualifications,
    experience_years: num(b.experience_years, existing?.experience_years ?? 0),
    affiliation: b.affiliation !== undefined ? b.affiliation || null : existing?.affiliation ?? null,
    languages: b.languages !== undefined ? b.languages || null : existing?.languages ?? null,
    locations: b.locations !== undefined ? b.locations || null : existing?.locations ?? null,
    bio: b.bio !== undefined ? b.bio || null : existing?.bio ?? null,
    phone: phone.replace(/\s/g, ''),
    rating_avg: num(b.rating_avg, existing?.rating_avg ?? 0),
    rating_count: num(b.rating_count, existing?.rating_count ?? 0),
    available_days: availableDays,
    available_from: availableFrom,
    available_to: availableTo,
    is_online: b.is_online !== undefined ? (b.is_online ? 1 : 0) : existing?.is_online ?? 0,
    is_active: b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing?.is_active ?? 1,
    consent_to_share:
      b.consent_to_share !== undefined ? (b.consent_to_share ? 1 : 0) : existing?.consent_to_share ?? 0,
  };
};

// ---------- Doctors ----------

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    let where = 'WHERE 1=1';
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
    if (req.query.active === '0' || req.query.active === '1') {
      where += ' AND d.is_active = ?';
      params.push(Number(req.query.active));
    }
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM doctors d ${where}`, params);
    const [rows] = await pool.query(
      `SELECT d.* FROM doctors d ${where} ORDER BY d.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, {
      items: rows.map((r) => ({ ...r, photo_url: toPublicUrl(r.photo_url) })),
      total,
      page,
      limit,
      message: 'Doctors fetched',
    });
  })
);

router.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    let where = 'WHERE 1=1';
    const params = [];
    if (req.query.status) {
      where += ' AND p.status = ?';
      params.push(String(req.query.status));
    }
    if (req.query.doctor_id) {
      where += ' AND p.doctor_id = ?';
      params.push(Number(req.query.doctor_id));
    }
    if (req.query.user_id) {
      where += ' AND p.user_id = ?';
      params.push(Number(req.query.user_id));
    }
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM doctor_payments p ${where}`, params);
    const [rows] = await pool.query(
      `SELECT p.*, d.name AS doctor_name, u.name AS user_name, u.phone AS user_phone
         FROM doctor_payments p
         LEFT JOIN doctors d ON d.id = p.doctor_id
         LEFT JOIN users u ON u.id = p.user_id
        ${where}
        ORDER BY p.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    sendPaginated(res, { items: rows, total, page, limit, message: 'Doctor payments fetched' });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const [[row]] = await pool.query('SELECT * FROM doctors WHERE id = ?', [req.params.id]);
    if (!row) throw ApiError.notFound('Doctor not found');
    sendSuccess(res, row, 'Doctor fetched');
  })
);

router.post(
  '/',
  requirePermission('doctors.manage'),
  asyncHandler(async (req, res) => {
    const b = parseDoctorBody(req.body || {});
    const [result] = await pool.query(
      `INSERT INTO doctors
         (name, photo_url, specialisation, qualifications, experience_years, affiliation, languages, locations,
          bio, phone, rating_avg, rating_count, available_days, available_from, available_to,
          is_online, is_active, consent_to_share)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        b.name, b.photo_url, b.specialisation, b.qualifications, b.experience_years, b.affiliation,
        b.languages, b.locations, b.bio, b.phone, b.rating_avg, b.rating_count,
        b.available_days, b.available_from, b.available_to,
        b.is_online, b.is_active, b.consent_to_share,
      ]
    );
    await writeAudit({ actor: req.user, action: 'doctor.create', entity: 'doctors', entityId: result.insertId, details: { name: b.name }, req });
    const [rows] = await pool.query('SELECT * FROM doctors WHERE id = ?', [result.insertId]);
    sendSuccess(res, rows[0], 'Doctor created', 201);
  })
);

router.put(
  '/:id',
  requirePermission('doctors.manage'),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM doctors WHERE id = ?', [req.params.id]);
    if (!existing) throw ApiError.notFound('Doctor not found');
    const b = parseDoctorBody(req.body || {}, existing);
    await pool.query(
      `UPDATE doctors SET name = ?, photo_url = ?, specialisation = ?, qualifications = ?, experience_years = ?,
              affiliation = ?, languages = ?, locations = ?, bio = ?, phone = ?, rating_avg = ?, rating_count = ?,
              available_days = ?, available_from = ?, available_to = ?,
              is_online = ?, is_active = ?, consent_to_share = ?
        WHERE id = ?`,
      [
        b.name, b.photo_url, b.specialisation, b.qualifications, b.experience_years,
        b.affiliation, b.languages, b.locations, b.bio, b.phone, b.rating_avg, b.rating_count,
        b.available_days, b.available_from, b.available_to,
        b.is_online, b.is_active, b.consent_to_share,
        req.params.id,
      ]
    );
    await writeAudit({ actor: req.user, action: 'doctor.update', entity: 'doctors', entityId: Number(req.params.id), details: { name: b.name }, req });
    const [rows] = await pool.query('SELECT * FROM doctors WHERE id = ?', [req.params.id]);
    sendSuccess(res, rows[0], 'Doctor updated');
  })
);

router.patch(
  '/:id/status',
  requirePermission('doctors.manage'),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM doctors WHERE id = ?', [req.params.id]);
    if (!existing) throw ApiError.notFound('Doctor not found');
    const online = (req.body || {}).is_online;
    if (online === undefined) throw ApiError.badRequest('is_online is required');
    await pool.query('UPDATE doctors SET is_online = ? WHERE id = ?', [online ? 1 : 0, req.params.id]);
    await writeAudit({ actor: req.user, action: 'doctor.status', entity: 'doctors', entityId: Number(req.params.id), details: { is_online: !!online }, req });
    const [rows] = await pool.query('SELECT * FROM doctors WHERE id = ?', [req.params.id]);
    sendSuccess(res, rows[0], online ? 'Doctor is online' : 'Doctor is offline');
  })
);

router.patch(
  '/:id/availability',
  requirePermission('doctors.manage'),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM doctors WHERE id = ?', [req.params.id]);
    if (!existing) throw ApiError.notFound('Doctor not found');
    const b = parseDoctorBody(
      {
        available_days: (req.body || {}).available_days,
        available_from: (req.body || {}).available_from,
        available_to: (req.body || {}).available_to,
      },
      existing
    );
    await pool.query(
      'UPDATE doctors SET available_days = ?, available_from = ?, available_to = ? WHERE id = ?',
      [b.available_days, b.available_from, b.available_to, req.params.id]
    );
    await writeAudit({ actor: req.user, action: 'doctor.availability', entity: 'doctors', entityId: Number(req.params.id), details: { available_days: b.available_days }, req });
    const [rows] = await pool.query('SELECT * FROM doctors WHERE id = ?', [req.params.id]);
    sendSuccess(res, rows[0], 'Availability updated');
  })
);

router.delete(
  '/:id',
  requirePermission('doctors.manage'),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM doctors WHERE id = ?', [req.params.id]);
    if (!existing) throw ApiError.notFound('Doctor not found');
    await pool.query('UPDATE doctors SET is_active = 0, is_online = 0 WHERE id = ?', [req.params.id]);
    await writeAudit({ actor: req.user, action: 'doctor.delete', entity: 'doctors', entityId: Number(req.params.id), details: { name: existing.name }, req });
    sendSuccess(res, { id: Number(req.params.id), is_active: false }, 'Doctor deactivated');
  })
);

module.exports = router;
