const Channel = require("../models/Channel");
const { resolveTenantFromParent } = require("../utils/organizationAccess");

async function ensureGeneralChannel(workspace, userId, channelId = null) {
  const existing = await Channel.findOne({ workspace: workspace._id, type: "group", name: "general" });
  if (existing) return existing;
  try {
    return await Channel.create({
      ...(channelId ? { _id: channelId } : {}),
      organizationId: resolveTenantFromParent(workspace),
      workspace: workspace._id,
      type: "group",
      name: "general",
      members: workspace.members.map((member) => member.user),
      createdBy: userId,
    });
  } catch (error) {
    if (error.code !== 11000 || !channelId) throw error;
    const retried = await Channel.findOne({ _id: channelId, workspace: workspace._id, type: "group", name: "general" });
    if (retried) return retried;
    throw error;
  }
}

module.exports = { ensureGeneralChannel };
