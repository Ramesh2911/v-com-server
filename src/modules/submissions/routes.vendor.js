const express = require('express');
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { VENDOR_RESTRICTION_MSG } = require('../../utils/vendorMessages');
const { sendSuccess } = require('../../utils/response');
const { writeAudit } = require('../../utils/audit');
const { authMiddleware } = require('../../middlewares/auth');
const { vendorPhotoUpload, vendorPhotosUpload, uploadVendorPhoto } = require('../../middlewares/upload');
const { HOTEL_CATEGORIES, CATEGORY_IDS } = require('../hotel/categories.const');
const {
  MODULES,
  MODULE_KEYS,
  serializeSos,
  serializeEvent,
  serializeOffer,
  offerStatus,
  serializeHr,
  serializeStay,
  serializeAdm,
  serializeAdmCreated,
  serializeLegal,
  serializeScrap,
  trackerItem,
  resolveTrackerId,
} = require('./serialize');

const router = express.Router();

router.use(authMiddleware);

const requireVendor = (req, res, next) => {
  if (!req.user || !req.user.vendor) return next(ApiError.forbidden('No provider account found for this user'));
  if (req.user.vendor.status === 'blacklisted') return next(ApiError.forbidden(VENDOR_RESTRICTION_MSG));
  next();
};

/* ---------------- field helpers (doc-driven validation) ---------------- */
const asStr = (v) => String(v).trim();

