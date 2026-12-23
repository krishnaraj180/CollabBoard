const Organization = require("../models/Organization");
const Subscription = require("../models/Subscription");
const { AppError } = require("../utils/errors");
const {
  PLAN_KEYS,
  SUBSCRIPTION_STATUS,
  IMPLEMENTED_FEATURES,
  PLAN_ERROR_CODES,
  RESOURCE_KEYS,
} = require("../constants/subscription");
const { getPlanByKey, getPlanById } = require("./planService");
const { computeOrganizationUsage } = require("./usageService");

function buildPlanError(message, code, status = 403, details = {}) {
  const err = new AppError(message, status);
  err.code = code;
  err.details = details;
  return err;
}

async function getOrganizationSubscription(organizationId) {
  if (!organizationId) return null;
  let sub = await Subscription.findOne({ organizationId }).lean();
  if (!sub) return null;

  // Check if trial has expired even if background job hasn't run
  if (
    sub.status === SUBSCRIPTION_STATUS.TRIALING &&
    sub.trialEndsAt &&
    new Date(sub.trialEndsAt) <= new Date()
  ) {
    const freePlan = await getPlanByKey(PLAN_KEYS.FREE);
    const updated = await Subscription.findOneAndUpdate(
      { _id: sub._id, status: SUBSCRIPTION_STATUS.TRIALING },
      {
        $set: {
          status: SUBSCRIPTION_STATUS.ACTIVE,
          planId: freePlan?._id || sub.planId,
          planKey: PLAN_KEYS.FREE,
          planVersion: freePlan?.version || 1,
          source: "free",
        },
        $inc: { version: 1 },
      },
      { new: true }
    ).lean();
    if (updated) sub = updated;
  }

  return sub;
}

async function getEffectivePlan(organizationId) {
  const sub = await getOrganizationSubscription(organizationId);
  if (!sub) {
    return getPlanByKey(PLAN_KEYS.FREE);
  }
  const plan =
    (await getPlanById(sub.planId)) ||
    (await getPlanByKey(sub.planKey, sub.planVersion));
  return plan || getPlanByKey(PLAN_KEYS.FREE);
}

async function getOrganizationEntitlements(organizationId) {
  const org = await Organization.findById(organizationId).select("_id status").lean();
  if (!org) {
    throw buildPlanError("Organization not found", PLAN_ERROR_CODES.SUBSCRIPTION_STATE_UNAVAILABLE, 404);
  }

  const sub = await getOrganizationSubscription(organizationId);
  const plan = await getEffectivePlan(organizationId);

  const status = sub?.status || SUBSCRIPTION_STATUS.ACTIVE;
  const isSuspended = status === SUBSCRIPTION_STATUS.SUSPENDED || org.status === "suspended";
  const isExpired = status === SUBSCRIPTION_STATUS.EXPIRED;

  const baseLimits = plan?.limits || {};
  const overrideLimits = sub?.entitlementOverrides?.limits || {};
  const limits = { ...baseLimits, ...overrideLimits };

  const baseFeatures = plan?.featureFlags || {};
  const overrideFeatures = sub?.entitlementOverrides?.features || {};
  const features = {};
  for (const [key, isImplemented] of Object.entries(IMPLEMENTED_FEATURES)) {
    const planAllows = Boolean(overrideFeatures[key] ?? baseFeatures[key]);
    features[key] = Boolean(isImplemented && planAllows && !isSuspended && !isExpired);
  }

  return {
    organizationId: String(organizationId),
    plan: {
      key: plan?.key || PLAN_KEYS.FREE,
      name: plan?.name || "Free",
      version: plan?.version || 1,
    },
    status,
    isSuspended,
    isExpired,
    limits,
    features,
  };
}

async function hasFeature(organizationId, featureKey) {
  const entitlements = await getOrganizationEntitlements(organizationId);
  return Boolean(entitlements.features[featureKey]);
}

