const mongoose = require("mongoose");
const {
  PLAN_KEYS,
  SUBSCRIPTION_STATUS,
  BILLING_INTERVALS,
  SUBSCRIPTION_SOURCES,
} = require("../constants/subscription");

const pendingPlanChangeSchema = new mongoose.Schema({
  targetPlanId: { type: mongoose.Schema.Types.ObjectId, ref: "Plan", default: null },
  targetPlanKey: { type: String, lowercase: true, trim: true, default: null },
  targetPlanVersion: { type: Number, min: 1, default: null },
  billingInterval: { type: String, enum: Object.values(BILLING_INTERVALS), default: BILLING_INTERVALS.NONE },
  effectiveAt: { type: Date, default: null },
  requestedAt: { type: Date, default: null },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  status: { type: String, enum: ["pending", "applied", "canceled"], default: "pending" },
}, { _id: false });

const providerSchema = new mongoose.Schema({
  name: { type: String, enum: ["manual", "razorpay", "stripe", null], default: null },
  customerId: { type: String, default: null },
  subscriptionId: { type: String, default: null },
}, { _id: false });

const subscriptionSchema = new mongoose.Schema({
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    required: true,
    unique: true,
  },
  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Plan",
    required: true,
  },
  planKey: {
    type: String,
    enum: Object.values(PLAN_KEYS),
    required: true,
    lowercase: true,
    trim: true,
  },
  planVersion: {
    type: Number,
    required: true,
    min: 1,
    default: 1,
  },
  status: {
    type: String,
    enum: Object.values(SUBSCRIPTION_STATUS),
    required: true,
    default: SUBSCRIPTION_STATUS.ACTIVE,
    index: true,
  },
  billingInterval: {
    type: String,
    enum: Object.values(BILLING_INTERVALS),
    default: BILLING_INTERVALS.NONE,
  },
  source: {
    type: String,
    enum: Object.values(SUBSCRIPTION_SOURCES),
    default: SUBSCRIPTION_SOURCES.FREE,
  },
  trialStartedAt: { type: Date, default: null },
  trialEndsAt: { type: Date, default: null },
  trialUsed: { type: Boolean, default: false },
  currentPeriodStart: { type: Date, default: null },
  currentPeriodEnd: { type: Date, default: null },
  cancelAtPeriodEnd: { type: Boolean, default: false },
  canceledAt: { type: Date, default: null },
  pendingPlanChange: { type: pendingPlanChangeSchema, default: undefined },
  provider: { type: providerSchema, default: () => ({}) },
  entitlementOverrides: {
    limits: { type: mongoose.Schema.Types.Mixed, default: undefined },
    features: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  version: { type: Number, default: 1, min: 1 },
}, { timestamps: true });

subscriptionSchema.index({ organizationId: 1, status: 1 });
subscriptionSchema.index({ status: 1, trialEndsAt: 1 });

module.exports = mongoose.model("Subscription", subscriptionSchema);
