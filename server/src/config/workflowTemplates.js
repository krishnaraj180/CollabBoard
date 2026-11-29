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
    responsibleDepartment: WORKFLOW_STAGE_DEPARTMENTS[key]?.[0] || null,
    requiredFields: key === "project_setup" ? ["scope", "budget", "dueDate", "milestones"] : [],
    allowedTransitions: actions.map(([action, targetStage, requiresNote]) => ({ action, targetStage, requiresNote })),
    optional: false,
    skippable: false,
    allowedRoles: [...new Set((transition?.roles || []).concat(key === "qa_testing" || key === "code_review" ? ["engineering_manager", "team_lead"] : []))],
  };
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
  { key: "software_delivery", name: "Software Delivery", version: 1, stages: softwareDeliveryStages },
  { key: "simple", name: "Simple", version: 1, stages: simpleStages },
  { key: "marketing_campaign", name: "Marketing Campaign", version: 1, stages: marketingStages },
  { key: "agency_client_project", name: "Agency Client Project", version: 1, stages: agencyStages },
].map((template) => validateWorkflowTemplate(template)));

module.exports = { SYSTEM_WORKFLOW_TEMPLATES, softwareDeliveryStages };
