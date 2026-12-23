const mongoose = require("mongoose");

const platformAuditLogSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  action: { type: String, required: true, trim: true, maxlength: 120 },
  targetType: { type: String, default: null, maxlength: 80 },
  targetId: { type: mongoose.Schema.Types.ObjectId, default: null },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  ip: { type: String, default: null, maxlength: 100 },
  userAgent: { type: String, default: null, maxlength: 300 },
  requestId: { type: String, default: null, maxlength: 100 },
}, { timestamps: true });

platformAuditLogSchema.index({ createdAt: -1, _id: -1 });
platformAuditLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model("PlatformAuditLog", platformAuditLogSchema);
