const mongoose = require("mongoose");
const { BILLING_CHECKOUT_STATUS } = require("../constants/billing");
const { BILLING_INTERVALS } = require("../constants/subscription");

const checkoutSessionSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  planId: { type: mongoose.Schema.Types.ObjectId, ref: "Plan", required: true },
  planKey: { type: String, required: true, lowercase: true },
  planVersion: { type: Number, required: true, min: 1 },
  billingInterval: { type: String, required: true, enum: [BILLING_INTERVALS.MONTHLY, BILLING_INTERVALS.YEARLY] },
  currency: { type: String, required: true, uppercase: true },
  expectedAmountMinor: { type: Number, required: true, min: 1 },
  provider: { type: String, required: true, enum: ["razorpay"] },
  providerMode: { type: String, required: true, enum: ["test", "live"] },
  externalSubscriptionId: { type: String, default: null, index: true },
  status: { type: String, enum: Object.values(BILLING_CHECKOUT_STATUS), default: BILLING_CHECKOUT_STATUS.INITIATED, index: true },
  idempotencyKey: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: true },
  completedAt: { type: Date, default: null },
}, { timestamps: true });

checkoutSessionSchema.index({ organizationId: 1, idempotencyKey: 1 }, { unique: true });
checkoutSessionSchema.index({ provider: 1, providerMode: 1, externalSubscriptionId: 1 });

module.exports = mongoose.model("CheckoutSession", checkoutSessionSchema);
