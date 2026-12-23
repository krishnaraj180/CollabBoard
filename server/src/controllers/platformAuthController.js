const crypto = require("crypto");
const { z } = require("zod");
const User = require("../models/User");
const Session = require("../models/Session");
const PlatformAdministrator = require("../models/PlatformAdministrator");
const { AppError, asyncHandler } = require("../utils/errors");
const { env } = require("../config/env");
const { signPlatformToken, setPlatformCookie, clearPlatformCookie, readPlatformToken, verifyToken } = require("../utils/tokens");
const { recordPlatformAudit } = require("../services/platformAudit");

const loginSchema = z.object({ body: z.object({ email: z.string().email(), password: z.string().min(1).max(72) }).strict() });

function hashSessionId(value) { return crypto.createHash("sha256").update(value).digest("hex"); }

const login = asyncHandler(async (req, res) => {
  if (!env.platformAdminEnabled && !env.isTest) throw new AppError("Platform administration is disabled", 404);
  const email = req.body.email.trim().toLowerCase();
  const user = await User.findOne({ email }).select("+passwordHash +loginFailures +lockedUntil +platformRole");
  const admin = user && await PlatformAdministrator.findOne({ userId: user._id });
  const locked = user?.lockedUntil && user.lockedUntil > new Date();
  if (!user || !admin || admin.status !== "active" || locked || !(await user.matchesPassword(req.body.password))) throw new AppError("Invalid platform credentials", 401);
  const sid = crypto.randomUUID();
  await Session.create({ user: user._id, scope: "platform", sidHash: hashSessionId(sid), userAgent: req.get("user-agent") || "Unknown browser", ipAddress: req.ip || "Unknown location", expiresAt: new Date(Date.now() + env.platformAdminSessionTtlMinutes * 60 * 1000) });
  admin.lastLoginAt = new Date();
  await admin.save();
  setPlatformCookie(res, signPlatformToken(user._id, user.tokenVersion, sid));
  await recordPlatformAudit({ req, actorId: user._id, action: "platform.auth.login" });
  res.json({ user: { id: user._id, name: user.name, email: user.email }, role: admin.role, permissions: admin.permissions, mfaRequired: admin.mfaRequired });
});

const logout = asyncHandler(async (req, res) => {
  const token = readPlatformToken(req);
  if (token) {
    try {
      const payload = verifyToken(token);
      if (payload.sid) await Session.deleteOne({ user: payload.sub, scope: "platform", sidHash: hashSessionId(payload.sid) });
      if (payload.sub) await recordPlatformAudit({ req, actorId: payload.sub, action: "platform.auth.logout" });
    } catch { /* cookie is cleared below */ }
  }
  clearPlatformCookie(res);
  res.json({ ok: true });
});

const me = asyncHandler(async (req, res) => {
  res.json({ user: req.platformUser, role: req.platformAdmin.role, permissions: req.platformAdmin.permissions, mfaRequired: req.platformAdmin.mfaRequired });
});

module.exports = { loginSchema, login, logout, me };
