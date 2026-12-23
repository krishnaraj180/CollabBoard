const mongoose = require("mongoose");

const billingInvoiceSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: "Subscription", default: null },
  paymentTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: "PaymentTransaction", default: null },
  invoiceNumber: { type: String, required: true, trim: true },
  externalInvoiceId: { type: String, default: null, trim: true },
  currency: { type: String, required: true, uppercase: true },
  subtotalMinor: { type: Number, required: true, min: 0 },
  discountMinor: { type: Number, min: 0, default: 0 },
  taxMinor: { type: Number, min: 0, default: 0 },
  totalMinor: { type: Number, required: true, min: 0 },
  billingPeriodStart: { type: Date, default: null },
  billingPeriodEnd: { type: Date, default: null },
  sellerSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
  customerSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
  lineItems: { type: [mongoose.Schema.Types.Mixed], default: [] },
  taxBreakdown: { type: [mongoose.Schema.Types.Mixed], default: [] },
  status: { type: String, enum: ["issued", "paid", "void"], default: "issued" },
  issuedAt: { type: Date, default: Date.now },
  paidAt: { type: Date, default: null },
}, { timestamps: true });

billingInvoiceSchema.index({ organizationId: 1, invoiceNumber: 1 }, { unique: true });
billingInvoiceSchema.index({ organizationId: 1, createdAt: -1 });

module.exports = mongoose.model("BillingInvoice", billingInvoiceSchema);
