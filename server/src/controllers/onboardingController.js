const mongoose = require("mongoose");
const { z } = require("zod");
const Organization = require("../models/Organization");
const OrganizationInvitation = require("../models/OrganizationInvitation");
const Workspace = require("../models/Workspace");
const { AppError, asyncHandler } = require("../utils/errors");
const { secureBody } = require("../utils/inputSecurity");
const { requireOrganizationPermission } = require("../utils/organizationAccess");
const { DEFAULT_DEPARTMENTS } = require("../utils/organization");
const { grantUser, roomsForWorkspace } = require("../services/realtimeAccess");
const { ensureGeneralChannel } = require("../services/workspaceBootstrap");
const { getWorkspaceTemplate, publicWorkspaceTemplates, WORKSPACE_TEMPLATES } = require("../config/workspaceTemplates");
const { assertResourceCapacity } = require("../services/entitlementService");

const STEP_KEYS = ["organization", "structure", "workspace", "invite_team", "review"];
const OPTIONAL_STEPS = new Set(["structure", "invite_team"]);

const stepUpdateSchema = z.object({
  params: z.object({ id: z.string() }),
  body: z.object({
    step: z.enum(["organization", "structure", "invite_team"]),
    status: z.enum(["completed", "skipped"]),
    nextStep: z.enum(STEP_KEYS).optional(),
    expectedRevision: z.number().int().min(0),
  }).strict(),
});

const workspaceSchema = z.object({
  params: z.object({ id: z.string() }),
  body: secureBody(z.object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(400).optional().default(""),
    templateKey: z.string().refine((key) => WORKSPACE_TEMPLATES.some((template) => template.key === key), "Choose a valid workspace template"),
  }).strict()),
});

const completeSchema = z.object({
  params: z.object({ id: z.string() }),
  body: z.object({ expectedRevision: z.number().int().min(0) }).strict(),
});

function assertOnboardingAvailable(organization) {
  const onboarding = organization.settings?.onboarding;
  if (!onboarding) throw new AppError("Onboarding is not available for this organization", 404);
  return onboarding;
}

async function assertOnboardingAdmin(req) {
  await requireOrganizationPermission(req.organization, req.user, "organization:update");
}

function stepSnapshot(onboarding, workspaceExists) {
  return STEP_KEYS.map((key) => {
    const stored = onboarding.steps.find((step) => step.key === key);
    let status = stored?.status || "pending";
    if (key === "workspace" && !workspaceExists && onboarding.status !== "completed") status = "pending";
    if (key === "review" && onboarding.status !== "completed") status = "pending";
    return {
      key,
      status,
      completedAt: stored?.completedAt || null,
    };
  });
}

async function responseFor(organization) {
  const onboarding = assertOnboardingAvailable(organization);
  const workspace = onboarding.workspaceId
    ? await Workspace.findOne({ _id: onboarding.workspaceId, organizationId: organization._id }).select("_id name description").lean()
    : null;
  const steps = stepSnapshot(onboarding, Boolean(workspace));
  const resolvedSteps = steps.filter((step) => step.status === "completed" || step.status === "skipped").length;
  return {
    onboarding: {
      status: onboarding.status,
      schemaVersion: onboarding.schemaVersion,
      currentStep: onboarding.currentStep,
      revision: onboarding.revision,
      progress: onboarding.status === "completed" ? 100 : Math.round((resolvedSteps / steps.length) * 100),
      steps,
      selectedTemplate: onboarding.selectedTemplate?.key
        ? { key: onboarding.selectedTemplate.key, version: onboarding.selectedTemplate.version }
        : null,
      workspace,
      organization: {
        name: organization.name,
        industry: organization.industry,
        companySize: organization.companySize,
        country: organization.country,
        timeZone: organization.timeZone,
        preferredLanguage: organization.preferredLanguage,
        description: organization.description,
        website: organization.website,
      },
    },
    templates: publicWorkspaceTemplates(),
  };
}

