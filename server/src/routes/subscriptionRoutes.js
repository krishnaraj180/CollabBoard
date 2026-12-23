const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { resolveOrganizationContext } = require("../middleware/organizationContext");
const { validate } = require("../middleware/validate");
const { AppError } = require("../utils/errors");
const subCtrl = require("../controllers/subscriptionController");
const billingCtrl = require("../controllers/billingController");

const router = express.Router({ mergeParams: true });

function requireOrganizationAdmin(req, res, next) {
  const role = req.organizationMembership?.role;
  if (
    req.user?.platformRole === "super_admin" ||
    role === "organization_owner" ||
    role === "organization_admin"
  ) {
    return next();
  }
  return next(new AppError("Only organization owners or administrators can manage subscriptions", 403));
}

router.use(requireAuth, resolveOrganizationContext);

router.get("/subscription", subCtrl.getSubscription);
router.get("/entitlements", subCtrl.getEntitlements);
router.get("/usage", subCtrl.getUsage);
router.get("/subscription/history", requireOrganizationAdmin, subCtrl.getHistory);
router.post("/subscription/trial", requireOrganizationAdmin, validate(subCtrl.trialSchema), subCtrl.startTrial);
router.post("/subscription/change-preview", requireOrganizationAdmin, validate(subCtrl.planChangeSchema), subCtrl.changePreview);
router.post("/subscription/change-request", requireOrganizationAdmin, validate(subCtrl.planChangeSchema), subCtrl.changeRequest);
router.post("/usage/reconcile", requireOrganizationAdmin, subCtrl.reconcileUsage);
router.get("/billing/profile", requireOrganizationAdmin, billingCtrl.getProfile);
router.patch("/billing/profile", requireOrganizationAdmin, validate(billingCtrl.profileSchema), billingCtrl.updateProfile);
router.post("/billing/checkout", requireOrganizationAdmin, validate(billingCtrl.checkoutSchema), billingCtrl.checkout);
router.post("/billing/verify", requireOrganizationAdmin, validate(billingCtrl.verifySchema), billingCtrl.verify);
router.post("/billing/cancel", requireOrganizationAdmin, billingCtrl.cancel);
router.get("/billing/payments", requireOrganizationAdmin, billingCtrl.payments);
router.get("/billing/invoices", requireOrganizationAdmin, billingCtrl.invoices);
router.get("/billing/sessions", requireOrganizationAdmin, billingCtrl.sessions);

module.exports = router;
