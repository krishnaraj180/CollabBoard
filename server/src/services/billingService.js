const crypto = require("crypto");
const { AppError } = require("../utils/errors");
const { env } = require("../config/env");
const { PLAN_KEYS, BILLING_INTERVALS, SUBSCRIPTION_STATUS, SUBSCRIPTION_SOURCES } = require("../constants/subscription");
const { BILLING_CHECKOUT_STATUS, PAYMENT_STATUS, BILLING_EVENT_STATUS } = require("../constants/billing");
const Subscription = require("../models/Subscription");
const SubscriptionHistory = require("../models/SubscriptionHistory");
const ProviderPlanMapping = require("../models/ProviderPlanMapping");
const CheckoutSession = require("../models/CheckoutSession");
const PaymentTransaction = require("../models/PaymentTransaction");
const BillingWebhookEvent = require("../models/BillingWebhookEvent");
const { getPlanByKey } = require("./planService");
const { getBillingProvider } = require("../billing/providerFactory");

function billingError(message, status = 400, code = "BILLING_REQUEST_INVALID", details = {}) {
  const error = new AppError(message, status, details);
  error.code = code;
  return error;
}

function amountFor(plan, billingInterval) {
  const amount = billingInterval === BILLING_INTERVALS.YEARLY ? plan.pricing?.yearlyAmountMinor : plan.pricing?.monthlyAmountMinor;
  if (!Number.isInteger(amount) || amount <= 0) throw billingError("This plan cannot be purchased through checkout", 400, "BILLING_PLAN_UNAVAILABLE");
  return amount;
}

function ensureBillingEnabled() {
  if (!env.billingEnabled) throw billingError("Online billing is not enabled", 503, "BILLING_DISABLED");
  if (env.billingProvider !== "razorpay") throw billingError("Configured billing provider is unavailable", 503, "BILLING_PROVIDER_UNAVAILABLE");
}

async function resolveMapping(plan, billingInterval) {
  const mapping = await ProviderPlanMapping.findOne({ planId: plan._id, planKey: plan.key, planVersion: plan.version || 1, provider: env.billingProvider, providerMode: env.razorpayMode, billingInterval, currency: env.billingDefaultCurrency, isActive: true }).lean();
  if (!mapping) throw billingError("This plan is not configured for online checkout", 503, "BILLING_PLAN_MAPPING_MISSING");
  if (mapping.amountMinor !== amountFor(plan, billingInterval)) throw billingError("Provider plan mapping does not match the current plan price", 503, "BILLING_PLAN_MAPPING_STALE");
  return mapping;
}

function formatCheckout(session) {
  return { checkoutSessionId: String(session._id), provider: session.provider, providerMode: session.providerMode, keyId: env.razorpayKeyId, providerSubscriptionId: session.externalSubscriptionId, currency: session.currency, displayAmountMinor: session.expectedAmountMinor, status: session.status, expiresAt: session.expiresAt };
}

async function createCheckout({ organizationId, requestedBy, planKey, billingInterval, idempotencyKey }) {
  ensureBillingEnabled();
  if (!idempotencyKey || String(idempotencyKey).length < 8 || String(idempotencyKey).length > 200) throw billingError("A valid idempotency key is required", 400, "BILLING_IDEMPOTENCY_KEY_REQUIRED");
  if (![BILLING_INTERVALS.MONTHLY, BILLING_INTERVALS.YEARLY].includes(billingInterval)) throw billingError("Choose a monthly or yearly billing interval", 400);
  const plan = await getPlanByKey(planKey);
  if (!plan || !plan.isActive || plan.key === PLAN_KEYS.FREE || plan.key === PLAN_KEYS.ENTERPRISE) throw billingError("This plan is not available for self-service checkout", 400, "BILLING_PLAN_UNAVAILABLE");
  const existing = await CheckoutSession.findOne({ organizationId, idempotencyKey });
  if (existing && existing.expiresAt > new Date() && [BILLING_CHECKOUT_STATUS.INITIATED, BILLING_CHECKOUT_STATUS.PROVIDER_CREATED, BILLING_CHECKOUT_STATUS.AWAITING_AUTHORIZATION, BILLING_CHECKOUT_STATUS.AWAITING_VERIFICATION].includes(existing.status)) return formatCheckout(existing);
  const mapping = await resolveMapping(plan, billingInterval);
  const session = await CheckoutSession.findOneAndUpdate(
    { organizationId, idempotencyKey },
    { $setOnInsert: { organizationId, requestedBy, planId: plan._id, planKey: plan.key, planVersion: plan.version || 1, billingInterval, currency: env.billingDefaultCurrency, expectedAmountMinor: mapping.amountMinor, provider: env.billingProvider, providerMode: env.razorpayMode, status: BILLING_CHECKOUT_STATUS.INITIATED, idempotencyKey, expiresAt: new Date(Date.now() + 30 * 60 * 1000) } },
    { upsert: true, new: true }
  );
  if (session.externalSubscriptionId) return formatCheckout(session);
  try {
    const providerSubscription = await getBillingProvider().createSubscription({ planId: mapping.externalPlanId, totalCount: billingInterval === BILLING_INTERVALS.YEARLY ? 10 : 120, notes: { organizationId: String(organizationId), checkoutSessionId: String(session._id) } });
    session.externalSubscriptionId = providerSubscription.id;
    session.status = BILLING_CHECKOUT_STATUS.AWAITING_AUTHORIZATION;
    await session.save();
  } catch {
    session.status = BILLING_CHECKOUT_STATUS.FAILED;
    await session.save();
    throw billingError("Unable to create the payment subscription", 502, "BILLING_PROVIDER_ERROR");
  }
  return formatCheckout(session);
}

