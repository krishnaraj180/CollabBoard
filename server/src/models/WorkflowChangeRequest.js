const mongoose = require("mongoose");

const workflowChangeRequestSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  type: { type: String, enum: ["scope", "budget", "scope_and_budget"], required: true },
  requestedScope: { type: String, default: null, maxlength: 4000 },
  requestedBudget: { type: Number, min: 0, default: null },
  note: { type: String, required: true, maxlength: 2000 },
  projectStageAtRequest: { type: String, required: true },
  approvalStage: { type: String, required: true },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  decidedAt: { type: Date, default: null },
  decisionNote: { type: String, default: "", maxlength: 2000 },
}, { timestamps: true });

workflowChangeRequestSchema.index({ projectId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("WorkflowChangeRequest", workflowChangeRequestSchema);
