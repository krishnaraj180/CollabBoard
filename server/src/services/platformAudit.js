const PlatformAuditLog = require("../models/PlatformAuditLog");

async function recordPlatformAudit({ req, actorId, action, targetType = null, targetId = null, metadata = {} }) {
  return PlatformAuditLog.create({
    actorId,
    action,
    targetType,
    targetId,
    metadata,
    ip: req?.ip || null,
    userAgent: req?.get?.("user-agent") || null,
    requestId: req?.id || null,
  });
}

module.exports = { recordPlatformAudit };