async function activatePaidSubscription(session, providerSubscription, payment) {
  const current = await Subscription.findOne({ organizationId: session.organizationId });
  const updated = await Subscription.findOneAndUpdate(
    { organizationId: session.organizationId },
    { $set: { planId: session.planId, planKey: session.planKey, planVersion: session.planVersion, status: SUBSCRIPTION_STATUS.ACTIVE, billingInterval: session.billingInterval, source: SUBSCRIPTION_SOURCES.PROVIDER, currentPeriodStart: providerSubscription?.current_start ? new Date(providerSubscription.current_start * 1000) : new Date(), currentPeriodEnd: providerSubscription?.current_end ? new Date(providerSubscription.current_end * 1000) : null, cancelAtPeriodEnd: false, provider: { name: "razorpay", subscriptionId: session.externalSubscriptionId } }, $inc: { version: 1 } },
    { new: true, upsert: true }
  );
  await SubscriptionHistory.create({ organizationId: session.organizationId, subscriptionId: updated._id, eventType: current?.planKey === session.planKey ? "subscription_renewed" : "payment_activated", previousPlanKey: current?.planKey || PLAN_KEYS.FREE, previousPlanVersion: current?.planVersion || null, effectivePlanKey: session.planKey, effectivePlanVersion: session.planVersion, previousStatus: current?.status || null, newStatus: SUBSCRIPTION_STATUS.ACTIVE, actorId: session.requestedBy, source: SUBSCRIPTION_SOURCES.PROVIDER, reason: "Verified Razorpay payment and subscription state", metadata: { paymentId: payment?.id || null } });
  session.status = BILLING_CHECKOUT_STATUS.COMPLETED;
  session.completedAt = new Date();
  await session.save();
  return updated;
}

async function verifyCheckout({ organizationId, checkoutSessionId, paymentId, subscriptionId, signature }) {
  ensureBillingEnabled();
  const session = await CheckoutSession.findOne({ _id: checkoutSessionId, organizationId });
  if (!session) throw billingError("Checkout session not found", 404, "BILLING_CHECKOUT_NOT_FOUND");
  if (session.externalSubscriptionId !== subscriptionId) throw billingError("Provider subscription does not match this checkout", 400, "BILLING_REFERENCE_MISMATCH");
  if (session.status === BILLING_CHECKOUT_STATUS.COMPLETED) return { status: session.status };
  const provider = getBillingProvider();
  if (!provider.verifyCheckoutSignature({ paymentId, subscriptionId, signature })) {
    session.status = BILLING_CHECKOUT_STATUS.FAILED;
    await session.save();
    throw billingError("Payment verification failed", 400, "BILLING_SIGNATURE_INVALID");
  }
  const [payment, providerSubscription] = await Promise.all([provider.fetchPayment(paymentId), provider.fetchSubscription(subscriptionId)]);
  const amount = Number(payment.amount);
  const currency = String(payment.currency || "").toUpperCase();
  if (amount !== session.expectedAmountMinor || currency !== session.currency) throw billingError("Payment amount or currency does not match the checkout", 400, "BILLING_AMOUNT_MISMATCH");
  const paymentStatus = payment.status === "captured" ? PAYMENT_STATUS.CAPTURED : payment.status === "authorized" ? PAYMENT_STATUS.AUTHORIZED : PAYMENT_STATUS.PENDING;
  const transaction = await PaymentTransaction.findOneAndUpdate(
    { provider: "razorpay", providerMode: env.razorpayMode, externalPaymentId: paymentId },
    { $setOnInsert: { organizationId, checkoutSessionId: session._id, externalPaymentId: paymentId, provider: "razorpay", providerMode: env.razorpayMode, amountMinor: amount, currency }, $set: { externalSubscriptionId: subscriptionId, status: paymentStatus, paymentMethod: payment.method || null, capturedAt: paymentStatus === PAYMENT_STATUS.CAPTURED ? new Date() : null, providerState: payment } },
    { upsert: true, new: true }
  );
  if (paymentStatus !== PAYMENT_STATUS.CAPTURED || !["active", "authenticated", "created"].includes(providerSubscription.status)) {
    session.status = BILLING_CHECKOUT_STATUS.AWAITING_VERIFICATION;
    await session.save();
    return { status: session.status, paymentStatus, providerStatus: providerSubscription.status };
  }
  await activatePaidSubscription(session, providerSubscription, payment);
  transaction.subscriptionId = await Subscription.findOne({ organizationId }).then((sub) => sub?._id || null);
  await transaction.save();
  return { status: BILLING_CHECKOUT_STATUS.COMPLETED, subscriptionStatus: SUBSCRIPTION_STATUS.ACTIVE };
}