async function getResourceLimit(organizationId, resourceKey) {
  const entitlements = await getOrganizationEntitlements(organizationId);
  return entitlements.limits[resourceKey] ?? null;
}

async function getResourceUsage(organizationId, resourceKey) {
  const usage = await computeOrganizationUsage(organizationId);
  if (!usage) return 0;
  if (resourceKey === RESOURCE_KEYS.SEATS) {
    return (usage.activeSeats || 0) + (usage.reservedSeats || 0);
  }
  return usage[resourceKey] || 0;
}

async function canConsumeResource(organizationId, resourceKey, amount = 1) {
  const entitlements = await getOrganizationEntitlements(organizationId);
  if (entitlements.isSuspended || entitlements.isExpired) {
    return {
      allowed: false,
      reason: entitlements.isExpired ? "SUBSCRIPTION_EXPIRED" : "SUBSCRIPTION_SUSPENDED",
      limit: 0,
      currentUsage: 0,
      plan: entitlements.plan.key,
    };
  }
  const limit = entitlements.limits[resourceKey];
  if (limit === null || limit === undefined) {
    return { allowed: true, limit: null, currentUsage: await getResourceUsage(organizationId, resourceKey) };
  }
  const currentUsage = await getResourceUsage(organizationId, resourceKey);
  return {
    allowed: currentUsage + amount <= limit,
    limit,
    currentUsage,
    plan: entitlements.plan.key,
  };
}

async function assertFeatureAccess(organizationId, featureKey) {
  const entitlements = await getOrganizationEntitlements(organizationId);
  if (entitlements.isSuspended) {
    throw buildPlanError(
      "Organization subscription is suspended",
      PLAN_ERROR_CODES.SUBSCRIPTION_SUSPENDED,
      403,
      { feature: featureKey, plan: entitlements.plan.key }
    );
  }
  if (!entitlements.features[featureKey]) {
    throw buildPlanError(
      `Feature "${featureKey}" is not available on the ${entitlements.plan.name} plan`,
      PLAN_ERROR_CODES.FEATURE_NOT_AVAILABLE,
      403,
      { feature: featureKey, plan: entitlements.plan.key }
    );
  }
  return true;
}

async function assertResourceCapacity(organizationId, resourceKey, amount = 1) {
  const mode = (process.env.SAAS_ENFORCEMENT_MODE || "enforce").toLowerCase();
  if (mode === "disabled") return { allowed: true };

  const check = await canConsumeResource(organizationId, resourceKey, amount);
  if (check.allowed) return check;

  if (mode === "observe") {
    console.warn(
      JSON.stringify({
        event: "saas.limit.observe",
        organizationId: String(organizationId),
        resource: resourceKey,
        currentUsage: check.currentUsage,
        limit: check.limit,
        requested: amount,
        plan: check.plan,
      })
    );
    return check;
  }

  throw buildPlanError(
    check.reason === "SUBSCRIPTION_EXPIRED"
      ? "Organization subscription has expired"
      : check.reason === "SUBSCRIPTION_SUSPENDED"
        ? "Organization subscription is suspended"
        : `${resourceKey} limit reached for ${check.plan || "current"} plan`,
    check.reason === "SUBSCRIPTION_EXPIRED"
      ? PLAN_ERROR_CODES.SUBSCRIPTION_INACTIVE
      : check.reason === "SUBSCRIPTION_SUSPENDED"
        ? PLAN_ERROR_CODES.SUBSCRIPTION_SUSPENDED
        : PLAN_ERROR_CODES.PLAN_LIMIT_EXCEEDED,
    403,
    {
      resource: resourceKey,
      currentUsage: check.currentUsage,
      limit: check.limit,
      requested: amount,
      plan: check.plan,
    }
  );
}

module.exports = {
  buildPlanError,
  getOrganizationSubscription,
  getEffectivePlan,
  getOrganizationEntitlements,
  hasFeature,
  getResourceLimit,
  getResourceUsage,
  canConsumeResource,
  assertFeatureAccess,
  assertResourceCapacity,
};
