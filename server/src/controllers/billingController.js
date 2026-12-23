const { z } = require("zod");
const { asyncHandler } = require("../utils/errors");
const BillingProfile = require("../models/BillingProfile");
const PaymentTransaction = require("../models/PaymentTransaction");
const BillingInvoice = require("../models/BillingInvoice");
const CheckoutSession = require("../models/CheckoutSession");
const { createCheckout, verifyCheckout, cancelSubscription } = require("../services/billingService");

const checkoutSchema = z.object({
  body: z.object({
    planKey: z.enum(["pro", "business"]),
    billingInterval: z.enum(["monthly", "yearly"]),
    idempotencyKey: z.string().trim().min(8).max(200).optional(),
  }).strict(),
});

const verifySchema = z.object({
  body: z.object({
    checkoutSessionId: z.string().min(1),
    razorpayPaymentId: z.string().min(1),
    razorpaySubscriptionId: z.string().min(1),
    razorpaySignature: z.string().min(1),
  }).strict(),
});

const profileSchema = z.object({
  body: z.object({
    legalName: z.string().trim().max(160).optional(),
    billingEmail: z.string().email().max(254).optional(),
    billingPhone: z.string().trim().max(40).optional(),
    billingAddress: z.object({ line1: z.string().max(160).optional(), line2: z.string().max(160).optional(), city: z.string().max(80).optional(), state: z.string().max(80).optional(), postalCode: z.string().max(20).optional(), country: z.string().length(2).optional() }).optional(),
    taxInformation: z.object({ gstin: z.string().trim().max(20).optional(), registrationType: z.string().max(40).optional() }).optional(),
  }).strict(),
});

const getProfile = asyncHandler(async (req, res) => {
  res.json({ profile: await BillingProfile.findOne({ organizationId: req.organization._id }).lean() });
});

const updateProfile = asyncHandler(async (req, res) => {
  const profile = await BillingProfile.findOneAndUpdate(
    { organizationId: req.organization._id },
    { $set: req.body, $setOnInsert: { organizationId: req.organization._id } },
    { upsert: true, new: true, runValidators: true }
  ).lean();
  res.json({ profile });
});

const checkout = asyncHandler(async (req, res) => {
  const idempotencyKey = req.body.idempotencyKey || req.get("Idempotency-Key");
  const result = await createCheckout({ organizationId: req.organization._id, requestedBy: req.user._id, planKey: req.body.planKey, billingInterval: req.body.billingInterval, idempotencyKey });
  res.status(201).json(result);
});

const verify = asyncHandler(async (req, res) => {
  const result = await verifyCheckout({ organizationId: req.organization._id, checkoutSessionId: req.body.checkoutSessionId, paymentId: req.body.razorpayPaymentId, subscriptionId: req.body.razorpaySubscriptionId, signature: req.body.razorpaySignature });
  res.json(result);
});

const cancel = asyncHandler(async (req, res) => {
  const result = await cancelSubscription({ organizationId: req.organization._id, cancelAtPeriodEnd: req.body?.cancelAtPeriodEnd !== false });
  res.json({ subscription: result.subscription.toObject ? result.subscription.toObject() : result.subscription });
});

const payments = asyncHandler(async (req, res) => {
  const transactions = await PaymentTransaction.find({ organizationId: req.organization._id }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ transactions });
});

const invoices = asyncHandler(async (req, res) => {
  const records = await BillingInvoice.find({ organizationId: req.organization._id }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ invoices: records });
});

const sessions = asyncHandler(async (req, res) => {
  const records = await CheckoutSession.find({ organizationId: req.organization._id }).sort({ createdAt: -1 }).limit(50).select("-__v").lean();
  res.json({ sessions: records });
});

module.exports = { checkoutSchema, verifySchema, profileSchema, getProfile, updateProfile, checkout, verify, cancel, payments, invoices, sessions };
