const fs = require("fs");
const { TenantAccessError } = require("./tenantErrors");
const { captureException } = require("../config/sentry");
const { log } = require("./logger");

class AppError extends Error {
  constructor(message, status = 400, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if ((err.status || 500) >= 500) captureException(err, { method: req.method, path: req.path, requestId: req.id });
  if ((err.status || 500) >= 500) log("error", "http.error", { requestId: req.id || null, method: req.method, path: req.path, status: err.status || 500, organizationId: req.organization?._id ? String(req.organization._id) : null, error: err.message });

  if (!req.uploadsPersisted) {
    const uploadedPaths = new Set([
      ...(req.uploadedFilePaths || []),
      ...(req.files || []).map((file) => file.path).filter(Boolean),
    ]);
    for (const filePath of uploadedPaths) {
      try {
        fs.unlinkSync(filePath);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") {
          console.error("Failed to clean up uploaded file:", cleanupError.message);
        }
      }
    }
  }

  if (err.name === "ZodError") {
    return res.status(400).json({
      error: "Invalid request",
      details: err.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  if (err.name === "ValidationError") {
    return res.status(400).json({ error: err.message });
  }

  if (err instanceof TenantAccessError) {
    if (err.status === 404) return res.status(404).json({ error: "Resource not found", code: "RESOURCE_NOT_FOUND" });
    return res.status(err.status).json({ error: err.message, code: err.code });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || "field";
    return res.status(409).json({ error: `${field} already in use` });
  }

  const status = err.status || 500;
  const message = status >= 500 && envSafe() ? "Internal server error" : err.message;
  res.status(status).json({ error: message, ...(err.code ? { code: err.code } : {}), details: err.details });
}

function envSafe() {
  return process.env.NODE_ENV === "production";
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = { AppError, errorHandler, asyncHandler };
