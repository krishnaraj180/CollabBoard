const { asyncHandler } = require("../utils/errors");
const { assertFeatureAccess } = require("../services/entitlementService");

function requireFeature(featureKey) {
  return asyncHandler(async (req, res, next) => {
    const organizationId =
      req.organization?._id ||
      req.params?.organizationId ||
      req.workspace?.organizationId;
    if (!organizationId) {
      return next();
    }
    await assertFeatureAccess(organizationId, featureKey);
    next();
  });
}

module.exports = { requireFeature };
