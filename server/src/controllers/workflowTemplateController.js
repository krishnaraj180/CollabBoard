const { z } = require("zod");
const mongoose = require("mongoose");
const WorkflowTemplate = require("../models/WorkflowTemplate");
const { AppError, asyncHandler } = require("../utils/errors");
const { requireOrganizationPermission } = require("../utils/organizationAccess");
const { validateWorkflowTemplate } = require("../services/workflowTemplateValidation");

const transitionSchema = z.object({
  action: z.string().trim().min(1).max(60),
  targetStage: z.string().trim().min(1).max(80),
  requiresNote: z.boolean().optional().default(false),
  requiresApproval: z.boolean().optional().default(false),
}).strict();
const gateSchema = z.object({
  type: z.enum(["no_tasks_in_columns", "no_open_bug_tasks", "all_milestones_complete", "required_fields_present"]),
  mode: z.enum(["warn", "block"]).default("block"),
  columnIds: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
}).strict();
const stageSchema = z.object({
  key: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  requiredPermission: z.string().trim().min(1).max(120),
  responsibleDepartment: z.string().trim().max(120).nullable().optional().default(null),
  slaHours: z.number().min(0).nullable().optional().default(null),
  reminderThresholdHours: z.number().min(0).nullable().optional().default(null),
  backupApproverRole: z.string().trim().max(80).nullable().optional().default(null),
  requiredFields: z.array(z.string().trim().min(1).max(80)).max(50).optional().default([]),
  allowedTransitions: z.array(transitionSchema).max(100).optional().default([]),
  gates: z.array(gateSchema).max(20).optional().default([]),
  optional: z.boolean().optional().default(false),
  skippable: z.boolean().optional().default(false),
  allowedRoles: z.array(z.string().trim().min(1).max(80)).max(100).optional().default([]),
}).strict();
const cloneSchema = z.object({
  sourceTemplateId: z.string().optional(),
  sourceTemplateKey: z.string().trim().min(1).max(100).optional(),
  key: z.string().trim().min(1).max(100).optional(),
  name: z.string().trim().min(1).max(120).optional(),
}).strict().refine((body) => body.sourceTemplateId || body.sourceTemplateKey, { message: "sourceTemplateId or sourceTemplateKey is required" });
const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  loopThreshold: z.number().int().min(1).max(100).optional(),
  changeRequestApprovalStage: z.string().trim().min(1).max(80).optional(),
  stages: z.array(stageSchema).min(1).max(100).optional(),
}).strict().refine((body) => body.name || body.stages, { message: "Provide a name or stages" });

function templateQuery(req, id) {
  return WorkflowTemplate.findOne({ _id: id, $or: [{ organizationId: null }, { organizationId: req.organization._id }] });
}

const list = asyncHandler(async (req, res) => {
  await requireOrganizationPermission(req.organization, req.user, "organization:read");
  const templates = await WorkflowTemplate.find({ $or: [{ organizationId: null }, { organizationId: req.organization._id }] }).sort({ isSystem: -1, key: 1, version: -1 });
  res.json({ templates });
});

const clone = asyncHandler(async (req, res) => {
  await requireOrganizationPermission(req.organization, req.user, "organization:update");
  const source = req.body.sourceTemplateId
    ? await templateQuery(req, req.body.sourceTemplateId)
    : await WorkflowTemplate.findOne({ organizationId: null, key: req.body.sourceTemplateKey }).sort({ version: -1 });
  if (!source) throw new AppError("Workflow template not found", 404);
  const key = req.body.key || `${source.key}_custom`;
  const exists = await WorkflowTemplate.exists({ organizationId: req.organization._id, key, version: 1 });
  if (exists) throw new AppError("A workflow template with this key already exists", 409);
  const template = await WorkflowTemplate.create({
    organizationId: req.organization._id,
    key,
    name: req.body.name || source.name,
    version: 1,
    loopThreshold: source.loopThreshold || 3,
    changeRequestApprovalStage: source.changeRequestApprovalStage,
    stages: source.stages.map((stage) => stage.toObject ? stage.toObject() : stage),
    sourceTemplateId: source._id,
    sourceTemplateKey: source.key,
    isSystem: false,
    readOnly: false,
    history: [{ version: 1, stages: source.stages, changedAt: new Date(), changedBy: req.user._id }],
  });
  validateWorkflowTemplate(template.toObject());
  res.status(201).json({ template });
});

const update = asyncHandler(async (req, res) => {
  await requireOrganizationPermission(req.organization, req.user, "organization:update");
  if (!mongoose.isValidObjectId(req.params.templateId)) throw new AppError("Workflow template not found", 404);
  const template = await WorkflowTemplate.findOne({ _id: req.params.templateId, organizationId: req.organization._id });
  if (!template || template.isSystem || template.readOnly) throw new AppError("Workflow template not found", 404);
  const nextStages = req.body.stages || template.stages;
  validateWorkflowTemplate({ ...template.toObject(), stages: nextStages, changeRequestApprovalStage: req.body.changeRequestApprovalStage || template.changeRequestApprovalStage });
  template.history.push({ version: template.version, stages: template.stages, changedAt: new Date(), changedBy: req.user._id });
  if (req.body.name) template.name = req.body.name;
  if (req.body.loopThreshold !== undefined) template.loopThreshold = req.body.loopThreshold;
  if (req.body.changeRequestApprovalStage) template.changeRequestApprovalStage = req.body.changeRequestApprovalStage;
  if (req.body.stages) template.stages = req.body.stages;
  template.version += 1;
  await template.save();
  res.json({ template });
});

module.exports = { cloneSchema, updateSchema, list, clone, update };
