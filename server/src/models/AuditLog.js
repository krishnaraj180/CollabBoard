const mongoose = require("mongoose");

const ACTOR_TYPES = ["user", "super_admin", "system"];

const auditLogSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorType: { type: String, enum: ACTOR_TYPES, required: true },
    action: { type: String, required: true, trim: true, match: /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/ },
    targetType: { type: String, default: null, trim: true, maxlength: 80 },
    targetId: { type: mongoose.Schema.Types.ObjectId, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    ip: { type: String, default: null, maxlength: 64 },
    userAgent: { type: String, default: null, maxlength: 512 },
    requestId: { type: String, default: null, maxlength: 100 },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ organizationId: 1, createdAt: -1, _id: -1 });
auditLogSchema.index({ organizationId: 1, action: 1, createdAt: -1 });

function immutableError() {
  const error = new Error("Audit logs are immutable");
  error.status = 403;
  return error;
}

for (const hook of [
  "updateOne", "updateMany", "findOneAndUpdate", "replaceOne", "findOneAndReplace",
  "deleteOne", "deleteMany", "findOneAndDelete", "remove",
]) {
  auditLogSchema.pre(hook, function blockAuditMutation(next) {
    next(immutableError());
  });
}

module.exports = mongoose.model("AuditLog", auditLogSchema);
