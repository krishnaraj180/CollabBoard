const Subscription = require("../models/Subscription");
const SubscriptionHistory = require("../models/SubscriptionHistory");
const { AppError } = require("../utils/errors");
const {
  PLAN_KEYS,
  SUBSCRIPTION_STATUS,
  BILLING_INTERVALS,
  SUBSCRIPTION_SOURCES,
  PLAN_ERROR_CODES,
} = require("../constants/subscription");
const { getPlanByKey } = require("./planService");
const { computeOrganizationUsage } = require("./usageService");
const { buildPlanError } = require("./entitlementService");

const VALID_TRANSITIONS = Object.freeze({
  [SUBSCRIPTION_STATUS.ACTIVE]: [
    SUBSCRIPTION_STATUS.TRIALING,
    SUBSCRIPTION_STATUS.PAST_DUE,
    SUBSCRIPTION_STATUS.CANCELED,
    SUBSCRIPTION_STATUS.SUSPENDED,
    SUBSCRIPTION_STATUS.ACTIVE,
  ],
  [SUBSCRIPTION_STATUS.TRIALING]: [
    SUBSCRIPTION_STATUS.ACTIVE,
    SUBSCRIPTION_STATUS.EXPIRED,
    SUBSCRIPTION_STATUS.CANCELED,
    SUBSCRIPTION_STATUS.SUSPENDED,
  ],
  [SUBSCRIPTION_STATUS.PAST_DUE]: [
    SUBSCRIPTION_STATUS.ACTIVE,
    SUBSCRIPTION_STATUS.CANCELED,
    SUBSCRIPTION_STATUS.SUSPENDED,
  ],
  [SUBSCRIPTION_STATUS.CANCELED]: [SUBSCRIPTION_STATUS.ACTIVE],
  [SUBSCRIPTION_STATUS.EXPIRED]: [SUBSCRIPTION_STATUS.ACTIVE],
  [SUBSCRIPTION_STATUS.SUSPENDED]: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.CANCELED],
});

async function recordHistory(entry) {
  return SubscriptionHistory.create(entry);
}

async function initializeFreeSubscription(organizationId, actorId = null) {
  const existing = await Subscription.findOne({ organizationId }).lean();
  if (existing) return existing;

  const freePlan = await getPlanByKey(PLAN_KEYS.FREE);
  if (!freePlan) {
    throw new AppError("Default Free plan is not configured", 500);
  }

  const sub = await Subscription.findOneAndUpdate(
    { organizationId },
    {
      $setOnInsert: {
        organizationId,
        planId: freePlan._id,
        planKey: freePlan.key,
        planVersion: freePlan.version || 1,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        billingInterval: BILLING_INTERVALS.NONE,
        source: SUBSCRIPTION_SOURCES.FREE,
      },
    },
    { upsert: true, new: true }
  );

  await recordHistory({
    organizationId,
    subscriptionId: sub._id,
    eventType: "subscription_created",
    effectivePlanKey: freePlan.key,
    effectivePlanVersion: freePlan.version || 1,
    newStatus: SUBSCRIPTION_STATUS.ACTIVE,
    actorId,
    source: SUBSCRIPTION_SOURCES.FREE,
    reason: "Initial default Free subscription",
  });

  return sub.toObject();
}

async function activateTrial(organizationId, actorId, targetPlanKey = PLAN_KEYS.PRO) {
  const existing = await Subscription.findOne({ organizationId });
  if (existing?.trialUsed) {
    throw buildPlanError(
      "Trial has already been used for this organization",
      PLAN_ERROR_CODES.PLAN_CHANGE_NOT_ALLOWED,
      400
    );
  }
  if (existing?.status === SUBSCRIPTION_STATUS.TRIALING) {
    return existing.toObject();
  }

  const trialPlan = await getPlanByKey(targetPlanKey);
  if (!trialPlan || trialPlan.key === PLAN_KEYS.FREE) {
    throw new AppError("Invalid trial plan", 400);
  }

  const durationDays = Number(process.env.SAAS_TRIAL_DURATION_DAYS || 14);
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

  const prevPlanKey = existing?.planKey || PLAN_KEYS.FREE;
  const prevStatus = existing?.status || SUBSCRIPTION_STATUS.ACTIVE;

  const updated = await Subscription.findOneAndUpdate(
    { organizationId, trialUsed: { $ne: true } },
    {
      $set: {
        planId: trialPlan._id,
        planKey: trialPlan.key,
        planVersion: trialPlan.version || 1,
        status: SUBSCRIPTION_STATUS.TRIALING,
        billingInterval: BILLING_INTERVALS.NONE,
        source: SUBSCRIPTION_SOURCES.TRIAL,
        trialStartedAt: now,
        trialEndsAt,
        trialUsed: true,
      },
      $inc: { version: 1 },
    },
    { upsert: true, new: true }
  );

  await recordHistory({
    organizationId,
    subscriptionId: updated._id,
    eventType: "trial_activated",
    previousPlanKey: prevPlanKey,
    requestedPlanKey: trialPlan.key,
    effectivePlanKey: trialPlan.key,
    effectivePlanVersion: trialPlan.version || 1,
    previousStatus: prevStatus,
    newStatus: SUBSCRIPTION_STATUS.TRIALING,
    actorId,
    source: SUBSCRIPTION_SOURCES.TRIAL,
    reason: `Activated ${durationDays}-day ${trialPlan.name} trial`,
    effectiveAt: now,
  });

  return updated.toObject();
}

