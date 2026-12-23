const { z } = require("zod");
const Workspace = require("../models/Workspace");
const Organization = require("../models/Organization");
const Channel = require("../models/Channel");
const Message = require("../models/Message");
const { AppError, asyncHandler } = require("../utils/errors");
const { requireMember, getMemberUserId } = require("../utils/access");
const { organizationMemberOf } = require("../utils/organizationAccess");
const { emitToChannel, emitToWorkspace } = require("../services/realtimeEmit");
const { notifyUsers } = require("../utils/notify");
const { resolveTenantFromParent } = require("../utils/organizationAccess");
const { secureBody } = require("../utils/inputSecurity");
const { loadTenantResource } = require("../services/tenantAccess");
const { requirePermission } = require("../services/tenantAccess");
const { grantUser, allRoomVariants } = require("../services/realtimeAccess");

const channelSchema = z.object({
  params: z.object({ workspaceId: z.string() }),
  body: secureBody(z.object({
    name: z.string().min(2).max(80),
    memberIds: z.array(z.string()).optional().default([]),
    type: z.enum(["group", "dm"]).optional().default("group"),
  })),
});

const messageUpdateSchema = z.object({
  params: z.object({ channelId: z.string(), messageId: z.string() }),
  body: secureBody(z.object({ body: z.string().min(1).max(4000) })),
});

const messageReadSchema = z.object({
  params: z.object({ channelId: z.string(), messageId: z.string() }),
});

async function loadWorkspace(id, userId, { allowSuperAdmin = false } = {}) {
  const workspace = await loadTenantResource(Workspace, id?._id || id, { _id: userId, platformRole: allowSuperAdmin ? "super_admin" : null }, { route: "chat.workspace" });
  if (workspace.organizationId) {
    const organization = await Organization.findById(workspace.organizationId).select("status members");
    if (!allowSuperAdmin && (!organization || organization.status !== "active" || !await organizationMemberOf(organization, userId))) {
      throw new AppError("You do not have access to this organization workspace", 403);
    }
  }
  if (!allowSuperAdmin) return { workspace, membership: requireMember(workspace, userId) };
  return { workspace, membership: null };
}

function requireWritableMember(membership) {
  if (membership.role === "viewer") {
    throw new AppError("Viewers have read-only access", 403);
  }
}

function assertChannelMember(channel, userId) {
  if (!channel.members.some((id) => String(id) === String(userId))) {
    throw new AppError("You are not a member of this channel", 403);
  }
}

const listChannels = asyncHandler(async (req, res) => {
  const isSuperAdmin = req.user.platformRole === "super_admin";
  await loadWorkspace(req.params.workspaceId, req.user._id, { allowSuperAdmin: isSuperAdmin });
  const channels = await Channel.find(isSuperAdmin ? { workspace: req.params.workspaceId } : {
    workspace: req.params.workspaceId,
    members: req.user._id,
  })
    .populate("members", "name email avatarColor")
    .sort({ type: 1, name: 1 });
  res.json({ channels });
});

const createChannel = asyncHandler(async (req, res) => {
  const { workspace, membership } = await loadWorkspace(req.params.workspaceId, req.user._id);
  if (workspace.organizationId) await requirePermission("channel:create", workspace, req.user);
  requireWritableMember(membership);
  const memberIds = new Set([String(req.user._id), ...(req.body.memberIds || [])]);
  if (req.body.type === "dm" && memberIds.size !== 2) throw new AppError("Direct messages require exactly one other member", 400);
  const workspaceIds = new Set(workspace.members.map((m) => getMemberUserId(m)));
  for (const id of memberIds) {
    if (!workspaceIds.has(id)) throw new AppError("Channel members must belong to the workspace", 400);
  }
  const channel = await Channel.create({
    organizationId: resolveTenantFromParent(workspace),
    workspace: workspace._id,
    type: req.body.type || "group",
    name: req.body.type === "dm" ? "Direct message" : req.body.name,
    members: [...memberIds],
    createdBy: req.user._id,
  });
  for (const memberId of memberIds) {
    await grantUser(req.app.get("io"), workspace.organizationId, memberId, allRoomVariants("channel", channel, workspace.organizationId));
  }
  await channel.populate("members", "name email avatarColor");
  emitToWorkspace(req.app.get("io"), workspace, "channel:created", { channel });
  res.status(201).json({ channel });
});

const listMessages = asyncHandler(async (req, res) => {
  const channel = await loadTenantResource(Channel, req.params.channelId, req.user, { populate: "workspace", route: req.originalUrl });
  const isSuperAdmin = req.user.platformRole === "super_admin";
  await loadWorkspace(channel.workspace, req.user._id, { allowSuperAdmin: isSuperAdmin });
  if (!isSuperAdmin) assertChannelMember(channel, req.user._id);
  if (isSuperAdmin) console.warn(JSON.stringify({ event: "super_admin.chat_read", userId: String(req.user._id), organizationId: channel.organizationId ? String(channel.organizationId) : null, workspaceId: String(channel.workspace._id || channel.workspace), channelId: String(channel._id), timestamp: new Date().toISOString() }));
  const limit = Math.min(Number(req.query.limit || 50), 100);
  const before = req.query.before;
  const filter = { channel: channel._id };
  if (before) filter.createdAt = { $lt: new Date(before) };
  const messages = await Message.find(filter)
    .populate("sender", "name email avatarColor")
    .sort({ createdAt: -1 })
    .limit(limit);
  res.json({ messages: messages.reverse() });
});

