const { toPublicUrl } = require('../../middlewares/upload');
const { HOTEL_CATEGORIES, MEAL_PLANS } = require('../hotel/categories.const');

/* ---------------- module registry (doc sections 9-15) ---------------- */
const MODULES = {
  SOS: { table: 'vendor_sos_categories', abbr: 'SOS', permission: 'sos.manage', prefix: 'sos-', pk: 'int' },
  EVENT: { table: 'events', abbr: 'EV', permission: 'events.manage', prefix: 'ev-', pk: 'string' },
  OFFER: { table: 'vendor_offers', abbr: 'OFF', permission: 'offers.manage', prefix: 'of-', pk: 'int' },
  HR_JOB: { table: 'vendor_hr_jobs', abbr: 'HR', permission: 'hr.manage', prefix: 'hr-', pk: 'int' },
  STAY_BOOKING: { table: 'hotel_properties', abbr: 'STAY', permission: 'hotel.manage', prefix: 'stay-', pk: 'string' },
  ADMISSION: { table: 'vendor_admissions', abbr: 'ADM', permission: 'hr.manage', prefix: 'adm-', pk: 'int' },
  LEGAL: { table: 'vendor_legal_services', abbr: 'LEG', permission: 'requests.manage', prefix: 'leg-', pk: 'int' },
  SCRAP: { table: 'scrap_categories', abbr: 'SCRAP', permission: 'scrap.manage', prefix: 'scrap-', pk: 'int' },
};

const MODULE_KEYS = Object.keys(MODULES);

/* ---------------- helpers ---------------- */
const parseJson = (v, fallback) => {
  if (v === null || v === undefined || v === '') return fallback;
  if (Array.isArray(v)) return v;
  if (typeof v === 'object') return v;
  try {
    const p = JSON.parse(v);
    return p === null || p === undefined ? fallback : p;
  } catch (e) {
    return fallback;
  }
};

const yn = (v) => (v === null || v === undefined ? null : Boolean(Number(v)));

const fmtDate = (d) => {
  if (!d) return null;
  if (d instanceof Date) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  return String(d).slice(0, 10);
};

const fmtDateTime = (d) => {
  if (!d) return null;
  if (d instanceof Date) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  return String(d);
};

const fmtDisplayDate = (d) => {
  const s = fmtDate(d);
  if (!s) return null;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [y, m, day] = s.split('-');
  return `${day} ${months[Number(m) - 1]} ${y}`;
};

const fmtMoney = (n) => Number(n || 0).toLocaleString('en-IN');

const catTitle = (id) => (HOTEL_CATEGORIES.find((c) => c.id === id) || {}).title || id;

/* ---------------- per-module list serializers (doc shapes) ---------------- */
const serializeSos = (r, { created = false } = {}) => {
  const out = {
    id: r.id,
    title: r.title,
    description: r.description,
    helpline: r.helpline,
    theme_color: r.theme_color,
    image_url: toPublicUrl(r.image_url),
    is_active: Boolean(r.is_active),
    responder_unit: r.responder_unit,
    response_eta: r.response_eta,
    request_status: r.request_status,
  };
  if (!created) {
    out.rejection_reason = r.rejection_reason;
    out.admin_remark = r.admin_remark;
  }
  return out;
};

const serializeEvent = (r) => ({
  id: r.id,
  title: r.title,
  category: r.category,
  organizer: r.organizer,
  start_date: fmtDate(r.event_date),
  end_date: fmtDate(r.end_date),
  start_time: r.start_time,
  end_time: r.end_time,
  location: r.location,
  venue_name: r.venue_name,
  description: r.description,
  key_highlights: parseJson(r.highlights, []),
  amenities: parseJson(r.amenities, []),
  has_website: yn(r.has_website),
  website_url: r.website_url,
  has_registration_fee: yn(r.has_registration_fee),
  registration_price: r.registration_price,
  image_url: toPublicUrl(r.banner_url),
  status: r.request_status || 'PENDING_ADMIN',
  rejection_reason: r.rejection_reason,
  admin_remark: r.admin_remark,
});

