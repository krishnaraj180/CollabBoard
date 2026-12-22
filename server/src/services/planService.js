const Plan = require("../models/Plan");
const { PLAN_DEFINITIONS } = require("../config/plans");
const { PLAN_KEYS } = require("../constants/subscription");

async function ensurePlansSeeded() {
  const count = await Plan.countDocuments();
  if (count === 0) {
    for (const def of PLAN_DEFINITIONS) {
      await Plan.updateOne(
        { key: def.key, version: def.version || 1 },
        { $setOnInsert: def },
        { upsert: true }
      );
    }
  }
}

async function listPublicPlans() {
  await ensurePlansSeeded();
  return Plan.find({ isPublic: true, isActive: true })
    .sort({ "pricing.monthlyAmountMinor": 1, version: -1 })
    .lean();
}

async function getPlanByKey(planKey, version = null) {
  await ensurePlansSeeded();
  const query = { key: String(planKey || PLAN_KEYS.FREE).toLowerCase(), isActive: true };
  if (version) query.version = version;
  const plan = await Plan.findOne(query).sort({ version: -1 }).lean();
  if (plan) return plan;
  return PLAN_DEFINITIONS.find((d) => d.key === query.key) || null;
}

async function getPlanById(planId) {
  if (!planId) return null;
  return Plan.findById(planId).lean();
}

module.exports = {
  ensurePlansSeeded,
  listPublicPlans,
  getPlanByKey,
  getPlanById,
};
