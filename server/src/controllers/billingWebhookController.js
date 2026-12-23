const { asyncHandler, AppError } = require("../utils/errors");
const { recordWebhook } = require("../services/billingService");

const handleRazorpayWebhook = asyncHandler(async (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
  let payload;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new AppError("Invalid webhook payload", 400, undefined);
  }
  const result = await recordWebhook({ rawBody, signature: req.get("X-Razorpay-Signature"), eventId: req.get("x-razorpay-event-id"), payload });
  res.status(200).json({ ok: true, ...result });
});

module.exports = { handleRazorpayWebhook };
