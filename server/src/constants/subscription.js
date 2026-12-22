const PLAN_KEYS = Object.freeze({
  FREE: "free",
  PRO: "pro",
  BUSINESS: "business",
  ENTERPRISE: "enterprise",
});

const SUBSCRIPTION_STATUS = Object.freeze({
  ACTIVE: "active",
  TRIALING: "trialing",
  PAST_DUE: "past_due",
  CANCELED: "canceled",
  EXPIRED: "expired",
  SUSPENDED: "suspended",
});

const BILLING_INTERVALS = Object.freeze({
  NONE: "none",
  MONTHLY: "monthly",
  YEARLY: "yearly",
});

const SUBSCRIPTION_SOURCES = Object.freeze({
  FREE: "free",
  TRIAL: "trial",
  MANUAL: "manual",
  PROVIDER: "provider",
  LEGACY_MIGRATION: "legacy_migration",
});

const FEATURES = Object.freeze({
  REALTIME_CHAT: "realtimeChat",
  FILE_UPLOADS: "fileUploads",
  BASIC_APPROVALS: "basicApprovals",
  ADVANCED_APPROVALS: "advancedApprovals",
  ADVANCED_ANALYTICS: "advancedAnalytics",
  AI_AUTOMATION: "aiAutomation",
  CUSTOM_BRANDING: "customBranding",
  SINGLE_SIGN_ON: "singleSignOn",
  ADVANCED_AUDIT_LOGS: "advancedAuditLogs",
});

// Only features that are actually implemented in CollabBoard are marked available.
const IMPLEMENTED_FEATURES = Object.freeze({
  [FEATURES.REALTIME_CHAT]: true,
  [FEATURES.FILE_UPLOADS]: true,
  [FEATURES.BASIC_APPROVALS]: true,
  [FEATURES.ADVANCED_APPROVALS]: true,
  [FEATURES.ADVANCED_ANALYTICS]: false,
  [FEATURES.AI_AUTOMATION]: false,
  [FEATURES.CUSTOM_BRANDING]: false,
  [FEATURES.SINGLE_SIGN_ON]: false,
  [FEATURES.ADVANCED_AUDIT_LOGS]: true,
});

const PLAN_ERROR_CODES = Object.freeze({
  PLAN_LIMIT_EXCEEDED: "PLAN_LIMIT_EXCEEDED",
  FEATURE_NOT_AVAILABLE: "FEATURE_NOT_AVAILABLE",
  SUBSCRIPTION_INACTIVE: "SUBSCRIPTION_INACTIVE",
  TRIAL_EXPIRED: "TRIAL_EXPIRED",
  SUBSCRIPTION_SUSPENDED: "SUBSCRIPTION_SUSPENDED",
  PLAN_CHANGE_NOT_ALLOWED: "PLAN_CHANGE_NOT_ALLOWED",
  SUBSCRIPTION_STATE_UNAVAILABLE: "SUBSCRIPTION_STATE_UNAVAILABLE",
});

const ENFORCEMENT_MODES = Object.freeze({
  DISABLED: "disabled",
  OBSERVE: "observe",
  ENFORCE: "enforce",
});

const RESOURCE_KEYS = Object.freeze({
  SEATS: "seats",
  WORKSPACES: "workspaces",
  PROJECTS: "projects",
  STORAGE_BYTES: "storageBytes",
  DEPARTMENTS: "departments",
  LOCATIONS: "locations",
  AI_REQUESTS_PER_PERIOD: "aiRequestsPerPeriod",
});

module.exports = {
  PLAN_KEYS,
  SUBSCRIPTION_STATUS,
  BILLING_INTERVALS,
  SUBSCRIPTION_SOURCES,
  FEATURES,
  IMPLEMENTED_FEATURES,
  PLAN_ERROR_CODES,
  ENFORCEMENT_MODES,
  RESOURCE_KEYS,
};
