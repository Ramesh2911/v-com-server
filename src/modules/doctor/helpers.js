const pool = require('../../config/db');
const { toPublicUrl } = require('../../middlewares/upload');

/* Service window times are IST (Asia/Kolkata) wall-clock stored in settings.
   MySQL NOW() may be UTC (live) or IST (local), so the window check is done
   here in app code against IST wall time instead of SQL NOW(). */
const istParts = () => {
  const f = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date()); // 'YYYY-MM-DD HH:MM:SS'
  const [date, time] = f.split(' ');
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0=Sunday
  return { now: f, date, time, hhmm: time.slice(0, 5), weekday };
};

const DEFAULTS = {
  doctor_fee_base: '400',
  doctor_gst_percent: '18',
  doctor_window_start: '20:00',
  doctor_window_end: '23:00',
  doctor_sunday_mode: 'full',
  doctor_sunday_start: '08:00',
  doctor_sunday_end: '23:00',
  doctor_disclaimer:
    'This service is a doctor-contact facilitation service, not an emergency response. For immediate medical emergencies, contact 112 or visit the nearest hospital.',
  doctor_closed_message:
    'Please contact nearby hospitals or doctors for your emergency. This service is available only after 8 PM.',
};

const getConfig = async () => {
  const [rows] = await pool.query(
    `SELECT setting_key, setting_value FROM settings WHERE setting_key LIKE 'doctor_%'`
  );
  const map = {};
  for (const r of rows) map[r.setting_key] = r.setting_value;
  const g = (k) => (map[k] != null && map[k] !== '' ? map[k] : DEFAULTS[k]);
  const base = Number(g('doctor_fee_base')) || 0;
  const gstPct = Number(g('doctor_gst_percent')) || 0;
  const gst = Math.round(base * gstPct) / 100;
  return {
    fee: { base, gst_percent: gstPct, gst, total: Math.round((base + gst) * 100) / 100 },
    window: {
      start: g('doctor_window_start'),
      end: g('doctor_window_end'),
      sunday_mode: g('doctor_sunday_mode') === 'full' ? 'full' : 'evening',
      sunday_start: g('doctor_sunday_start'),
      sunday_end: g('doctor_sunday_end'),
    },
    disclaimer: g('doctor_disclaimer'),
    closed_message: g('doctor_closed_message'),
  };
};

const timeInRange = (hhmm, start, end) => {
  if (!start || !end) return false;
  return hhmm >= start && hhmm < end;
};

/* Global service gate: weekday window, or Sunday policy window. */
const isServiceOpenNow = (cfg, parts = istParts()) => {
  const w = cfg.window;
  if (parts.weekday === 0 && w.sunday_mode === 'full') {
    return timeInRange(parts.hhmm, w.sunday_start, w.sunday_end);
  }
  return timeInRange(parts.hhmm, w.start, w.end);
};

/* Per-doctor effective availability: doctor's own days/window when configured,
   otherwise the global service window. */
const isDoctorAvailableNow = (doctor, cfg, parts = istParts()) => {
  if (doctor.available_days && doctor.available_from && doctor.available_to) {
    const days = String(doctor.available_days)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n));
    if (!days.includes(parts.weekday)) return false;
    return timeInRange(
      parts.hhmm,
      String(doctor.available_from).slice(0, 5),
      String(doctor.available_to).slice(0, 5)
    );
  }
  return isServiceOpenNow(cfg, parts);
};

const maskPhone = (phone) => {
  const p = String(phone || '').replace(/\D/g, '');
  if (p.length < 6) return '****';
  return `${p.slice(0, 3)}XXXX${p.slice(-3)}`;
};

const isUnlocked = async (userId, doctorId) => {
  if (!userId) return false;
  const [[row]] = await pool.query(
    `SELECT 1 AS ok FROM doctor_payments
      WHERE user_id = ? AND doctor_id = ? AND status = 'paid' LIMIT 1`,
    [userId, doctorId]
  );
  return !!row;
};

const serializeDoctor = (row, { unlocked = false, cfg = null, parts = istParts() } = {}) => ({
  id: row.id,
  name: row.name,
  photo_url: toPublicUrl(row.photo_url),
  specialisation: row.specialisation,
  qualifications: row.qualifications,
  experience_years: Number(row.experience_years) || 0,
  affiliation: row.affiliation || null,
  languages: row.languages ? String(row.languages).split(',').map((s) => s.trim()) : [],
  locations: row.locations ? String(row.locations).split(',').map((s) => s.trim()) : [],
  bio: row.bio || null,
  phone: unlocked && row.consent_to_share ? row.phone : maskPhone(row.phone),
  phone_masked: maskPhone(row.phone),
  rating_avg: Number(row.rating_avg) || 0,
  rating_count: Number(row.rating_count) || 0,
  is_online: !!row.is_online,
  is_active: !!row.is_active,
  call_unlocked: unlocked,
  is_available_now: cfg ? isDoctorAvailableNow(row, cfg, parts) : null,
  available_days: row.available_days || null,
  available_from: row.available_from ? String(row.available_from).slice(0, 5) : null,
  available_to: row.available_to ? String(row.available_to).slice(0, 5) : null,
});

module.exports = {
  istParts,
  getConfig,
  isServiceOpenNow,
  isDoctorAvailableNow,
  timeInRange,
  maskPhone,
  isUnlocked,
  serializeDoctor,
  DEFAULTS,
};
