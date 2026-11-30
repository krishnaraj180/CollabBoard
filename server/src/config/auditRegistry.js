const ACTIONS = Object.freeze({
  "role.created": ["roleId", "permissionDiff"],
  "role.updated": ["roleId", "permissionDiff"],
  "role.deleted": ["roleId", "permissionDiff"],
  "role.assigned": ["roleId", "targetUserId"],
  "membership.invited": ["targetUserId", "role"],
  "membership.accepted": ["targetUserId", "role"],
  "membership.removed": ["targetUserId"],
  "membership.role_changed": ["targetUserId", "role"],
  "membership.suspended": ["targetUserId"],
  "membership.reinstated": ["targetUserId"],
  "membership.invitation_resent": ["targetUserId", "role"],
  "membership.invitation_revoked": ["targetUserId"],
  "organization.suspended": [],
  "organization.reinstated": [],
  "organization.settings_changed": ["changedFields"],
  "workspace.linked": ["workspaceId"],
  "workspace.unlinked": ["workspaceId"],
  "project.archived": ["projectId"],
  "project.restored": ["projectId"],
  "project.deleted": ["projectId"],
  "workflow.transitioned": ["projectId", "fromStage", "toStage", "action"],
  "workflow.gate_blocked": ["projectId", "stage", "failures"],
  "workflow.deadline_reminder": ["projectId", "stage"],
  "workflow.deadline_escalated": ["projectId", "stage", "approverId"],
  "workflow.delegated_transition": ["projectId", "fromStage", "toStage", "action", "delegatorId", "delegateeId"],
  "workflow.change_request_decided": ["projectId", "changeRequestId", "action"],
  "auth.login": [],
  "auth.logout": [],
  "auth.session_revoked": ["targetSessionId"],
  "auth.sessions_revoked": [],
  "auth.password_changed": [],
  "super_admin.cross_tenant_access": ["resourceType", "resourceId", "route"],
  "super_admin.proposal_decision": ["proposalId", "action", "reason"],
  "audit.retention_cleanup": ["deletedCount", "retentionDays"],
});

function allowedMetadata(action) {
  return ACTIONS[action] || null;
}

module.exports = { ACTIONS, allowedMetadata };
