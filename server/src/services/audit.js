const AuditLog = require("../models/AuditLog");
const { allowedMetadata } = require("../config/auditRegistry");

function id(value) {
  return value?._id || value || null;
}

function redactMetadata(action, metadata = {}) {
  const fields = allowedMetadata(action);
  if (!fields) throw new Error(`Unknown audit action: ${action}`);
  return Object.fromEntries(fields.filter((field) => Object.prototype.hasOwnProperty.call(metadata, field))
    .map((field) => [field, metadata[field]]));
}

function organizationIdFromContext(ctx = {}) {
  return id(ctx.organization || ctx.resource?.organizationId || ctx.resource?.workspace?.organizationId || ctx.organizationId);
}

async function recordAuditEvent(ctx = {}, event = {}, options = {}) {
  try {
    const organizationId = organizationIdFromContext(ctx);
    if (!organizationId) throw new Error("Audit event requires a server-side organization resource");
    const actor = ctx.user || ctx.actor || null;
    const actorType = actor?.platformRole === "super_admin" ? "super_admin" : (actor ? "user" : "system");
    const metadata = redactMetadata(event.action, event.metadata);
    const document = {
      organizationId,
      actorId: actor?._id || event.actorId || null,
      actorType,
      action: event.action,
      targetType: event.targetType || null,
      targetId: event.targetId || null,
      metadata,
      ip: ctx.req?.ip || null,
      userAgent: ctx.req?.get?.("user-agent") || null,
      requestId: ctx.req?.id || null,
    };
    return await AuditLog.create([document], options.session ? { session: options.session } : undefined);
  } catch (error) {
    console.error(JSON.stringify({ event: "audit.write_failed", requestId: ctx.req?.id || null, action: event.action || null, error: error.message }));
    return null;
  }
}

module.exports = { recordAuditEvent, redactMetadata, organizationIdFromContext };
