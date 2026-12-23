const mongoose = require("mongoose");
const { BILLING_INTERVALS } = require("../constants/subscription");

const providerPlanMappingSchema = new mongoose.Schema({
  planId: { type: mongoose.Schema.Types.ObjectId, ref: "Plan", required: true },
  planKey: { type: String, required: true, lowercase: true, trim: true },
  planVersion: { type: Number, required: true, min: 1 },
  provider: { type: String, required: true, enum: ["razorpay"] },
  providerMode: { type: String, required: true, enum: ["test", "live"] },
  billingInterval: { type: String, required: true, enum: [BILLING_INTERVALS.MONTHLY, BILLING_INTERVALS.YEARLY] },
  currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
  amountMinor: { type: Number, required: true, min: 1 },
  externalPlanId: { type: String, required: true, trim: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

providerPlanMappingSchema.index(
  { provider: 1, providerMode: 1, planKey: 1, planVersion: 1, billingInterval: 1, currency: 1 },
  { unique: true }
);
providerPlanMappingSchema.index({ provider: 1, providerMode: 1, externalPlanId: 1 }, { unique: true });

module.exports = mongoose.model("ProviderPlanMapping", providerPlanMappingSchema);
