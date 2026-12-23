const mongoose = require("mongoose");
const { BILLING_EVENT_STATUS } = require("../constants/billing");

const billingWebhookEventSchema = new mongoose.Schema({
  provider: { type: String, required: true, enum: ["razorpay"] },
  providerMode: { type: String, required: true, enum: ["test", "live"] },
  externalEventId: { type: String, required: true, trim: true },
  eventType: { type: String, required: true, trim: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null, index: true },
  externalSubscriptionId: { type: String, default: null },
  processingStatus: { type: String, enum: Object.values(BILLING_EVENT_STATUS), default: BILLING_EVENT_STATUS.RECEIVED },
  processingAttempts: { type: Number, min: 0, default: 0 },
  receivedAt: { type: Date, default: Date.now },
  processedAt: { type: Date, default: null },
  nextRetryAt: { type: Date, default: null },
  lastErrorCode: { type: String, default: null },
  payloadHash: { type: String, required: true },
  payload: { type: mongoose.Schema.Types.Mixed, select: false, default: undefined },
}, { timestamps: true });

billingWebhookEventSchema.index({ provider: 1, providerMode: 1, externalEventId: 1 }, { unique: true });

module.exports = mongoose.model("BillingWebhookEvent", billingWebhookEventSchema);
