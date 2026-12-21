"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../components/AppShell";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useOrganization } from "../context/OrganizationContext";
import { useNav } from "../context/NavContext";

const STEPS = [
  { key: "organization", label: "Organization" },
  { key: "structure", label: "Structure" },
  { key: "workspace", label: "Workspace" },
  { key: "invite_team", label: "Invite team" },
  { key: "review", label: "Review" },
];

const EMPTY_ORGANIZATION = {
  name: "",
  industry: "",
  companySize: "",
  country: "",
  timeZone: "",
  preferredLanguage: "",
  description: "",
  website: "",
};

export default function Onboarding() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { organizations, reloadOrganizations, setActiveOrganization } = useOrganization();
  const { reloadWorkspaces } = useNav();
  const [organizationId, setOrganizationId] = useState("");
  const [state, setState] = useState(null);
  const [organization, setOrganization] = useState(EMPTY_ORGANIZATION);
  const [templates, setTemplates] = useState([]);
  const [step, setStep] = useState("organization");
  const [selectedTemplate, setSelectedTemplate] = useState("blank");
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceDescription, setWorkspaceDescription] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [locationForm, setLocationForm] = useState({ name: "", address: "" });
  const [inviteEmails, setInviteEmails] = useState("");
  const [inviteRole, setInviteRole] = useState("viewer");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [details, setDetails] = useState(null);
  const reloadedOrganizationsFor = useRef("");

  const activeStepIndex = useMemo(() => STEPS.findIndex((item) => item.key === step), [step]);
  const selectedTemplateDefinition = templates.find((item) => item.key === selectedTemplate);

  const load = useCallback(async (id) => {
    const [onboardingData, organizationData] = await Promise.all([
      api(`/api/organizations/${id}/onboarding`),
      api(`/api/organizations/${id}`),
    ]);
    setState(onboardingData.onboarding);
    setTemplates(onboardingData.templates || []);
    setOrganization({ ...EMPTY_ORGANIZATION, ...onboardingData.onboarding.organization });
    setDetails(organizationData);
    if (onboardingData.onboarding.workspace) {
      setWorkspaceName(onboardingData.onboarding.workspace.name);
      setWorkspaceDescription(onboardingData.onboarding.workspace.description || "");
    } else {
      setWorkspaceName(`${onboardingData.onboarding.organization.name} workspace`);
    }
    setSelectedTemplate(onboardingData.onboarding.selectedTemplate?.key || "blank");
    setStep(onboardingData.onboarding.currentStep || "organization");
  }, []);

  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    const id = new URLSearchParams(window.location.search).get("organizationId");
    if (!id) {
      router.replace("/app/organizations");
      return;
    }
    setOrganizationId(id);
    load(id)
      .catch((loadError) => {
        setError(loadError.message || "Unable to load onboarding.");
        if (loadError.status === 404 || loadError.status === 403) router.replace("/app/organizations");
      })
      .finally(() => setLoading(false));
  }, [user, load, router]);

  useEffect(() => {
    if (user && organizationId && !organizations.some((item) => String(item._id) === organizationId) && reloadedOrganizationsFor.current !== organizationId) {
      reloadedOrganizationsFor.current = organizationId;
      reloadOrganizations();
    }
  }, [user, organizationId, organizations, reloadOrganizations]);

  useEffect(() => {
    if (organizationId && organizations.some((item) => String(item._id) === organizationId)) {
      setActiveOrganization(organizationId);
    }
  }, [organizationId, organizations, setActiveOrganization]);

  async function refresh() {
    if (!organizationId) return;
    await load(organizationId);
  }

  async function saveOrganization(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/organizations/${organizationId}`, {
        method: "PATCH",
        body: organization,
      });
      await updateStep("organization", "completed", "structure");
    } catch (requestError) {
      setError(requestError.message || "Unable to save organization details.");
    } finally {
      setBusy(false);
    }
  }

  async function updateStep(key, status, nextStep) {
    const data = await api(`/api/organizations/${organizationId}/onboarding/steps`, {
      method: "PATCH",
      body: { step: key, status, nextStep, expectedRevision: state.revision },
    });
    setState(data.onboarding);
    setStep(data.onboarding.currentStep);
  }

  async function addDepartment(event) {
    event.preventDefault();
    if (!departmentName.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/organizations/${organizationId}/departments`, {
        method: "POST",
        body: { name: departmentName.trim() },
      });
      setDepartmentName("");
      await refresh();
      setNotice("Department added.");
    } catch (requestError) {
      setError(requestError.message || "Unable to add department.");
    } finally {
      setBusy(false);
    }
  }

  async function addLocation(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/organizations/${organizationId}/locations`, {
        method: "POST",
        body: locationForm,
      });
      setLocationForm({ name: "", address: "" });
      await refresh();
      setNotice("Location added.");
    } catch (requestError) {
      setError(requestError.message || "Unable to add location.");
    } finally {
      setBusy(false);
    }
  }

  async function continueStructure() {
    setBusy(true);
    setError("");
    try {
      const hasStructure = Boolean(details?.organization?.departments?.length || details?.organization?.locations?.length);
      await updateStep("structure", hasStructure ? "completed" : "skipped", "workspace");
    } catch (requestError) {
      setError(requestError.message || "Unable to save setup progress.");
    } finally {
      setBusy(false);
    }
  }

  async function createWorkspace(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api(`/api/organizations/${organizationId}/onboarding/workspace`, {
        method: "POST",
        body: {
          name: workspaceName.trim(),
          description: workspaceDescription.trim(),
          templateKey: selectedTemplate,
        },
      });
      setState(data.onboarding);
      setStep(data.onboarding.currentStep);
      setNotice(`Workspace "${data.workspace.name}" is ready.`);
      await refresh();
    } catch (requestError) {
      setError(requestError.message || "Unable to create the workspace.");
    } finally {
      setBusy(false);
    }
  }

  async function sendInvitations(event) {
    event.preventDefault();
    const emails = inviteEmails.split(/[\s,;]+/).map((email) => email.trim()).filter(Boolean);
    if (!emails.length) return;
    setBusy(true);
    setError("");
    try {
      const response = await api(`/api/organizations/${organizationId}/invitations/bulk`, {
        method: "POST",
        body: { emails, role: inviteRole },
      });
      const results = response.results || [];
      const successes = results.filter((item) => item.ok).length;
      const failures = results.filter((item) => !item.ok);
      if (!successes) {
        setError(failures.map((item) => `${item.email}: ${item.error}`).join("; ") || "No invitations were created.");
        return;
      }
      setInviteEmails("");
      await updateStep("invite_team", "completed", "review");
      setNotice(`${successes} invitation${successes === 1 ? "" : "s"} created. Recipients need an existing CollabBoard account to accept.`);
      if (failures.length) {
        setError(`Some invitations could not be created: ${failures.map((item) => `${item.email}: ${item.error}`).join("; ")}`);
      }
      await refresh();
    } catch (requestError) {
      setError(requestError.message || "Unable to send invitations.");
    } finally {
      setBusy(false);
    }
  }

  async function completeOnboarding() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/organizations/${organizationId}/onboarding/complete`, {
        method: "POST",
        body: { expectedRevision: state.revision },
      });
      await reloadWorkspaces();
      router.replace("/app/organizations");
    } catch (requestError) {
      setError(requestError.message || "Unable to complete setup.");
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function goBack() {
    setError("");
    const previous = STEPS[Math.max(0, activeStepIndex - 1)]?.key;
    if (!previous || !state) return;
    setStep(previous);
  }

  async function skipOptional(key, nextStep) {
    setBusy(true);
    setError("");
    try {
      await updateStep(key, "skipped", nextStep);
    } catch (requestError) {
      setError(requestError.message || "Unable to skip this step.");
    } finally {
      setBusy(false);
    }
  }

  if (authLoading || loading || !user || !state) {
    return (
      <AppShell>
        <main className="page onboarding-page">
          {error ? <div className="error" role="alert">{error}</div> : <div className="skeleton" aria-label="Loading onboarding" />}
        </main>
      </AppShell>
    );
  }

  const stepStates = new Map(state.steps.map((item) => [item.key, item.status]));
  const firstPendingStep = state.steps.findIndex((item) => item.status === "pending");
  const maxNavigableStep = firstPendingStep < 0 ? STEPS.length - 1 : firstPendingStep;

  return (
    <AppShell>
      <main className="page onboarding-page">
        <div className="onboarding-topbar">
          <div>
            <p className="eyebrow">Organization setup</p>
            <h1>Set up {organization.name}</h1>
          </div>
          <button type="button" className="btn secondary" onClick={() => router.push("/app/organizations")}>Save and exit</button>
        </div>
        <div className="onboarding-progress" aria-label={`Setup ${state.progress}% complete`}>
          <div className="onboarding-progress-fill" style={{ width: `${state.progress}%` }} />
        </div>
        <div className="onboarding-layout">
          <nav className="onboarding-steps" aria-label="Setup steps">
            {STEPS.map((item, index) => (
              <button
                type="button"
                key={item.key}
                className={`onboarding-step ${step === item.key ? "active" : ""} ${stepStates.get(item.key) !== "pending" ? "resolved" : ""}`}
                onClick={() => setStep(item.key)}
                disabled={index > maxNavigableStep}
                aria-current={step === item.key ? "step" : undefined}
              >
                <span className="onboarding-step-number">{stepStates.get(item.key) === "completed" ? "✓" : index + 1}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <section className="card onboarding-panel" aria-live="polite">
            {error && <div className="error" role="alert">{error}</div>}
            {notice && <div className="notice" role="status">{notice}</div>}

            {step === "organization" && (
              <form onSubmit={saveOrganization}>
                <h2>Tell us about your organization</h2>
                <p className="muted">These details help tailor CollabBoard to your team. You can update them later.</p>
                <div className="onboarding-fields">
                  <label className="field"><span>Organization name</span><input required minLength={2} maxLength={80} value={organization.name} onChange={(event) => setOrganization({ ...organization, name: event.target.value })} /></label>
                  <label className="field"><span>Industry</span><select value={organization.industry} onChange={(event) => setOrganization({ ...organization, industry: event.target.value })}><option value="">Select an industry</option>{["Software and IT services", "Digital marketing", "Design agency", "Education", "Manufacturing", "Retail", "Professional services", "Healthcare", "Startup", "Other"].map((item) => <option key={item}>{item}</option>)}</select></label>
                  <label className="field"><span>Organization size</span><select value={organization.companySize} onChange={(event) => setOrganization({ ...organization, companySize: event.target.value })}><option value="">Select size</option>{["1–5 employees", "6–20 employees", "21–50 employees", "51–100 employees", "101–250 employees", "251+ employees"].map((item) => <option key={item}>{item}</option>)}</select></label>
                  <label className="field"><span>Country</span><input maxLength={80} value={organization.country} onChange={(event) => setOrganization({ ...organization, country: event.target.value })} /></label>
                  <label className="field"><span>Time zone</span><input maxLength={80} placeholder="e.g. Asia/Kolkata" value={organization.timeZone} onChange={(event) => setOrganization({ ...organization, timeZone: event.target.value })} /></label>
                  <label className="field"><span>Preferred language</span><input maxLength={20} placeholder="e.g. en" value={organization.preferredLanguage} onChange={(event) => setOrganization({ ...organization, preferredLanguage: event.target.value })} /></label>
                  <label className="field"><span>Description (optional)</span><textarea rows={3} maxLength={500} value={organization.description} onChange={(event) => setOrganization({ ...organization, description: event.target.value })} /></label>
                  <label className="field"><span>Website (optional)</span><input type="url" maxLength={200} value={organization.website} onChange={(event) => setOrganization({ ...organization, website: event.target.value })} /></label>
                </div>
                <div className="onboarding-actions"><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save and continue"}</button></div>
              </form>
            )}

            {step === "structure" && (
              <div>
                <h2>Set up your organization structure</h2>
                <p className="muted">Departments are prefilled with CollabBoard defaults. Add a department or location now, or skip and do it later.</p>
                <h3>Departments</h3>
                <div className="onboarding-chip-list">{(details?.organization?.departments || []).map((department) => <span className="onboarding-chip" key={department._id || department.name}>{department.name}</span>)}</div>
                <form className="onboarding-inline-form" onSubmit={addDepartment}>
                  <label className="field"><span>Add a department</span><input value={departmentName} maxLength={60} onChange={(event) => setDepartmentName(event.target.value)} placeholder="e.g. Customer success" required /></label>
                  <button className="btn secondary" disabled={busy}>Add</button>
                </form>
                <h3>Locations</h3>
                <div className="onboarding-chip-list">{(details?.organization?.locations || []).map((location) => <span className="onboarding-chip" key={location._id}>{location.name}</span>)}</div>
                <form className="onboarding-fields" onSubmit={addLocation}>
                  <label className="field"><span>Location name</span><input value={locationForm.name} maxLength={80} onChange={(event) => setLocationForm({ ...locationForm, name: event.target.value })} required /></label>
                  <label className="field"><span>Address</span><input value={locationForm.address} maxLength={500} onChange={(event) => setLocationForm({ ...locationForm, address: event.target.value })} required /></label>
                  <button className="btn secondary" disabled={busy}>Add location</button>
                </form>
                <div className="onboarding-actions">
                  <button type="button" className="btn secondary" onClick={goBack} disabled={busy}>Previous</button>
                  <button type="button" className="btn" onClick={continueStructure} disabled={busy}>Continue</button>
                  <button type="button" className="link-btn" onClick={() => skipOptional("structure", "workspace")} disabled={busy}>Skip for now</button>
                </div>
              </div>
            )}

            {step === "workspace" && (
              <form onSubmit={createWorkspace}>
                <h2>Create your first workspace</h2>
                <p className="muted">Choose a starting template. You can adjust departments later. Company projects continue through the existing proposal and approval process.</p>
                <div className="onboarding-template-grid">
                  {templates.map((template) => (
                    <button type="button" key={template.key} className={`onboarding-template ${selectedTemplate === template.key ? "selected" : ""}`} onClick={() => setSelectedTemplate(template.key)} aria-pressed={selectedTemplate === template.key}>
                      <strong>{template.name}</strong><span>{template.description}</span>
                      {template.departments?.length > 0 && <small>{template.departments.map((department) => department.name).join(" · ")}</small>}
                    </button>
                  ))}
                </div>
                <div className="onboarding-fields">
                  <label className="field"><span>Workspace name</span><input required minLength={2} maxLength={80} value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} /></label>
                  <label className="field"><span>Description (optional)</span><textarea rows={2} maxLength={400} value={workspaceDescription} onChange={(event) => setWorkspaceDescription(event.target.value)} /></label>
                </div>
                {selectedTemplateDefinition?.key === "proposal_approval" && <div className="banner">This template follows the existing proposal process. Project boards are created after an authorized executive approves a proposal.</div>}
                <div className="onboarding-actions">
                  <button type="button" className="btn secondary" onClick={goBack} disabled={busy}>Previous</button>
                  <button className="btn" disabled={busy || Boolean(state.workspace)}>{busy ? "Creating…" : state.workspace ? "Workspace created" : "Create workspace"}</button>
                </div>
              </form>
            )}

            {step === "invite_team" && (
              <form onSubmit={sendInvitations}>
                <h2>Invite your team</h2>
                <p className="muted">Enter one or more email addresses, separated by commas or spaces. Invitations use CollabBoard’s existing flow and require recipients to have an account.</p>
                <label className="field"><span>Organization role</span><select value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}>{[["viewer", "Viewer"], ["member", "Member"], ["developer", "Developer"], ["qa_tester", "QA Tester"], ["team_lead", "Team Lead"], ["project_manager", "Project Manager"], ["business_management", "Business Management"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label className="field"><span>Team member emails</span><textarea rows={4} value={inviteEmails} onChange={(event) => setInviteEmails(event.target.value)} placeholder="alex@example.com, sam@example.com" /></label>
                <div className="onboarding-actions">
                  <button type="button" className="btn secondary" onClick={goBack} disabled={busy}>Previous</button>
                  <button className="btn secondary" disabled={busy || !inviteEmails.trim()}>{busy ? "Sending…" : "Send invitations"}</button>
                  <button type="button" className="btn" onClick={() => skipOptional("invite_team", "review")} disabled={busy}>Continue without inviting</button>
                </div>
              </form>
            )}

            {step === "review" && (
              <div>
                <h2>Review your setup</h2>
                <p className="muted">Your organization and workspace are ready. Projects in organization-linked workspaces follow CollabBoard’s proposal approval rules.</p>
                <dl className="onboarding-review">
                  <div><dt>Organization</dt><dd>{organization.name}</dd></div>
                  <div><dt>Workspace</dt><dd>{state.workspace?.name || "Not created"}</dd></div>
                  <div><dt>Template</dt><dd>{selectedTemplateDefinition?.name || "Blank workspace"}</dd></div>
                  <div><dt>Departments</dt><dd>{details?.organization?.departments?.length || 0}</dd></div>
                  <div><dt>Locations</dt><dd>{details?.organization?.locations?.length || 0}</dd></div>
                </dl>
                <div className="onboarding-actions">
                  <button type="button" className="btn secondary" onClick={goBack} disabled={busy}>Previous</button>
                  <button type="button" className="btn" onClick={completeOnboarding} disabled={busy || !state.workspace}>{busy ? "Finishing…" : "Complete setup"}</button>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </AppShell>
  );
}
