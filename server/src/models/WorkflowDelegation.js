const mongoose = require("mongoose");

const workflowDelegationSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null, index: true },
  delegatorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  delegateeId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  permission: { type: String, required: true, trim: true, maxlength: 120 },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });

workflowDelegationSchema.index({ workspaceId: 1, projectId: 1, delegateeId: 1, permission: 1, endsAt: 1 });

module.exports = mongoose.model("WorkflowDelegation", workflowDelegationSchema);
