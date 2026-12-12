const request = require("supertest");
const mongoose = require("mongoose");
const { startDb, stopDb, clearDb, createTestApp, register } = require("./helpers");
const AuditLog = require("../src/models/AuditLog");
const Organization = require("../src/models/Organization");
const { recordAuditEvent } = require("../src/services/audit");

describe("immutable organization audit log", () => {
  let app;

  beforeAll(async () => {
    await startDb();
    app = createTestApp().app;
  });
  afterAll(stopDb);
  beforeEach(clearDb);

  test("writes only allow-listed metadata and rejects model mutations", async () => {
    const owner = await register(app, { email: "audit-owner@example.com" });
    const cookie = owner.headers["set-cookie"][0];
    const organization = (await request(app).post("/api/organizations").set("Cookie", cookie).send({ name: "Audit Org" })).body.organization;
    const entry = await recordAuditEvent({ req: { id: "req-1", ip: "127.0.0.1", get: () => "agent" }, user: { _id: owner.body.user._id }, organization }, {
      action: "organization.settings_changed",
      metadata: { changedFields: ["name"], email: "secret@example.com", password: "secret", requestBody: { token: "x" } },
    });
    expect(entry).toHaveLength(1);
    expect(entry[0].metadata).toEqual({ changedFields: ["name"] });
    await expect(AuditLog.updateOne({ _id: entry[0]._id }, { $set: { action: "auth.login" } })).rejects.toThrow("immutable");
    await expect(AuditLog.deleteOne({ _id: entry[0]._id })).rejects.toThrow("immutable");
  });

  test("read is tenant-filtered and cursor-paginated", async () => {
    const ownerA = await register(app, { email: "audit-a@example.com" });
    const ownerB = await register(app, { email: "audit-b@example.com" });
    const cookieA = ownerA.headers["set-cookie"][0];
    const cookieB = ownerB.headers["set-cookie"][0];
    const orgA = (await request(app).post("/api/organizations").set("Cookie", cookieA).send({ name: "Audit A" })).body.organization;
    const orgB = (await request(app).post("/api/organizations").set("Cookie", cookieB).send({ name: "Audit B" })).body.organization;
    await AuditLog.create({ organizationId: orgA._id, actorId: ownerA.body.user._id, actorType: "user", action: "auth.login" });
    await AuditLog.create({ organizationId: orgA._id, actorId: ownerA.body.user._id, actorType: "user", action: "auth.logout" });
    const first = await request(app).get(`/api/organizations/${orgA._id}/audit?limit=1`).set("Cookie", cookieA);
    expect(first.status).toBe(200);
    expect(first.body.entries).toHaveLength(1);
    expect(first.body.nextCursor).toBeTruthy();
    const second = await request(app).get(`/api/organizations/${orgA._id}/audit?limit=1&cursor=${encodeURIComponent(first.body.nextCursor)}`).set("Cookie", cookieA);
    expect(second.status).toBe(200);
    expect(second.body.entries).toHaveLength(1);
    const crossTenant = await request(app).get(`/api/organizations/${orgB._id}/audit`).set("Cookie", cookieA);
    const nonexistent = await request(app).get(`/api/organizations/${new mongoose.Types.ObjectId()}/audit`).set("Cookie", cookieA);
    expect(crossTenant.status).toBe(404);
    expect(crossTenant.headers["content-type"]).toBe(nonexistent.headers["content-type"]);
    expect(crossTenant.body).toEqual(nonexistent.body);
  });

  test("audit failures do not break the caller", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    await expect(recordAuditEvent({}, { action: "auth.login" })).resolves.toBeNull();
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
    expect(await Organization.countDocuments()).toBe(0);
  });
});
