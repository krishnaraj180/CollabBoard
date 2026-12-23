const mongoose = require("mongoose");
const { AppError, asyncHandler } = require("../utils/errors");
const Organization = require("../models/Organization");
const User = require("../models/User");
const OrganizationMembership = require("../models/OrganizationMembership");
const Workspace = require("../models/Workspace");
const Project = require("../models/Project");
const Subscription = require("../models/Subscription");
const PaymentTransaction = require("../models/PaymentTransaction");
const RefundRecord = require("../models/RefundRecord");
const OrganizationUsage = require("../models/OrganizationUsage");
const BillingWebhookEvent = require("../models/BillingWebhookEvent");
const Plan = require("../models/Plan");
const PlatformAuditLog = require("../models/PlatformAuditLog");
const { PAYMENT_STATUS } = require("../constants/billing");
const { SUBSCRIPTION_STATUS } = require("../constants/subscription");
const { PLATFORM_PERMISSIONS } = require("../constants/platformAdmin");
const { recordPlatformAudit } = require("../services/platformAudit");

const toId = (value) => (mongoose.isValidObjectId(value) ? value : null);

const overview = asyncHandler(async (req, res) => {
  const [organizations, activeOrganizations, users, activeUsers, paidSubscriptions, trials, suspended, payments, failedPayments, refunds, storage, webhookFailures] = await Promise.all([
    Organization.countDocuments(),
    Organization.countDocuments({ status: "active" }),
    User.countDocuments(),
    User.countDocuments({ lastSeenAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }),
    Subscription.countDocuments({ status: SUBSCRIPTION_STATUS.ACTIVE, source: { $ne: "free" } }),
    Subscription.countDocuments({ status: SUBSCRIPTION_STATUS.TRIALING }),
    Organization.countDocuments({ status: "suspended" }),
    PaymentTransaction.aggregate([{ $match: { status: { $in: [PAYMENT_STATUS.CAPTURED, PAYMENT_STATUS.PARTIALLY_REFUNDED, PAYMENT_STATUS.REFUNDED] }, providerMode: "live" } }, { $group: { _id: null, amountMinor: { $sum: "$amountMinor" }, refundedAmountMinor: { $sum: "$refundedAmountMinor" }, count: { $sum: 1 } } }]),
    PaymentTransaction.countDocuments({ status: PAYMENT_STATUS.FAILED }),
    RefundRecord.countDocuments({ status: "requested" }),
    OrganizationUsage.aggregate([{ $group: { _id: null, storageBytes: { $sum: "$storageBytes" } } }]),
    BillingWebhookEvent.countDocuments({ processingStatus: "failed" }),
  ]);
  const captured = payments[0] || { amountMinor: 0, refundedAmountMinor: 0, count: 0 };
  const recurring = await Subscription.aggregate([{ $match: { status: SUBSCRIPTION_STATUS.ACTIVE, source: { $ne: "free" } } }, { $lookup: { from: "plans", localField: "planId", foreignField: "_id", as: "plan" } }, { $unwind: { path: "$plan", preserveNullAndEmptyArrays: true } }, { $project: { amount: { $cond: [{ $eq: ["$billingInterval", "yearly"] }, { $divide: [{ $ifNull: ["$plan.pricing.yearlyAmountMinor", 0] }, 12] }, { $ifNull: ["$plan.pricing.monthlyAmountMinor", 0] }] } } }, { $group: { _id: null, mrrMinor: { $sum: "$amount" } } }]);
  const mrrMinor = recurring[0]?.mrrMinor || 0;
  res.json({ metrics: { totalOrganizations: organizations, activeOrganizations, suspendedOrganizations: suspended, totalUsers: users, activeUsers30d: activeUsers, paidOrganizations: paidSubscriptions, trialOrganizations: trials, mrrMinor, arrMinor: mrrMinor * 12, verifiedCollectedRevenueMinor: Math.max(0, captured.amountMinor - captured.refundedAmountMinor), capturedPaymentCount: captured.count, failedPayments, pendingRefundRequests: refunds, storageBytes: storage[0]?.storageBytes || 0, failedWebhooks: webhookFailures } });
});

const listOrganizations = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const query = {};
  if (req.query.search) query.$or = [{ name: new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }, { slug: new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }];
  if (["active", "suspended"].includes(req.query.status)) query.status = req.query.status;
  const [organizations, total] = await Promise.all([
    Organization.find(query).select("name slug industry ownerId status createdAt settings.onboarding.status settings.onboarding.currentStep").populate("ownerId", "name email").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Organization.countDocuments(query),
  ]);
  const ids = organizations.map((organization) => organization._id);
  const [members, workspaces, subscriptions, usage] = await Promise.all([
    OrganizationMembership.aggregate([{ $match: { organizationId: { $in: ids }, status: "active" } }, { $group: { _id: "$organizationId", activeSeats: { $sum: 1 } } }]),
    Workspace.aggregate([{ $match: { organizationId: { $in: ids } } }, { $group: { _id: "$organizationId", workspaces: { $sum: 1 } } }]),
    Subscription.find({ organizationId: { $in: ids } }).select("organizationId planKey status billingInterval source currentPeriodEnd").lean(),
    OrganizationUsage.find({ organizationId: { $in: ids } }).select("organizationId storageBytes").lean(),
  ]);
  const map = (rows) => new Map(rows.map((row) => [String(row._id || row.organizationId), row]));
  const memberMap = map(members); const workspaceMap = map(workspaces); const usageMap = map(usage); const subMap = new Map(subscriptions.map((row) => [String(row.organizationId), row]));
  res.json({ organizations: organizations.map((organization) => ({ ...organization, activeSeats: memberMap.get(String(organization._id))?.activeSeats || 0, workspaceCount: workspaceMap.get(String(organization._id))?.workspaces || 0, storageBytes: usageMap.get(String(organization._id))?.storageBytes || 0, subscription: subMap.get(String(organization._id)) || null })), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

const getOrganization = asyncHandler(async (req, res) => {
  const organizationId = toId(req.params.organizationId);
  if (!organizationId) throw new AppError("Organization not found", 404);
  const organization = await Organization.findById(organizationId).select("name slug industry companySize country timeZone website ownerId status createdAt updatedAt settings.onboarding").populate("ownerId", "name email emailVerifiedAt").lean();
  if (!organization) throw new AppError("Organization not found", 404);
  const [subscription, usage, activeSeats, workspaceCount, projectCount] = await Promise.all([
    Subscription.findOne({ organizationId }).lean(), OrganizationUsage.findOne({ organizationId }).lean(), OrganizationMembership.countDocuments({ organizationId, status: "active" }), Workspace.countDocuments({ organizationId }), Workspace.aggregate([{ $match: { organizationId } }, { $lookup: { from: "projects", localField: "_id", foreignField: "workspace", as: "projects" } }, { $unwind: "$projects" }, { $count: "count" }]),
  ]);
  await recordPlatformAudit({ req, actorId: req.platformUser._id, action: "platform.organization.view", targetType: "Organization", targetId: organizationId });
  res.json({ organization, subscription, usage, summary: { activeSeats, workspaceCount, projectCount: projectCount[0]?.count || 0 } });
});

const audit = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1); const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const [events, total] = await Promise.all([PlatformAuditLog.find().sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).populate("actorId", "name email").lean(), PlatformAuditLog.countDocuments()]);
  res.json({ events, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

module.exports = { overview, listOrganizations, getOrganization, audit, permissions: PLATFORM_PERMISSIONS };
