const WorkflowTemplate = require("../models/WorkflowTemplate");
const { SYSTEM_WORKFLOW_TEMPLATES } = require("../config/workflowTemplates");
const { tenantNotFound } = require("../utils/tenantErrors");

function systemTemplate(key = "software_delivery") {
  return SYSTEM_WORKFLOW_TEMPLATES.find((template) => template.key === key) || SYSTEM_WORKFLOW_TEMPLATES[0];
}

async function loadProjectTemplate(project, organizationId = null) {
  if (project.workflowTemplateId) {
    const template = await WorkflowTemplate.findOne({
      _id: project.workflowTemplateId,
      $or: [{ organizationId: null }, ...(organizationId ? [{ organizationId }] : [])],
    }).lean();
    if (!template) throw tenantNotFound();
    return template;
  }
  const organizationTemplate = organizationId && await WorkflowTemplate.findOne({ organizationId, key: "software_delivery" }).sort({ version: -1 }).lean();
  return organizationTemplate || (await WorkflowTemplate.findOne({ organizationId: null, key: "software_delivery" }).sort({ version: -1 }).lean()) || systemTemplate();
}

function transitionTable(template) {
  return new Map((template.stages || []).map((stage) => [stage.key, new Map((stage.allowedTransitions || []).map((transition) => [transition.action, { ...transition, stage }]))]));
}

function transitionFor(template, stageKey, action) {
  return transitionTable(template).get(stageKey)?.get(action) || null;
}

function missingRequiredFields(project, stage) {
  return (stage.requiredFields || []).filter((field) => {
    const value = project[field];
    return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
  });
}

function templateLabel(template, stageKey) {
  return template.stages.find((stage) => stage.key === stageKey)?.name || stageKey;
}

module.exports = { loadProjectTemplate, transitionTable, transitionFor, missingRequiredFields, templateLabel, systemTemplate };
