const mongoose = require("mongoose");
const { PLATFORM_ROLES, ROLE_PERMISSIONS } = require("../constants/platformAdmin");

const platformAdministratorSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  role: { type: String, enum: Object.values(PLATFORM_ROLES), required: true, default: PLATFORM_ROLES.AUDITOR },
  permissions: { type: [String], default: [] },
  status: { type: String, enum: ["active", "suspended", "revoked"], default: "active", index: true },
  mfaRequired: { type: Boolean, default: true },
  lastLoginAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true });

platformAdministratorSchema.pre("validate", function applyRolePermissions(next) {
  if (!this.permissions?.length) this.permissions = ROLE_PERMISSIONS[this.role] || [];
  next();
});

platformAdministratorSchema.index({ role: 1, status: 1 });

module.exports = mongoose.model("PlatformAdministrator", platformAdministratorSchema);
