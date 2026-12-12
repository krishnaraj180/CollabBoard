#!/usr/bin/env node
const mongoose = require("mongoose");
const WorkflowTemplate = require("../models/WorkflowTemplate");
const { SYSTEM_WORKFLOW_TEMPLATES } = require("../config/workflowTemplates");
const { env } = require("../config/env");

async function main() {
  await mongoose.connect(env.mongoUri);
  try {
    for (const template of SYSTEM_WORKFLOW_TEMPLATES) {
      await WorkflowTemplate.updateOne(
        { organizationId: null, key: template.key, version: template.version },
        { $setOnInsert: { ...template, organizationId: null, isSystem: true, readOnly: true, history: [] } },
        { upsert: true }
      );
    }
    console.log(JSON.stringify({ seeded: SYSTEM_WORKFLOW_TEMPLATES.map(({ key, version }) => ({ key, version })) }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) main().catch((error) => { console.error(`Workflow template seed failed: ${error.message}`); process.exitCode = 1; });

module.exports = { main };
