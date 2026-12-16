const pool = require('../config/db');
const { notify } = require('./notify');
const { vendorSuspendedMsg, SUSPENDED_MONTHS } = require('./vendorMessages');

/**
 * Record one service lapse (default) for a vendor.
 * At 3 consecutive defaults → auto-suspend for 3 months + notify vendor (exact client copy).
 */
async function recordVendorDefault(vendorId, meta = {}) {
  if (!vendorId) return { suspended: false };
  await pool.query(
    'UPDATE vendors SET consecutive_defaults = consecutive_defaults + 1 WHERE id = ?',
    [vendorId]
  );
  const [[v]] = await pool.query(
    'SELECT id, user_id, consecutive_defaults, suspended_until FROM vendors WHERE id = ?',
    [vendorId]
  );
  if (!v) return { suspended: false };
  if (v.consecutive_defaults >= SUSPENDED_MONTHS && !v.suspended_until) {
    await pool.query(
      `UPDATE vendors
          SET consecutive_defaults = 0,
              suspension_count = suspension_count + 1,
              suspended_until = DATE_ADD(NOW(), INTERVAL ? MONTH)
        WHERE id = ?`,
      [SUSPENDED_MONTHS, vendorId]
    );
    await notify({
      userId: v.user_id,
      event: null,
      type: 'vendor',
      title: 'Vendor Account Suspended',
      body: vendorSuspendedMsg(SUSPENDED_MONTHS),
      data: { vendor_id: vendorId, suspended_for_months: SUSPENDED_MONTHS, ...meta },
    });
    return { suspended: true, defaults: v.consecutive_defaults };
  }
  return { suspended: false, defaults: v.consecutive_defaults };
}

/** Reset consecutive defaults (job/request completed normally). */
async function resetVendorDefaults(vendorId) {
  if (!vendorId) return;
  await pool.query(
    'UPDATE vendors SET consecutive_defaults = 0 WHERE id = ? AND consecutive_defaults > 0',
    [vendorId]
  );
}

module.exports = { recordVendorDefault, resetVendorDefaults };