/* valid_till may be '2026-12-20' | '20 Dec 2026' | '20/12/2026' → y/m/d or null */
const OFFER_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const parseOfferDate = (raw) => {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return { y: +m[1], mo: +m[2], d: +m[3] };
  m = /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/.exec(s);
  if (m) {
    const mi = OFFER_MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (mi >= 0) return { y: +m[3], mo: mi + 1, d: +m[1] };
  }
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return { y: +m[3], mo: +m[2], d: +m[1] };
  return null;
};

/* APPROVED + past valid_till → EXPIRED (doc lifecycle rule) */
const offerStatus = (r) => {
  if (r.request_status !== 'APPROVED') return r.request_status;
  const p = parseOfferDate(r.valid_till);
  if (!p) return 'APPROVED';
  const now = new Date();
  const today = { y: now.getFullYear(), mo: now.getMonth() + 1, d: now.getDate() };
  const a = p.y * 10000 + p.mo * 100 + p.d;
  const b = today.y * 10000 + today.mo * 100 + today.d;
  return a < b ? 'EXPIRED' : 'APPROVED';
};

// images JSON column → public urls array; fallback: [image_url] for pre-upgrade rows
const parseImages = (r) => {
  const arr = parseJson(r.images, []);
  if (Array.isArray(arr) && arr.length) return arr.map((u) => toPublicUrl(u)).filter(Boolean);
  return r.image_url ? [toPublicUrl(r.image_url)] : [];
};

const serializeOffer = (r) => ({
  id: `${MODULES.OFFER.prefix}${r.id}`,
  store_name: r.store_name,
  category: r.category,
  category_id: r.category_id || null,
  city: r.city || null,
  discount_title: r.discount_title,
  discount_subtitle: r.discount_subtitle,
  coupon_code: r.coupon_code,
  valid_till: r.valid_till,
  location: r.location,
  description: r.description,
  terms: parseJson(r.terms, []),
  gradient_start: r.gradient_start || null,
  gradient_end: r.gradient_end || null,
  vendor_url: r.vendor_url || null,
  address: r.address || null,
  phone: r.phone || null,
  is_verified: yn(r.is_verified),
  items: parseJson(r.items, []),
  image_url: toPublicUrl(r.image_url),
  images: parseImages(r),
  status: r.request_status,
  rejection_reason: r.rejection_reason,
  admin_remark: r.admin_remark,
});

const serializeHr = (r) => ({
  id: `${MODULES.HR_JOB.prefix}${r.id}`,
  job_title: r.job_title,
  department: r.department,
  employment_type: r.employment_type,
  work_mode: r.work_mode,
  vacancies: r.vacancies === null || r.vacancies === undefined ? null : Number(r.vacancies),
  experience: r.experience,
  min_salary: r.min_salary,
  max_salary: r.max_salary,
  location: r.location,
  qualification: r.qualification,
  deadline: r.deadline,
  contact_phone: r.contact_phone,
  skills: parseJson(r.skills, []),
  description: r.description,
  image_url: toPublicUrl(r.image_url),
  status: r.request_status,
  rejection_reason: r.rejection_reason,
  admin_remark: r.admin_remark,
});

const ROOM_PLAN_TITLES = {
  EP: `EP – ${MEAL_PLANS.EP.plan_name}`,
  CP: `CP – ${MEAL_PLANS.CP.plan_name}`,
  MAP: `MAP – ${MEAL_PLANS.MAP.plan_name}`,
  AP: `AP – ${MEAL_PLANS.AP.plan_name}`,
};

const buildPlans = (r) => {
  const plans = [];
  const rates = [
    ['EP', r.ep_rate],
    ['CP', r.cp_rate],
    ['MAP', r.map_rate],
    ['AP', r.ap_rate],
  ];
  for (const [code, rate] of rates) {
    const n = Number(rate);
    if (Number.isFinite(n) && n > 0) plans.push({ title: ROOM_PLAN_TITLES[code], price: fmtMoney(n) });
  }
  return plans;
};

