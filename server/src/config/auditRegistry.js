const ACTIONS = Object.freeze({
  "role.created": ["roleId", "permissionDiff"],
  "role.updated": ["roleId", "permissionDiff"],
  "role.deleted": ["roleId", "permissionDiff"],
  "role.assigned": ["roleId", "targetUserId"],
  "membership.invited": ["targetUserId", "role"],
  "membership.accepted": ["targetUserId", "role"],
  "membership.removed": ["targetUserId"],
  "membership.role_changed": ["targetUserId", "role"],
  "organization.settings_changed": ["changedFields"],
  "workspace.linked": ["workspaceId"],
  "workspace.unlinked": ["workspaceId"],
  "project.archived": ["projectId"],
  "project.restored": ["projectId"],
  "project.deleted": ["projectId"],
  "workflow.transitioned": ["projectId", "fromStage", "toStage", "action"],
  "auth.login": [],
  "auth.logout": [],
  "auth.session_revoked": ["targetSessionId"],
  "auth.sessions_revoked": [],
  "auth.password_changed": [],
  "super_admin.cross_tenant_access": ["resourceType", "resourceId", "route"],
  "audit.retention_cleanup": ["deletedCount", "retentionDays"],
});

function allowedMetadata(action) {
  return ACTIONS[action] || null;
}

module.exports = { ACTIONS, allowedMetadata };
