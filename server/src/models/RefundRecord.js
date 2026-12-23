const mongoose = require("mongoose");

const refundRecordSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  paymentTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: "PaymentTransaction", required: true },
  externalRefundId: { type: String, default: null, trim: true },
  amountMinor: { type: Number, required: true, min: 1 },
  currency: { type: String, required: true, uppercase: true },
  reason: { type: String, default: "", maxlength: 500 },
  status: { type: String, enum: ["requested", "processed", "failed"], default: "requested" },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  processedAt: { type: Date, default: null },
}, { timestamps: true });

refundRecordSchema.index({ paymentTransactionId: 1, externalRefundId: 1 });

module.exports = mongoose.model("RefundRecord", refundRecordSchema);