const serializeRoom = (r) => ({
  name: r.room_name,
  view: r.view,
  bed_type: r.bed_type,
  room_size: r.room_size,
  Image: toPublicUrl(r.image_url),
  max_adults: Number(r.max_adults || 0),
  max_children: Number(r.max_children || 0),
  available_rooms: Number(r.available_rooms || 0),
  description: r.description,
  bathroom_features: parseJson(r.bathroom_features, []),
  room_inclusions: parseJson(r.room_inclusions, []),
  plans: buildPlans(r),
});

const serializeStay = (r, rooms = []) => ({
  id: r.id,
  property_name: r.name,
  category: catTitle(r.category_id),
  location: r.location,
  address: r.address,
  contact_phone: r.contact_phone,
  description: r.description,
  amenities: parseJson(r.amenities, []),
  rooms: rooms.map(serializeRoom),
  image_url: toPublicUrl(r.main_image),
  status: r.request_status,
  rejection_reason: r.rejection_reason,
  admin_remark: r.admin_remark,
});

const serializeAdm = (r) => ({
  id: `${MODULES.ADMISSION.prefix}${r.id}`,
  institute_name: r.institute_name,
  short_name: r.short_name,
  category: r.category,
  stream_category: r.stream_category,
  institute_type: r.institute_type,
  nirf_rank: r.nirf_rank,
  nirf_category: r.nirf_category,
  nirf_overall: r.nirf_overall,
  location: r.location,
  address: r.address,
  academic_year: r.academic_year,
  admission_status: r.admission_status,
  apply_start_date: r.apply_start_date,
  apply_end_date: r.apply_end_date,
  counselling_period: r.counselling_period,
  has_website: yn(r.has_website),
  website_url: r.website_url,
  key_highlights: parseJson(r.key_highlights, []),
  courses: parseJson(r.courses, []),
  image_url: toPublicUrl(r.image_url),
  status: r.request_status,
  rejection_reason: r.rejection_reason,
  admin_remark: r.admin_remark,
});

/* doc 12.5 — reduced created payload */
const serializeAdmCreated = (r) => ({
  id: `${MODULES.ADMISSION.prefix}${r.id}`,
  institute_name: r.institute_name,
  short_name: r.short_name,
  status: r.request_status,
  rejection_reason: r.rejection_reason,
  admin_remark: r.admin_remark,
  image_url: toPublicUrl(r.image_url),
});

const serializeLegal = (r) => ({
  id: `${MODULES.LEGAL.prefix}${r.id}`,
  title: r.title,
  description: r.description,
  advocate_name: r.advocate_name,
  experience_years: r.experience_years,
  jurisdiction: r.jurisdiction,
  languages: parseJson(r.languages, []),
  consultation_fee: r.consultation_fee,
  theme_color: r.theme_color,
  image_url: toPublicUrl(r.image_url),
  status: r.request_status,
  rejection_reason: r.rejection_reason,
  admin_remark: r.admin_remark,
});

const serializeScrap = (r) => ({
  id: `${MODULES.SCRAP.prefix}${r.id}`,
  name: r.name,
  description: r.description,
  theme_color: r.theme_color,
  image_url: r.image_url ? toPublicUrl(r.image_url) : '',
  status: r.request_status,
  rejection_reason: r.rejection_reason,
  admin_remark: r.admin_remark,
});

/* ---------------- unified tracker (doc section 15) ---------------- */
const LIST_SERIALIZERS = {
  SOS: (r) => serializeSos(r),
  EVENT: (r) => serializeEvent(r),
  OFFER: (r) => serializeOffer(r),
  HR_JOB: (r) => serializeHr(r),
  STAY_BOOKING: (r) => serializeStay(r),
  ADMISSION: (r) => serializeAdm(r),
  LEGAL: (r) => serializeLegal(r),
  SCRAP: (r) => serializeScrap(r),
};

const trackerTitle = (mod, r) => {
  switch (mod) {
    case 'SOS': return r.title;
    case 'EVENT': return r.title;
    case 'OFFER': return r.discount_title;
    case 'HR_JOB': return r.job_title;
    case 'STAY_BOOKING': return r.name;
    case 'ADMISSION': return r.institute_name;
    case 'LEGAL': return r.title;
    case 'SCRAP': return r.name;
    default: return null;
  }
};

