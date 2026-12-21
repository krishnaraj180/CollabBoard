const GB = 1024 ** 3;

const PLAN_DEFINITIONS = Object.freeze([
  {
    key: "free",
    name: "Free",
    limits: { seats: 5, projects: 3, storageBytes: 1 * GB, customWorkflows: 0, auditRetentionDays: 30, automations: 0 },
    features: ["basic_projects", "basic_tasks", "basic_invites"],
  },
  {
    key: "pro",
    name: "Pro",
    limits: { seats: 25, projects: 50, storageBytes: 100 * GB, customWorkflows: 10, auditRetentionDays: 180, automations: 10 },
    features: ["basic_projects", "advanced_workflows", "custom_workflows", "automations", "extended_audit"],
  },
  {
    key: "business",
    name: "Business",
    limits: { seats: 100, projects: 250, storageBytes: 500 * GB, customWorkflows: 50, auditRetentionDays: 365, automations: 50 },
    features: ["advanced_workflows", "custom_workflows", "automations", "extended_audit", "priority_support"],
  },
  {
    key: "enterprise",
    name: "Enterprise",
    limits: { seats: null, projects: null, storageBytes: null, customWorkflows: null, auditRetentionDays: null, automations: null },
    features: ["advanced_workflows", "custom_workflows", "automations", "extended_audit", "sso", "priority_support", "custom_retention"],
  },
]);

module.exports = { PLAN_DEFINITIONS };
