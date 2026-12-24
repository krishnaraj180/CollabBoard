const { PLAN_DEFINITIONS } = require("../src/config/plans");

describe("plan definitions", () => {
  test("defines the four plans with data-owned limits", () => {
    expect(PLAN_DEFINITIONS.map((plan) => plan.key)).toEqual(["free", "pro", "business", "enterprise"]);
    for (const plan of PLAN_DEFINITIONS) {
      expect(plan.name).toBeTruthy();
      expect(Object.keys(plan.limits).sort()).toEqual([
        "aiRequestsPerPeriod",
        "auditRetentionDays",
        "automations",
        "customWorkflows",
        "departments",
        "locations",
        "projects",
        "seats",
        "storageBytes",
        "workspaces",
      ]);
      expect(Array.isArray(plan.features)).toBe(true);
    }
  });
});
