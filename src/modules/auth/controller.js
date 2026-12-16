const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const pool = require('../../config/db');
const env = require('../../config');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const { signAccessToken, signRefreshToken, verifyRefreshToken, loadUserPermissions } = require('../../middlewares/auth');
const { writeAudit } = require('../../utils/audit');
const { uploadKycFiles, toPublicUrl } = require('../../middlewares/upload');
const otp = require('./otp.service');
const { VENDOR_RESTRICTION_MSG } = require('../../utils/vendorMessages');

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  user_type: u.user_type,
  role_id: u.role_id,
  role_name: u.role_name || null,
  role_slug: u.role_slug || null,
  avatar: u.avatar || null,
  status: u.status,
});

const buildAuthResponse = async (user) => {
  const permissions = await loadUserPermissions(user.id);
  const [vendorRows] = await pool.query(
    `SELECT id, business_name, status, coverage_areas, photo, rejection_reason FROM vendors WHERE user_id = ?`,
    [user.id]
  );
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const refreshExp = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)`,
    [user.id, refreshToken, refreshExp]
  );
  return {
    user: { ...publicUser(user), permissions },
    vendor: vendorRows[0] || null,
    accessToken,
    refreshToken,
  };
};

exports.register = asyncHandler(async (req, res) => {
  const { name, email, phone, password } = req.body;
  const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (exists.length) throw ApiError.conflict('An account with this email already exists');

  const hash = bcrypt.hashSync(password, 10);
  const [result] = await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, user_type) VALUES (?, ?, ?, ?, 'customer')`,
    [name, email, phone || null, hash]
  );
  const [[user]] = await pool.query(
    `SELECT u.*, r.name AS role_name, r.slug AS role_slug FROM users u
      LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
    [result.insertId]
  );
  await notifyWelcome(user.id);
  const data = await buildAuthResponse(user);
  await writeAudit({ actor: user, action: 'auth.register', entity: 'users', entityId: user.id, req });
  sendSuccess(res, data, 'Registration successful', 201);
});

async function notifyWelcome(userId) {
  try {
    const { notify } = require('../../utils/notify');
    await notify({ userId, event: 'welcome', title: 'Welcome to V_COM', body: 'Your account has been created successfully.' });
  } catch (_) { /* non-fatal */ }
}

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const [rows] = await pool.query(
    `SELECT u.*, r.name AS role_name, r.slug AS role_slug
       FROM users u LEFT JOIN roles r ON r.id = u.role_id
      WHERE u.email = ?`,
    [email]
  );
  const user = rows[0];
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (user.status !== 'active') throw ApiError.forbidden('Your account is inactive. Please contact support.');

  await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  const data = await buildAuthResponse(user);
  await writeAudit({ actor: user, action: 'auth.login', entity: 'users', entityId: user.id, req });
  sendSuccess(res, data, 'Login successful');
});

exports.refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.body.refreshToken || req.body.refresh_token;
  if (!refreshToken) throw ApiError.badRequest('refreshToken is required');

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  // Active token
  let [rows] = await pool.query(
    `SELECT * FROM refresh_tokens WHERE token = ? AND revoked_at IS NULL AND expires_at > NOW()`,
    [refreshToken]
  );
  // Grace window: a token rotated in the last 60s (multi-tab / concurrent refresh race)
  // is still accepted so legitimate clients are never logged out by rotation.
  let grace = false;
  if (!rows.length) {
    [rows] = await pool.query(
      `SELECT * FROM refresh_tokens
        WHERE token = ? AND expires_at > NOW()
          AND revoked_at IS NOT NULL AND revoked_at >= NOW() - INTERVAL 60 SECOND`,
      [refreshToken]
    );
    if (rows.length) grace = true;
  }
  if (!rows.length) throw ApiError.unauthorized('Refresh token revoked or expired');

  const [userRows] = await pool.query(
    `SELECT u.*, r.name AS role_name, r.slug AS role_slug
       FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
    [decoded.id]
  );
  const user = userRows[0];
  if (!user || user.status !== 'active') throw ApiError.unauthorized('Account inactive');

  if (!grace) {
    await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [rows[0].id]);
  }
  const data = await buildAuthResponse(user);
  sendSuccess(res, data, 'Token refreshed');
});

