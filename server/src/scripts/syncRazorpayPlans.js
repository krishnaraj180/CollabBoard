const mongoose = require("mongoose");
const { env } = require("../config/env");
const Plan = require("../models/Plan");
const ProviderPlanMapping = require("../models/ProviderPlanMapping");
const { getBillingProvider } = require("../billing/providerFactory");
const { PLAN_KEYS, BILLING_INTERVALS } = require("../constants/subscription");
const { connectDb, disconnectDb } = require("../config/db");
const { ensurePlansSeeded } = require("../services/planService");

async function syncRazorpayPlans({ dryRun = false } = {}) {
  if (!env.billingEnabled) throw new Error("Set BILLING_ENABLED=true before synchronizing Razorpay plans");
  if (env.razorpayMode === "live" && process.env.CONFIRM_LIVE_BILLING !== "true") throw new Error("Live plan synchronization requires CONFIRM_LIVE_BILLING=true");
  await ensurePlansSeeded();
  const provider = getBillingProvider();
  const results = [];
  for (const planKey of [PLAN_KEYS.PRO, PLAN_KEYS.BUSINESS]) {
    const plan = await Plan.findOne({ key: planKey, version: 1, isActive: true }).lean();
    for (const billingInterval of [BILLING_INTERVALS.MONTHLY, BILLING_INTERVALS.YEARLY]) {
      const amountMinor = billingInterval === BILLING_INTERVALS.MONTHLY ? plan.pricing.monthlyAmountMinor : plan.pricing.yearlyAmountMinor;
      const existing = await ProviderPlanMapping.findOne({ provider: "razorpay", providerMode: env.razorpayMode, planKey, planVersion: plan.version, billingInterval, currency: env.billingDefaultCurrency, isActive: true }).lean();
      if (existing) {
        results.push({ planKey, billingInterval, externalPlanId: existing.externalPlanId, existing: true });
        continue;
      }
      if (dryRun) {
        results.push({ planKey, billingInterval, amountMinor, dryRun: true });
        continue;
      }
      const external = await provider.createPlan({ period: billingInterval === BILLING_INTERVALS.MONTHLY ? "monthly" : "yearly", interval: 1, item: { name: `${plan.name} (${billingInterval})`, amount: amountMinor, currency: env.billingDefaultCurrency, description: plan.description }, notes: { planKey, planVersion: String(plan.version) } });
      const mapping = await ProviderPlanMapping.create({ planId: plan._id, planKey, planVersion: plan.version, provider: "razorpay", providerMode: env.razorpayMode, billingInterval, currency: env.billingDefaultCurrency, amountMinor, externalPlanId: external.id, isActive: true });
      results.push({ planKey, billingInterval, externalPlanId: mapping.externalPlanId, created: true });
    }
  }
  return results;
}

if (require.main === module) {
  const dryRun = process.argv.includes("--dry-run");
  connectDb().then(async () => console.log(JSON.stringify(await syncRazorpayPlans({ dryRun }), null, 2)))
    .catch((error) => { console.error(`Razorpay plan sync failed: ${error.message}`); process.exitCode = 1; })
    .finally(disconnectDb);
}

module.exports = { syncRazorpayPlans };
