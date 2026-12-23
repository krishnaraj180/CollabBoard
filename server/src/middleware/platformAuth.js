const crypto = require("crypto");
const PlatformAdministrator = require("../models/PlatformAdministrator");
const User = require("../models/User");
const Session = require("../models/Session");
const { AppError, asyncHandler } = require("../utils/errors");
const { readPlatformToken, verifyToken, clearPlatformCookie } = require("../utils/tokens");
const { PLATFORM_ROLES } = require("../constants/platformAdmin");

const requirePlatformAuth = asyncHandler(async (req, res, next) => {
  const token = readPlatformToken(req);
  if (!token) throw new AppError("Platform authentication required", 401);
  let payload;
  try { payload = verifyToken(token); } catch { clearPlatformCookie(res); throw new AppError("Invalid or expired platform session", 401); }
  if (payload.scope !== "platform" || payload.aud !== "collabboard-platform-admin") {
    clearPlatformCookie(res);
    throw new AppError("Invalid platform session", 401);
  }
  const admin = await PlatformAdministrator.findOne({ userId: payload.sub }).lean();
  if (!admin || admin.status !== "active") { clearPlatformCookie(res); throw new AppError("Platform access is not active", 403); }
  const user = await User.findById(payload.sub).select("name email tokenVersion emailVerifiedAt").lean();
  if (!user || user.tokenVersion !== payload.ver) { clearPlatformCookie(res); throw new AppError("Platform session has ended", 401); }
  if (payload.sid) {
    const sidHash = crypto.createHash("sha256").update(payload.sid).digest("hex");
    const session = await Session.findOne({ user: user._id, scope: "platform", sidHash }).select("+sidHash");
    if (!session || session.expiresAt <= new Date()) { clearPlatformCookie(res); throw new AppError("Platform session has ended", 401); }
    session.lastActivityAt = new Date();
    await session.save();
    req.platformSession = session;
  }
  req.platformUser = user;
  req.platformAdmin = admin;
  next();
});

function requirePlatformPermission(permission) {
  return (req, res, next) => {
    if (req.platformAdmin?.role === PLATFORM_ROLES.SUPER_ADMIN || req.platformAdmin?.permissions?.includes(permission)) return next();
    return next(new AppError("Platform permission required", 403));
  };
}

module.exports = { requirePlatformAuth, requirePlatformPermission };
