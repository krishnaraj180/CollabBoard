#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { env } = require("../config/env");
const { connectDb, disconnectDb } = require("../config/db");
const Project = require("../models/Project");
const WorkflowTemplate = require("../models/WorkflowTemplate");
const { systemTemplate } = require("../services/workflowEngine");

function parseArgs(argv = process.argv.slice(2)) {
  const args = { apply: false, report: null, undo: null };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--apply") args.apply = true;
    else if (value === "--report") args.report = argv[++index];
    else if (value === "--undo") args.undo = argv[++index];
    else throw new Error(`Unknown migration argument: ${value}`);
  }
  return args;
}

function databaseName(uri) {
  try { return new URL(uri).pathname.replace(/^\//, "").split(/[?#]/)[0]; } catch { return ""; }
}

function assertProductionSafety(uri = env.mongoUri) {
  const name = databaseName(uri).toLowerCase();
  const productionNames = (process.env.PRODUCTION_DATABASE_NAMES || "production,prod,collabboard-production,collabboard_prod")
    .split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  if (productionNames.includes(name)) throw new Error(`Workflow migration refused for production database name: ${name}`);
}

function outputPath(value, fallback) { return path.resolve(value || fallback); }
function saveJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function migrate({ apply = false, reportFile = null, undoFile = null } = {}) {
  const template = await WorkflowTemplate.findOne({ organizationId: null, key: "software_delivery" }).sort({ version: -1 }).lean() || systemTemplate();
  if (apply && !template._id) throw new Error("Software Delivery system template is not seeded; refusing to guess or create it during migration");
  const reportPath = outputPath(reportFile, path.join(process.cwd(), `workflow-template-migration-${Date.now()}.json`));
  const undoPath = outputPath(undoFile, `${reportPath}.undo.json`);
  const report = { version: 1, mode: apply ? "apply" : "dry-run", database: mongoose.connection.name, template: { id: String(template._id || "system-data"), key: template.key, version: template.version }, scanned: 0, attached: 0, alreadyAttached: 0, ambiguous: [], changes: [], startedAt: new Date().toISOString(), finishedAt: null };
  const undo = [];
  const validStages = new Set(template.stages.map((stage) => stage.key));
  for await (const project of Project.find({}).sort({ _id: 1 }).cursor()) {
    report.scanned += 1;
    const currentTemplate = project.workflowTemplateId ? String(project.workflowTemplateId) : null;
    if (currentTemplate === String(template._id || "system-data")) {
      report.alreadyAttached += 1;
      continue;
    }
    if (currentTemplate) {
      report.ambiguous.push({ projectId: String(project._id), workflowStage: project.workflowStage, currentTemplateId: currentTemplate, reason: "project already uses a different template; no guess made" });
      continue;
    }
    if (!validStages.has(project.workflowStage)) {
      report.ambiguous.push({ projectId: String(project._id), workflowStage: project.workflowStage, reason: "stage is not present in Software Delivery; no guess made" });
      continue;
    }
    const change = { projectId: String(project._id), fromTemplateId: currentTemplate, fromTemplateVersion: project.workflowTemplateVersion || null, toTemplateId: String(template._id || "system-data"), toTemplateVersion: template.version, workflowStage: project.workflowStage };
    report.changes.push(change);
    if (apply && template._id) {
      const result = await Project.updateOne({ _id: project._id, workflowTemplateId: project.workflowTemplateId || null }, { $set: { workflowTemplateId: template._id, workflowTemplateVersion: template.version } });
      if (result.modifiedCount) {
        report.attached += 1;
        undo.push({ projectId: String(project._id), expectedTemplateId: String(template._id), restoreTemplateId: currentTemplate, restoreTemplateVersion: project.workflowTemplateVersion || 1 });
      }
    } else if (!apply) {
      report.attached += 1;
      undo.push(change);
    }
  }
  report.finishedAt = new Date().toISOString();
  saveJson(reportPath, report);
  saveJson(undoPath, { version: 1, database: mongoose.connection.name, entries: undo });
  return { report, reportPath, undoPath };
}

async function main() {
  const args = parseArgs();
  assertProductionSafety();
  await connectDb();
  try {
    const result = await migrate({ apply: args.apply, reportFile: args.report, undoFile: args.undo });
    console.log(JSON.stringify({ mode: result.report.mode, reportFile: result.reportPath, undoFile: result.undoPath, scanned: result.report.scanned, attached: result.report.attached, ambiguous: result.report.ambiguous.length }, null, 2));
  } finally { await disconnectDb(); }
}

if (require.main === module) main().catch((error) => { console.error(`Workflow template migration failed: ${error.message}`); process.exitCode = 1; });

module.exports = { parseArgs, databaseName, assertProductionSafety, migrate };