async function markWorkspaceStepComplete(organizationId, userId) {
  const organization = await Organization.findById(organizationId);
  if (!organization) throw new AppError("Organization not found", 404);
  const onboarding = assertOnboardingAvailable(organization);
  if (onboarding.status === "completed") return organization;
  const steps = onboarding.steps.map((step) => step.key === "workspace"
    ? { ...step.toObject(), status: "completed", completedAt: step.completedAt || new Date(), completedBy: step.completedBy || userId }
    : step.toObject());
  const updated = await Organization.findOneAndUpdate(
    { _id: organizationId, "settings.onboarding.revision": onboarding.revision },
    {
      $set: {
        "settings.onboarding.steps": steps,
        "settings.onboarding.currentStep": "invite_team",
        "settings.onboarding.lastActivityAt": new Date(),
      },
      $inc: { "settings.onboarding.revision": 1 },
    },
    { new: true, runValidators: true }
  );
  if (updated) return updated;
  const latest = await Organization.findById(organizationId);
  if (latest?.settings?.onboarding?.steps?.some((step) => step.key === "workspace" && step.status === "completed")) return latest;
  throw new AppError("Onboarding changed in another session. Refresh and retry.", 409);
}

const get = asyncHandler(async (req, res) => {
  await assertOnboardingAdmin(req);
  res.json(await responseFor(req.organization));
});

const updateStep = asyncHandler(async (req, res) => {
  await assertOnboardingAdmin(req);
  const onboarding = assertOnboardingAvailable(req.organization);
  if (onboarding.status !== "in_progress") throw new AppError("Onboarding is already complete", 409);

  const { step, status, expectedRevision, nextStep } = req.body;
  if (status === "skipped" && !OPTIONAL_STEPS.has(step)) {
    throw new AppError("This onboarding step is required", 400);
  }
  const currentStep = onboarding.steps.find((item) => item.key === step);
  if (!currentStep) throw new AppError("Unknown onboarding step", 400);

  if (status === "completed") {
    if (step === "organization" && (!req.organization.name || req.organization.name.trim().length < 2)) {
      throw new AppError("Complete the organization profile before continuing", 400);
    }
    if (step === "structure" && !req.organization.departments.length && !req.organization.locations.length) {
      throw new AppError("Add at least one department or location, or skip this step", 400);
    }
    if (step === "invite_team") {
      const invitation = await OrganizationInvitation.exists({
        organization: req.organization._id,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      });
      if (!invitation) throw new AppError("Send at least one valid invitation, or skip this step", 400);
    }
  }

  const now = new Date();
  const steps = onboarding.steps.map((item) => item.key === step
    ? { ...item.toObject(), status, completedAt: status === "completed" ? now : null, completedBy: status === "completed" ? req.user._id : null }
    : item.toObject());
  const next = nextStep || (step === "organization" ? "structure" : step === "structure" ? "workspace" : "review");

  if (onboarding.revision !== expectedRevision) {
    if (currentStep.status === status && onboarding.currentStep === next) return res.json(await responseFor(req.organization));
    throw new AppError("Onboarding changed in another session. Refresh and retry.", 409);
  }

  const updated = await Organization.findOneAndUpdate(
    { _id: req.organization._id, "settings.onboarding.revision": expectedRevision },
    {
      $set: {
        "settings.onboarding.steps": steps,
        "settings.onboarding.currentStep": next,
        "settings.onboarding.lastActivityAt": now,
      },
      $inc: { "settings.onboarding.revision": 1 },
    },
    { new: true, runValidators: true }
  );
  if (!updated) throw new AppError("Onboarding changed in another session. Refresh and retry.", 409);
  res.json(await responseFor(updated));
});

