const request = require("supertest");
const { startDb, stopDb, clearDb, createTestApp, register } = require("./helpers");
const User = require("../src/models/User");
const AuditLog = require("../src/models/AuditLog");

describe("Super Admin workflow boundaries", () => {
  let app;

  beforeAll(async () => { await startDb(); app = createTestApp().app; });
  afterAll(stopDb);
  beforeEach(clearDb);

  test("cannot transition a project without direct workspace membership", async () => {
    const owner = await register(app, { email: "boundary-owner@example.com", name: "Owner" });
    const platform = await register(app, { email: "boundary-platform@example.com", name: "Platform" });
    const ownerCookie = owner.headers["set-cookie"][0];
    const platformCookie = platform.headers["set-cookie"][0];
    await User.findByIdAndUpdate(platform.body.user._id, { platformRole: "super_admin" });
    const workspace = await request(app).post("/api/workspaces").set("Cookie", ownerCookie).send({ name: "Boundary workspace" });
    const project = await request(app).post(`/api/workspaces/${workspace.body.workspace._id}/projects`).set("Cookie", ownerCookie).send({ name: "Boundary project" });

    const denied = await request(app).post(`/api/projects/${project.body.project._id}/workflow`).set("Cookie", platformCookie).send({ action: "approve" });
    expect(denied.status).toBe(403);
  });

  test("uses the separate audited proposal path and requires a reason", async () => {
    const owner = await register(app, { email: "proposal-owner@example.com", name: "Owner" });
    const platform = await register(app, { email: "proposal-platform@example.com", name: "Platform" });
    const ownerCookie = owner.headers["set-cookie"][0];
    const platformCookie = platform.headers["set-cookie"][0];
    await User.findByIdAndUpdate(platform.body.user._id, { platformRole: "super_admin" });
    const organization = await request(app).post("/api/organizations").set("Cookie", ownerCookie).send({ name: "Proposal boundary" });
    const organizationId = organization.body.organization._id;
    const proposal = await request(app).post(`/api/organizations/${organizationId}/proposals`).set("Cookie", ownerCookie).send({
      name: "Audited proposal", clientName: "Client", description: "Description", quotation: 100,
      startDate: "2026-12-01T00:00:00.000Z", expectedCompletionDate: "2027-01-01T00:00:00.000Z",
    });
    expect(proposal.status).toBe(201);

    const missingReason = await request(app)
      .post(`/api/organizations/${organizationId}/proposals/${proposal.body.proposal._id}/super-admin-decision`)
      .set("Cookie", platformCookie).send({ action: "reject" });
    expect(missingReason.status).toBe(400);

    const normalPath = await request(app)
      .post(`/api/organizations/${organizationId}/proposals/${proposal.body.proposal._id}/decision`)
      .set("Cookie", platformCookie).send({ action: "reject" });
    expect(normalPath.status).toBe(403);

    const decision = await request(app)
      .post(`/api/organizations/${organizationId}/proposals/${proposal.body.proposal._id}/super-admin-decision`)
      .set("Cookie", platformCookie).send({ action: "reject", reason: "Platform safety review" });
    expect(decision.status).toBe(200);
    const entries = await AuditLog.find({ organizationId, action: "super_admin.proposal_decision" });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ actorType: "super_admin", metadata: { reason: "Platform safety review", action: "reject" } });
  });
});