exports.logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (refreshToken) {
    await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token = ?', [refreshToken]);
  }
  if (req.user) {
    await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [req.user.id]);
  }
  sendSuccess(res, null, 'Logged out');
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  const generic = { message: 'If that email exists, a reset link has been generated.' };
  if (!rows.length) return sendSuccess(res, generic);

  const token = jwt.sign({ id: rows[0].id }, env.jwt.secret, { expiresIn: '1h' });
  await pool.query(
    `INSERT INTO password_resets (user_id, token, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR))`,
    [rows[0].id, token]
  );
  // Email delivery will be wired when SMTP is configured; token returned in dev for testing.
  const data = env.nodeEnv === 'development' ? { resetToken: token } : null;
  sendSuccess(res, data, generic.message);
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const [rows] = await pool.query(
    `SELECT * FROM password_resets WHERE token = ? AND used_at IS NULL AND expires_at > NOW()`,
    [token]
  );
  if (!rows.length) throw ApiError.badRequest('Invalid or expired reset token');

  const hash = bcrypt.hashSync(password, 10);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, rows[0].user_id]);
  await pool.query('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [rows[0].id]);
  await pool.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [rows[0].user_id]);
  sendSuccess(res, null, 'Password has been reset');
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!bcrypt.compareSync(currentPassword, rows[0].password_hash)) {
    throw ApiError.badRequest('Current password is incorrect');
  }
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(newPassword, 10), req.user.id]);
  sendSuccess(res, null, 'Password changed');
});

/* ============ App phone + OTP auth ============ */

exports.otpSend = asyncHandler(async (req, res) => {
  const phone = otp.normalizePhone(req.body.phone);
  otp.assertValidPhone(phone);
  const code = await otp.createOtp(phone);
  const data = {
    phone,
    expiresIn: env.sms.otpTtlMinutes * 60,
  };
  if (env.nodeEnv !== 'production') data.devOtp = code;
  sendSuccess(res, data, `OTP sent successfully to +91 ${phone}`);
});

const SELECT_USER_WITH_ROLE = `
  SELECT u.*, r.name AS role_name, r.slug AS role_slug
    FROM users u LEFT JOIN roles r ON r.id = u.role_id
   WHERE %s`;

// technicians have no users rows of their own → lazy shadow-user creation at first login
const ensureTechnicianUser = async (tech) => {
  if (tech.user_id) {
    const [rows] = await pool.query(SELECT_USER_WITH_ROLE.replace('%s', 'u.id = ?'), [tech.user_id]);
    if (rows[0]) return rows[0];
  }
  const [byPhone] = await pool.query(SELECT_USER_WITH_ROLE.replace('%s', 'u.phone = ?'), [tech.phone]);
  const existing = byPhone[0];
  if (existing) {
    if (existing.role_slug !== 'technician') {
      throw ApiError.forbidden('This phone number is already linked to another account');
    }
    await pool.query('UPDATE technicians SET user_id = ? WHERE id = ?', [existing.id, tech.id]);
    return existing;
  }
  const [[roleRow]] = await pool.query(`SELECT id FROM roles WHERE slug = 'technician' AND status = 1`);
  if (!roleRow) throw ApiError.internal('Technician role is not configured');
  let email = tech.email || null;
  if (email) {
    const [eRows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (eRows.length) email = null;
  }
  const hash = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 10);
  const [result] = await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, user_type, role_id, status)
     VALUES (?, ?, ?, ?, 'technician', ?, 'active')`,
    [tech.name, email, tech.phone, hash, roleRow.id]
  );
  await pool.query('UPDATE technicians SET user_id = ? WHERE id = ?', [result.insertId, tech.id]);
  const [rows] = await pool.query(SELECT_USER_WITH_ROLE.replace('%s', 'u.id = ?'), [result.insertId]);
  return rows[0];
};

const buildTechnicianAuthResponse = async (tech, user) => {
  const permissions = await loadUserPermissions(user.id);
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)`,
    [user.id, refreshToken, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)]
  );
  return {
    user: {
      ...publicUser(user),
      permissions,
      avatar: toPublicUrl(tech.photo) || user.avatar || null,
    },
    technician: {
      id: tech.id,
      employee_code: tech.employee_code || `TECH-${String(tech.id).padStart(4, '0')}`,
      name: tech.name,
      vendor_id: tech.vendor_id,
      business_name: tech.business_name,
      status: tech.status,
      is_on_duty: !!tech.is_online,
      rating: null,
    },
    accessToken,
    refreshToken,
    isNewUser: false,
  };
};

