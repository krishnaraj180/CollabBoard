const { DEFAULT_DEPARTMENTS } = require("../utils/organization");

const departmentNamesByTemplate = {
  software_development: ["Development Department", "QA Department", "Design Department", "DevOps Department"],
  digital_marketing: ["Marketing Department", "Design Department"],
  design_agency: ["Design Department", "Development Department", "Project Management"],
  business_operations: ["Company Leadership", "Project Management", "Finance Department", "HR Department"],
  proposal_approval: ["Company Leadership", "Project Management", "Finance Department"],
};

const WORKSPACE_TEMPLATES = Object.freeze([
  {
    key: "blank",
    version: 1,
    name: "Blank workspace",
    description: "Start with a workspace and general channel. Add projects when you're ready.",
    departments: [],
  },
  {
    key: "software_development",
    version: 1,
    name: "Software development",
    description: "A starting point for engineering teams, QA, design, and DevOps.",
  },
  {
    key: "digital_marketing",
    version: 1,
    name: "Digital marketing",
    description: "A starting point for campaign and creative teams.",
  },
  {
    key: "design_agency",
    version: 1,
    name: "Design agency",
    description: "A starting point for design and client delivery teams.",
  },
  {
    key: "business_operations",
    version: 1,
    name: "Business operations",
    description: "A starting point for management and internal operations.",
  },
  {
    key: "proposal_approval",
    version: 1,
    name: "Proposal and approval",
    description: "Use CollabBoard's existing proposal and approval process for company projects.",
  },
].map((template) => ({
  ...template,
  departments: template.departments || DEFAULT_DEPARTMENTS
    .filter((department) => departmentNamesByTemplate[template.key]?.includes(department.name))
    .map((department) => ({ name: department.name, positions: [...department.positions] })),
})));

function getWorkspaceTemplate(key) {
  return WORKSPACE_TEMPLATES.find((template) => template.key === key) || null;
}

function publicWorkspaceTemplates() {
  return WORKSPACE_TEMPLATES.map(({ key, version, name, description, departments }) => ({
    key,
    version,
    name,
    description,
    departments,
  }));
}

module.exports = { WORKSPACE_TEMPLATES, getWorkspaceTemplate, publicWorkspaceTemplates };
