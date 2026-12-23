const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const { env } = require("./config/env");
const { errorHandler, AppError } = require("./utils/errors");
const { requireAuth } = require("./middleware/auth");
const { validateOrigin } = require("./middleware/validateOrigin");
const { isDbReady } = require("./config/db");
const { requestLogger } = require("./utils/logger");
const authRoutes = require("./routes/auth");
const workspaceRoutes = require("./routes/workspaces");
const organizationRoutes = require("./routes/organizations");
const projectRoutes = require("./routes/projects");
const channelRoutes = require("./routes/channels");
const planRoutes = require("./routes/planRoutes");
const subscriptionRoutes = require("./routes/subscriptionRoutes");
const notificationController = require("./controllers/notificationController");
const fileController = require("./controllers/fileController");
const { handleRazorpayWebhook } = require("./controllers/billingWebhookController");
const platformAuthRoutes = require("./routes/platformAuth");
const platformAdminRoutes = require("./routes/platformAdmin");

function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.set("etag", false);
  app.use(requestLogger);
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    next();
  });
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      origin: env.clientOrigins,
      credentials: true,
    })
  );
  app.use(validateOrigin);
  app.post("/api/billing/webhooks/razorpay", express.raw({ type: "application/json", limit: "256kb" }), handleRazorpayWebhook);
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use("/api", rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.isTest ? 10000 : 600,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => ["/health", "/ready"].includes(req.path),
    message: { error: "Too many requests, try again later" },
  }));

  app.get("/api/health", (req, res) => {
    res.json({ ok: true, service: "collabboard" });
  });
  app.get("/api/ready", async (req, res) => {
    const database = await isDbReady();
    const ready = database;
    res.status(ready ? 200 : 503).json({ ok: ready, service: "collabboard", checks: { database } });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/platform/auth", platformAuthRoutes);
  app.use("/api/platform", platformAdminRoutes);
  app.use("/api/plans", planRoutes);
  app.use("/api/workspaces", requireAuth, workspaceRoutes);
  app.use("/api/organizations", requireAuth, organizationRoutes);
  app.use("/api/organizations/:organizationId", subscriptionRoutes);
  app.use("/api/projects", requireAuth, projectRoutes);
  app.use("/api/channels", requireAuth, channelRoutes);
  app.get("/api/notifications", requireAuth, notificationController.list);
  app.post("/api/notifications/read", requireAuth, notificationController.markRead);
  app.get("/api/files/:filename", requireAuth, fileController.serve);

  app.use("/api", (req, res, next) => next(new AppError("Not found", 404)));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
