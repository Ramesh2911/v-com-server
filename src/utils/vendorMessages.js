/* Exact vendor blacklist / suspension messages (client copy — SPECIAL SERVICES UPDATES) */

const VENDOR_RESTRICTION_MSG =
  'VENDOR ACCOUNT UNDER RESTRICTION\n\n' +
  'Your V-COM vendor account has been restricted due to certain concerns requiring administrative review.\n\n' +
  'Your login and service access will remain disabled until the matter is reviewed and resolved.\n\n' +
  'For clarification or reinstatement requests, please contact the V-COM Administrator.';

const SUSPENDED_MONTHS = 3;

const vendorSuspendedMsg = (months = SUSPENDED_MONTHS) =>
  'Vendor Account Suspended\n\n' +
  `Your V-COM vendor account has been suspended for ${months} months due to three consecutive service lapses.\n\n` +
  'During this suspension period, you may continue to log in to the V-COM Vendor Application and access your account details. However, you will not be eligible to receive or accept any new service requests from V-COM.\n\n' +
  'Re-entry Conditions\n\n' +
  'If you wish to resume your vendor services after the suspension period, a re-entry fee of \u20B9499 + GST will be applicable.\n\n' +
  'We expect improved service commitment, professionalism and timely response upon reactivation.\n\n' +
  'For further clarification, please contact the V-COM Administrator.';

const SUSPENDED_API_MSG =
  'Vendor account is suspended — you cannot receive or accept new service requests until the suspension period ends.';

const isVendorSuspended = (vendor) =>
  !!vendor && !!vendor.suspended_until && new Date(vendor.suspended_until) > new Date();

module.exports = {
  VENDOR_RESTRICTION_MSG,
  vendorSuspendedMsg,
  SUSPENDED_API_MSG,
  SUSPENDED_MONTHS,
  isVendorSuspended,
};
