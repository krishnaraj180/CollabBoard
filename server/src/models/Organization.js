const mongoose = require("mongoose");
const { DEFAULT_DEPARTMENTS } = require("../utils/organization");

const ORGANIZATION_ROLES = [
  "organization_admin",
  "organization_owner",
  "business_management",
  "project_manager",
  "team_lead",
  "developer",
  "member",
  "qa_tester",
  "viewer",
];

const ONBOARDING_STEP_KEYS = ["organization", "structure", "workspace", "invite_team", "review"];

const onboardingStepSchema = new mongoose.Schema(
  {
    key: { type: String, enum: ONBOARDING_STEP_KEYS, required: true },
    status: { type: String, enum: ["pending", "completed", "skipped"], default: "pending" },
    completedAt: { type: Date, default: null },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const onboardingSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ["in_progress", "completed"], required: true, default: "in_progress" },
    schemaVersion: { type: Number, required: true, default: 1, min: 1 },
    currentStep: { type: String, enum: ONBOARDING_STEP_KEYS, default: "organization" },
    steps: { type: [onboardingStepSchema], default: [] },
    startedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    startedAt: { type: Date, default: Date.now },
    lastActivityAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    selectedTemplate: {
      key: { type: String, default: null, maxlength: 60 },
      version: { type: Number, default: null, min: 1 },
    },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },
    generalChannelId: { type: mongoose.Schema.Types.ObjectId, ref: "Channel", default: null },
    revision: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const memberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ORGANIZATION_ROLES, default: "viewer" },
    status: { type: String, enum: ["active", "suspended", "removed"], default: "active" },
    department: { type: String, default: "", trim: true, maxlength: 60 },
    title: { type: String, default: "", trim: true, maxlength: 60 },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: "", trim: true, maxlength: 300 },
    positions: { type: [String], default: [] },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const locationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    address: { type: String, required: true, trim: true, maxlength: 500 },
    contactName: { type: String, default: "", trim: true, maxlength: 80 },
    contactEmail: { type: String, default: "", trim: true, maxlength: 254 },
    contactPhone: { type: String, default: "", trim: true, maxlength: 40 },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },
  },
  { timestamps: true }
);

const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, trim: true, lowercase: true, maxlength: 100 },
    description: { type: String, default: "", trim: true, maxlength: 500 },
    industry: { type: String, default: "", trim: true, maxlength: 80 },
    companySize: { type: String, default: "", trim: true, maxlength: 40 },
    country: { type: String, default: "", trim: true, maxlength: 80 },
    timeZone: { type: String, default: "", trim: true, maxlength: 80 },
    preferredLanguage: { type: String, default: "", trim: true, maxlength: 20 },
    logo: { type: String, default: "", trim: true, maxlength: 500 },
    website: { type: String, default: "", trim: true, maxlength: 200 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
    members: { type: [memberSchema], default: [] },
    departments: {
      type: [departmentSchema],
      default: () => DEFAULT_DEPARTMENTS.map((department) => ({
        name: department.name,
        positions: [...department.positions],
      })),
    },
    locations: { type: [locationSchema], default: [] },
    settings: {
      defaultTaskCapacity: { type: Number, min: 1, max: 100, default: 10 },
      onboardingState: { type: String, enum: ["development", "ready"], default: "development" },
      onboarding: { type: onboardingSchema, default: undefined },
    },
  },
  { timestamps: true }
);

organizationSchema.index({ "members.user": 1 });
organizationSchema.index({ slug: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Organization", organizationSchema);
module.exports.ORGANIZATION_ROLES = ORGANIZATION_ROLES;
module.exports.ONBOARDING_STEP_KEYS = ONBOARDING_STEP_KEYS;
