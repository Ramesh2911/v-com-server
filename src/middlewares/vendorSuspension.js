const ApiError = require('../utils/ApiError');
const { isVendorSuspended, SUSPENDED_API_MSG } = require('../utils/vendorMessages');

// Block NEW service work while the vendor is under suspension (3-month window).
// Read-only endpoints, status updates on existing jobs, decline, etc. stay allowed.
const assertNotSuspended = (req, res, next) => {
  if (isVendorSuspended(req.user && req.user.vendor)) {
    return next(ApiError.forbidden(SUSPENDED_API_MSG));
  }
  next();
};

module.exports = { assertNotSuspended };
