const { z } = require("zod");
const { asyncHandler } = require("../utils/errors");
const { PLAN_KEYS, BILLING_INTERVALS } = require("../constants/subscription");
const {
  getOrganizationSubscription,
  getOrganizationEntitlements,
} = require("../services/entitlementService");
const {
  initializeFreeSubscription,
  activateTrial,
  previewPlanChange,
  requestPlanChange,
  getSubscriptionHistory,
} = require("../services/subscriptionService");
const { computeOrganizationUsage, reconcileOrganizationUsage } = require("../services/usageService");

const trialSchema = z.object({
  body: z.object({
    planKey: z.enum([PLAN_KEYS.PRO, PLAN_KEYS.BUSINESS]).optional().default(PLAN_KEYS.PRO),
  }).optional().default({}),
});

const planChangeSchema = z.object({
  body: z.object({
    targetPlanKey: z.enum([PLAN_KEYS.FREE, PLAN_KEYS.PRO, PLAN_KEYS.BUSINESS, PLAN_KEYS.ENTERPRISE]),
    billingInterval: z.enum([BILLING_INTERVALS.MONTHLY, BILLING_INTERVALS.YEARLY, BILLING_INTERVALS.NONE]).optional().default(BILLING_INTERVALS.MONTHLY),
  }),
});

const getSubscription = asyncHandler(async (req, res) => {
  const orgId = req.organization._id;
  let sub = await getOrganizationSubscription(orgId);
  if (!sub) {
    sub = await initializeFreeSubscription(orgId, req.user._id);
  }
  const entitlements = await getOrganizationEntitlements(orgId);
  const usage = await computeOrganizationUsage(orgId);

  res.json({
    organizationId: String(orgId),
    plan: entitlements.plan,
    status: sub.status,
    billingInterval: sub.billingInterval,
    source: sub.source,
    trialUsed: Boolean(sub.trialUsed),
    trialStartedAt: sub.trialStartedAt || null,
    trialEndsAt: sub.trialEndsAt || null,
    currentPeriodStart: sub.currentPeriodStart || null,
    currentPeriodEnd: sub.currentPeriodEnd || null,
    cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd),
    pendingPlanChange: sub.pendingPlanChange || null,
    usage: {
      seats: {
        used: (usage?.activeSeats || 0) + (usage?.reservedSeats || 0),
        active: usage?.activeSeats || 0,
        reserved: usage?.reservedSeats || 0,
        limit: entitlements.limits.seats ?? null,
      },
      workspaces: { used: usage?.workspaces || 0, limit: entitlements.limits.workspaces ?? null },
      projects: { used: usage?.projects || 0, limit: entitlements.limits.projects ?? null },
      storageBytes: { used: usage?.storageBytes || 0, limit: entitlements.limits.storageBytes ?? null },
      departments: { used: usage?.departments || 0, limit: entitlements.limits.departments ?? null },
      locations: { used: usage?.locations || 0, limit: entitlements.limits.locations ?? null },
    },
  });
});

const getEntitlements = asyncHandler(async (req, res) => {
  const entitlements = await getOrganizationEntitlements(req.organization._id);
  res.json(entitlements);
});

const getUsage = asyncHandler(async (req, res) => {
  const usage = await computeOrganizationUsage(req.organization._id);
  const entitlements = await getOrganizationEntitlements(req.organization._id);
  res.json({
    organizationId: String(req.organization._id),
    resources: usage,
    limits: entitlements.limits,
  });
});

const startTrial = asyncHandler(async (req, res) => {
  const planKey = req.body?.planKey || PLAN_KEYS.PRO;
  const sub = await activateTrial(req.organization._id, req.user._id, planKey);
  res.status(201).json({ subscription: sub });
});

const changePreview = asyncHandler(async (req, res) => {
  const preview = await previewPlanChange(req.organization._id, req.body.targetPlanKey);
  res.json(preview);
});

const changeRequest = asyncHandler(async (req, res) => {
  const sub = await requestPlanChange(
    req.organization._id,
    req.body.targetPlanKey,
    req.body.billingInterval,
    req.user._id
  );
  res.status(202).json({
    subscription: sub,
    message: "Plan change request recorded. Paid activation requires billing integration (Phase 3).",
  });
});

const getHistory = asyncHandler(async (req, res) => {
  const history = await getSubscriptionHistory(req.organization._id);
  res.json({ history });
});

const reconcileUsage = asyncHandler(async (req, res) => {
  const dryRun = req.query.dryRun === "true";
  const report = await reconcileOrganizationUsage(req.organization._id, { dryRun });
  res.json(report);
});

module.exports = {
  trialSchema,
  planChangeSchema,
  getSubscription,
  getEntitlements,
  getUsage,
  startTrial,
  changePreview,
  changeRequest,
  getHistory,
  reconcileUsage,
};
