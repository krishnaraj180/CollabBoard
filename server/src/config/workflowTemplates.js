const { WORKFLOW_TRANSITIONS, WORKFLOW_STAGE_DEPARTMENTS } = require("./workflowPermissions");
const { validateWorkflowTemplate } = require("../services/workflowTemplateValidation");

const names = {
  business_approval: "Business approval",
  technical_review: "Technical review",
  project_setup: "Project setup",
  team_assignment: "Team assignment",
  design: "Design",
  development: "Development",
  code_review: "Code review",
  qa_testing: "QA testing",
  bug_fixing: "Bug fixing",
  deployment: "Deployment",
  production_release: "Production release",
  marketing_launch: "Marketing launch",
  finance_review: "Finance review",
  delivery_review: "Delivery review",
  executive_review: "Executive review",
  completed: "Completed",
};

const permission = (stage, action) => `workflow:${stage}:${action}`;
const controlPermissions = {
  hold: "workflow:hold:apply",
  cancel: "workflow:cancel:apply",
  send_back: "workflow:send_back:apply",
  reopen: "workflow:reopen:approve",
  skip: "workflow:skip:apply",
};
const compatibilityDepartments = {
  qa_testing: "QA Department",
};
const compatibilityRoles = {
  qa_testing: ["qa_manager", "qa_team_lead", "qa_engineer"],
};

const softwareDeliveryStages = [
  "business_approval", "technical_review", "project_setup", "team_assignment", "design", "development",
  "code_review", "qa_testing", "bug_fixing", "deployment", "production_release", "marketing_launch",
  "finance_review", "delivery_review", "executive_review", "completed",
].map((key) => {
  const transition = WORKFLOW_TRANSITIONS[key];
  const actions = key === "qa_testing" ? [["pass", "deployment", false], ["fail", "bug_fixing", true]]
    : key === "code_review" ? [["approve", "qa_testing", false], ["request_changes", "development", true]]
      : transition ? [[transition.action, transition.next, false]] : [];
  return {
    key,
    name: names[key],
    requiredPermission: permission(key, actions[0]?.[0] || "complete"),
    responsibleDepartment: compatibilityDepartments[key] || WORKFLOW_STAGE_DEPARTMENTS[key]?.[0] || null,
    requiredFields: key === "project_setup" ? ["scope", "budget", "dueDate", "milestones"] : [],
    allowedTransitions: actions.map(([action, targetStage, requiresNote]) => ({ action, targetStage, requiresNote })),
    optional: false,
    skippable: false,
    allowedRoles: [...new Set((transition?.roles || compatibilityRoles[key] || []).concat(key === "code_review" ? ["engineering_manager", "team_lead"] : []))],
  };
});

softwareDeliveryStages.push(
  { key: "on_hold", name: "On Hold", requiredPermission: controlPermissions.reopen, allowedTransitions: [{ action: "reopen", targetStage: "__previous__", requiresNote: true, requiresApproval: true }, { action: "cancel", targetStage: "cancelled", requiresNote: true }], optional: true, skippable: false, allowedRoles: ["owner", "project_manager", "organization_admin", "organization_owner"] },
  { key: "cancelled", name: "Cancelled", requiredPermission: controlPermissions.reopen, allowedTransitions: [{ action: "reopen", targetStage: "__previous__", requiresNote: true, requiresApproval: true }], optional: true, skippable: false, allowedRoles: ["owner", "project_manager", "organization_admin", "organization_owner"] },
);
const previousStageByKey = new Map(softwareDeliveryStages.slice(0, -2).map((stage, index, stages) => [stage.key, stages[Math.max(0, index - 1)]?.key || stage.key]));
softwareDeliveryStages.forEach((stage) => {
  if (["on_hold", "cancelled"].includes(stage.key)) return;
  stage.allowedTransitions.push(
    { action: "hold", targetStage: "on_hold", requiresNote: true },
    { action: "cancel", targetStage: "cancelled", requiresNote: true },
    { action: "send_back", targetStage: previousStageByKey.get(stage.key), requiresNote: true },
  );
});

const simpleStages = [
  ["planning", "Planning", "approve", "execution"],
  ["execution", "Execution", "complete", "completed"],
  ["completed", "Completed", null, null],
].map(([key, name, action, targetStage]) => ({
  key, name, requiredPermission: permission(key, action || "complete"), responsibleDepartment: null,
  requiredFields: [], allowedTransitions: action ? [{ action, targetStage, requiresNote: false }] : [], optional: false, skippable: false,
}));

const marketingStages = [
  ["brief", "Brief", "approve", "content"], ["content", "Content", "approve", "review"],
  ["review", "Review", "approve", "launch"], ["launch", "Launch", "launch", "completed"], ["completed", "Completed", null, null],
].map(([key, name, action, targetStage]) => ({
  key, name, requiredPermission: permission(key, action || "complete"), responsibleDepartment: "Marketing Department",
  requiredFields: key === "brief" ? ["scope", "dueDate"] : [], allowedTransitions: action ? [{ action, targetStage, requiresNote: false }] : [], optional: false, skippable: false,
}));

const agencyStages = [
  ["discovery", "Discovery", "approve", "proposal"], ["proposal", "Proposal", "approve", "delivery"],
  ["delivery", "Delivery", "complete", "review"], ["review", "Client review", "approve", "completed"], ["completed", "Completed", null, null],
].map(([key, name, action, targetStage]) => ({
  key, name, requiredPermission: permission(key, action || "complete"), responsibleDepartment: null,
  requiredFields: key === "proposal" ? ["scope", "budget", "dueDate"] : [], allowedTransitions: action ? [{ action, targetStage, requiresNote: false }] : [], optional: false, skippable: false,
}));

const SYSTEM_WORKFLOW_TEMPLATES = Object.freeze([
  { key: "software_delivery", name: "Software Delivery", version: 1, changeRequestApprovalStage: "executive_review", stages: softwareDeliveryStages },
  { key: "simple", name: "Simple", version: 1, changeRequestApprovalStage: "planning", stages: simpleStages },
  { key: "marketing_campaign", name: "Marketing Campaign", version: 1, changeRequestApprovalStage: "review", stages: marketingStages },
  { key: "agency_client_project", name: "Agency Client Project", version: 1, changeRequestApprovalStage: "proposal", stages: agencyStages },
].map((template) => validateWorkflowTemplate(template)));

module.exports = { SYSTEM_WORKFLOW_TEMPLATES, softwareDeliveryStages };
