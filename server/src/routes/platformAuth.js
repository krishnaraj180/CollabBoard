const express = require("express");
const rateLimit = require("express-rate-limit");
const { validate } = require("../middleware/validate");
const { requirePlatformAuth } = require("../middleware/platformAuth");
const controller = require("../controllers/platformAuthController");

const router = express.Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === "test" });
router.post("/login", authLimit, validate(controller.loginSchema), controller.login);
router.post("/logout", controller.logout);
router.get("/me", requirePlatformAuth, controller.me);

module.exports = router;
