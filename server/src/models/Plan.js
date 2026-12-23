const mongoose = require("mongoose");

const planLimitsSchema = new mongoose.Schema({
  seats: { type: Number, min: 1, default: null },
  workspaces: { type: Number, min: 1, default: null },
  projects: { type: Number, min: 1, default: null },
  storageBytes: { type: Number, min: 0, default: null },
  departments: { type: Number, min: 1, default: null },
  locations: { type: Number, min: 1, default: null },
  customWorkflows: { type: Number, min: 0, default: 0 },
  auditRetentionDays: { type: Number, min: 1, default: null },
  automations: { type: Number, min: 0, default: 0 },
  aiRequestsPerPeriod: { type: Number, min: 0, default: 0 },
}, { _id: false });

const planPricingSchema = new mongoose.Schema({
  currency: { type: String, default: "INR", uppercase: true, trim: true, maxlength: 10 },
  monthlyAmountMinor: { type: Number, min: 0, default: 0 },
  yearlyAmountMinor: { type: Number, min: 0, default: 0 },
}, { _id: false });

const planFeatureFlagsSchema = new mongoose.Schema({
  realtimeChat: { type: Boolean, default: true },
  fileUploads: { type: Boolean, default: true },
  basicApprovals: { type: Boolean, default: true },
  advancedApprovals: { type: Boolean, default: false },
  advancedAnalytics: { type: Boolean, default: false },
  aiAutomation: { type: Boolean, default: false },
  customBranding: { type: Boolean, default: false },
  singleSignOn: { type: Boolean, default: false },
  advancedAuditLogs: { type: Boolean, default: false },
}, { _id: false });

const planSchema = new mongoose.Schema({
  key: { type: String, required: true, lowercase: true, trim: true, maxlength: 40 },
  version: { type: Number, required: true, min: 1, default: 1 },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, default: "", trim: true, maxlength: 300 },
  pricing: { type: planPricingSchema, default: () => ({}) },
  limits: { type: planLimitsSchema, required: true },
  featureFlags: { type: planFeatureFlagsSchema, default: () => ({}) },
  features: { type: [String], default: [] },
  isPublic: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

planSchema.index({ key: 1, version: 1 }, { unique: true });

module.exports = mongoose.model("Plan", planSchema);
module.exports.planLimitsSchema = planLimitsSchema;
