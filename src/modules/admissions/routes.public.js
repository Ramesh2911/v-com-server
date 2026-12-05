const express = require('express');
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess } = require('../../utils/response');
const { toPublicUrl } = require('../../middlewares/upload');
const { optionalAuth } = require('../../middlewares/auth');

const router = express.Router();

const APPROVED = "v.request_status = 'APPROVED'";

const parseJson = (v, fallback) => {
  if (v === null || v === undefined || v === '') return fallback;
  if (Array.isArray(v) || typeof v === 'object') return v;
  try {
    const p = JSON.parse(v);
    return p === null || p === undefined ? fallback : p;
  } catch (e) {
    return fallback;
  }
};

/* mysql2 dateStrings → doc ISO-8601 with Z */
const toIso = (v) => {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  const s = String(v).replace(' ', 'T');
  const d = new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}Z`);
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
};

const cleanStr = (v) => String(v === undefined || v === null ? '' : v).trim();

const parseColPk = (raw) => {
  const s = String(raw || '').trim().replace(/^col-/, '');
  if (!/^\d+$/.test(s)) return null;
  const id = Number(s);
  return id >= 1 ? id : null;
};

/* doc item — 19 keys (customer id prefix col-) */
const instituteItem = (r) => ({
  id: `col-${r.id}`,
  name: r.institute_name,
  short_name: r.short_name || null,
  location: r.location,
  address: r.address || null,
  category: r.category || null,
  stream_category: r.stream_category || null,
  type: r.institute_type || null,
  nirf_rank: r.nirf_rank || null,
  nirf_category: r.nirf_category || null,
  nirf_overall: r.nirf_overall || null,
  official_website: r.website_url || null,
  academic_year: r.academic_year || null,
  admission_status: r.admission_status || null,
  apply_start_date: r.apply_start_date || null,
  apply_end_date: r.apply_end_date || null,
  counselling_period: r.counselling_period || null,
  image_url: toPublicUrl(r.image_url),
  key_highlights: parseJson(r.key_highlights, []),
  courses: parseJson(r.courses, []),
});

/* ================= 1b. GET /admissions/institute-types (vendor dropdown) ================= */
router.get(
  '/institute-types',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      'SELECT id, name, sort_order, is_active FROM admission_institute_types WHERE is_active = 1 ORDER BY sort_order, id'
    );
    sendSuccess(
      res,
      rows.map((r) => ({ id: r.id, name: r.name, sort_order: Number(r.sort_order), is_active: true })),
      'Institute types retrieved successfully'
    );
  })
);

/* ================= 1. GET /admissions/locations ================= */
router.get(
  '/locations',
  asyncHandler(async (req, res) => {
    const where = [APPROVED, "v.location IS NOT NULL", "v.location != ''"];
    const params = [];
    const q = cleanStr(req.query.query);
    if (q) {
      where.push('v.location LIKE ?');
      params.push(`%${q}%`);
    }
    const [rows] = await pool.query(
      `SELECT DISTINCT v.location AS location
         FROM vendor_admissions v
        WHERE ${where.join(' AND ')}
        ORDER BY v.location`,
      params
    );
    sendSuccess(res, rows.map((r) => r.location), 'Admission locations retrieved successfully');
  })
);

/* ================= 2. GET /admissions/institutes ================= */
router.get(
  '/institutes',
  asyncHandler(async (req, res) => {
    const where = [APPROVED];
    const params = [];

    const stream = cleanStr(req.query.stream || req.query.category_id);
    if (stream && stream.toLowerCase() !== 'all') {
      const [[cat]] = await pool.query(
        'SELECT name, slug FROM admission_categories WHERE LOWER(name) = ? OR LOWER(slug) = ?',
        [stream.toLowerCase(), stream.toLowerCase()]
      );
      if (cat) {
        where.push('LOWER(v.stream_category) IN (?, ?)');
        params.push(String(cat.name).toLowerCase(), String(cat.slug).toLowerCase());
      } else {
        where.push('LOWER(v.stream_category) = ?');
        params.push(stream.toLowerCase());
      }
    }

    const location = cleanStr(req.query.location);
    if (location) {
      where.push('v.location LIKE ?');
      params.push(`%${location}%`);
    }

    const search = cleanStr(req.query.search);
    if (search) {
      where.push('(v.institute_name LIKE ? OR v.short_name LIKE ? OR v.category LIKE ? OR v.courses LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const admissionStatus = cleanStr(req.query.admission_status);
    if (admissionStatus) {
      where.push('v.admission_status = ?');
      params.push(admissionStatus);
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM vendor_admissions v WHERE ${where.join(' AND ')}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT v.* FROM vendor_admissions v
        WHERE ${where.join(' AND ')}
        ORDER BY v.id DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.status(200).json({
      success: true,
      message: 'Institutes retrieved successfully',
      data: {
        items: rows.map(instituteItem),
        pagination: {
          current_page: page,
          total_pages: Math.max(1, Math.ceil(total / limit)),
          total_items: total,
          per_page: limit,
        },
      },
    });
  })
);

/* ================= 3. GET /admissions/institutes/:id ================= */
router.get(
  '/institutes/:id',
  asyncHandler(async (req, res) => {
    const id = parseColPk(req.params.id);
    if (!id) throw ApiError.notFound('Institute not found');
    const [rows] = await pool.query(
      `SELECT v.* FROM vendor_admissions v WHERE v.id = ? AND ${APPROVED}`,
      [id]
    );
    if (!rows.length) throw ApiError.notFound('Institute not found');
    sendSuccess(res, instituteItem(rows[0]), 'Institute details retrieved successfully');
  })
);

/* ================= 4. POST /admissions/applications ================= */
router.post(
  '/applications',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const b = req.body || {};

    if (b.institutes_id === undefined || b.institutes_id === null || b.institutes_id === '') {
      throw ApiError.badRequest('institutes_id is required');
    }
    const institutesId = Number(b.institutes_id);
    if (!Number.isInteger(institutesId) || institutesId < 1) {
      throw ApiError.badRequest('institutes_id must be a valid id');
    }

    const studentName = cleanStr(b.student_name);
    if (!studentName) throw ApiError.badRequest('student_name is required');
    if (studentName.length > 120) throw ApiError.badRequest('student_name must be 120 characters or fewer');

    const phone = cleanStr(b.phone);
    if (!phone) throw ApiError.badRequest('phone is required');
    if (phone.replace(/\D/g, '').length < 10) throw ApiError.badRequest('phone must be at least 10 digits');

    const email = cleanStr(b.email);
    if (!email) throw ApiError.badRequest('email is required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw ApiError.badRequest('email must be a valid email address');
    if (email.length > 160) throw ApiError.badRequest('email must be 160 characters or fewer');

    if (b.marks_percentage === undefined || b.marks_percentage === null || b.marks_percentage === '') {
      throw ApiError.badRequest('marks_percentage is required');
    }
    const marks = Number(b.marks_percentage);
    if (Number.isNaN(marks) || marks < 0 || marks > 100) {
      throw ApiError.badRequest('marks_percentage must be a number between 0 and 100');
    }

    const qualifyingExam = cleanStr(b.qualifying_exam).slice(0, 120) || null;
    const notes = cleanStr(b.notes).slice(0, 2000) || null;

    let appliedAt = new Date();
    if (b.applied_at !== undefined && b.applied_at !== null && b.applied_at !== '') {
      const d = new Date(b.applied_at);
      if (Number.isNaN(d.getTime())) throw ApiError.badRequest('applied_at must be a valid ISO-8601 date');
      appliedAt = d;
    }
    const appliedAtSql = appliedAt.toISOString().slice(0, 19).replace('T', ' ');

    const [[inst]] = await pool.query(
      `SELECT v.institute_name, v.courses FROM vendor_admissions v
        WHERE v.id = ? AND ${APPROVED}`,
      [institutesId]
    );
    if (!inst) throw ApiError.notFound('Institute not found');

    const [result] = await pool.query(
      `INSERT INTO admission_applications
         (institutes_id, user_id, student_name, phone, email, qualifying_exam, marks_percentage, notes, applied_at, status)
       VALUES (?,?,?,?,?,?,?,?,?, 'SUBMITTED')`,
      [
        institutesId,
        req.user ? req.user.id : null,
        studentName,
        phone,
        email,
        qualifyingExam,
        marks,
        notes,
        appliedAtSql,
      ]
    );
    const applicationCode = `VCOM-ADM-${result.insertId}`;
    await pool.query('UPDATE admission_applications SET application_code = ? WHERE id = ?', [
      applicationCode,
      result.insertId,
    ]);
    const [[row]] = await pool.query('SELECT * FROM admission_applications WHERE id = ?', [result.insertId]);

    const courses = parseJson(inst.courses, []);
    const courseName = courses.length && courses[0] && courses[0].name ? courses[0].name : null;

    sendSuccess(
      res,
      {
        id: row.id,
        application_code: row.application_code,
        student_name: row.student_name,
        college_name: inst.institute_name,
        course_name: courseName,
        status: row.status,
        counsellor_eta: 'Within 24 business hours',
        applied_at: toIso(row.applied_at),
      },
      'Admission application submitted successfully',
      201
    );
  })
);

module.exports = router;
