"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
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
  return `INR ${(pricing.monthlyAmountMinor / 100).toLocaleString("en-IN")}/mo`;
}

function Icon({ name }) {
  const paths = {
    back: "M19 12H5m7 7-7-7 7-7",
    settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.5 1.5-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V20h-2.12v-.4a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06-1.5-1.5.06-.06A1.7 1.7 0 0 0 9.14 15a1.7 1.7 0 0 0-1.56-1.03H7.2v-2.12h.38A1.7 1.7 0 0 0 9.14 10a1.7 1.7 0 0 0-.34-1.88l-.06-.06 1.5-1.5.06.06a1.7 1.7 0 0 0 1.88.34 1.7 1.7 0 0 0 1.03-1.56V5h2.12v.4a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.88-.34l.06-.06 1.5 1.5-.06.06A1.7 1.7 0 0 0 19.4 10a1.7 1.7 0 0 0 1.56 1.03h.04v2.12h-.04A1.7 1.7 0 0 0 19.4 15Z",
    lock: "M6 10V7a6 6 0 0 1 12 0v3m-13 0h14v10H5V10Zm7 4v3",
    warning: "M12 4 3 20h18L12 4Zm0 6v4m0 3h.01",
    team: "M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m7-9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-3a3 3 0 0 1 0 6m2 6v-1a4 4 0 0 0-3-3",
    key: "m15 7 2 2m-4-4 2-2 5 5-2 2m-5-5-8 8a3 3 0 1 0 4 4l8-8M6 18h.01",
    cloud: "M17.5 19H7a5 5 0 1 1 1-9.9A6 6 0 0 1 19 12a3.5 3.5 0 0 1-1.5 7Z",
    info: "M12 17v-5m0-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    external: "M14 4h6v6m-1-5-8 8m-7 7h12a2 2 0 0 0 2-2v-5M5 19a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5",
  };
  return <svg className="billing-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function UsageBar({ used = 0, limit = null, label, value, accent = "purple" }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return <div className="billing-usage-item">
    <div className="billing-usage-label"><span>{label}</span><strong>{value || `${used} / ${limit === null ? "Unlimited" : limit}`}</strong></div>
    {limit !== null && <div className="billing-progress"><span className={`billing-progress-fill ${accent}`} style={{ width: `${pct}%` }} /></div>}
  </div>;
}

