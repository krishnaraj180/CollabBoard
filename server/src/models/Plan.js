const mongoose = require("mongoose");

const planLimitsSchema = new mongoose.Schema({
  seats: { type: Number, min: 1, default: null },
  projects: { type: Number, min: 1, default: null },
  storageBytes: { type: Number, min: 0, default: null },
  customWorkflows: { type: Number, min: 0, default: 0 },
  auditRetentionDays: { type: Number, min: 1, default: null },
  automations: { type: Number, min: 0, default: 0 },
}, { _id: false });

const planSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  limits: { type: planLimitsSchema, required: true },
  features: { type: [String], default: [] },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model("Plan", planSchema);
module.exports.planLimitsSchema = planLimitsSchema;
