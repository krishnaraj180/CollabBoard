const WorkflowDelegation = require("../models/WorkflowDelegation");
const Workspace = require("../models/Workspace");
const OrganizationMembership = require("../models/OrganizationMembership");

async function activeWorkflowDelegation({ workspaceId, projectId, delegateeId, permission, now = new Date() }) {
  const delegation = await WorkflowDelegation.findOne({
    workspaceId,
    delegateeId,
    permission,
    revokedAt: null,
    startsAt: { $lte: now },
    endsAt: { $gt: now },
    $or: [{ projectId: null }, { projectId }],
  }).sort({ projectId: -1, endsAt: 1 }).lean();
  if (!delegation) return null;
  const workspace = await Workspace.findById(workspaceId).select("organizationId members").lean();
  const active = workspace?.organizationId
    ? await OrganizationMembership.exists({ organizationId: workspace.organizationId, userId: delegation.delegatorId, status: "active" })
    : workspace?.members?.some((member) => String(member.user) === String(delegation.delegatorId));
  return active ? delegation : null;
}

module.exports = { activeWorkflowDelegation };
