#!/usr/bin/env node
/* Staging-only smoke test. It creates uniquely named records and never clears a database. */
const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { io: socketIo } = require("socket.io-client");

const baseUrl = (process.env.SMOKE_BASE_URL || "http://localhost:5000").replace(/\/$/, "");
const mongoUri = process.env.SMOKE_MONGODB_URI || process.env.MONGODB_URI || "";
const password = process.env.SMOKE_PASSWORD || `Smoke-${Date.now()}-safe`;
const suffix = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;

const Organization = require("../models/Organization");
const OrganizationMembership = require("../models/OrganizationMembership");
const Workspace = require("../models/Workspace");
const Project = require("../models/Project");
const Task = require("../models/Task");
const Channel = require("../models/Channel");
const Message = require("../models/Message");
const Notification = require("../models/Notification");

function parseDatabaseName(uri) {
  if (!uri) return "";
  try { return new URL(uri).pathname.replace(/^\//, "").split("?")[0]; } catch { return ""; }
}

function databaseName(uri) { return process.env.SMOKE_DATABASE_NAME || parseDatabaseName(uri); }

function refuseProductionDatabase() {
  const declaredName = (process.env.SMOKE_DATABASE_NAME || "").trim().toLowerCase();
  const uriName = parseDatabaseName(mongoUri).trim().toLowerCase();
  if (declaredName && uriName && declaredName !== uriName) throw new Error(`Refusing to run: SMOKE_DATABASE_NAME (${declaredName}) does not match the database in SMOKE_MONGODB_URI (${uriName}).`);
  const name = declaredName || uriName;
  const productionNames = (process.env.PRODUCTION_DATABASE_NAMES || "production,prod,collabboard-production,collabboard_prod")
    .split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  if (!name) throw new Error("Refusing to run: set SMOKE_DATABASE_NAME or SMOKE_MONGODB_URI so the target database can be verified.");
  if (productionNames.includes(name)) throw new Error(`Refusing to run against production database name: ${name}`);
}

async function api(method, route, cookie, body) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let payload = null;
  try { payload = await response.json(); } catch {}
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  return { status: response.status, body: payload, cookie: cookies[0]?.split(";")[0] || cookie };
}

function expectStatus(result, expected, label) {
  assert.strictEqual(result.status, expected, `${label}: expected ${expected}, got ${result.status} ${JSON.stringify(result.body)}`);
}

function expectSameNotFound(actual, random, label) {
  assert.strictEqual(actual.status, 404, `${label}: cross-tenant id was not hidden`);
  assert.deepStrictEqual(actual.body, random.body, `${label}: response differs from a random id`);
}

async function register(name) {
  const email = `smoke-${name.replace(/\W+/g, "-").toLowerCase()}-${suffix}@example.com`;
  const result = await api("POST", "/api/auth/register", null, { name, email, password });
  expectStatus(result, 201, `register ${name}`);
  return { email, cookie: result.cookie, user: result.body.user };
}

async function seedResources(ownerA, ownerB, shared) {
  await mongoose.connect(mongoUri);
  const organizationA = await Organization.create({
    name: `Smoke Tenant A ${suffix}`, slug: `smoke-a-${suffix}`, createdBy: ownerA.user._id, ownerId: ownerA.user._id,
    members: [{ user: ownerA.user._id, role: "organization_admin" }, { user: shared.user._id, role: "member" }],
  });
  const organizationB = await Organization.create({
    name: `Smoke Tenant B ${suffix}`, slug: `smoke-b-${suffix}`, createdBy: ownerB.user._id, ownerId: ownerB.user._id,
    members: [{ user: ownerB.user._id, role: "organization_admin" }, { user: shared.user._id, role: "member" }],
  });
  await OrganizationMembership.insertMany([
    { organizationId: organizationA._id, userId: ownerA.user._id, role: "organization_owner" },
    { organizationId: organizationA._id, userId: shared.user._id, role: "member" },
    { organizationId: organizationB._id, userId: ownerB.user._id, role: "organization_owner" },
    { organizationId: organizationB._id, userId: shared.user._id, role: "member" },
  ]);
  const legacy = await Workspace.create({ name: `Smoke legacy ${suffix}`, members: [{ user: ownerA.user._id, role: "owner" }] });
  const [workspaceA, workspaceB] = await Workspace.create([
    { name: `Smoke linked A ${suffix}`, organizationId: organizationA._id, members: [{ user: ownerA.user._id, role: "owner" }, { user: shared.user._id, role: "member" }] },
    { name: `Smoke linked B ${suffix}`, organizationId: organizationB._id, members: [{ user: ownerB.user._id, role: "owner" }, { user: shared.user._id, role: "member" }] },
  ]);
  const [projectA, projectB] = await Project.create([
    { workspace: workspaceA._id, name: `Smoke project A ${suffix}`, owner: ownerA.user._id, createdBy: ownerA.user._id },
    { workspace: workspaceB._id, name: `Smoke project B ${suffix}`, owner: ownerB.user._id, createdBy: ownerB.user._id },
  ]);
  const [taskA, taskB] = await Task.create([
    { workspace: workspaceA._id, project: projectA._id, title: "Smoke task A", createdBy: ownerA.user._id, columnId: "backlog" },
    { workspace: workspaceB._id, project: projectB._id, title: "Smoke task B", createdBy: ownerB.user._id, columnId: "backlog" },
  ]);
  const [channelA, channelB] = await Channel.create([
    { organizationId: organizationA._id, workspace: workspaceA._id, name: "Smoke channel A", members: [ownerA.user._id, shared.user._id], createdBy: ownerA.user._id },
    { organizationId: organizationB._id, workspace: workspaceB._id, name: "Smoke channel B", members: [ownerB.user._id, shared.user._id], createdBy: ownerB.user._id },
  ]);
  const uploadDir = path.resolve(process.env.SMOKE_UPLOAD_DIR || path.join(__dirname, "../../uploads"));
  fs.mkdirSync(uploadDir, { recursive: true });
  const filename = `smoke-${suffix}.txt`;
  fs.writeFileSync(path.join(uploadDir, filename), "tenant smoke file\n");
  const messageB = await Message.create({ organizationId: organizationB._id, workspace: workspaceB._id, channel: channelB._id, sender: ownerB.user._id, body: "Smoke file", attachments: [{ filename, originalName: filename, mimeType: "text/plain", size: 18, url: `/api/files/${filename}` }] });
  const notificationB = await Notification.create({ organizationId: organizationB._id, user: ownerA.user._id, type: "smoke", title: "Smoke B", body: "Tenant B notification", meta: { resourceType: "Workspace", resourceId: workspaceB._id } });
  return { organizationA, organizationB, legacy, workspaceA, workspaceB, projectA, projectB, taskA, taskB, channelA, channelB, messageB, notificationB, filename, uploadDir };
}

function connectSocket(cookie) {
  return new Promise((resolve, reject) => {
    const socket = socketIo(baseUrl, { transports: ["websocket"], extraHeaders: { Cookie: cookie } });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

async function main() {
  refuseProductionDatabase();
  if (!mongoUri) throw new Error("Set SMOKE_MONGODB_URI or MONGODB_URI.");
  const ownerA = await register("Tenant A owner");
  const ownerB = await register("Tenant B owner");
  const shared = await register("Shared member");
  const seeded = await seedResources(ownerA, ownerB, shared);
  try {
    const { organizationA: orgA, organizationB: orgB, legacy, workspaceA, projectA, projectB, taskB, channelB, notificationB } = seeded;
    const random = new mongoose.Types.ObjectId().toString();
    expectStatus(await api("GET", `/api/organizations/${orgA._id}`, shared.cookie), 200, "shared member sees tenant A");
    expectStatus(await api("GET", `/api/organizations/${orgB._id}`, shared.cookie), 200, "shared member sees tenant B");
    expectStatus(await api("GET", `/api/workspaces/${legacy._id}`, ownerA.cookie), 200, "legacy workspace member works");
    expectStatus(await api("GET", `/api/workspaces/${workspaceA._id}`, ownerA.cookie), 200, "tenant A workspace read");

    expectSameNotFound(await api("GET", `/api/projects/${projectB._id}`, ownerA.cookie), await api("GET", `/api/projects/${random}`, ownerA.cookie), "project");
    expectSameNotFound(await api("PATCH", `/api/projects/${projectA._id}/tasks/${taskB._id}`, ownerA.cookie, { title: "must not update" }), await api("PATCH", `/api/projects/${projectA._id}/tasks/${random}`, ownerA.cookie, { title: "must not update" }), "task");
    expectSameNotFound(await api("GET", `/api/channels/${channelB._id}/messages`, ownerA.cookie), await api("GET", `/api/channels/${random}/messages`, ownerA.cookie), "channel");
    expectSameNotFound(await api("GET", `/api/files/${seeded.filename}`, ownerA.cookie), await api("GET", `/api/files/smoke-random-${random}.txt`, ownerA.cookie), "file");
    const notifications = await api("GET", "/api/notifications", ownerA.cookie);
    expectStatus(notifications, 200, "shared notifications");
    assert.ok(!notifications.body.notifications.some((item) => String(item._id) === String(notificationB._id)), "cross-tenant notification leaked into list");
    assert.ok(!notifications.body.notifications.some((item) => String(item._id) === random), "random notification id unexpectedly present");

    const socket = await connectSocket(shared.cookie);
    try {
      expectStatus(await api("POST", `/api/organizations/${orgA._id}/members/${shared.user._id}/suspend`, ownerA.cookie), 200, "suspend member");
      expectStatus(await api("GET", `/api/organizations/${orgA._id}`, shared.cookie), 404, "revoked member blocked on next request");
      const socketDenied = await new Promise((resolve) => socket.emit("workspace:join", String(workspaceA._id), resolve));
      assert.ok(socketDenied?.error || socketDenied?.message, "revoked member was not blocked on next socket event");
      expectStatus(await api("POST", `/api/organizations/${orgA._id}/members/${shared.user._id}/reinstate`, ownerA.cookie), 200, "reinstate member");
    } finally { socket.disconnect(); }

    expectStatus(await api("POST", `/api/organizations/${orgA._id}/suspend`, ownerA.cookie), 200, "suspend organization");
    expectStatus(await api("GET", `/api/organizations/${orgA._id}`, ownerA.cookie), 403, "suspended organization blocked");
    expectStatus(await api("POST", `/api/organizations/${orgA._id}/reinstate`, ownerA.cookie), 200, "reinstate organization");
    expectStatus(await api("GET", `/api/organizations/${orgA._id}`, ownerA.cookie), 200, "reinstated organization works");
    console.log(JSON.stringify({ ok: true, baseUrl, database: databaseName(mongoUri), checks: ["project", "task", "channel", "file", "notification", "member-revocation-http", "member-revocation-socket", "organization-suspend-reinstate", "two-org-member", "legacy-workspace"] }, null, 2));
  } finally {
    fs.rmSync(path.join(seeded.uploadDir, seeded.filename), { force: true });
    await mongoose.disconnect();
  }
}

main().catch((error) => { console.error(`Tenant safety smoke test failed: ${error.stack || error.message}`); process.exitCode = 1; });
