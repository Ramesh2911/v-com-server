const pool = require('../../config/db');
const { notify } = require('../../utils/notify');
const { byId, STATUS_LABELS } = require('./categories.const');

const getSetting = async (key, fallback = null) => {
  const [[row]] = await pool.query('SELECT setting_value FROM settings WHERE setting_key = ?', [key]);
  return row ? row.setting_value : fallback;
};

const notifyWasteStaff = async (title, body, data = {}) => {
  const [staff] = await pool.query(
    `SELECT DISTINCT u.id FROM users u
      JOIN role_permissions rp ON rp.role_id = u.role_id
      JOIN permissions p ON p.id = rp.permission_id
     WHERE p.code IN ('waste.manage','modules.all') AND u.status = 'active'`
  );
  for (const s of staff) {
    await notify({ userId: s.id, type: 'support', title, body, data });
  }
};

const generateWasteCode = async () => {
  let code;
  for (let t = 0; t < 20; t += 1) {
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM waste_requests');
    const base = String(Number(n) + 1 + t).padStart(5, '0');
    code = `VW-${new Date().getFullYear()}-${base}`;
    const [[dup]] = await pool.query('SELECT id FROM waste_requests WHERE request_code = ?', [code]);
    if (!dup) break;
    code = null;
  }
  return code || `VW-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
};

const latestEstimate = async (requestId) => {
  const [rows] = await pool.query(
    'SELECT * FROM waste_estimates WHERE request_id = ? ORDER BY id DESC LIMIT 1',
    [requestId]
  );
  return rows[0] || null;
};

const latestAdvance = async (requestId) => {
  const [rows] = await pool.query(
    'SELECT * FROM waste_advances WHERE request_id = ? ORDER BY id DESC LIMIT 1',
    [requestId]
  );
  return rows[0] || null;
};

const estimateOut = (e) => (e ? {
  id: e.id,
  material_price: Number(e.material_price),
  pickup_charge: Number(e.pickup_charge),
  transport_charge: Number(e.transport_charge),
  total: Number(e.total),
  note: e.note || null,
  created_at: e.created_at,
} : null);

const advanceOut = (a) => (a ? {
  id: a.id,
  amount: Number(a.amount),
  utr: a.utr,
  proof_url: a.proof_url,
  status: a.status,
  confirmed_at: a.confirmed_at,
  created_at: a.created_at,
} : null);

const serializeWaste = async (row, { withCustomer = false } = {}) => {
  const cat = byId(row.category_id);
  const estimate = estimateOut(await latestEstimate(row.id));
  const advance = advanceOut(await latestAdvance(row.id));
  let customer = null;
  if (withCustomer) {
    const [[u]] = await pool.query('SELECT name, phone, email FROM users WHERE id = ?', [row.user_id]);
    customer = u ? { name: u.name, phone: u.phone, email: u.email } : null;
  }
  let vendor = null;
  if (row.assigned_vendor_id) {
    const [[v]] = await pool.query(
      'SELECT v.id, v.business_name, u.phone FROM vendors v LEFT JOIN users u ON u.id = v.user_id WHERE v.id = ?',
      [row.assigned_vendor_id]
    );
    vendor = v ? { id: v.id, business_name: v.business_name, phone: v.phone } : null;
  }
  return {
    id: row.id,
    request_code: row.request_code,
    category_id: Number(row.category_id),
    category_name: cat ? cat.name : null,
    category_code: cat ? cat.code : null,
    status: row.status,
    status_label: STATUS_LABELS[row.status] || row.status,
    description: row.description,
    quantity_note: row.quantity_note || null,
    pickup_address: row.pickup_address,
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    contact_phone: row.contact_phone,
    photo_url: row.photo_url || null,
    special_instructions: row.special_instructions || null,
    scheduled_date: row.scheduled_date || null,
    estimate_total: row.estimate_total != null ? Number(row.estimate_total) : null,
    estimate,
    advance,
    cancellation_reason: row.cancellation_reason || null,
    customer,
    vendor,
    assigned_at: row.assigned_at,
    completed_at: row.completed_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

const commentOut = (c) => ({
  id: c.id,
  author_type: c.author_type,
  author_name: c.author_name || null,
  body: c.body,
  created_at: c.created_at,
});

module.exports = {
  getSetting,
  notifyWasteStaff,
  generateWasteCode,
  latestEstimate,
  latestAdvance,
  estimateOut,
  advanceOut,
  serializeWaste,
  commentOut,
};
