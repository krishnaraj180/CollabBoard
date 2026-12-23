"use client";

import Link from "next/link";
import { useFeatureAccess, useResourceUsage } from "../../context/SubscriptionContext";

export function FeatureGate({ featureKey, fallback = null, children }) {
  const allowed = useFeatureAccess(featureKey);
  if (allowed) return children;
  if (fallback) return fallback;
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      This feature is not available on your current plan.{" "}
      <Link href="/app/settings/subscription" className="font-medium underline">
        View subscription plans
      </Link>
    </div>
  );
}

export function PlanLimitGate({ resourceKey, amount = 1, fallback = null, children }) {
  const { used, limit } = useResourceUsage(resourceKey);
  const atLimit = limit !== null && limit !== undefined && used + amount > limit;
  if (!atLimit) return children;
  if (fallback) return fallback;
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
      You have reached your {resourceKey} limit ({used} / {limit}).{" "}
      <Link href="/app/settings/subscription" className="font-medium underline">
        Upgrade plan
      </Link>
    </div>
  );
}
