const Organization = require("../models/Organization");
const OrganizationInvitation = require("../models/OrganizationInvitation");
const Workspace = require("../models/Workspace");
const Project = require("../models/Project");
const Message = require("../models/Message");
const OrganizationUsage = require("../models/OrganizationUsage");

async function computeOrganizationUsage(organizationId) {
  const org = await Organization.findById(organizationId)
    .select("ownerId members departments locations")
    .lean();
  if (!org) return null;

  const activeMemberIds = new Set();
  for (const m of org.members || []) {
    if (m.status === "active" && m.user) {
      activeMemberIds.add(String(m.user));
    }
  }
  if (org.ownerId) {
    activeMemberIds.add(String(org.ownerId));
  }

  const now = new Date();
  const pendingInvites = await OrganizationInvitation.find({
    organization: organizationId,
    status: "pending",
    expiresAt: { $gt: now },
  })
    .select("email")
    .lean();

  const workspaceIds = await Workspace.find({ organizationId }).distinct("_id");
  const workspacesCount = workspaceIds.length;
  const projectsCount = workspaceIds.length
    ? await Project.countDocuments({ workspace: { $in: workspaceIds } })
    : 0;

  // Storage bytes from message attachments in workspaces belonging to this org
  let storageBytes = 0;
  if (workspaceIds.length) {
    const agg = await Message.aggregate([
      { $match: { workspace: { $in: workspaceIds }, "attachments.0": { $exists: true } } },
      { $unwind: "$attachments" },
      { $group: { _id: null, total: { $sum: { $ifNull: ["$attachments.size", 0] } } } },
    ]);
    storageBytes = agg[0]?.total || 0;
  }

  return {
    activeSeats: activeMemberIds.size,
    reservedSeats: pendingInvites.length,
    workspaces: workspacesCount,
    projects: projectsCount,
    departments: (org.departments || []).filter((d) => d.active !== false).length,
    locations: (org.locations || []).length,
    storageBytes,
  };
}

async function getOrCreateUsage(organizationId) {
  let usage = await OrganizationUsage.findOne({ organizationId }).lean();
  if (usage) return usage;

  const computed = await computeOrganizationUsage(organizationId);
  if (!computed) return null;

  usage = await OrganizationUsage.findOneAndUpdate(
    { organizationId },
    {
      $setOnInsert: {
        organizationId,
        resources: computed,
        lastReconciledAt: new Date(),
      },
    },
    { upsert: true, new: true }
  ).lean();

  return usage;
}

async function reconcileOrganizationUsage(organizationId, { dryRun = false } = {}) {
  const computed = await computeOrganizationUsage(organizationId);
  if (!computed) return null;

  const existing = await OrganizationUsage.findOne({ organizationId }).lean();
  const discrepancies = {};
  if (existing?.resources) {
    for (const [key, val] of Object.entries(computed)) {
      if ((existing.resources[key] || 0) !== val) {
        discrepancies[key] = { recorded: existing.resources[key] || 0, actual: val };
      }
    }
  }

  if (!dryRun) {
    await OrganizationUsage.findOneAndUpdate(
      { organizationId },
      {
        $set: {
          resources: computed,
          lastReconciledAt: new Date(),
        },
        $inc: { version: 1 },
      },
      { upsert: true, new: true }
    );
  }

  return {
    organizationId: String(organizationId),
    dryRun,
    resources: computed,
    discrepancies,
  };
}

module.exports = {
  computeOrganizationUsage,
  getOrCreateUsage,
  reconcileOrganizationUsage,
};