const cleanStr = (v, field, { required = false, max = 255 } = {}) => {
  if (v === undefined || v === null || asStr(v) === '') {
    if (required) throw ApiError.badRequest(`${field} is required`);
    return null;
  }
  const s = asStr(v);
  if (s.length > max) throw ApiError.badRequest(`${field} must be ${max} characters or fewer`);
  return s;
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const validIsoDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/* accepts YYYY-MM-DD | 20 Dec 2026 | 20/12/2026 â†’ stores YYYY-MM-DD */
const cleanDate = (v, field, { required = false } = {}) => {
  if (v === undefined || v === null || asStr(v) === '') {
    if (required) throw ApiError.badRequest(`${field} is required`);
    return null;
  }
  const s = asStr(v);
  if (validIsoDate(s)) return s;
  let m = /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/.exec(s);
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (mi >= 0) {
      const iso = `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
      if (validIsoDate(iso)) return iso;
    }
  }
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) {
    const iso = `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    if (validIsoDate(iso)) return iso;
  }
  throw ApiError.badRequest(`${field} must be a valid date (YYYY-MM-DD or 20 Dec 2026)`);
};

const cleanTime = (v, field, { required = false } = {}) => {
  if (v === undefined || v === null || asStr(v) === '') {
    if (required) throw ApiError.badRequest(`${field} is required`);
    return null;
  }
  const s = asStr(v).replace(/\s+/g, ' ');
  if (!/^([01]?\d|2[0-3]):[0-5]\d(\s?[APap][Mm])?$/.test(s)) {
    throw ApiError.badRequest(`${field} must be a time like 09:30 or 09:30 AM`);
  }
  const out = s.toUpperCase().replace(/\s*([AP])M$/, ' $1M');
  if (out.length > 8) throw ApiError.badRequest(`${field} must be a time like 09:30 or 09:30 AM`);
  return out;
};

const cleanBool = (v, field, { required = false } = {}) => {
  if (v === undefined || v === null || v === '') {
    if (required) throw ApiError.badRequest(`${field} is required`);
    return null;
  }
  if (v === true || v === 1 || v === '1' || v === 'true') return 1;
  if (v === false || v === 0 || v === '0' || v === 'false') return 0;
  throw ApiError.badRequest(`${field} must be true or false`);
};

const cleanInt = (v, field, { required = false, min = 0, max = 999999 } = {}) => {
  if (v === undefined || v === null || v === '') {
    if (required) throw ApiError.badRequest(`${field} is required`);
    return null;
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw ApiError.badRequest(`${field} must be an integer between ${min} and ${max}`);
  }
  return n;
};

const cleanColor = (v, field, { required = false } = {}) => {
  if (v === undefined || v === null || asStr(v) === '') {
    if (required) throw ApiError.badRequest(`${field} is required`);
    return null;
  }
  const s = asStr(v);
  if (!/^#[0-9A-Fa-f]{6}$/.test(s)) throw ApiError.badRequest(`${field} must be a hex color like #RRGGBB`);
  return s.toUpperCase();
};

const cleanPhone = (v, field, { required = false } = {}) => {
  if (v === undefined || v === null || asStr(v) === '') {
    if (required) throw ApiError.badRequest(`${field} is required`);
    return null;
  }
  const s = asStr(v);
  if (s.length > 30) throw ApiError.badRequest(`${field} must be 30 characters or fewer`);
  return s;
};

/* array helper â€” JSON string/array; CSV fallback for plain string fields */
const cleanArray = (v, field, { required = false, max = 50, objects = false } = {}) => {
  if (v === undefined || v === null || v === '') {
    if (required) throw ApiError.badRequest(`${field} is required`);
    return [];
  }
  let arr = v;
  if (typeof arr === 'string') {
    try {
      arr = JSON.parse(arr);
    } catch (e) {
      if (objects) throw ApiError.badRequest(`${field} must be a JSON array`);
      arr = arr.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  if (!Array.isArray(arr)) throw ApiError.badRequest(`${field} must be an array`);
  if (required && !arr.length) throw ApiError.badRequest(`${field} is required`);
  if (arr.length > max) throw ApiError.badRequest(`${field} must have ${max} items or fewer`);
  if (objects) {
    return arr.map((x) => {
      if (!x || typeof x !== 'object' || Array.isArray(x)) {
        throw ApiError.badRequest(`${field} entries must be objects`);
      }
      return x;
    });
  }
  return arr.map((x) => String(x).trim()).filter(Boolean);
};

const firstPhoto = async (req, folder) => {
  const f = (req.files || [])[0];
  return f ? uploadVendorPhoto(f, folder) : null;
};

// multi-image: upload ALL files (order preserved) â€” returns array of urls
const uploadVendorPhotos = async (req, folder) => {
  const urls = [];
  for (const f of req.files || []) urls.push(await uploadVendorPhoto(f, folder));
  return urls;
};

const ownRow = async (table, id, vendorId, notFoundMsg) => {
  const [rows] = await pool.query(`SELECT * FROM \`${table}\` WHERE id = ? AND vendor_id = ?`, [id, vendorId]);
  if (!rows.length) throw ApiError.notFound(notFoundMsg);
  return rows[0];
};

const audit = (req, action, table, entityId) =>
  writeAudit({ actor: req.user, action, entity: table, entityId, req });

/* ================= 9. SOS categories ================= */

router.get('/sos-categories', requireVendor, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT v.*, COALESCE(o.is_active, v.is_active) AS is_active
       FROM vendor_sos_categories v
       LEFT JOIN vendor_sos_overrides o ON o.category_id = v.id AND o.vendor_id = ?
      WHERE v.vendor_id IS NULL OR v.vendor_id = ?
      ORDER BY v.vendor_id IS NULL DESC, v.id ASC`,
    [req.user.vendor.id, req.user.vendor.id]
  );
  sendSuccess(res, rows.map((r) => serializeSos(r)), 'SOS categories fetched');
}));

router.post('/sos-categories', requireVendor, vendorPhotoUpload.any(), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const title = cleanStr(b.title, 'title', { required: true, max: 200 });
  const description = cleanStr(b.description, 'description', { required: true, max: 2000 });
  const helpline = cleanStr(b.helpline, 'helpline', { required: true, max: 30 });
  const theme_color = cleanColor(b.theme_color, 'theme_color', { required: true });
  const responder_unit = cleanStr(b.responder_unit, 'responder_unit', { max: 160 });
  const response_eta = cleanStr(b.response_eta, 'response_eta', { max: 60 });
  const image_url = await firstPhoto(req, 'sos');

  const [result] = await pool.query(
    `INSERT INTO vendor_sos_categories
       (vendor_id, title, description, helpline, theme_color, image_url, is_active, responder_unit, response_eta, request_status)
     VALUES (?,?,?,?,?,?,0,?,?,'PENDING_ADMIN')`,
    [req.user.vendor.id, title, description, helpline, theme_color, image_url, responder_unit, response_eta]
  );
  const [[row]] = await pool.query('SELECT * FROM vendor_sos_categories WHERE id = ?', [result.insertId]);
  await audit(req, 'vendor_post.create', 'vendor_sos_categories', row.id);
  sendSuccess(res, serializeSos(row, { created: true }), 'Emergency SOS request submitted to Admin', 201);
}));

router.patch('/sos-categories/:id/status', requireVendor, asyncHandler(async (req, res) => {
  const isActive = cleanBool((req.body || {}).is_active, 'is_active', { required: true });
  const [[row]] = await pool.query('SELECT * FROM vendor_sos_categories WHERE id = ?', [req.params.id]);
  if (!row) throw ApiError.notFound('SOS category not found');
  if (row.vendor_id === null || row.vendor_id === undefined) {
    // master/system row â†’ per-vendor override (base row untouched; other vendors unaffected)
    if (Boolean(isActive) === Boolean(row.is_active)) {
      await pool.query('DELETE FROM vendor_sos_overrides WHERE vendor_id = ? AND category_id = ?', [req.user.vendor.id, row.id]);
    } else {
      await pool.query(
        'INSERT INTO vendor_sos_overrides (vendor_id, category_id, is_active) VALUES (?,?,?) ON DUPLICATE KEY UPDATE is_active = ?',
        [req.user.vendor.id, row.id, isActive ? 1 : 0, isActive ? 1 : 0]
      );
    }
  } else if (Number(row.vendor_id) === Number(req.user.vendor.id)) {
    await pool.query('UPDATE vendor_sos_categories SET is_active = ? WHERE id = ?', [isActive, row.id]);
  } else {
    throw ApiError.notFound('SOS category not found');
  }
  await audit(req, 'vendor_post.toggle', 'vendor_sos_categories', row.id);
  sendSuccess(res, { id: row.id, is_active: Boolean(isActive) }, 'SOS status updated');
}));

/* ================= 10. Events & Offers ================= */

router.get('/events', requireVendor, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM events WHERE vendor_id = ? ORDER BY created_at DESC, id DESC',
    [req.user.vendor.id]
  );
  sendSuccess(res, rows.map(serializeEvent), 'Events fetched');
}));

router.post('/events', requireVendor, vendorPhotoUpload.any(), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const title = cleanStr(b.title, 'title', { required: true, max: 200 });
  const category = cleanStr(b.category, 'category', { required: true, max: 60 });
  const organizer = cleanStr(b.organizer, 'organizer', { required: true, max: 160 });
  const start_date = cleanDate(b.start_date, 'start_date', { required: true });
  const end_date = cleanDate(b.end_date, 'end_date', { required: true });
  const start_time = cleanTime(b.start_time, 'start_time', { required: true });
  const end_time = cleanTime(b.end_time, 'end_time', { required: true });
  const location = cleanStr(b.location, 'location', { required: true, max: 100 });
  const venue_name = cleanStr(b.venue_name, 'venue_name', { required: true, max: 160 });
  const description = cleanStr(b.description, 'description', { required: true, max: 5000 });
  const key_highlights = cleanArray(b.key_highlights, 'key_highlights', { max: 50 });
  const amenities = cleanArray(b.amenities, 'amenities', { max: 50 });
  const has_website = cleanBool(b.has_website, 'has_website', { required: true });
  const website_url = has_website ? cleanStr(b.website_url, 'website_url', { required: true, max: 300 }) : cleanStr(b.website_url, 'website_url', { max: 300 });
  const has_registration_fee = cleanBool(b.has_registration_fee, 'has_registration_fee', { required: true });
  const registration_price = has_registration_fee
    ? cleanStr(b.registration_price, 'registration_price', { required: true, max: 40 })
    : cleanStr(b.registration_price, 'registration_price', { max: 40 });
  const banner_url = await firstPhoto(req, 'events');

  const id = `ev-${Date.now().toString(36)}`;
  await pool.query(
    `INSERT INTO events
       (id, title, organizer, category, event_date, end_date, start_time, end_time, location, venue_name,
        banner_url, description, highlights, amenities, has_website, website_url,
        has_registration_fee, registration_price, is_featured, status, sort_order, vendor_id, request_status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0,0,?,'PENDING_ADMIN')`,
    [id, title, organizer, category, start_date, end_date, start_time, end_time, location, venue_name,
     banner_url, description, JSON.stringify(key_highlights), JSON.stringify(amenities),
     has_website, website_url, has_registration_fee, registration_price, req.user.vendor.id]
  );
  const [[row]] = await pool.query('SELECT * FROM events WHERE id = ?', [id]);
  await audit(req, 'vendor_post.create', 'events', id);
  sendSuccess(res, serializeEvent(row), 'Event request submitted to Admin', 201);
}));

router.delete('/events/:id', requireVendor, asyncHandler(async (req, res) => {
  const row = await ownRow('events', req.params.id, req.user.vendor.id, 'Event not found');
  await pool.query('DELETE FROM events WHERE id = ?', [row.id]);
  await audit(req, 'vendor_post.delete', 'events', row.id);
  sendSuccess(res, null, 'Event deleted successfully');
}));

router.get('/offers', requireVendor, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM vendor_offers WHERE vendor_id = ? ORDER BY created_at DESC, id DESC',
    [req.user.vendor.id]
  );
  sendSuccess(res, rows.map((r) => ({ ...serializeOffer(r), status: offerStatus(r) })), 'Offers fetched');
}));

router.post('/offers', requireVendor, vendorPhotosUpload.any(), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const store_name = cleanStr(b.store_name, 'store_name', { required: true, max: 200 });
  const category = cleanStr(b.category, 'category', { required: true, max: 100 });
  const discount_title = cleanStr(b.discount_title, 'discount_title', { required: true, max: 200 });
  const discount_subtitle = cleanStr(b.discount_subtitle, 'discount_subtitle', { required: true, max: 300 });
  const coupon_code = cleanStr(b.coupon_code, 'coupon_code', { required: true, max: 60 });
  const valid_till = cleanStr(b.valid_till, 'valid_till', { required: true, max: 40 });
  const location = cleanStr(b.location, 'location', { required: true, max: 200 });
  const description = cleanStr(b.description, 'description', { required: true, max: 5000 });
  const items = cleanArray(b.items, 'items', { required: true, max: 50, objects: true });
  const images = await uploadVendorPhotos(req, 'offers'); // up to 5, order preserved
  const image_url = images[0] || null; // cover = first image

  /* doc extras (optional â€” customer offers module) */
  const category_id = cleanStr(b.category_id, 'category_id', { max: 20 });
  if (category_id) {
    const [[cat]] = await pool.query('SELECT id FROM offer_categories WHERE id = ?', [category_id]);
    if (!cat) throw ApiError.badRequest('category_id does not exist');
  }
  const city = cleanStr(b.city, 'city', { max: 100 });
  const terms = cleanArray(b.terms, 'terms', { max: 10 });
  const gradient_start = cleanColor(b.gradient_start, 'gradient_start');
  const gradient_end = cleanColor(b.gradient_end, 'gradient_end');
  const vendor_url = cleanStr(b.vendor_url, 'vendor_url', { max: 300 });
  const address = cleanStr(b.address, 'address', { max: 300 });
  const phone = cleanPhone(b.phone, 'phone');

  const [result] = await pool.query(
    `INSERT INTO vendor_offers
       (vendor_id, store_name, category, discount_title, discount_subtitle, coupon_code,
        valid_till, location, description, items, image_url, images, request_status,
        category_id, city, terms, gradient_start, gradient_end, vendor_url, address, phone)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'PENDING_ADMIN',?,?,?,?,?,?,?,?)`,
    [req.user.vendor.id, store_name, category, discount_title, discount_subtitle, coupon_code,
     valid_till, location, description, JSON.stringify(items), image_url,
     images.length ? JSON.stringify(images) : null,
     category_id, city, terms.length ? JSON.stringify(terms) : null,
     gradient_start, gradient_end, vendor_url, address, phone]
  );
  const [[row]] = await pool.query('SELECT * FROM vendor_offers WHERE id = ?', [result.insertId]);
  await audit(req, 'vendor_post.create', 'vendor_offers', row.id);
  sendSuccess(res, serializeOffer(row), 'Offer request submitted to Admin', 201);
}));

router.delete('/offers/:id', requireVendor, asyncHandler(async (req, res) => {
  const id = String(req.params.id || '').replace(/^of-/, '');
  const row = await ownRow('vendor_offers', id, req.user.vendor.id, 'Offer not found');
  await pool.query('DELETE FROM vendor_offers WHERE id = ?', [row.id]);
  await audit(req, 'vendor_post.delete', 'vendor_offers', row.id);
  sendSuccess(res, null, 'Offer deleted successfully');
}));

/* ================= 11. HR job openings ================= */

router.get('/hr-jobs', requireVendor, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM vendor_hr_jobs WHERE vendor_id = ? ORDER BY created_at DESC, id DESC',
    [req.user.vendor.id]
  );
  sendSuccess(res, rows.map(serializeHr), 'Job openings fetched');
}));

router.post('/hr-jobs', requireVendor, vendorPhotoUpload.any(), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const job_title = cleanStr(b.job_title, 'job_title', { required: true, max: 200 });
  const department = cleanStr(b.department, 'department', { required: true, max: 160 });
  const employment_type = cleanStr(b.employment_type, 'employment_type', { required: true, max: 60 });
  const work_mode = cleanStr(b.work_mode, 'work_mode', { required: true, max: 60 });
  const vacancies = cleanInt(b.vacancies, 'vacancies', { required: true, min: 1, max: 999 });
  const experience = cleanStr(b.experience, 'experience', { required: true, max: 80 });
  const min_salary = cleanStr(b.min_salary, 'min_salary', { max: 40 });
  const max_salary = cleanStr(b.max_salary, 'max_salary', { max: 40 });
  const location = cleanStr(b.location, 'location', { required: true, max: 200 });
  const qualification = cleanStr(b.qualification, 'qualification', { required: true, max: 200 });
  const deadline = cleanStr(b.deadline, 'deadline', { required: true, max: 40 });
  const contact_phone = cleanPhone(b.contact_phone, 'contact_phone', { required: true });
  const skills = cleanArray(b.skills, 'skills', { max: 50 });
  const description = cleanStr(b.description, 'description', { required: true, max: 5000 });
  const image_url = await firstPhoto(req, 'hr-jobs');

  const [result] = await pool.query(
    `INSERT INTO vendor_hr_jobs
       (vendor_id, job_title, department, employment_type, work_mode, vacancies, experience,
        min_salary, max_salary, location, qualification, deadline, contact_phone, skills,
        description, image_url, request_status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'PENDING_ADMIN')`,
    [req.user.vendor.id, job_title, department, employment_type, work_mode, vacancies, experience,
     min_salary, max_salary, location, qualification, deadline, contact_phone, JSON.stringify(skills),
     description, image_url]
  );
  const [[row]] = await pool.query('SELECT * FROM vendor_hr_jobs WHERE id = ?', [result.insertId]);
  await audit(req, 'vendor_post.create', 'vendor_hr_jobs', row.id);
  sendSuccess(res, serializeHr(row), 'Job request submitted to Admin', 201);
}));

router.delete('/hr-jobs/:id', requireVendor, asyncHandler(async (req, res) => {
  const id = String(req.params.id || '').replace(/^hr-/, '');
  const row = await ownRow('vendor_hr_jobs', id, req.user.vendor.id, 'Job opening not found');
  await pool.query('DELETE FROM vendor_hr_jobs WHERE id = ?', [row.id]);
  await audit(req, 'vendor_post.delete', 'vendor_hr_jobs', row.id);
  sendSuccess(res, null, 'Job removed successfully');
}));

/* ================= 12. Stay properties & admissions ================= */

const toCategoryId = (v) => {
  const s = asStr(v || '');
  if (!s) throw ApiError.badRequest('category is required');
  const hit = HOTEL_CATEGORIES.find((c) => c.title.toLowerCase() === s.toLowerCase());
  if (hit) return hit.id;
  if (CATEGORY_IDS.includes(s)) return s;
  throw ApiError.badRequest('Invalid category');
};

const nextStayId = async () => {
  const [rows] = await pool.query("SELECT id FROM hotel_properties WHERE id LIKE 'stay-%'");
  let max = 100;
  for (const r of rows) {
    const m = /(\d+)$/.exec(r.id);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `stay-${max + 1}`;
};

const parseRoomPlans = (plans) => {
  const rates = { EP: 0, CP: 0, MAP: 0, AP: 0 };
  for (const p of plans || []) {
    const t = asStr((p || {}).title || '').toUpperCase();
    let code = null;
    if (t.startsWith('EP')) code = 'EP';
    else if (t.startsWith('CP')) code = 'CP';
    else if (t.startsWith('MAP')) code = 'MAP';
    else if (t.startsWith('AP')) code = 'AP';
    if (!code) continue;
    const price = Number(String((p || {}).price || '').replace(/[^\d.]/g, ''));
    if (Number.isFinite(price) && price >= 0) rates[code] = price;
  }
  return rates;
};

router.get('/bookings/properties', requireVendor, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM hotel_properties WHERE vendor_id = ? ORDER BY created_at DESC, id DESC',
    [req.user.vendor.id]
  );
  const out = [];
  for (const r of rows) {
    const [rooms] = await pool.query('SELECT * FROM hotel_rooms WHERE property_id = ? ORDER BY ep_rate ASC', [r.id]);
    out.push(serializeStay(r, rooms));
  }
  sendSuccess(res, out, 'Stay properties fetched');
}));

router.post('/bookings/properties', requireVendor, vendorPhotoUpload.any(), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const property_name = cleanStr(b.property_name, 'property_name', { required: true, max: 160 });
  const category_id = toCategoryId(b.category);
  const location = cleanStr(b.location, 'location', { required: true, max: 255 });
  const address = cleanStr(b.address, 'address', { required: true, max: 300 });
  const contact_phone = cleanPhone(b.contact_phone, 'contact_phone', { required: true });
  const description = cleanStr(b.description, 'description', { required: true, max: 5000 });
  const amenities = cleanArray(b.amenities, 'amenities', { max: 50 });
  const roomDefs = cleanArray(b.rooms, 'rooms', { required: true, max: 30, objects: true });
  const main_image = await firstPhoto(req, 'stays');

  const city = (() => {
    const parts = String(location).split(',');
    return (parts[parts.length - 1] || '').trim().slice(0, 60) || location.slice(0, 60);
  })();

  const id = await nextStayId();
  await pool.query(
    `INSERT INTO hotel_properties
       (id, name, category_id, location, city, address, contact_phone, description, amenities,
        main_image, gallery_images, key_amenities, check_in_time, check_out_time,
        id_proof_mandatory, pet_friendly, cancellation_policy, has_free_cancellation,
        has_breakfast_included, status, popular_score, vendor_id, request_status)
     VALUES (?,?,?,?,?,?,?,?,?,?,'[]','[]','02:00 PM','11:00 AM',0,0,
        'Free cancellation up to 48 hours before check-in.',1,0,'inactive',0,?,'PENDING_ADMIN')`,
    [id, property_name, category_id, location, city, address, contact_phone, description,
     JSON.stringify(amenities), main_image, req.user.vendor.id]
  );

  for (let i = 0; i < roomDefs.length; i++) {
    const rm = roomDefs[i];
    const name = cleanStr(rm.name, `rooms[${i}].name`, { required: true, max: 120 });
    const view = cleanStr(rm.view, `rooms[${i}].view`, { max: 80 });
    const bed_type = cleanStr(rm.bed_type, `rooms[${i}].bed_type`, { max: 60 });
    const room_size = cleanStr(rm.room_size, `rooms[${i}].room_size`, { max: 40 });
    const image = cleanStr(rm.Image || rm.image_url, `rooms[${i}].Image`, { max: 500 });
    const max_adults = cleanInt(rm.max_adults, `rooms[${i}].max_adults`, { max: 20 }) || 0;
    const max_children = cleanInt(rm.max_children, `rooms[${i}].max_children`, { max: 20 }) || 0;
    const available_rooms = cleanInt(rm.available_rooms, `rooms[${i}].available_rooms`, { max: 999 }) || 0;
    const roomDesc = cleanStr(rm.description, `rooms[${i}].description`, { max: 5000 });
    const bathroom = cleanArray(rm.bathroom_features, `rooms[${i}].bathroom_features`, { max: 30 });
    const inclusions = cleanArray(rm.room_inclusions, `rooms[${i}].room_inclusions`, { max: 30 });
    const rates = parseRoomPlans(rm.plans);
    const roomId = `rm-${Date.now().toString(36)}-${i}`;
    await pool.query(
      `INSERT INTO hotel_rooms
         (id, property_id, room_name, bed_type, room_size, view, max_adults, max_children,
          available_rooms, image_url, amenities, ep_rate, cp_rate, map_rate, ap_rate, status,
          description, bathroom_features, room_inclusions)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?)`,
      [roomId, id, name, bed_type, room_size, view, max_adults, max_children, available_rooms,
       image, JSON.stringify(inclusions),
       rates.EP, rates.CP, rates.MAP, rates.AP,
       roomDesc, JSON.stringify(bathroom), JSON.stringify(inclusions)]
    );
  }

  const [[row]] = await pool.query('SELECT * FROM hotel_properties WHERE id = ?', [id]);
  const [rooms] = await pool.query('SELECT * FROM hotel_rooms WHERE property_id = ?', [id]);
  await audit(req, 'vendor_post.create', 'hotel_properties', id);
  sendSuccess(res, serializeStay(row, rooms), 'Stay property request submitted to Admin', 201);
}));

router.delete('/bookings/properties/:id', requireVendor, asyncHandler(async (req, res) => {
  const row = await ownRow('hotel_properties', req.params.id, req.user.vendor.id, 'Property not found');
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM hotel_reservations WHERE property_id = ?', [row.id]);
  if (n > 0) throw ApiError.badRequest('Property has reservations and cannot be deleted');
  await pool.query('DELETE FROM hotel_rooms WHERE property_id = ?', [row.id]);
  await pool.query('DELETE FROM hotel_properties WHERE id = ?', [row.id]);
  await audit(req, 'vendor_post.delete', 'hotel_properties', row.id);
  sendSuccess(res, null, 'Property deleted successfully');
}));

router.get('/admissions', requireVendor, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM vendor_admissions WHERE vendor_id = ? ORDER BY created_at DESC, id DESC',
    [req.user.vendor.id]
  );
  sendSuccess(res, rows.map(serializeAdm), 'Admission listings fetched');
}));

router.post('/admissions', requireVendor, vendorPhotoUpload.any(), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const institute_name = cleanStr(b.institute_name, 'institute_name', { required: true, max: 255 });
  const short_name = cleanStr(b.short_name, 'short_name', { required: true, max: 120 });
  const category = cleanStr(b.category, 'category', { required: true, max: 120 });
  const stream_category = cleanStr(b.stream_category, 'stream_category', { required: true, max: 160 });
  const institute_type = cleanStr(b.institute_type, 'institute_type', { required: true, max: 120 });
  const [[instType]] = await pool.query(
    'SELECT id FROM admission_institute_types WHERE LOWER(name) = LOWER(?) AND is_active = 1',
    [institute_type]
  );
  if (!instType) throw ApiError.badRequest('institute_type must be an active type from the master list');
  const nirf_rank = cleanStr(b.nirf_rank, 'nirf_rank', { max: 20 });
  const nirf_category = cleanStr(b.nirf_category, 'nirf_category', { max: 80 });
  const nirf_overall = cleanStr(b.nirf_overall, 'nirf_overall', { max: 20 });
  const location = cleanStr(b.location, 'location', { required: true, max: 200 });
  const address = cleanStr(b.address, 'address', { required: true, max: 300 });
  const academic_year = cleanStr(b.academic_year, 'academic_year', { required: true, max: 20 });
  let admission_status = cleanStr(b.admission_status, 'admission_status', { required: true, max: 20 });
  const statusCanonical = { open: 'Open', upcoming: 'Upcoming', closed: 'Closed' };
  if (!statusCanonical[admission_status.toLowerCase()]) {
    throw ApiError.badRequest('admission_status must be Open, Upcoming or Closed');
  }
  admission_status = statusCanonical[admission_status.toLowerCase()];
  const apply_start_date = cleanStr(b.apply_start_date, 'apply_start_date', { required: true, max: 40 });
  const apply_end_date = cleanStr(b.apply_end_date, 'apply_end_date', { required: true, max: 40 });
  const counselling_period = cleanStr(b.counselling_period, 'counselling_period', { max: 80 });
  const has_website = cleanBool(b.has_website, 'has_website', { required: true });
  const website_url = has_website
    ? cleanStr(b.website_url, 'website_url', { required: true, max: 300 })
    : cleanStr(b.website_url, 'website_url', { max: 300 });
  const key_highlights = cleanArray(b.key_highlights, 'key_highlights', { max: 50 });
  const courses = cleanArray(b.courses, 'courses', { required: true, max: 50, objects: true });
  const image_url = await firstPhoto(req, 'admissions');

  const [result] = await pool.query(
    `INSERT INTO vendor_admissions
       (vendor_id, institute_name, short_name, category, stream_category, institute_type,
        nirf_rank, nirf_category, nirf_overall, location, address, academic_year, admission_status,
        apply_start_date, apply_end_date, counselling_period, has_website, website_url,
        key_highlights, courses, image_url, request_status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING_ADMIN')`,
    [req.user.vendor.id, institute_name, short_name, category, stream_category, institute_type,
     nirf_rank, nirf_category, nirf_overall, location, address, academic_year, admission_status,
     apply_start_date, apply_end_date, counselling_period, has_website, website_url,
     JSON.stringify(key_highlights), JSON.stringify(courses), image_url]
  );
  const [[row]] = await pool.query('SELECT * FROM vendor_admissions WHERE id = ?', [result.insertId]);
  await audit(req, 'vendor_post.create', 'vendor_admissions', row.id);
  sendSuccess(res, serializeAdmCreated(row), 'Admission listing request submitted to Admin', 201);
}));