async function cancelSubscription({ organizationId, cancelAtPeriodEnd = true }) {
  ensureBillingEnabled();
  const subscription = await Subscription.findOne({ organizationId });
  if (!subscription?.provider?.subscriptionId) throw billingError("No provider subscription is active", 409, "BILLING_SUBSCRIPTION_NOT_FOUND");
  const providerSubscription = await getBillingProvider().cancelSubscription(subscription.provider.subscriptionId, { cancelAtCycleEnd: cancelAtPeriodEnd });
  subscription.cancelAtPeriodEnd = cancelAtPeriodEnd;
  if (!cancelAtPeriodEnd) subscription.status = SUBSCRIPTION_STATUS.CANCELED;
  subscription.canceledAt = cancelAtPeriodEnd ? null : new Date();
  subscription.version += 1;
  await subscription.save();
  await SubscriptionHistory.create({ organizationId, subscriptionId: subscription._id, eventType: cancelAtPeriodEnd ? "cancellation_scheduled" : "subscription_canceled", previousPlanKey: subscription.planKey, effectivePlanKey: subscription.planKey, previousStatus: SUBSCRIPTION_STATUS.ACTIVE, newStatus: subscription.status, source: SUBSCRIPTION_SOURCES.PROVIDER, reason: "Cancellation requested through Razorpay" });
  return { subscription, providerSubscription };
}

async function recordWebhook({ rawBody, signature, eventId, payload }) {
  ensureBillingEnabled();
  const provider = getBillingProvider();
  if (!provider.verifyWebhookSignature(rawBody, signature)) throw billingError("Invalid webhook signature", 401, "BILLING_WEBHOOK_SIGNATURE_INVALID");
  const normalized = provider.normalizeWebhookEvent(payload);
  if (!eventId) throw billingError("Missing webhook event id", 400, "BILLING_WEBHOOK_ID_MISSING");
  const payloadHash = crypto.createHash("sha256").update(rawBody).digest("hex");
  const existing = await BillingWebhookEvent.findOne({ provider: "razorpay", providerMode: env.razorpayMode, externalEventId: eventId });
  if (existing?.processingStatus === BILLING_EVENT_STATUS.PROCESSED) return { duplicate: true };
  const event = existing || await BillingWebhookEvent.create({ provider: "razorpay", providerMode: env.razorpayMode, externalEventId: eventId, eventType: normalized.eventType, externalSubscriptionId: normalized.externalSubscriptionId, processingStatus: BILLING_EVENT_STATUS.RECEIVED, payloadHash, payload });
  const checkout = normalized.externalSubscriptionId ? await CheckoutSession.findOne({ provider: "razorpay", providerMode: env.razorpayMode, externalSubscriptionId: normalized.externalSubscriptionId }) : null;
  if (checkout) event.organizationId = checkout.organizationId;
  event.processingStatus = BILLING_EVENT_STATUS.PROCESSING;
  event.processingAttempts += 1;
  await event.save();
  try {
    if (normalized.externalPaymentId && checkout) {
      const payment = normalized.payment || {};
      const status = payment.status === "captured" ? PAYMENT_STATUS.CAPTURED : payment.status === "authorized" ? PAYMENT_STATUS.AUTHORIZED : payment.status === "failed" ? PAYMENT_STATUS.FAILED : PAYMENT_STATUS.PENDING;
      await PaymentTransaction.findOneAndUpdate({ provider: "razorpay", providerMode: env.razorpayMode, externalPaymentId: normalized.externalPaymentId }, { $setOnInsert: { organizationId: checkout.organizationId, checkoutSessionId: checkout._id, externalPaymentId: normalized.externalPaymentId, provider: "razorpay", providerMode: env.razorpayMode, amountMinor: Number(payment.amount || 0), currency: String(payment.currency || env.billingDefaultCurrency).toUpperCase() }, $set: { externalSubscriptionId: normalized.externalSubscriptionId, status, failureCode: payment.error_code || null, capturedAt: status === PAYMENT_STATUS.CAPTURED ? new Date() : null, providerState: payment } }, { upsert: true });
      if (["subscription.activated", "subscription.charged", "subscription.completed"].includes(normalized.eventType) && status === PAYMENT_STATUS.CAPTURED) await activatePaidSubscription(checkout, normalized.subscription || {}, payment);
    }
    event.processingStatus = BILLING_EVENT_STATUS.PROCESSED;
    event.processedAt = new Date();
    await event.save();
    return { duplicate: false, processed: true };
  } catch (error) {
    event.processingStatus = BILLING_EVENT_STATUS.FAILED;
    event.lastErrorCode = error.code || "BILLING_WEBHOOK_PROCESSING_FAILED";
    event.nextRetryAt = new Date(Date.now() + 5 * 60 * 1000);
    await event.save();
    throw error;
  }
}

module.exports = { createCheckout, verifyCheckout, cancelSubscription, recordWebhook, resolveMapping, amountFor };
