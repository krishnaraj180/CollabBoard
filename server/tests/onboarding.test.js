const request = require("supertest");
const { startDb, stopDb, clearDb, createTestApp, register } = require("./helpers");
const Organization = require("../src/models/Organization");
const OrganizationMembership = require("../src/models/OrganizationMembership");
const Workspace = require("../src/models/Workspace");
const Channel = require("../src/models/Channel");

describe("organization onboarding", () => {
  let app;

  beforeAll(async () => {
    await startDb();
    app = createTestApp().app;
  });
  afterAll(stopDb);
  beforeEach(clearDb);

  async function createOrganization(cookie, name = "Onboarding Co") {
    return request(app).post("/api/organizations").set("Cookie", cookie).send({ name });
  }

  test("new organization setup persists, provisions one workspace, and completes safely", async () => {
    const owner = await register(app, { email: "onboarding-owner@example.com" });
    const cookie = owner.headers["set-cookie"][0];
    const created = await createOrganization(cookie);
    const organizationId = created.body.organization._id;

    expect(created.status).toBe(201);
    expect(created.body.organization.settings.onboarding).toMatchObject({
      status: "in_progress",
      schemaVersion: 1,
      currentStep: "organization",
    });

    const initial = await request(app).get(`/api/organizations/${organizationId}/onboarding`).set("Cookie", cookie);
    expect(initial.status).toBe(200);
    expect(initial.body.onboarding.progress).toBe(0);
    expect(initial.body.templates.map((template) => template.key)).toContain("blank");

    const organizationStep = await request(app)
      .patch(`/api/organizations/${organizationId}/onboarding/steps`)
      .set("Cookie", cookie)
      .send({ step: "organization", status: "completed", nextStep: "structure", expectedRevision: 0 });
    expect(organizationStep.status).toBe(200);

    const structureStep = await request(app)
      .patch(`/api/organizations/${organizationId}/onboarding/steps`)
      .set("Cookie", cookie)
      .send({ step: "structure", status: "skipped", nextStep: "workspace", expectedRevision: 1 });
    expect(structureStep.status).toBe(200);

    const workspaceBody = { name: "Starter workspace", templateKey: "software_development" };
    const workspaceRequests = await Promise.all([1, 2].map(() => request(app)
      .post(`/api/organizations/${organizationId}/onboarding/workspace`)
      .set("Cookie", cookie)
      .send(workspaceBody)));
    const workspaceResult = workspaceRequests[0];
    const retriedWorkspace = workspaceRequests[1];
    expect(workspaceResult.status).toBe(201);
    expect(retriedWorkspace.status).toBe(201);
    expect(workspaceResult.body.workspace.name).toBe("Starter workspace");
    expect(retriedWorkspace.body.workspace._id).toBe(workspaceResult.body.workspace._id);
    expect(await Organization.countDocuments({ _id: organizationId })).toBe(1);
    expect(await Workspace.countDocuments({ organizationId })).toBe(1);
    expect(await Channel.countDocuments({ workspace: workspaceResult.body.workspace._id, name: "general" })).toBe(1);

    const currentOnboarding = await request(app)
      .get(`/api/organizations/${organizationId}/onboarding`)
      .set("Cookie", cookie);
    expect(currentOnboarding.status).toBe(200);
    const expectedRevision = currentOnboarding.body.onboarding.revision;

    const incomplete = await request(app)
      .post(`/api/organizations/${organizationId}/onboarding/complete`)
      .set("Cookie", cookie)
      .send({ expectedRevision });
    expect(incomplete.status).toBe(400);

    const inviteStep = await request(app)
      .patch(`/api/organizations/${organizationId}/onboarding/steps`)
      .set("Cookie", cookie)
      .send({
        step: "invite_team",
        status: "skipped",
        nextStep: "review",
        expectedRevision,
      });
    expect(inviteStep.status).toBe(200);

    const completed = await request(app)
      .post(`/api/organizations/${organizationId}/onboarding/complete`)
      .set("Cookie", cookie)
      .send({ expectedRevision: inviteStep.body.onboarding.revision });
    expect(completed.status).toBe(200);
    expect(completed.body.onboarding).toMatchObject({ status: "completed", progress: 100 });

    const organization = await Organization.findById(organizationId);
    expect(organization.settings.onboardingState).toBe("ready");
    expect(organization.settings.onboarding.workspaceId.toString()).toBe(workspaceResult.body.workspace._id);
  });

  test("onboarding routes enforce organization membership and administrator permissions", async () => {
    const owner = await register(app, { email: "onboarding-admin@example.com" });
    const outsider = await register(app, { email: "onboarding-outsider@example.com" });
    const organization = await createOrganization(owner.headers["set-cookie"][0], "Private setup");
    const organizationId = organization.body.organization._id;

    const hidden = await request(app)
      .get(`/api/organizations/${organizationId}/onboarding`)
      .set("Cookie", outsider.headers["set-cookie"][0]);
    expect(hidden.status).toBe(404);

    const viewerMembership = await OrganizationMembership.findOne({ organizationId });
    viewerMembership.role = "viewer";
    viewerMembership.roleId = null;
    await viewerMembership.save();
    const forbidden = await request(app)
      .get(`/api/organizations/${organizationId}/onboarding`)
      .set("Cookie", owner.headers["set-cookie"][0]);
    expect(forbidden.status).toBe(403);

    const workspaceForbidden = await request(app)
      .post(`/api/organizations/${organizationId}/onboarding/workspace`)
      .set("Cookie", owner.headers["set-cookie"][0])
      .send({ name: "Unauthorized workspace", templateKey: "blank" });
    expect(workspaceForbidden.status).toBe(403);
  });

  test("existing organizations without onboarding state are not implicitly enrolled", async () => {
    const account = await register(app, { email: "legacy-org-owner@example.com" });
    const organization = await Organization.create({
      name: "Existing customer",
      createdBy: account.body.user._id,
      ownerId: account.body.user._id,
      members: [{ user: account.body.user._id, role: "organization_admin" }],
      settings: { onboardingState: "ready" },
    });
    await OrganizationMembership.create({
      organizationId: organization._id,
      userId: account.body.user._id,
      role: "organization_owner",
    });

    const response = await request(app)
      .get(`/api/organizations/${organization._id}/onboarding`)
      .set("Cookie", account.headers["set-cookie"][0]);
    expect(response.status).toBe(404);
    expect((await Organization.findById(organization._id)).settings.onboarding).toBeUndefined();
  });
});
