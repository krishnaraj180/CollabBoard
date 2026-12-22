const mongoose = require("mongoose");

const organizationUsageSchema = new mongoose.Schema({
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    required: true,
    unique: true,
  },
  resources: {
    activeSeats: { type: Number, min: 0, default: 0 },
    reservedSeats: { type: Number, min: 0, default: 0 },
    workspaces: { type: Number, min: 0, default: 0 },
    projects: { type: Number, min: 0, default: 0 },
    departments: { type: Number, min: 0, default: 0 },
    locations: { type: Number, min: 0, default: 0 },
    storageBytes: { type: Number, min: 0, default: 0 },
  },
  meteredUsage: {
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },
    aiRequests: { type: Number, min: 0, default: 0 },
  },
  lastReconciledAt: { type: Date, default: null },
  version: { type: Number, default: 1, min: 1 },
}, { timestamps: true });

module.exports = mongoose.model("OrganizationUsage", organizationUsageSchema);
