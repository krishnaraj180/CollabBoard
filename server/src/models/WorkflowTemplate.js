const mongoose = require("mongoose");

const transitionSchema = new mongoose.Schema({
  action: { type: String, required: true, trim: true, maxlength: 60 },
  targetStage: { type: String, required: true, trim: true, maxlength: 80 },
  requiresNote: { type: Boolean, default: false },
  requiresApproval: { type: Boolean, default: false },
}, { _id: false });

const gateSchema = new mongoose.Schema({
  type: { type: String, enum: ["no_tasks_in_columns", "no_open_bug_tasks", "all_milestones_complete", "required_fields_present"], required: true },
  mode: { type: String, enum: ["warn", "block"], required: true, default: "block" },
  columnIds: { type: [String], default: [] },
}, { _id: false });

const stageSchema = new mongoose.Schema({
  key: { type: String, required: true, trim: true, maxlength: 80 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  requiredPermission: { type: String, required: true, trim: true, maxlength: 120 },
  responsibleDepartment: { type: String, default: null, trim: true, maxlength: 120 },
  slaHours: { type: Number, min: 0, default: null },
  reminderThresholdHours: { type: Number, min: 0, default: null },
  backupApproverRole: { type: String, default: null, trim: true, maxlength: 80 },
  requiredFields: { type: [String], default: [] },
  allowedTransitions: { type: [transitionSchema], default: [] },
  gates: { type: [gateSchema], default: [] },
  optional: { type: Boolean, default: false },
  skippable: { type: Boolean, default: false },
  allowedRoles: { type: [String], default: [] },
}, { _id: false });

const historySchema = new mongoose.Schema({
  version: { type: Number, required: true },
  stages: { type: [stageSchema], required: true },
  changedAt: { type: Date, required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { _id: false });

const workflowTemplateSchema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null, index: true },
  key: { type: String, required: true, trim: true, maxlength: 100 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  version: { type: Number, required: true, min: 1, default: 1 },
  loopThreshold: { type: Number, min: 1, default: 3 },
  changeRequestApprovalStage: { type: String, default: "executive_review", trim: true, maxlength: 80 },
  stages: { type: [stageSchema], required: true, validate: [(value) => value.length > 0, "A workflow template requires at least one stage"] },
  isSystem: { type: Boolean, default: false, immutable: true },
  readOnly: { type: Boolean, default: false, immutable: true },
  sourceTemplateId: { type: mongoose.Schema.Types.ObjectId, ref: "WorkflowTemplate", default: null },
  sourceTemplateKey: { type: String, default: null, trim: true, maxlength: 100 },
  history: { type: [historySchema], default: [] },
}, { timestamps: true });

workflowTemplateSchema.index({ organizationId: 1, key: 1, version: 1 }, { unique: true });
workflowTemplateSchema.index({ organizationId: 1, key: 1, isSystem: 1 });

module.exports = mongoose.model("WorkflowTemplate", workflowTemplateSchema);
module.exports.transitionSchema = transitionSchema;
module.exports.gateSchema = gateSchema;
module.exports.stageSchema = stageSchema;
