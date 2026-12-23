const mongoose = require("mongoose");

const billingProfileSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, unique: true },
  legalName: { type: String, default: "", trim: true, maxlength: 160 },
  billingEmail: { type: String, default: "", trim: true, lowercase: true, maxlength: 254 },
  billingPhone: { type: String, default: "", trim: true, maxlength: 40 },
  billingAddress: {
    line1: { type: String, default: "", maxlength: 160 },
    line2: { type: String, default: "", maxlength: 160 },
    city: { type: String, default: "", maxlength: 80 },
    state: { type: String, default: "", maxlength: 80 },
    postalCode: { type: String, default: "", maxlength: 20 },
    country: { type: String, default: "IN", maxlength: 2 },
  },
  taxInformation: {
    gstin: { type: String, default: "", trim: true, uppercase: true, maxlength: 20 },
    registrationType: { type: String, default: "", maxlength: 40 },
  },
  provider: {
    name: { type: String, default: null },
    customerId: { type: String, default: null },
  },
}, { timestamps: true });

module.exports = mongoose.model("BillingProfile", billingProfileSchema);