export default function SubscriptionSettings() {
  const { user } = useAuth();
  const { activeOrganizationId, activeOrganization } = useOrganization();
  const { subscription, loading, error, refresh } = useSubscription();
  const [plans, setPlans] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [preview, setPreview] = useState(null);
  const [showPlans, setShowPlans] = useState(false);
  const [actionMsg, setActionMsg] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const loadExtras = useCallback(async () => {
    try {
      const plansData = await api("/api/plans");
      setPlans(plansData.plans || []);
      if (activeOrganizationId) {
        const invoiceData = await api(`/api/organizations/${activeOrganizationId}/billing/invoices`).catch(() => ({ invoices: [] }));
        setInvoices(invoiceData.invoices || []);
      }
    } catch { /* SubscriptionContext displays the primary request error. */ }
  }, [activeOrganizationId]);

  useEffect(() => { loadExtras(); }, [loadExtras]);

  async function handleStartTrial() {
    setActionErr(""); setActionMsg("");
    try {
      await api(`/api/organizations/${activeOrganizationId}/subscription/trial`, { method: "POST", body: { planKey: "pro" } });
      setActionMsg("14-day Pro trial activated."); await refresh(); await loadExtras();
    } catch (err) { setActionErr(err.message || "Could not activate trial"); }
  }

  async function handlePreview(targetPlanKey) {
    setActionErr(""); setActionMsg("");
    try {
      const data = await api(`/api/organizations/${activeOrganizationId}/subscription/change-preview`, { method: "POST", body: { targetPlanKey } });
      setPreview(data);
    } catch (err) { setActionErr(err.message || "Could not preview plan change"); }
  }

  async function handleCheckout(targetPlanKey) {
    setActionErr(""); setActionMsg(""); setCheckoutBusy(true);
    try {
      const data = await api(`/api/organizations/${activeOrganizationId}/billing/checkout`, { method: "POST", headers: { "Idempotency-Key": `${activeOrganizationId}-${targetPlanKey}-${Date.now()}` }, body: { planKey: targetPlanKey, billingInterval: "monthly" } });
      if (!window.Razorpay) await new Promise((resolve, reject) => { const script = document.createElement("script"); script.src = "https://checkout.razorpay.com/v1/checkout.js"; script.onload = resolve; script.onerror = () => reject(new Error("Unable to load Razorpay Checkout.")); document.body.appendChild(script); });
      const checkout = new window.Razorpay({
        key: data.keyId, subscription_id: data.providerSubscriptionId, name: "CollabBoard", description: `${targetPlanKey} subscription`,
        handler: async (response) => {
          try {
            const verified = await api(`/api/organizations/${activeOrganizationId}/billing/verify`, { method: "POST", body: { checkoutSessionId: data.checkoutSessionId, razorpayPaymentId: response.razorpay_payment_id, razorpaySubscriptionId: response.razorpay_subscription_id, razorpaySignature: response.razorpay_signature } });
            setActionMsg(verified.status === "completed" ? "Payment verified and subscription activated." : "Payment received. Verification is still pending."); await refresh(); await loadExtras();
          } catch (err) { setActionErr(err.message || "Payment verification failed."); } finally { setCheckoutBusy(false); }
        },
        modal: { ondismiss: () => setCheckoutBusy(false) },
        theme: { color: "#5b35e8" },
      });
      checkout.on("payment.failed", (response) => { setCheckoutBusy(false); setActionErr(response?.error?.description || "Payment failed. No subscription was activated."); });
      checkout.open();
    } catch (err) { setCheckoutBusy(false); setActionErr(err.message || "Unable to start checkout."); }
  }

  async function handlePlanAction() {
    if (!preview) return;
    if (preview.paymentRequired) return handleCheckout(preview.targetPlan);
    setActionErr("");
    try {
      const result = await api(`/api/organizations/${activeOrganizationId}/subscription/change-request`, { method: "POST", body: { targetPlanKey: preview.targetPlan, billingInterval: "monthly" } });
      setPreview(null); setActionMsg(result.message || "Plan change requested."); await refresh();
    } catch (err) { setActionErr(err.message || "Could not request plan change"); }
  }

  async function handleCancel() {
    if (!window.confirm("Cancel this plan at the end of the current billing period?")) return;
    try { await api(`/api/organizations/${activeOrganizationId}/billing/cancel`, { method: "POST", body: { cancelAtPeriodEnd: true } }); setActionMsg("Plan cancellation scheduled."); await refresh(); } catch (err) { setActionErr(err.message || "Could not cancel plan"); }
  }

  const organizationName = activeOrganization?.name || "Your organization";
  if (!activeOrganizationId) return <div className="billing-empty">Select an organization to manage its subscription.</div>;

  return <div className="billing-settings-page">
    <div className="billing-settings-inner">
      <Link href="/app" className="billing-back"><Icon name="back" /> Back to workspace</Link>
      <h1 className="billing-settings-title">Settings</h1>
      <div className="billing-rule" />
      <div className="billing-layout">
        <aside className="billing-sidebar" aria-label="Settings navigation">
          <div className="billing-nav-group"><h2>Account</h2><p>{user?.email || "your@email.com"}</p><a href="#preferences"><Icon name="settings" /> Preferences</a><a href="#security"><Icon name="lock" /> Security</a><a href="#danger"><Icon name="warning" /> Danger zone</a></div>
          <div className="billing-nav-group"><h2>Team</h2><p>{organizationName}</p><a href="#general"><Icon name="settings" /> General</a><a href="#subscription" className="selected"><span className="billing-nav-money">$</span> Subscription</a><a href="#api-keys"><Icon name="key" /> API keys</a><a href="#sso"><Icon name="cloud" /> Single Sign-On</a><a href="#danger"><Icon name="warning" /> Danger zone</a></div>
        </aside>

        <main className="billing-content" id="subscription">
          <section className="billing-card billing-current-plan">
            <div className="billing-card-heading"><h2>Current plan</h2><Icon name="info" /></div>
            <div className="billing-card-body billing-plan-row"><div><div className="billing-plan-name"><strong>{subscription?.plan?.name || "Free"}</strong><span className="billing-status">{subscription?.status || "Active"}</span></div><p>{subscription?.plan?.key === "enterprise" ? "Custom organization limits" : `${subscription?.usage?.seats?.limit || 5} team seats included`}</p><small>{subscription?.billingInterval === "yearly" ? "Yearly billing" : "Monthly billing"} · {subscription?.pendingPlanChange ? "Plan change pending" : "Renews automatically"}</small></div><div className="billing-card-actions"><button className="billing-button secondary" type="button">Billing details</button><button className="billing-button primary" type="button" onClick={() => setShowPlans((value) => !value)}>Change plan</button></div></div>
          </section>

          {(error || actionErr) && <div className="billing-alert error" role="alert">{actionErr || error}</div>}
          {actionMsg && <div className="billing-alert success" role="status">{actionMsg}</div>}

          {showPlans && <section className="billing-card billing-plans-card"><div className="billing-card-heading"><h2>Choose a plan</h2><Icon name="info" /></div><div className="billing-plan-grid">{plans.map((plan) => <div className={`billing-plan-option ${subscription?.plan?.key === plan.key ? "current" : ""}`} key={plan.key}><div><strong>{plan.name}</strong><span>{plan.key === "enterprise" ? "Custom" : formatPrice(plan.pricing)}</span><p>{plan.description}</p></div>{subscription?.plan?.key !== plan.key && plan.key !== "enterprise" && <button className="billing-button secondary" type="button" onClick={() => handlePreview(plan.key)}>Preview</button>}</div>)}</div></section>}

          <section className="billing-card"><div className="billing-card-heading"><h2>Monthly usage</h2><Icon name="info" /></div><div className="billing-usage-cycle">Current resource usage for {organizationName}</div><UsageBar label="Team seats" used={subscription?.usage?.seats?.used || 0} limit={subscription?.usage?.seats?.limit ?? null} /><UsageBar label="Workspaces" used={subscription?.usage?.workspaces?.used || 0} limit={subscription?.usage?.workspaces?.limit ?? null} /><UsageBar label="Projects" used={subscription?.usage?.projects?.used || 0} limit={subscription?.usage?.projects?.limit ?? null} /><UsageBar label="Storage" used={subscription?.usage?.storageBytes?.used || 0} limit={subscription?.usage?.storageBytes?.limit ?? null} value={`${formatBytes(subscription?.usage?.storageBytes?.used || 0)} / ${subscription?.usage?.storageBytes?.limit === null ? "Unlimited" : formatBytes(subscription?.usage?.storageBytes?.limit || 0)}`} accent="green" /></section>

          <section className="billing-card"><div className="billing-card-heading"><h2>Site and team usage</h2><Icon name="info" /></div><div className="billing-usage-columns"><UsageBar label="Owned workspaces" used={subscription?.usage?.workspaces?.used || 0} limit={subscription?.usage?.workspaces?.limit ?? null} /><UsageBar label="Team members" used={subscription?.usage?.seats?.active || 0} limit={subscription?.usage?.seats?.limit ?? null} accent="green" /></div></section>

          <section className="billing-card"><div className="billing-card-heading"><h2>Invoices</h2><Icon name="info" /></div>{invoices.length ? <div className="billing-invoice-list">{invoices.slice(0, 5).map((invoice) => <div className="billing-invoice-row" key={invoice._id}><span>{new Date(invoice.issuedAt || invoice.createdAt).toLocaleDateString()}</span><strong>{invoice.currency} {(invoice.totalMinor / 100).toLocaleString("en-IN")}</strong><button type="button" aria-label="Open invoice"><Icon name="external" /></button></div>)}</div> : <div className="billing-no-invoices">No invoices yet.</div>}</section>

          {preview && <section className="billing-card billing-preview"><h2>Plan change: {preview.targetPlanName}</h2><p>{preview.overLimit?.length ? "Your current usage exceeds one or more target limits. Existing data will not be deleted." : "Your current usage fits within this plan."}</p><div className="billing-card-actions"><button className="billing-button primary" type="button" disabled={checkoutBusy} onClick={handlePlanAction}>{preview.paymentRequired ? "Continue to secure checkout" : "Confirm request"}</button><button className="billing-button secondary" type="button" onClick={() => setPreview(null)}>Cancel</button></div></section>}
          {subscription?.source === "provider" && <button id="danger" className="billing-cancel" type="button" onClick={handleCancel}>Cancel plan</button>}
          {subscription?.plan?.key === "free" && !subscription?.trialUsed && <button className="billing-trial" type="button" onClick={handleStartTrial}>Start 14-day Pro trial</button>}
          {loading && <div className="billing-loading">Loading subscription details…</div>}
        </main>
      </div>
    </div>
  </div>;
}