router.delete('/admissions/:id', requireVendor, asyncHandler(async (req, res) => {
  const id = String(req.params.id || '').replace(/^adm-/, '');
  const row = await ownRow('vendor_admissions', id, req.user.vendor.id, 'Admission not found');
  await pool.query('DELETE FROM vendor_admissions WHERE id = ?', [row.id]);
  await audit(req, 'vendor_post.delete', 'vendor_admissions', row.id);
  sendSuccess(res, null, 'Admission deleted successfully');
}));

/* ================= 13. Legal services ================= */

router.get('/legal-services', requireVendor, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM vendor_legal_services WHERE vendor_id = ? ORDER BY created_at DESC, id DESC',
    [req.user.vendor.id]
  );
  sendSuccess(res, rows.map(serializeLegal), 'Legal services fetched');
}));

router.post('/legal-services', requireVendor, vendorPhotoUpload.any(), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const title = cleanStr(b.title, 'title', { required: true, max: 200 });
  const description = cleanStr(b.description, 'description', { required: true, max: 2000 });
  const advocate_name = cleanStr(b.advocate_name, 'advocate_name', { required: true, max: 160 });
  const experience_years = cleanStr(b.experience_years, 'experience_years', { required: true, max: 40 });
  const jurisdiction = cleanStr(b.jurisdiction, 'jurisdiction', { required: true, max: 255 });
  const languages = cleanArray(b.languages, 'languages', { max: 20 });
  const consultation_fee = cleanStr(b.consultation_fee, 'consultation_fee', { required: true, max: 40 });
  const theme_color = cleanColor(b.theme_color, 'theme_color', { required: true });
  const image_url = await firstPhoto(req, 'legal');

  const [result] = await pool.query(
    `INSERT INTO vendor_legal_services
       (vendor_id, title, description, advocate_name, experience_years, jurisdiction, languages,
        consultation_fee, theme_color, image_url, request_status)
     VALUES (?,?,?,?,?,?,?,?,?,?,'PENDING_ADMIN')`,
    [req.user.vendor.id, title, description, advocate_name, experience_years, jurisdiction,
     JSON.stringify(languages), consultation_fee, theme_color, image_url]
  );
  const [[row]] = await pool.query('SELECT * FROM vendor_legal_services WHERE id = ?', [result.insertId]);
  await audit(req, 'vendor_post.create', 'vendor_legal_services', row.id);
  sendSuccess(res, serializeLegal(row), 'Legal service request submitted to Admin', 201);
}));

