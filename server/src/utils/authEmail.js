const { env } = require("../config/env");
const { enqueueEmail } = require("../queues");
const { sendPasswordResetEmail, sendEmailVerificationEmail } = require("./mailer");

async function sendAuthEmail(kind, data) {
  if (env.redisUrl) return enqueueEmail({ kind, ...data });
  if (kind === "password_reset") return sendPasswordResetEmail(data);
  return sendEmailVerificationEmail(data);
}

module.exports = { sendAuthEmail };
