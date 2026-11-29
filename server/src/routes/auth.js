const express = require("express");
const rateLimit = require("express-rate-limit");
const { validate } = require("../middleware/validate");
const { requireAuth } = require("../middleware/auth");
const auth = require("../controllers/authController");

const router = express.Router();

const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { error: "Too many auth attempts, try again later" },
});
const accountLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.body?.email || "unknown").trim().toLowerCase(),
  skip: () => process.env.NODE_ENV === "test",
  message: { error: "Too many attempts, try again later" },
});

router.post("/register", authLimit, accountLimit, validate(auth.registerSchema), auth.register);
router.post("/login", authLimit, accountLimit, validate(auth.loginSchema), auth.login);
router.post("/password/forgot", authLimit, accountLimit, validate(auth.resetRequestSchema), auth.requestPasswordReset);
router.post("/password/reset", authLimit, validate(auth.resetSchema), auth.resetPassword);
router.post("/logout", auth.logout);
router.post("/sessions/revoke", requireAuth, auth.revokeSessions);
router.get("/socket-token", requireAuth, (req, res) => {
  const { readToken } = require("../utils/tokens");
  const token = readToken(req);
  res.json({ token });
});
router.get("/me", requireAuth, auth.me);
router.patch("/me", requireAuth, validate(auth.profileSchema), auth.updateMe);
router.post("/email/verify", validate(auth.emailVerificationSchema), auth.verifyEmail);
router.post("/google", authLimit, validate(auth.googleSchema), auth.googleLogin);
router.post("/password", requireAuth, authLimit, validate(auth.passwordSchema), auth.changePassword);
router.get("/sessions", requireAuth, auth.listSessions);
router.delete("/sessions/:sessionId", requireAuth, auth.deleteSession);
router.post("/logout-all", requireAuth, auth.revokeSessions);
router.patch("/preferences", requireAuth, validate(auth.preferencesSchema), auth.updatePreferences);

module.exports = router;
