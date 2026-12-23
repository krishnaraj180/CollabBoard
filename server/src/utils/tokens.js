const jwt = require("jsonwebtoken");
const { env } = require("../config/env");

const COOKIE = "cb_token";
const PLATFORM_COOKIE = "cb_platform_token";
const SESSION_POLICIES = Object.freeze({
  STANDARD: "standard",
  REMEMBERED: "remembered",
  BROWSER: "browser",
});
const REMEMBERED_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

function signToken(userId, tokenVersion = 0, sessionPolicy = SESSION_POLICIES.STANDARD, sessionId) {
  const expiresIn = sessionPolicy === SESSION_POLICIES.REMEMBERED ? "30d" : env.jwtExpiresIn;
  return jwt.sign({ sub: String(userId), ver: tokenVersion, sessionPolicy, ...(sessionId ? { sid: sessionId } : {}) }, env.jwtSecret, {
    expiresIn,
  });
}

function signPlatformToken(userId, tokenVersion = 0, sessionId) {
  return jwt.sign({ sub: String(userId), ver: tokenVersion, scope: "platform", sid: sessionId }, env.jwtSecret, { expiresIn: `${env.platformAdminSessionTtlMinutes || 30}m`, audience: "collabboard-platform-admin" });
}

function sessionCookieMaxAge(sessionPolicy = SESSION_POLICIES.STANDARD) {
  if (sessionPolicy === SESSION_POLICIES.REMEMBERED) return REMEMBERED_SESSION_MS;
  if (sessionPolicy === SESSION_POLICIES.BROWSER) return null;
  return env.sessionMaxAgeMs;
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

function setPlatformCookie(res, token) { res.cookie(PLATFORM_COOKIE, token, cookieOptions()); }
function clearPlatformCookie(res) { res.clearCookie(PLATFORM_COOKIE, { ...cookieOptions(), maxAge: 0 }); }
function readPlatformToken(req) { return req.cookies?.[PLATFORM_COOKIE]; }

function cookieOptions(maxAge = env.sessionMaxAgeMs) {
  const options = {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.isProd || env.cookieSameSite === "none",
    path: "/",
  };
  if (maxAge !== null) options.maxAge = maxAge;
  return options;
}

function setAuthCookie(res, token, { maxAge = env.sessionMaxAgeMs } = {}) {
  res.cookie(COOKIE, token, cookieOptions(maxAge));
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE, { ...cookieOptions(), maxAge: 0 });
}

function readToken(req) {
  return req.cookies?.[COOKIE];
}

module.exports = {
  COOKIE,
  PLATFORM_COOKIE,
  SESSION_POLICIES,
  REMEMBERED_SESSION_MS,
  signToken,
  signPlatformToken,
  sessionCookieMaxAge,
  verifyToken,
  setAuthCookie,
  clearAuthCookie,
  readToken,
  setPlatformCookie,
  clearPlatformCookie,
  readPlatformToken,
};
