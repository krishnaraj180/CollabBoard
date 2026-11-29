const mongoose = require("mongoose");

const workflowTransitionRequestSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
  idempotencyKey: { type: String, required: true, trim: true, maxlength: 200 },
  fromVersion: { type: Number, required: true },
  toVersion: { type: Number, required: true },
  stage: { type: String, required: true },
  action: { type: String, required: true },
}, { timestamps: true });

workflowTransitionRequestSchema.index({ projectId: 1, idempotencyKey: 1 }, { unique: true });

module.exports = mongoose.model("WorkflowTransitionRequest", workflowTransitionRequestSchema);