const createMessage = asyncHandler(async (req, res) => {
  const channel = await loadTenantResource(Channel, req.params.channelId, req.user, { populate: "workspace", route: req.originalUrl });
  const { workspace, membership } = await loadWorkspace(channel.workspace, req.user._id);
  if (workspace.organizationId) await requirePermission("channel:message", channel, req.user);
  requireWritableMember(membership);
  assertChannelMember(channel, req.user._id);

  const uploadedBytes = (req.files || []).reduce((total, file) => total + (Number(file.size) || 0), 0);
  if (uploadedBytes > 0 && workspace.organizationId) {
    const { assertFeatureAccess, assertResourceCapacity } = require("../services/entitlementService");
    await assertFeatureAccess(workspace.organizationId, "fileUploads");
    await assertResourceCapacity(workspace.organizationId, "storageBytes", uploadedBytes);
  }

  const body = (req.body.body || "").trim();
  const attachments = (req.files || []).map((file) => ({
    filename: file.filename,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    url: `/api/files/${file.filename}`,
  }));
  if (!body && attachments.length === 0) {
    throw new AppError("Message cannot be empty", 400);
  }

  const message = await Message.create({
    organizationId: resolveTenantFromParent(workspace),
    workspace: channel.workspace,
    channel: channel._id,
    sender: req.user._id,
    body,
    attachments,
  });
  req.uploadsPersisted = true;
  await message.populate("sender", "name email avatarColor");

  const payload = { message };
  emitToChannel(req.app.get("io"), channel, "chat:message", payload);

  const others = channel.members.filter((id) => String(id) !== String(req.user._id));
  await notifyUsers(req.app.get("io"), others, {
    resource: workspace,
    type: "chat.message",
    title: channel.name || "Direct message",
    body: `${req.user.name}: ${body || "sent a file"}`,
    link: `/app/w/${channel.workspace}/chat/${channel._id}`,
    meta: { channelId: String(channel._id) },
  });

  res.status(201).json({ message });
});

async function loadMessage(req) {
  const channel = await loadTenantResource(Channel, req.params.channelId, req.user, { populate: "workspace", route: req.originalUrl });
  const { membership } = await loadWorkspace(channel.workspace, req.user._id);
  assertChannelMember(channel, req.user._id);
  const message = await loadTenantResource(Message, req.params.messageId, req.user, { populate: { path: "channel", populate: { path: "workspace" } }, route: req.originalUrl });
  return { channel, membership, message };
}

const updateMessage = asyncHandler(async (req, res) => {
  const { channel, membership, message } = await loadMessage(req);
  if (channel.organizationId) await requirePermission("channel:message", channel, req.user);
  requireWritableMember(membership);
  if (String(message.sender) !== String(req.user._id)) throw new AppError("You can only edit your own messages", 403);
  message.body = req.body.body.trim();
  message.editedAt = new Date();
  await message.save();
  await message.populate("sender", "name email avatarColor");
  emitToChannel(req.app.get("io"), channel, "chat:message-updated", { message });
  res.json({ message });
});

const deleteMessage = asyncHandler(async (req, res) => {
  const { channel, membership, message } = await loadMessage(req);
  if (channel.organizationId) await requirePermission("channel:message", channel, req.user);
  requireWritableMember(membership);
  if (String(message.sender) !== String(req.user._id) && membership.role !== "owner" && membership.role !== "admin") {
    throw new AppError("You can only delete your own messages", 403);
  }
  message.body = "";
  message.attachments = [];
  message.deletedAt = new Date();
  await message.save();
  emitToChannel(req.app.get("io"), channel, "chat:message-deleted", { messageId: String(message._id), channelId: String(channel._id) });
  res.json({ ok: true });
});

const markMessageRead = asyncHandler(async (req, res) => {
  const { channel, message } = await loadMessage(req);
  if (!message.readBy.some((id) => String(id) === String(req.user._id))) {
    message.readBy.push(req.user._id);
    await message.save();
    emitToChannel(req.app.get("io"), channel, "chat:read", { channelId: String(channel._id), messageId: String(message._id), userId: String(req.user._id) });
  }
  res.json({ ok: true });
});

module.exports = {
  channelSchema,
  listChannels,
  createChannel,
  listMessages,
  createMessage,
  messageUpdateSchema,
  messageReadSchema,
  updateMessage,
  deleteMessage,
  markMessageRead,
};