exports.otpVerify = asyncHandler(async (req, res) => {
  const phone = otp.normalizePhone(req.body.phone);
  otp.assertValidPhone(phone);

  // ---- Field Technician app: phone → technicians row is the source of truth ----
  if (req.body.client === 'technician') {
    const [tRows] = await pool.query(
      `SELECT t.*, v.business_name
         FROM technicians t JOIN vendors v ON v.id = t.vendor_id
        WHERE t.phone = ?`,
      [phone]
    );
    const tech = tRows[0];
    if (!tech) {
      throw ApiError.notFound(
        'This mobile number is not registered as a field technician. Please contact your Service Provider / Vendor to add you to their team.'
      );
    }
    await otp.verifyOtp(phone, req.body.code || req.body.otp);
    if (tech.status !== 'active') {
      throw ApiError.forbidden('Your technician account is not active. Please contact your Service Provider.', {
        status: tech.status,
      });
    }
    // VM2: blacklisted vendor — field technicians lose access too
    const [[ownVendor]] = await pool.query('SELECT status FROM vendors WHERE id = ?', [tech.vendor_id]);
    if (ownVendor && ownVendor.status === 'blacklisted') throw ApiError.forbidden(VENDOR_RESTRICTION_MSG);
    const user = await ensureTechnicianUser(tech);
    if (user.status !== 'active') throw ApiError.forbidden('Your account is inactive. Please contact support.');
    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    const data = await buildTechnicianAuthResponse(tech, user);
    await writeAudit({
      actor: user,
      action: 'auth.otp_login',
      entity: 'users',
      entityId: user.id,
      details: { client: 'technician', technician_id: tech.id },
      req,
    });
    return sendSuccess(res, data, 'Login successful');
  }

  const [rows] = await pool.query(
    `SELECT u.*, r.name AS role_name, r.slug AS role_slug
       FROM users u LEFT JOIN roles r ON r.id = u.role_id
      WHERE u.phone = ?`,
    [phone]
  );
  const user = rows[0];

  // app↔role mismatch check BEFORE burning the OTP
  if (user) {
    otp.assertClientRole(req.body.client, user.role_slug || (user.user_type === 'customer' ? 'customer' : null));
  }

  await otp.verifyOtp(phone, req.body.code || req.body.otp);

  // existing user → login right here (no separate login call needed)
  if (user) {
    if (user.status !== 'active') throw ApiError.forbidden('Your account is inactive. Please contact support.');
    // VM2: blacklisted vendor is not allowed to log in (suspended vendors may log in)
    if (user.role_slug === 'provider_owner') {
      const [[v]] = await pool.query('SELECT status FROM vendors WHERE user_id = ?', [user.id]);
      if (v && v.status === 'blacklisted') throw ApiError.forbidden(VENDOR_RESTRICTION_MSG);
    }
    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    const data = await buildAuthResponse(user);
    await writeAudit({ actor: user, action: 'auth.otp_login', entity: 'users', entityId: user.id, req });
    return sendSuccess(res, { ...data, isNewUser: false }, 'Login successful');
  }

  // new user → verifyToken for registration (vendor: null = no vendors row yet)
  const verifyToken = otp.signVerifyToken(phone);
  sendSuccess(res, { verifyToken, isNewUser: true, phone, vendor: null }, 'Phone verified — complete your registration');
});

const parseCategoryIds = (value) => {
  let ids = value;
  if (typeof ids === 'string') {
    try { ids = JSON.parse(ids); } catch (_) { ids = ids.split(','); }
  }
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids.map((i) => Number(i)).filter((i) => Number.isInteger(i) && i > 0))];
};
const trimOrNull = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());

