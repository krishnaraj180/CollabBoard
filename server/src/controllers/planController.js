const { asyncHandler, AppError } = require("../utils/errors");
const { listPublicPlans, getPlanByKey } = require("../services/planService");
const { IMPLEMENTED_FEATURES } = require("../constants/subscription");

function formatPublicPlan(plan) {
  return {
    key: plan.key,
    version: plan.version || 1,
    name: plan.name,
    description: plan.description || "",
    pricing: plan.pricing || { currency: "INR", monthlyAmountMinor: 0, yearlyAmountMinor: 0 },
    limits: plan.limits,
    featureFlags: plan.featureFlags || {},
    implementedFeatures: IMPLEMENTED_FEATURES,
    features: plan.features || [],
  };
}

const listPlans = asyncHandler(async (req, res) => {
  const plans = await listPublicPlans();
  res.json({ plans: plans.map(formatPublicPlan) });
});

const getPlan = asyncHandler(async (req, res) => {
  const plan = await getPlanByKey(req.params.planKey);
  if (!plan || !plan.isPublic) {
    throw new AppError("Plan not found", 404);
  }
  res.json({ plan: formatPublicPlan(plan) });
});

module.exports = {
  listPlans,
  getPlan,
};
