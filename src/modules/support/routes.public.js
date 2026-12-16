/* Support — public (unauthenticated) endpoints:
   GET /support/config            → support phone + inbound hours + open-now flag
   GET /support/track/:ticket_no  → ticket status lookup by ticket number
   (cloned from SOS public track pattern; no auth — ticket_no is the only key) */
const router = require('express').Router();
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { sendSuccess } = require('../../utils/response');

const DEFAULTS = {
  support_phone: '+91 98765 43210',
  support_window_start: '09:00',
  support_window_end: '18:00',
};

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
  }).format(new Date());
  const [date, time] = f.split(' ');
  return { now: f, date, time, hhmm: time.slice(0, 5) };
};

const timeInRange = (hhmm, start, end) => {
  if (!start || !end) return false;
  return hhmm >= start && hhmm < end;
};

/* ---------- GET /support/config ---------- */

router.get(
  '/config',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT setting_key, setting_value FROM settings
        WHERE setting_key IN ('support_phone','support_window_start','support_window_end')`
    );
    const map = {};
    for (const r of rows) map[r.setting_key] = r.setting_value;
    const g = (k) => (map[k] != null && map[k] !== '' ? map[k] : DEFAULTS[k]);
    const parts = istParts();
    const start = g('support_window_start');
    const end = g('support_window_end');
    sendSuccess(res, {
      phone: g('support_phone'),
      email: 'support@veecando.in',
      window_start: start,
      window_end: end,
      timezone: 'Asia/Kolkata',
      current_time: parts.hhmm,
      is_open_now: timeInRange(parts.hhmm, start, end),
      chatbot_available: true,
    });
  })
);

/* ---------- GET /support/track/:ticket_no ---------- */

router.get(
  '/track/:ticket_no',
  asyncHandler(async (req, res) => {
    const ticketNo = String(req.params.ticket_no || '').trim();
    if (!ticketNo) throw ApiError.badRequest('ticket_no is required');
    const [rows] = await pool.query(
      `SELECT ticket_no, subject, category, priority, status, reply, replied_at, created_at, updated_at
         FROM support_tickets WHERE ticket_no = ?`,
      [ticketNo]
    );
    if (!rows.length) throw ApiError.notFound('Support ticket not found');
    const t = rows[0];
    sendSuccess(
      res,
      {
        ticket_no: t.ticket_no,
        subject: t.subject,
        category: t.category || null,
        priority: t.priority,
        status: t.status,
        reply: t.reply || null,
        replied_at: t.replied_at || null,
        created_at: t.created_at,
        updated_at: t.updated_at,
      },
      'Support ticket tracked successfully'
    );
  })
);

module.exports = router;