exports.appRegister = asyncHandler(async (req, res) => {
  const { verifyToken, client, role } = req.body;
  const { phone } = otp.readVerifyToken(verifyToken);

  const name = String(req.body.name || '').trim();
  if (!name) throw ApiError.badRequest('Name is required');
  const email = String(req.body.email || '').trim().toLowerCase();

  const roleSlug = client === 'customer' ? 'customer' : role || 'provider_owner';
  if (roleSlug === 'technician') {
    throw ApiError.badRequest('Technician accounts are created by the service provider, not via self-registration');
  }
  const isVendorReg = client === 'vendor' && roleSlug === 'provider_owner';

  // vendor registration: basic details + multi-service selection → pending vendor
  let businessName = null;
  let categoryIds = [];
  const KYC_FIELDS = [
    ['photo', 'Photo'],
    ['aadhar_front', 'Aadhar front image'],
    ['aadhar_back', 'Aadhar back image'],
    ['pan_front', 'PAN front image'],
    ['pan_back', 'PAN back image'],
  ];
  if (isVendorReg) {
    businessName = String(req.body.business_name || '').trim();
    if (!businessName) throw ApiError.badRequest('Business name is required');
    categoryIds = parseCategoryIds(req.body.category_ids);
    if (!categoryIds.length) throw ApiError.badRequest('Select at least one service category');
    const [catRows] = await pool.query('SELECT id FROM service_categories WHERE status = 1 AND id IN (?)', [categoryIds]);
    if (catRows.length !== categoryIds.length) throw ApiError.badRequest('One or more service categories are invalid');
    // KYC: photo + aadhar + pan — all required images
    for (const [field, label] of KYC_FIELDS) {
      const file = (req.files || []).find((f) => f.fieldname === field);
      if (!file) throw ApiError.badRequest(`${label} is required`);
      if (!/^image\//.test(file.mimetype)) throw ApiError.badRequest(`${label} must be an image`);
    }
  }
  // customer OTP register: email optional (phone already verified via OTP)

  const [[existsPhone]] = await pool.query('SELECT id FROM users WHERE phone = ?', [phone]);
  if (existsPhone) throw ApiError.conflict('An account already exists for this phone. Please login.');

  const [[roleRow]] = await pool.query('SELECT id FROM roles WHERE slug = ? AND status = 1', [roleSlug]);
  if (!roleRow) throw ApiError.badRequest('Invalid role');

  if (email) {
    const [emailRows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (emailRows.length) throw ApiError.conflict('This email is already linked to another account');
  }

  const passwordHash = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 10);
  // upload KYC images before opening the transaction — upload failure = nothing created (retry with same verifyToken)
  let docs = {};
  if (isVendorReg) docs = await uploadKycFiles(req.files);
  const conn = await pool.getConnection();
  let userId;
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO users (name, email, phone, password_hash, user_type, role_id, status)
       VALUES (?, ?, ?, ?, 'customer', ?, 'active')`,
      [name, email || null, phone, passwordHash, roleRow.id]
    );
    userId = result.insertId;
    if (isVendorReg) {
      const [vres] = await conn.query(
        `INSERT INTO vendors (user_id, business_name, contact_person, city, state, pincode, address,
                gst_number, photo, aadhar_front, aadhar_back, pan_front, pan_back, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [userId, businessName, trimOrNull(req.body.contact_person), trimOrNull(req.body.city),
         trimOrNull(req.body.state), trimOrNull(req.body.pincode), trimOrNull(req.body.address),
         trimOrNull(req.body.gst_no), docs.photo || null, docs.aadhar_front || null,
         docs.aadhar_back || null, docs.pan_front || null, docs.pan_back || null]
      );
      for (const cid of categoryIds) {
        await conn.query('INSERT IGNORE INTO vendor_service_categories (vendor_id, category_id) VALUES (?, ?)', [
          vres.insertId, cid,
        ]);
      }
    }
    await conn.commit();
  } catch (err) {
    try { await conn.rollback(); } catch (_) { /* ignore */ }
    conn.release();
    if (err.code === 'ER_DUP_ENTRY') throw ApiError.conflict('An account already exists for this phone');
    throw err;
  }
  conn.release();

  const [[user]] = await pool.query(
    `SELECT u.*, r.name AS role_name, r.slug AS role_slug FROM users u
      LEFT JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
    [userId]
  );
  await notifyWelcome(user.id);
  const data = await buildAuthResponse(user);
  await writeAudit({
    actor: user,
    action: 'auth.otp_register',
    entity: 'users',
    entityId: user.id,
    details: isVendorReg ? { vendor_registration: true, categories: categoryIds.length } : undefined,
    req,
  });
  sendSuccess(res, data, 'Registration successful', 201);
});
