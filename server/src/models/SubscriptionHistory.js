const mongoose = require("mongoose");

const subscriptionHistorySchema = new mongoose.Schema({
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    required: true,
    index: true,
  },
  subscriptionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Subscription",
    default: null,
  },
  eventType: {
    type: String,
    enum: [
      "subscription_created",
      "trial_activated",
      "trial_expired",
      "plan_change_requested",
      "plan_changed",
      "manual_assignment",
      "status_changed",
      "cancellation_scheduled",
      "subscription_canceled",
      "payment_activated",
      "subscription_renewed",
      "payment_failed",
      "payment_activated",
      "subscription_renewed",
      "payment_failed",
      "legacy_migrated",
    ],
    required: true,
  },
  previousPlanKey: { type: String, default: null },
  previousPlanVersion: { type: Number, default: null },
  requestedPlanKey: { type: String, default: null },
  effectivePlanKey: { type: String, default: null },
  effectivePlanVersion: { type: Number, default: null },
  previousStatus: { type: String, default: null },
  newStatus: { type: String, default: null },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  source: { type: String, default: "system" },
  reason: { type: String, default: "", maxlength: 500 },
  effectiveAt: { type: Date, default: Date.now },
  metadata: { type: mongoose.Schema.Types.Mixed, default: undefined },
}, { timestamps: true });

subscriptionHistorySchema.index({ organizationId: 1, createdAt: -1 });

module.exports = mongoose.model("SubscriptionHistory", subscriptionHistorySchema);