const trackerSubtitle = (mod, r) => {
  switch (mod) {
    case 'SOS':
      return [r.responder_unit || 'Emergency', r.helpline ? `Helpline ${r.helpline}` : null]
        .filter(Boolean).join(' • ');
    case 'EVENT':
      return [r.category || 'Event', `${fmtDisplayDate(r.event_date) || ''}${r.end_date ? ` - ${fmtDisplayDate(r.end_date)}` : ''}`]
        .filter(Boolean).join(' • ');
    case 'OFFER':
      return [r.category || 'Offer', r.coupon_code ? `Code: ${r.coupon_code}` : null].filter(Boolean).join(' • ');
    case 'HR_JOB':
      return [r.employment_type || 'Job', r.location].filter(Boolean).join(' • ');
    case 'STAY_BOOKING':
      return [catTitle(r.category_id), r.location].filter(Boolean).join(' • ');
    case 'ADMISSION':
      return [r.category || 'Admission', r.location].filter(Boolean).join(' • ');
    case 'LEGAL':
      return [r.jurisdiction || 'Legal', r.advocate_name ? `Adv. ${r.advocate_name}` : null].filter(Boolean).join(' • ');
    case 'SCRAP':
      return r.description || 'Scrap Category';
    default:
      return null;
  }
};

const trackerImage = (mod, r) => {
  switch (mod) {
    case 'SOS': return toPublicUrl(r.image_url);
    case 'EVENT': return toPublicUrl(r.banner_url);
    case 'OFFER': case 'HR_JOB': case 'ADMISSION': case 'LEGAL': return toPublicUrl(r.image_url);
    case 'STAY_BOOKING': return toPublicUrl(r.main_image);
    case 'SCRAP': return r.image_url ? toPublicUrl(r.image_url) : '';
    default: return null;
  }
};

const trackerId = (mod, r) => {
  const m = MODULES[mod];
  return m.pk === 'string' ? String(r.id) : `${m.prefix}${r.id}`;
};

const requestSuffix = (mod, id) => {
  const m = MODULES[mod];
  const s = String(id);
  return s.startsWith(m.prefix) ? s.slice(m.prefix.length) : s;
};

const trackerItem = (mod, r, extra = null) => {
  const m = MODULES[mod];
  const out = {
    id: trackerId(mod, r),
    request_code: `#REQ-${m.abbr}-${requestSuffix(mod, r.id)}`,
    module_type: mod,
    title: trackerTitle(mod, r),
    subtitle: trackerSubtitle(mod, r),
    status: r.request_status,
    rejection_reason: r.rejection_reason,
    admin_remark: r.admin_remark,
    image_url: trackerImage(mod, r),
    requested_at: fmtDateTime(r.created_at),
    reviewed_at: fmtDateTime(r.reviewed_at),
  };
  if (mod === 'SOS') out.is_active = Boolean(r.is_active);
  if (extra) Object.assign(out, extra);
  return out;
};

/* resolve module + raw PK from a tracker id like 'of-12' / 'ev-9' / 'stay-101' */
const resolveTrackerId = (raw) => {
  const id = String(raw || '').trim();
  if (!id || id.length > 40) return null;
  const mod = MODULE_KEYS.find((k) => id.startsWith(MODULES[k].prefix));
  if (!mod) return null;
  const m = MODULES[mod];
  const pk = m.pk === 'string' ? id : id.slice(m.prefix.length);
  if (m.pk === 'int' && !/^\d+$/.test(pk)) return null;
  return { mod, pk };
};

module.exports = {
  MODULES,
  MODULE_KEYS,
  parseJson,
  yn,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  catTitle,
  serializeSos,
  serializeEvent,
  serializeOffer,
  parseImages,
  offerStatus,
  parseOfferDate,
  serializeHr,
  serializeRoom,
  serializeStay,
  serializeAdm,
  serializeAdmCreated,
  serializeLegal,
  serializeScrap,
  LIST_SERIALIZERS,
  trackerItem,
  resolveTrackerId,
};
