"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { useOrganization } from "../context/OrganizationContext";
import { useSubscription } from "../context/SubscriptionContext";

function formatBytes(bytes) {
  if (!bytes) return "0 MB";
  const gb = 1024 ** 3;
  if (bytes >= gb) return `${(bytes / gb).toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 ** 2))} MB`;
}

function formatPrice(pricing) {
  if (!pricing || pricing.monthlyAmountMinor === 0) return "Free";
  const amount = (pricing.monthlyAmountMinor / 100).toLocaleString("en-IN");
  return `₹${amount}/mo`;
}

function UsageBar({ label, used, limit, isBytes = false }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const over = limit !== null && used > limit;
  const atLimit = limit !== null && used === limit;
  const barColor = over || atLimit ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-blue-600";

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="text-slate-600">
          {isBytes ? formatBytes(used) : used} / {limit === null ? "Unlimited" : isBytes ? formatBytes(limit) : limit}
        </span>
      </div>
      {limit !== null && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

export default function SubscriptionSettings() {
  const { activeOrganizationId } = useOrganization();
  const { subscription, loading, error, refresh } = useSubscription();
  const [plans, setPlans] = useState([]);
  const [history, setHistory] = useState([]);
  const [preview, setPreview] = useState(null);
  const [actionMsg, setActionMsg] = useState("");
  const [actionErr, setActionErr] = useState("");

  const loadExtras = useCallback(async () => {
    try {
      const plansData = await api("/api/plans");
      setPlans(plansData.plans || []);
      if (activeOrganizationId) {
        const histData = await api(`/api/organizations/${activeOrganizationId}/subscription/history`).catch(() => ({ history: [] }));
        setHistory(histData.history || []);
      }
    } catch {
      // handled by context
    }
  }, [activeOrganizationId]);

  useEffect(() => {
    loadExtras();
  }, [loadExtras]);

  async function handleStartTrial() {
    setActionErr("");
    setActionMsg("");
    try {
      await api(`/api/organizations/${activeOrganizationId}/subscription/trial`, {
        method: "POST",
        body: { planKey: "pro" },
      });
      setActionMsg("14-day Pro trial activated.");
      await refresh();
      await loadExtras();
    } catch (err) {
      setActionErr(err.message || "Could not activate trial");
    }
  }

  async function handlePreview(targetPlanKey) {
    setActionErr("");
    setActionMsg("");
    try {
      const data = await api(`/api/organizations/${activeOrganizationId}/subscription/change-preview`, {
        method: "POST",
        body: { targetPlanKey },
      });
      setPreview(data);
    } catch (err) {
      setActionErr(err.message || "Could not preview plan change");
    }
  }

  async function handleRequestChange(targetPlanKey) {
    setActionErr("");
    setActionMsg("");
    try {
      const res = await api(`/api/organizations/${activeOrganizationId}/subscription/change-request`, {
        method: "POST",
        body: { targetPlanKey, billingInterval: "monthly" },
      });
      setPreview(null);
      setActionMsg(res.message || "Plan change requested.");
      await refresh();
      await loadExtras();
    } catch (err) {
      setActionErr(err.message || "Could not request plan change");
    }
  }

  if (!activeOrganizationId) {
    return <div className="p-6 text-sm text-slate-600">Select an organization to manage its subscription.</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Subscription &amp; Plans</h1>
          <p className="text-sm text-slate-500">Manage your organization plan, resource usage, and trial status.</p>
        </div>
        {subscription && !subscription.trialUsed && subscription.plan?.key === "free" && (
          <button
            onClick={handleStartTrial}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Start 14-day Pro Trial
          </button>
        )}
      </div>

      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {actionErr && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{actionErr}</div>}
      {actionMsg && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{actionMsg}</div>}

      {loading && !subscription ? (
        <div className="text-sm text-slate-500">Loading subscription details...</div>
      ) : subscription ? (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Current Plan</h2>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-2xl font-bold text-slate-900">{subscription.plan?.name}</span>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium uppercase text-blue-700">
                {subscription.status}
              </span>
            </div>
            {subscription.trialEndsAt && subscription.status === "trialing" && (
              <p className="mt-2 text-sm text-amber-700">
                Trial ends on {new Date(subscription.trialEndsAt).toLocaleDateString()}
              </p>
            )}
            {subscription.pendingPlanChange?.status === "pending" && (
              <p className="mt-2 text-sm text-slate-600">
                Pending change to <strong>{subscription.pendingPlanChange.targetPlanKey}</strong> (awaiting billing integration).
              </p>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Resource Usage</h2>
            <UsageBar label="Team Seats" used={subscription.usage?.seats?.used || 0} limit={subscription.usage?.seats?.limit} />
            <UsageBar label="Workspaces" used={subscription.usage?.workspaces?.used || 0} limit={subscription.usage?.workspaces?.limit} />
            <UsageBar label="Projects" used={subscription.usage?.projects?.used || 0} limit={subscription.usage?.projects?.limit} />
            <UsageBar label="Storage" used={subscription.usage?.storageBytes?.used || 0} limit={subscription.usage?.storageBytes?.limit} isBytes />
          </div>
        </div>
      ) : null}

      {preview && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
          <h3 className="font-semibold text-amber-900">Plan Change Preview: {preview.targetPlanName}</h3>
          {preview.overLimit?.length > 0 ? (
            <ul className="mt-2 list-disc pl-5 text-sm text-amber-800">
              {preview.overLimit.map((item) => (
                <li key={item.resource}>
                  {item.resource}: current usage {item.currentUsage} exceeds target limit {item.targetLimit} (no data will be deleted).
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-amber-800">Your current usage fits within the {preview.targetPlanName} plan limits.</p>
          )}
          <div className="mt-3 flex gap-3">
            <button
              onClick={() => handleRequestChange(preview.targetPlan)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white"
            >
              Confirm Request
            </button>
            <button
              onClick={() => setPreview(null)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        {plans.map((plan) => {
          const isCurrent = subscription?.plan?.key === plan.key;
          return (
            <div key={plan.key} className={`flex flex-col justify-between rounded-xl border p-4 ${isCurrent ? "border-blue-600 bg-blue-50/30" : "border-slate-200 bg-white"}`}>
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">{plan.name}</h3>
                  {isCurrent && <span className="text-xs font-medium text-blue-600">Current</span>}
                </div>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {plan.key === "enterprise" ? "Custom" : formatPrice(plan.pricing)}
                </p>
                <p className="mt-1 text-xs text-slate-500">{plan.description}</p>
                <ul className="mt-3 space-y-1 text-xs text-slate-700">
                  <li>Seats: {plan.limits?.seats ?? "Custom"}</li>
                  <li>Workspaces: {plan.limits?.workspaces ?? "Custom"}</li>
                  <li>Projects: {plan.limits?.projects ?? "Unlimited"}</li>
                  <li>Storage: {plan.limits?.storageBytes ? formatBytes(plan.limits.storageBytes) : "Custom"}</li>
                </ul>
              </div>
              {!isCurrent && (
                <button
                  onClick={() => handlePreview(plan.key)}
                  className="mt-4 w-full rounded-lg border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {plan.key === "enterprise" ? "Contact Sales" : "Preview Change"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {history.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Subscription History</h2>
          <div className="space-y-2 text-sm">
            {history.map((item) => (
              <div key={item._id} className="flex justify-between border-b border-slate-100 pb-2">
                <span className="text-slate-700">{item.reason || item.eventType}</span>
                <span className="text-slate-400">{new Date(item.createdAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
