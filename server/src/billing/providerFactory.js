const { env } = require("../config/env");
const { RazorpayProvider } = require("./razorpayProvider");
const { ManualBillingProvider } = require("./manualProvider");

function getBillingProvider() {
  if (env.billingProvider === "razorpay") return new RazorpayProvider();
  return new ManualBillingProvider();
}

module.exports = { getBillingProvider };
