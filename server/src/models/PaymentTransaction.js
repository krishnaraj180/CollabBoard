const mongoose = require("mongoose");
const { PAYMENT_STATUS } = require("../constants/billing");

const paymentTransactionSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: "Subscription", default: null },
  checkoutSessionId: { type: mongoose.Schema.Types.ObjectId, ref: "CheckoutSession", default: null },
  provider: { type: String, required: true, enum: ["razorpay"] },
  providerMode: { type: String, required: true, enum: ["test", "live"] },
  externalPaymentId: { type: String, required: true, trim: true },
  externalSubscriptionId: { type: String, default: null, trim: true },
  externalInvoiceId: { type: String, default: null, trim: true },
  amountMinor: { type: Number, required: true, min: 0 },
  currency: { type: String, required: true, uppercase: true },
  status: { type: String, enum: Object.values(PAYMENT_STATUS), required: true },
  paymentMethod: { type: String, default: null },
  capturedAt: { type: Date, default: null },
  failureCode: { type: String, default: null },
  refundedAmountMinor: { type: Number, min: 0, default: 0 },
  providerState: { type: mongoose.Schema.Types.Mixed, select: false, default: undefined },
}, { timestamps: true });

paymentTransactionSchema.index({ provider: 1, providerMode: 1, externalPaymentId: 1 }, { unique: true });
paymentTransactionSchema.index({ organizationId: 1, createdAt: -1 });

module.exports = mongoose.model("PaymentTransaction", paymentTransactionSchema);
