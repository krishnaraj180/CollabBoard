const mongoose = require("mongoose");

const PROJECT_STATUSES = ["planning", "active", "on_hold", "completed", "cancelled"];
const WORKFLOW_STAGES = [
  "business_approval",
  "technical_review",
  "project_setup",
  "team_assignment",
  "design",
  "development",
  "code_review",
  "qa_testing",
  "bug_fixing",
  "deployment",
  "production_release",
  "marketing_launch",
  "finance_review",
  "delivery_review",
  "executive_review",
  "on_hold",
  "cancelled",
  "completed",
];

const columnSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    order: { type: Number, required: true },
    done: { type: Boolean, default: false },
  },
  { _id: false }
);

const workflowEntrySchema = new mongoose.Schema(
  {
    stage: { type: String, enum: WORKFLOW_STAGES, required: true },
    action: { type: String, required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    note: { type: String, default: "", maxlength: 1000 },
  },
  { timestamps: true }
);

const departmentAssignmentSchema = new mongoose.Schema(
  {
    department: { type: String, required: true, trim: true, maxlength: 60 },
    teamLead: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { _id: false }
);

const workflowDeadlineSchema = new mongoose.Schema({
  stage: { type: String, default: null },
  enteredAt: { type: Date, default: null },
  reminderSentAt: { type: Date, default: null },
  escalatedAt: { type: Date, default: null },
}, { _id: false });

const projectMilestoneSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "", maxlength: 1000 },
    dueDate: { type: Date },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

const projectSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    clientName: { type: String, default: "", trim: true, maxlength: 120 },
    description: { type: String, default: "", maxlength: 400 },
    quotation: { type: Number, min: 0, default: null },
    currency: { type: String, default: "INR", trim: true, uppercase: true, maxlength: 3 },
    startDate: { type: Date },
    columns: {
      type: [columnSchema],
      default: [
        { id: "backlog", title: "Backlog", order: 0 },
        { id: "todo", title: "To do", order: 1 },
        { id: "doing", title: "In progress", order: 2 },
        { id: "review", title: "Review", order: 3 },
        { id: "done", title: "Done", order: 4, done: true },
      ],
    },
    status: { type: String, enum: PROJECT_STATUSES, default: "active" },
    dueDate: { type: Date },
    completedAt: { type: Date },
    archivedAt: { type: Date, default: null, index: true },
    archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    projectManager: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    scope: { type: String, default: "", maxlength: 4000 },
    budget: { type: Number, min: 0, default: null },
    milestones: { type: [String], default: [] },
    projectMilestones: { type: [projectMilestoneSchema], default: [] },
    departmentAssignments: { type: [departmentAssignmentSchema], default: [] },
    workflowStage: { type: String, enum: WORKFLOW_STAGES, default: "business_approval" },
    workflowTemplateId: { type: mongoose.Schema.Types.ObjectId, ref: "WorkflowTemplate", default: null, index: true },
    workflowTemplateVersion: { type: Number, default: 1, min: 1 },
    version: { type: Number, default: 0, min: 0 },
    reviewLoopCount: { type: Number, default: 0, min: 0 },
    qaLoopCount: { type: Number, default: 0, min: 0 },
    bugFixLoopCount: { type: Number, default: 0, min: 0 },
    workflowStuck: { type: Boolean, default: false },
    workflowStuckReason: { type: String, default: "", maxlength: 300 },
    workflowDeadline: { type: workflowDeadlineSchema, default: () => ({}) },
    workflowHistory: { type: [workflowEntrySchema], default: [] },
    proposal: { type: mongoose.Schema.Types.ObjectId, ref: "ProjectProposal", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

projectSchema.index(
  { proposal: 1, workspace: 1 },
  { unique: true, partialFilterExpression: { proposal: { $type: "objectId" } } }
);
projectSchema.index({ workspace: 1, archivedAt: 1, createdAt: -1 });

module.exports = mongoose.model("Project", projectSchema);
module.exports.PROJECT_STATUSES = PROJECT_STATUSES;
module.exports.WORKFLOW_STAGES = WORKFLOW_STAGES;
