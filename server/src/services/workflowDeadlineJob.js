const mongoose = require("mongoose");
const Project = require("../models/Project");
const Workspace = require("../models/Workspace");
const WorkflowTemplate = require("../models/WorkflowTemplate");
const OrganizationMembership = require("../models/OrganizationMembership");
const Notification = require("../models/Notification");
const Organization = require("../models/Organization");
const { recordAuditEvent } = require("./audit");

async function processWorkflowDeadline(data) {
  if (!mongoose.isValidObjectId(data.projectId)) return { skipped: true };
  const project = await Project.findById(data.projectId).lean();
  if (!project || project.workflowStage !== data.stage || project.workflowDeadline?.stage !== data.stage) return { skipped: true };
  const version = Number(String(data.entryId).split(":")[1]);
  if (!Number.isInteger(version) || project.version !== version) return { skipped: true };
  const workspace = await Workspace.findById(project.workspace).lean();
  if (!workspace) return { skipped: true };
  const template = await WorkflowTemplate.findById(project.workflowTemplateId).lean();
  const stage = template?.stages?.find((item) => item.key === data.stage);
  if (!stage) return { skipped: true };
  const now = new Date();
  if (data.phase === "reminder") {
    const claimed = await Project.findOneAndUpdate({ _id: project._id, version, "workflowDeadline.stage": data.stage, "workflowDeadline.reminderSentAt": null }, { $set: { "workflowDeadline.reminderSentAt": now } }, { new: true }).lean();
    if (!claimed) return { skipped: true };
    const ids = [project.owner, project.projectManager].filter(Boolean).map(String);
    await Notification.insertMany(ids.map((user) => ({ organizationId: workspace.organizationId || null, user, type: "workflow.deadline.reminder", title: `${project.name} needs attention`, body: `${stage.name} is approaching its deadline`, link: `/app/w/${workspace._id}/projects/${project._id}`, meta: { projectId: project._id, stage: data.stage } })));
    if (workspace.organizationId) {
      const organization = await Organization.findById(workspace.organizationId);
      await recordAuditEvent({ organization }, { action: "workflow.deadline_reminder", targetType: "Project", targetId: project._id, metadata: { projectId: project._id, stage: data.stage } });
    }
    return { sent: true, phase: data.phase };
  }
  const approverRole = stage.backupApproverRole;
  const approvers = workspace.organizationId && approverRole
    ? await OrganizationMembership.find({ organizationId: workspace.organizationId, role: approverRole, status: "active" }).select("userId").lean()
    : [];
  const claimed = await Project.findOneAndUpdate({ _id: project._id, version, "workflowDeadline.stage": data.stage, "workflowDeadline.escalatedAt": null }, { $set: { "workflowDeadline.escalatedAt": now } }, { new: true }).lean();
  if (!claimed) return { skipped: true };
  await Notification.insertMany(approvers.map(({ userId }) => ({ organizationId: workspace.organizationId || null, user: userId, type: "workflow.deadline.escalated", title: `Approval escalation: ${project.name}`, body: `${stage.name} has passed its deadline`, link: `/app/w/${workspace._id}/projects/${project._id}`, meta: { projectId: project._id, stage: data.stage } })));
  if (workspace.organizationId) {
    const organization = await Organization.findById(workspace.organizationId);
    await recordAuditEvent({ organization }, { action: "workflow.deadline_escalated", targetType: "Project", targetId: project._id, metadata: { projectId: project._id, stage: data.stage, approverId: approvers[0]?.userId || null } });
  }
  return { sent: true, phase: data.phase, approvers: approvers.length };
}

module.exports = { processWorkflowDeadline };