router.delete('/legal-services/:id', requireVendor, asyncHandler(async (req, res) => {
  const id = String(req.params.id || '').replace(/^leg-/, '');
  const row = await ownRow('vendor_legal_services', id, req.user.vendor.id, 'Legal service not found');
  await pool.query('DELETE FROM vendor_legal_services WHERE id = ?', [row.id]);
  await audit(req, 'vendor_post.delete', 'vendor_legal_services', row.id);
  sendSuccess(res, null, 'Legal service deleted successfully');
}));

/* ================= 14. Scrap categories ================= */

router.get('/scrap-categories', requireVendor, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT * FROM scrap_categories
      WHERE vendor_id IS NULL OR vendor_id = ?
      ORDER BY vendor_id IS NULL DESC, id ASC`,
    [req.user.vendor.id]
  );
  sendSuccess(res, rows.map(serializeScrap), 'Scrap categories fetched');
}));

router.post('/scrap-categories', requireVendor, vendorPhotoUpload.any(), asyncHandler(async (req, res) => {
  const b = req.body || {};
  const name = cleanStr(b.name, 'name', { required: true, max: 160 });
  const description = cleanStr(b.description, 'description', { required: true, max: 500 });
  const theme_color = cleanColor(b.theme_color, 'theme_color', { required: true });
  const image_url = await firstPhoto(req, 'scrap');

  const [result] = await pool.query(
    `INSERT INTO scrap_categories
       (vendor_id, name, description, theme_color, image_url, request_status)
     VALUES (?,?,?,?,?,'PENDING_ADMIN')`,
    [req.user.vendor.id, name, description, theme_color, image_url]
  );
  const [[row]] = await pool.query('SELECT * FROM scrap_categories WHERE id = ?', [result.insertId]);
  await audit(req, 'vendor_post.create', 'scrap_categories', row.id);
  sendSuccess(res, serializeScrap(row), 'Scrap category request submitted to Admin', 201);
}));

router.delete('/scrap-categories/:id', requireVendor, asyncHandler(async (req, res) => {
  const id = String(req.params.id || '').replace(/^scrap-/, '');
  const row = await ownRow('scrap_categories', id, req.user.vendor.id, 'Scrap category not found');
  await pool.query('DELETE FROM scrap_categories WHERE id = ?', [row.id]);
  await audit(req, 'vendor_post.delete', 'scrap_categories', row.id);
  sendSuccess(res, null, 'Scrap category deleted successfully');
}));

/* ================= 15. Unified post-requests tracker ================= */

const VALID_STATUS = ['ALL', 'PENDING_ADMIN', 'APPROVED', 'REJECTED'];

router.get('/post-requests', requireVendor, asyncHandler(async (req, res) => {
  const vendorId = req.user.vendor.id;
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
    const [rows] = await pool.query(`SELECT * FROM \`${MODULES[k].table}\` WHERE vendor_id = ?`, [vendorId]);
    for (const r of rows) items.push(trackerItem(k, r));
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
    message: 'Vendor post requests retrieved',
    counts,
    data: list,
  });
}));

router.get('/post-requests/:id', requireVendor, asyncHandler(async (req, res) => {
  const resolved = resolveTrackerId(req.params.id);
  if (!resolved) throw ApiError.notFound('Post request not found');
  const { mod, pk } = resolved;
  const row = await ownRow(MODULES[mod].table, pk, req.user.vendor.id, 'Post request not found');
  sendSuccess(res, trackerItem(mod, row), 'Post request fetched');
}));

module.exports = router;
