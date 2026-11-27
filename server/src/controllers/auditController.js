const { z } = require("zod");
const AuditLog = require("../models/AuditLog");
const { asyncHandler } = require("../utils/errors");
const { requirePermission } = require("../services/tenantAccess");

const querySchema = z.object({
  params: z.object({ id: z.string() }),
  query: z.object({
    cursor: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    actorId: z.string().optional(),
    action: z.string().regex(/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/).optional(),
    targetId: z.string().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  }).strict(),
});

function decodeCursor(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!parsed.createdAt || !parsed.id) throw new Error("invalid cursor");
    return { createdAt: new Date(parsed.createdAt), id: parsed.id };
  } catch {
    const error = new Error("Invalid audit cursor");
    error.status = 400;
    throw error;
  }
}

function encodeCursor(entry) {
  return Buffer.from(JSON.stringify({ createdAt: entry.createdAt.toISOString(), id: String(entry._id) })).toString("base64url");
}

const list = asyncHandler(async (req, res) => {
  await requirePermission("audit.read", req.organization, req.user);
  const query = { organizationId: req.organization._id };
  if (req.query.actorId) query.actorId = req.query.actorId;
  if (req.query.action) query.action = req.query.action;
  if (req.query.targetId) query.targetId = req.query.targetId;
  if (req.query.from || req.query.to) query.createdAt = {};
  if (req.query.from) query.createdAt.$gte = req.query.from;
  if (req.query.to) query.createdAt.$lte = req.query.to;
  const cursor = decodeCursor(req.query.cursor);
  if (cursor) {
    query.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
    ];
  }
  const entries = await AuditLog.find(query).sort({ createdAt: -1, _id: -1 }).limit(req.query.limit + 1).lean();
  const hasMore = entries.length > req.query.limit;
  const page = hasMore ? entries.slice(0, req.query.limit) : entries;
  res.json({ entries: page, nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null });
});

module.exports = { querySchema, list };
