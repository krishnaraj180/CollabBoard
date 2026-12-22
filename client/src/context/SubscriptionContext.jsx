"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useOrganization } from "./OrganizationContext";

const SubscriptionContext = createContext(null);

export function SubscriptionProvider({ children }) {
  const { activeOrganizationId } = useOrganization();
  const [subscription, setSubscription] = useState(null);
  const [entitlements, setEntitlements] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!activeOrganizationId) {
      setSubscription(null);
      setEntitlements(null);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [subData, entData] = await Promise.all([
        api(`/api/organizations/${activeOrganizationId}/subscription`),
        api(`/api/organizations/${activeOrganizationId}/entitlements`),
      ]);
      setSubscription(subData);
      setEntitlements(entData);
    } catch (err) {
      setError(err.message || "Unable to load subscription");
    } finally {
      setLoading(false);
    }
  }, [activeOrganizationId]);

  useEffect(() => {
    setSubscription(null);
    setEntitlements(null);
    refresh();
  }, [activeOrganizationId, refresh]);

  const value = useMemo(
    () => ({
      subscription,
      entitlements,
      loading,
      error,
      refresh,
    }),
    [subscription, entitlements, loading, error, refresh]
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  return useContext(SubscriptionContext) || {
    subscription: null,
    entitlements: null,
    loading: false,
    error: "",
    refresh: () => {},
  };
}

export function useEntitlements() {
  const { entitlements } = useSubscription();
  return entitlements;
}

export function useFeatureAccess(featureKey) {
  const entitlements = useEntitlements();
  return Boolean(entitlements?.features?.[featureKey]);
}

export function useResourceUsage(resourceKey) {
  const { subscription } = useSubscription();
  return subscription?.usage?.[resourceKey] || { used: 0, limit: null };
}
