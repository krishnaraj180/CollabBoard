const { asyncHandler } = require("../utils/errors");
const { assertResourceCapacity } = require("../services/entitlementService");

function requireResourceCapacity(resourceKey, amount = 1) {
  return asyncHandler(async (req, res, next) => {
    const organizationId =
      req.organization?._id ||
      req.params?.organizationId ||
      req.workspace?.organizationId;
    if (!organizationId) {
      return next();
    }
    await assertResourceCapacity(organizationId, resourceKey, amount);
    next();
  });
}

module.exports = { requireResourceCapacity };
