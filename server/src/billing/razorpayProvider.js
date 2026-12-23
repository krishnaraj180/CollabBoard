const crypto = require("crypto");
const { env } = require("../config/env");
const { BillingProvider } = require("./billingProvider");

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

class RazorpayProvider extends BillingProvider {
  constructor(options = {}) {
    super("razorpay");
    this.keyId = options.keyId || env.razorpayKeyId;
    this.keySecret = options.keySecret || env.razorpayKeySecret;
    this.webhookSecret = options.webhookSecret || env.razorpayWebhookSecret;
    this.mode = options.mode || env.razorpayMode;
    this.baseUrl = "https://api.razorpay.com/v1";
  }

  assertConfigured() {
    if (!this.keyId || !this.keySecret) throw new Error("Razorpay API credentials are not configured");
  }

  async request(path, { method = "GET", body } = {}) {
    this.assertConfigured();
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload?.error?.description || "Razorpay request failed");
      error.providerCode = payload?.error?.code || null;
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  async createPlan({ item, period, interval = 1, notes = {} }) {
    return this.request("/plans", { method: "POST", body: { period, interval, item, notes } });
  }

  async createSubscription({ planId, totalCount = 120, quantity = 1, customerNotify = true, notes = {}, startAt }) {
    return this.request("/subscriptions", {
      method: "POST",
      body: {
        plan_id: planId,
        total_count: totalCount,
        quantity,
        customer_notify: customerNotify ? 1 : 0,
        ...(startAt ? { start_at: Math.floor(new Date(startAt).getTime() / 1000) } : {}),
        notes,
      },
    });
  }

  async fetchSubscription(externalSubscriptionId) {
    return this.request(`/subscriptions/${encodeURIComponent(externalSubscriptionId)}`);
  }

  async fetchPayment(externalPaymentId) {
    return this.request(`/payments/${encodeURIComponent(externalPaymentId)}`);
  }

  async cancelSubscription(externalSubscriptionId, { cancelAtCycleEnd = true } = {}) {
    return this.request(`/subscriptions/${encodeURIComponent(externalSubscriptionId)}/cancel`, {
      method: "POST",
      body: { cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0 },
    });
  }

  verifyCheckoutSignature({ paymentId, subscriptionId, signature }) {
    const expected = crypto.createHmac("sha256", this.keySecret)
      .update(`${paymentId}|${subscriptionId}`)
      .digest("hex");
    return safeEqual(expected, signature);
  }

  verifyWebhookSignature(rawBody, signature) {
    if (!this.webhookSecret || !signature) return false;
    const expected = crypto.createHmac("sha256", this.webhookSecret).update(rawBody).digest("hex");
    return safeEqual(expected, signature);
  }

  normalizeWebhookEvent(payload) {
    const entity = payload?.payload || {};
    const payment = entity.payment?.entity || null;
    const subscription = entity.subscription?.entity || null;
    const invoice = entity.invoice?.entity || null;
    return {
      eventType: payload?.event || "unknown",
      payment,
      subscription,
      invoice,
      externalPaymentId: payment?.id || null,
      externalSubscriptionId: subscription?.id || payment?.subscription_id || invoice?.subscription_id || null,
      externalInvoiceId: invoice?.id || null,
    };
  }
}

module.exports = { RazorpayProvider, safeEqual };
