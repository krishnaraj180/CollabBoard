const BILLING_CHECKOUT_STATUS = Object.freeze({
  INITIATED: "initiated",
  PROVIDER_CREATED: "provider_created",
  AWAITING_AUTHORIZATION: "awaiting_authorization",
  AWAITING_VERIFICATION: "awaiting_verification",
  COMPLETED: "completed",
  FAILED: "failed",
  EXPIRED: "expired",
  ABANDONED: "abandoned",
});

const PAYMENT_STATUS = Object.freeze({
  PENDING: "pending",
  AUTHORIZED: "authorized",
  CAPTURED: "captured",
  FAILED: "failed",
  PARTIALLY_REFUNDED: "partially_refunded",
  REFUNDED: "refunded",
});

const BILLING_EVENT_STATUS = Object.freeze({
  RECEIVED: "received",
  PROCESSING: "processing",
  PROCESSED: "processed",
  FAILED: "failed",
});

module.exports = { BILLING_CHECKOUT_STATUS, PAYMENT_STATUS, BILLING_EVENT_STATUS };