const createWorkspace = asyncHandler(async (req, res) => {
  await assertOnboardingAdmin(req);
  await requireOrganizationPermission(req.organization, req.user, "organization:workspaces");
  let organization = req.organization;
  let onboarding = assertOnboardingAvailable(organization);
  if (onboarding.status !== "in_progress") throw new AppError("Onboarding is already complete", 409);
  if (onboarding.steps.find((step) => step.key === "organization")?.status !== "completed") {
    throw new AppError("Complete the organization profile before creating a workspace", 400);
  }
  const template = getWorkspaceTemplate(req.body.templateKey);
  if (!template) throw new AppError("Workspace template not found", 404);
  if (!onboarding.workspaceId) await assertResourceCapacity(organization._id, "workspaces", 1);

  let workspaceId = onboarding.workspaceId;
  let generalChannelId = onboarding.generalChannelId;
  if (workspaceId && onboarding.selectedTemplate?.key !== template.key) {
    throw new AppError("A workspace has already been selected for this onboarding", 409);
  }

  if (!workspaceId) {
    workspaceId = new mongoose.Types.ObjectId();
    generalChannelId = new mongoose.Types.ObjectId();
    const reserved = await Organization.findOneAndUpdate(
      {
        _id: organization._id,
        "settings.onboarding.status": "in_progress",
        "settings.onboarding.revision": onboarding.revision,
        "settings.onboarding.workspaceId": null,
      },
      {
        $set: {
          "settings.onboarding.workspaceId": workspaceId,
          "settings.onboarding.generalChannelId": generalChannelId,
          "settings.onboarding.selectedTemplate": { key: template.key, version: template.version },
          "settings.onboarding.lastActivityAt": new Date(),
        },
        $inc: { "settings.onboarding.revision": 1 },
      },
      { new: true, runValidators: true }
    );
    if (reserved) {
      organization = reserved;
      onboarding = reserved.settings.onboarding;
    } else {
      organization = await Organization.findById(organization._id);
      onboarding = assertOnboardingAvailable(organization);
      if (!onboarding.workspaceId || onboarding.selectedTemplate?.key !== template.key) {
        throw new AppError("Onboarding changed in another session. Refresh and retry.", 409);
      }
      workspaceId = onboarding.workspaceId;
      generalChannelId = onboarding.generalChannelId;
    }
  }

  let workspace = await Workspace.findOne({ _id: workspaceId, organizationId: organization._id });
  if (!workspace) {
    const departments = template.departments.length
      ? template.departments
      : template.key === "blank"
        ? []
        : DEFAULT_DEPARTMENTS.map((department) => ({ name: department.name, positions: [...department.positions] }));
    try {
      workspace = await Workspace.create({
        _id: workspaceId,
        name: req.body.name,
        description: req.body.description,
        organizationId: organization._id,
        members: [{ user: req.user._id, role: "owner" }],
        organization: { version: 3, departments },
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      workspace = await Workspace.findOne({ _id: workspaceId, organizationId: organization._id });
      if (!workspace) throw error;
    }
  }

  await ensureGeneralChannel(workspace, req.user._id, generalChannelId);
  const io = req.app.get("io");
  if (io) await grantUser(io, organization._id, req.user._id, await roomsForWorkspace(workspace));

  const updated = await markWorkspaceStepComplete(organization._id, req.user._id);
  res.status(201).json({ workspace: { _id: workspace._id, name: workspace.name, description: workspace.description }, ...(await responseFor(updated)) });
});

const complete = asyncHandler(async (req, res) => {
  await assertOnboardingAdmin(req);
  const onboarding = assertOnboardingAvailable(req.organization);
  if (onboarding.status === "completed") return res.json(await responseFor(req.organization));
  if (onboarding.revision !== req.body.expectedRevision) {
    throw new AppError("Onboarding changed in another session. Refresh and retry.", 409);
  }

  const stepStatuses = new Map(onboarding.steps.map((step) => [step.key, step.status]));
  if (stepStatuses.get("organization") !== "completed") throw new AppError("Complete the organization profile first", 400);
  if (stepStatuses.get("workspace") !== "completed" || !onboarding.workspaceId) {
    throw new AppError("Create the organization workspace first", 400);
  }
  if (["structure", "invite_team"].some((key) => !["completed", "skipped"].includes(stepStatuses.get(key)))) {
    throw new AppError("Complete or skip the optional setup steps first", 400);
  }

  const workspace = await Workspace.findOne({ _id: onboarding.workspaceId, organizationId: req.organization._id }).select("_id");
  if (!workspace) throw new AppError("The selected workspace is unavailable", 409);

  const now = new Date();
  const steps = onboarding.steps.map((step) => step.key === "review"
    ? { ...step.toObject(), status: "completed", completedAt: now, completedBy: req.user._id }
    : step.toObject());
  const updated = await Organization.findOneAndUpdate(
    {
      _id: req.organization._id,
      "settings.onboarding.status": "in_progress",
      "settings.onboarding.revision": req.body.expectedRevision,
    },
    {
      $set: {
        "settings.onboarding.status": "completed",
        "settings.onboarding.currentStep": "review",
        "settings.onboarding.steps": steps,
        "settings.onboarding.completedAt": now,
        "settings.onboarding.lastActivityAt": now,
        "settings.onboardingState": "ready",
      },
      $inc: { "settings.onboarding.revision": 1 },
    },
    { new: true, runValidators: true }
  );
  if (!updated) {
    const latest = await Organization.findById(req.organization._id);
    if (latest?.settings?.onboarding?.status === "completed") return res.json(await responseFor(latest));
    throw new AppError("Onboarding changed in another session. Refresh and retry.", 409);
  }
  res.json(await responseFor(updated));
});

module.exports = {
  stepUpdateSchema,
  workspaceSchema,
  completeSchema,
  get,
  updateStep,
  createWorkspace,
  complete,
};
