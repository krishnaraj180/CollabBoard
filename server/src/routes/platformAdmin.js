const express = require("express");
const { requirePlatformAuth, requirePlatformPermission } = require("../middleware/platformAuth");
const controller = require("../controllers/platformAdminController");
const { PLATFORM_PERMISSIONS } = require("../constants/platformAdmin");

const router = express.Router();
router.use(requirePlatformAuth);
router.get("/overview", requirePlatformPermission(PLATFORM_PERMISSIONS.DASHBOARD_READ), controller.overview);
router.get("/organizations", requirePlatformPermission(PLATFORM_PERMISSIONS.ORGANIZATIONS_READ), controller.listOrganizations);
router.get("/organizations/:organizationId", requirePlatformPermission(PLATFORM_PERMISSIONS.ORGANIZATIONS_READ), controller.getOrganization);
router.get("/audit", requirePlatformPermission(PLATFORM_PERMISSIONS.AUDIT_READ), controller.audit);

module.exports = router;