async function previewPlanChange(organizationId, targetPlanKey) {
  const currentSub = await Subscription.findOne({ organizationId }).lean();
  const currentPlanKey = currentSub?.planKey || PLAN_KEYS.FREE;
  const targetPlan = await getPlanByKey(targetPlanKey);
  if (!targetPlan) {
    throw new AppError("Target plan not found", 404);
  }

  const usage = (await computeOrganizationUsage(organizationId)) || {};
  const totalSeats = (usage.activeSeats || 0) + (usage.reservedSeats || 0);

  const comparisons = [
    { resource: "seats", currentUsage: totalSeats, targetLimit: targetPlan.limits?.seats ?? null },
    { resource: "workspaces", currentUsage: usage.workspaces || 0, targetLimit: targetPlan.limits?.workspaces ?? null },
    { resource: "projects", currentUsage: usage.projects || 0, targetLimit: targetPlan.limits?.projects ?? null },
    { resource: "storageBytes", currentUsage: usage.storageBytes || 0, targetLimit: targetPlan.limits?.storageBytes ?? null },
    { resource: "departments", currentUsage: usage.departments || 0, targetLimit: targetPlan.limits?.departments ?? null },
    { resource: "locations", currentUsage: usage.locations || 0, targetLimit: targetPlan.limits?.locations ?? null },
  ];

  const overLimit = comparisons.filter(
    (item) => item.targetLimit !== null && item.currentUsage > item.targetLimit
  );

  return {
    currentPlan: currentPlanKey,
    targetPlan: targetPlan.key,
    targetPlanName: targetPlan.name,
    overLimit,
    dataWillBeDeleted: false,
    paymentRequired: (targetPlan.pricing?.monthlyAmountMinor || 0) > 0,
  };
}

async function requestPlanChange(organizationId, targetPlanKey, billingInterval, actorId) {
  const targetPlan = await getPlanByKey(targetPlanKey);
  if (!targetPlan) {
    throw new AppError("Target plan not found", 404);
  }

  const sub = await Subscription.findOne({ organizationId });
  if (!sub) {
    throw new AppError("Subscription not found", 404);
  }

  const now = new Date();
  sub.pendingPlanChange = {
    targetPlanId: targetPlan._id,
    targetPlanKey: targetPlan.key,
    targetPlanVersion: targetPlan.version || 1,
    billingInterval: billingInterval || BILLING_INTERVALS.MONTHLY,
    requestedAt: now,
    requestedBy: actorId,
    status: "pending",
  };
  sub.version += 1;
  await sub.save();

  await recordHistory({
    organizationId,
    subscriptionId: sub._id,
    eventType: "plan_change_requested",
    previousPlanKey: sub.planKey,
    previousPlanVersion: sub.planVersion,
    requestedPlanKey: targetPlan.key,
    effectivePlanKey: sub.planKey,
    effectivePlanVersion: sub.planVersion,
    previousStatus: sub.status,
    newStatus: sub.status,
    actorId,
    source: "customer_request",
    reason: `Requested change to ${targetPlan.name} (${billingInterval || "monthly"}) — pending payment integration`,
    effectiveAt: now,
  });

  return sub.toObject();
}

async function transitionSubscriptionStatus(subscriptionId, newStatus, { actorId = null, source = "system", reason = "" } = {}) {
  const sub = await Subscription.findById(subscriptionId);
  if (!sub) throw new AppError("Subscription not found", 404);

  const allowed = VALID_TRANSITIONS[sub.status] || [];
  if (!allowed.includes(newStatus)) {
    throw buildPlanError(
      `Invalid subscription status transition from ${sub.status} to ${newStatus}`,
      PLAN_ERROR_CODES.PLAN_CHANGE_NOT_ALLOWED,
      400
    );
  }

  const previousStatus = sub.status;
  sub.status = newStatus;
  sub.version += 1;
  await sub.save();

  await recordHistory({
    organizationId: sub.organizationId,
    subscriptionId: sub._id,
    eventType: "status_changed",
    previousPlanKey: sub.planKey,
    effectivePlanKey: sub.planKey,
    previousStatus,
    newStatus,
    actorId,
    source,
    reason,
  });

  return sub.toObject();
}

async function getSubscriptionHistory(organizationId) {
  return SubscriptionHistory.find({ organizationId })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
}

module.exports = {
  initializeFreeSubscription,
  activateTrial,
  previewPlanChange,
  requestPlanChange,
  transitionSubscriptionStatus,
  getSubscriptionHistory,
};
