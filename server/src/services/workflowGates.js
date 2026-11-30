const Task = require("../models/Task");
const { missingRequiredFields } = require("./workflowEngine");

async function evaluateWorkflowGates({ project, stage, session }) {
  const gates = stage?.gates || [];
  if (!gates.length) return { failures: [], warnings: [] };
  const tasks = gates.some((gate) => ["no_tasks_in_columns", "no_open_bug_tasks"].includes(gate.type))
    ? await Task.find({ project: project._id }).select("columnId labels completedAt").session(session).lean()
    : [];
  const failures = [];
  const warnings = [];
  for (const gate of gates) {
    let count = 0;
    let message = "";
    if (gate.type === "no_tasks_in_columns") {
      count = tasks.filter((task) => gate.columnIds.includes(task.columnId)).length;
      message = `${count} task(s) remain in columns: ${gate.columnIds.join(", ")}`;
    } else if (gate.type === "no_open_bug_tasks") {
      count = tasks.filter((task) => (task.labels || []).includes("bug") && !task.completedAt).length;
      message = `${count} open bug task(s) remain`;
    } else if (gate.type === "all_milestones_complete") {
      count = (project.projectMilestones || []).filter((milestone) => milestone.progress < 100 && !milestone.completedAt).length;
      message = `${count} milestone(s) are incomplete`;
    } else if (gate.type === "required_fields_present") {
      const missing = missingRequiredFields(project, stage);
      count = missing.length;
      message = `Required fields missing: ${missing.join(", ")}`;
    }
    if (!count) continue;
    const item = { type: gate.type, mode: gate.mode, message };
    (gate.mode === "warn" ? warnings : failures).push(item);
  }
  return { failures, warnings };
}

module.exports = { evaluateWorkflowGates };
