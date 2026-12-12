const { connectDb, disconnectDb } = require("../config/db");
const AuditLog = require("../models/AuditLog");
const { recordAuditEvent } = require("../services/audit");

async function main() {
  const retentionDays = Number(process.env.AUDIT_RETENTION_DAYS || 365);
  if (!Number.isInteger(retentionDays) || retentionDays < 1) throw new Error("AUDIT_RETENTION_DAYS must be a positive integer");
  const before = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const organizations = await AuditLog.distinct("organizationId", { createdAt: { $lt: before } });
  let total = 0;
  for (const organizationId of organizations) {
    const result = await AuditLog.collection.deleteMany({ organizationId, createdAt: { $lt: before } });
    total += result.deletedCount || 0;
    await recordAuditEvent({ organizationId }, {
      action: "audit.retention_cleanup",
      metadata: { deletedCount: result.deletedCount || 0, retentionDays },
    });
  }
  console.log(JSON.stringify({ event: "audit.retention_cleanup.completed", deletedCount: total, retentionDays, before: before.toISOString() }));
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "audit.retention_cleanup.failed", error: error.message }));
  process.exitCode = 1;
}).finally(disconnectDb);
