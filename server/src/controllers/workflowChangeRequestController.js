const { z } = require("zod");
const mongoose = require("mongoose");
const Project = require("../models/Project");
const WorkflowTemplate = require("../models/WorkflowTemplate");
const WorkflowChangeRequest = require("../models/WorkflowChangeRequest");
const Activity = require("../models/Activity");
const Organization = require("../models/Organization");
const { AppError, asyncHandler } = require("../utils/errors");
const { loadTenantResource } = require("../services/tenantAccess");
const { memberOf, isManager } = require("../utils/access");
const { organizationMemberOf } = require("../utils/organizationAccess");
const { recordAuditEvent } = require("../services/audit");

const createSchema = z.object({
  params: z.object({ id: z.string() }).strict(),
  body: z.object({
    type: z.enum(["scope", "budget", "scope_and_budget"]),
    requestedScope: z.string().max(4000).nullable().optional(),
    requestedBudget: z.number().min(0).nullable().optional(),
    note: z.string().trim().min(1).max(2000),
  }).strict(),
  query: z.object({}).strict(),
}).strict();

const decisionSchema = z.object({
  params: z.object({ id: z.string(), changeRequestId: z.string() }).strict(),
  body: z.object({ action: z.enum(["approve", "reject"]), note: z.string().max(2000).optional().default("") }).strict(),
  query: z.object({}).strict(),
}).strict();

async function loadProjectResource(req) {
  const project = await loadTenantResource(Project, req.params.id, req.user, { populate: "workspace", route: req.originalUrl });
  if (!project.workspace) throw new AppError("Project not found", 404);
  const membership = memberOf(project.workspace, req.user._id);
  const organizationMembership = project.workspace.organizationId ? await organizationMemberOf(await Organization.findById(project.workspace.organizationId), req.user._id) : null;
  if (!membership && !organizationMembership && req.user.platformRole !== "super_admin") throw new AppError("Project not found", 404);
  return { project, workspace: project.workspace, membership, organizationMembership };
}

function canRequest(membership, organizationMembership) {
  return Boolean(membership && (isManager(membership.role) || ["owner", "admin", "project_manager"].includes(membership.role))) || ["organization_owner", "organization_admin", "project_manager"].includes(organizationMembership?.role);
}

function canApprove(membership, organizationMembership) {
  return Boolean(membership && ["owner", "admin", "project_manager"].includes(membership.role)) || ["organization_owner", "organization_admin", "project_manager"].includes(organizationMembership?.role);
}

const create = asyncHandler(async (req, res) => {
  const { project, workspace, membership, organizationMembership } = await loadProjectResource(req);
  if (!canRequest(membership, organizationMembership)) throw new AppError("Only project leadership can request a change", 403);
  if (req.body.type === "scope" && req.body.requestedScope == null) throw new AppError("requestedScope is required", 400);
  if (req.body.type === "budget" && req.body.requestedBudget == null) throw new AppError("requestedBudget is required", 400);
  if (req.body.type === "scope_and_budget" && (req.body.requestedScope == null || req.body.requestedBudget == null)) throw new AppError("Scope and budget are required", 400);
  const template = project.workflowTemplateId ? await WorkflowTemplate.findOne({ _id: project.workflowTemplateId, $or: [{ organizationId: null }, { organizationId: workspace.organizationId }] }).lean() : null;
  const approvalStage = template?.changeRequestApprovalStage || "executive_review";
  if (!template?.stages?.some((stage) => stage.key === approvalStage)) throw new AppError("Workflow template has no valid change-request approval stage", 409);
  const changeRequest = await WorkflowChangeRequest.create({ organizationId: workspace.organizationId || null, workspaceId: workspace._id, projectId: project._id, requestedBy: req.user._id, type: req.body.type, requestedScope: req.body.requestedScope ?? null, requestedBudget: req.body.requestedBudget ?? null, note: req.body.note, projectStageAtRequest: project.workflowStage, approvalStage });
  res.status(201).json({ changeRequest });
});

const list = asyncHandler(async (req, res) => {
  const { project } = await loadProjectResource(req);
  const changeRequests = await WorkflowChangeRequest.find({ projectId: project._id }).sort({ createdAt: -1 });
  res.json({ changeRequests });
});

const decide = asyncHandler(async (req, res) => {
  const { project, workspace, membership, organizationMembership } = await loadProjectResource(req);
  if (!canApprove(membership, organizationMembership)) throw new AppError("Only project approvers can decide change requests", 403);
  if (!mongoose.isValidObjectId(req.params.changeRequestId)) throw new AppError("Change request not found", 404);
  const session = await mongoose.startSession();
  let changeRequest;
  try {
    await session.withTransaction(async () => {
      changeRequest = await WorkflowChangeRequest.findOne({ _id: req.params.changeRequestId, projectId: project._id, status: "pending" }).session(session);
      if (!changeRequest) throw new AppError("Change request not found", 404);
      changeRequest.status = req.body.action === "approve" ? "approved" : "rejected";
      changeRequest.decidedBy = req.user._id;
      changeRequest.decidedAt = new Date();
      changeRequest.decisionNote = req.body.note;
      await changeRequest.save({ session });
      if (req.body.action === "approve") {
        const update = { $inc: { version: 1 } };
        if (["scope", "scope_and_budget"].includes(changeRequest.type)) update.$set = { ...(update.$set || {}), scope: changeRequest.requestedScope };
        if (["budget", "scope_and_budget"].includes(changeRequest.type)) update.$set = { ...(update.$set || {}), budget: changeRequest.requestedBudget };
        await Project.updateOne({ _id: project._id, version: project.version }, update).session(session);
      }
      await Activity.create([{ organizationId: workspace.organizationId || null, workspace: workspace._id, project: project._id, actor: req.user._id, action: `workflow.change_request.${changeRequest.status}`, summary: `${req.body.action}d a ${changeRequest.type} change request for ${project.name}` }], { session });
      if (workspace.organizationId) {
        const organization = await Organization.findById(workspace.organizationId).session(session);
        await recordAuditEvent({ req, user: req.user, organization }, { action: "workflow.change_request_decided", targetType: "WorkflowChangeRequest", targetId: changeRequest._id, metadata: { projectId: project._id, changeRequestId: changeRequest._id, action: req.body.action } }, { session });
      }
    });
  } finally {
    await session.endSession();
  }
  res.json({ changeRequest });
});

module.exports = { createSchema, decisionSchema, create, list, decide };
