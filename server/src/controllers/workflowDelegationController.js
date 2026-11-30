const { z } = require("zod");
const mongoose = require("mongoose");
const Project = require("../models/Project");
const OrganizationMembership = require("../models/OrganizationMembership");
const WorkflowDelegation = require("../models/WorkflowDelegation");
const { AppError, asyncHandler } = require("../utils/errors");
const { loadTenantResource } = require("../services/tenantAccess");
const { memberOf, getMemberUserId, hasPermission } = require("../utils/access");
const { hasWorkflowPermission } = require("../config/workflowPermissions");
const { recordAuditEvent } = require("../services/audit");

const createSchema = z.object({
  params: z.object({ id: z.string() }).strict(),
  body: z.object({
    delegateeId: z.string(),
    permission: z.string().trim().min(1).max(120),
    scope: z.enum(["workspace", "project"]).default("project"),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  }).strict(),
  query: z.object({}).strict(),
}).strict();

const revokeSchema = z.object({ params: z.object({ id: z.string(), delegationId: z.string() }).strict(), body: z.object({}).strict().optional().default({}), query: z.object({}).strict() }).strict();

function parseWorkflowPermission(permission) {
  const match = /^workflow:([^:]+):([^:]+)$/.exec(permission);
  if (!match) throw new AppError("Delegation permission must be a workflow stage permission", 400);
  return match.slice(1);
}

async function loadProjectResource(req) {
  const project = await loadTenantResource(Project, req.params.id, req.user, { populate: "workspace", route: req.originalUrl });
  const workspace = project.workspace;
  if (!workspace) throw new AppError("Project not found", 404);
  const membership = memberOf(workspace, req.user._id);
  const orgMembership = workspace.organizationId ? await OrganizationMembership.findOne({ organizationId: workspace.organizationId, userId: req.user._id, status: "active" }).lean() : null;
  if (!membership && !orgMembership && req.user.platformRole !== "super_admin") throw new AppError("Project not found", 404);
  return { project, workspace, membership, orgMembership };
}

const create = asyncHandler(async (req, res) => {
  const { project, workspace, membership, orgMembership } = await loadProjectResource(req);
  if (!mongoose.isValidObjectId(req.body.delegateeId)) throw new AppError("Delegatee not found", 404);
  const [stage, action] = parseWorkflowPermission(req.body.permission);
  const delegatorHasPermission = hasWorkflowPermission(membership?.role, stage, action) || hasPermission(membership?.role, req.body.permission) || ["organization_admin", "organization_owner"].includes(orgMembership?.role);
  if (!delegatorHasPermission) throw new AppError("You cannot delegate a permission you do not hold", 403);
  if (new Date(req.body.endsAt) <= new Date(req.body.startsAt)) throw new AppError("Delegation end must be after its start", 400);
  const delegateeIsMember = workspace.members.some((item) => getMemberUserId(item) === String(req.body.delegateeId)) || Boolean(workspace.organizationId && await OrganizationMembership.exists({ organizationId: workspace.organizationId, userId: req.body.delegateeId, status: "active" }));
  if (!delegateeIsMember) throw new AppError("Delegatee must belong to the workspace", 400);
  const delegation = await WorkflowDelegation.create({ organizationId: workspace.organizationId || null, workspaceId: workspace._id, projectId: req.body.scope === "workspace" ? null : project._id, delegatorId: req.user._id, delegateeId: req.body.delegateeId, permission: req.body.permission, startsAt: new Date(req.body.startsAt), endsAt: new Date(req.body.endsAt) });
  res.status(201).json({ delegation });
});

const revoke = asyncHandler(async (req, res) => {
  const { project, workspace } = await loadProjectResource(req);
  if (!mongoose.isValidObjectId(req.params.delegationId)) throw new AppError("Delegation not found", 404);
  const delegation = await WorkflowDelegation.findOneAndUpdate({ _id: req.params.delegationId, workspaceId: workspace._id, $or: [{ projectId: null }, { projectId: project._id }], delegatorId: req.user._id, revokedAt: null }, { $set: { revokedAt: new Date() } }, { new: true });
  if (!delegation) throw new AppError("Delegation not found", 404);
  res.json({ delegation });
});

module.exports = { createSchema, revokeSchema, create, revoke, parseWorkflowPermission };
