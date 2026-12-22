const mongoose = require("mongoose");
const Organization = require("../models/Organization");
const Subscription = require("../models/Subscription");
const SubscriptionHistory = require("../models/SubscriptionHistory");
const { PLAN_KEYS, SUBSCRIPTION_STATUS, BILLING_INTERVALS, SUBSCRIPTION_SOURCES } = require("../constants/subscription");
const { getPlanByKey } = require("../services/planService");
const { reconcileOrganizationUsage } = require("../services/usageService");
const { connectDb, disconnectDb } = require("../config/db");

async function migrateSubscriptions({ dryRun = false } = {}) {
  const freePlan = await getPlanByKey(PLAN_KEYS.FREE);
  if (!freePlan) throw new Error("Free plan not found");

  const orgs = await Organization.find({}).select("_id name ownerId createdBy").lean();
  let migrated = 0;
  let skipped = 0;

  for (const org of orgs) {
    const existing = await Subscription.findOne({ organizationId: org._id }).lean();
    if (existing) {
      skipped += 1;
      continue;
    }

    if (!dryRun) {
      const sub = await Subscription.create({
        organizationId: org._id,
        planId: freePlan._id,
        planKey: freePlan.key,
        planVersion: freePlan.version || 1,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        billingInterval: BILLING_INTERVALS.NONE,
        source: SUBSCRIPTION_SOURCES.LEGACY_MIGRATION,
      });

      await SubscriptionHistory.create({
        organizationId: org._id,
        subscriptionId: sub._id,
        eventType: "legacy_migrated",
        effectivePlanKey: freePlan.key,
        effectivePlanVersion: freePlan.version || 1,
        newStatus: SUBSCRIPTION_STATUS.ACTIVE,
        actorId: org.ownerId || org.createdBy || null,
        source: SUBSCRIPTION_SOURCES.LEGACY_MIGRATION,
        reason: "Migrated existing organization to default Free subscription",
      });

      await reconcileOrganizationUsage(org._id);
    }

    migrated += 1;
  }

  return { totalOrganizations: orgs.length, migrated, skipped, dryRun };
}

if (require.main === module) {
  const dryRun = process.argv.includes("--dry-run");
  connectDb()
    .then(() => migrateSubscriptions({ dryRun }))
    .then((summary) => console.log(JSON.stringify(summary, null, 2)))
    .then(() => disconnectDb())
    .catch(async (err) => {
      console.error("Subscription migration failed:", err.message);
      await mongoose.disconnect().catch(() => {});
      process.exitCode = 1;
    });
}

module.exports = { migrateSubscriptions };
