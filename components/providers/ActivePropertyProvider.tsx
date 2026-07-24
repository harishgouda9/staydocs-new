"use client";

/**
 * Active-property state (docs/12 P2) — the single answer to "which property am I
 * looking at?" for the whole tabs shell.
 *
 * The choice is SERVER-PERSISTED (profiles.active_property_id) and mirrored here so
 * a switch is instant. Switching sets the local id first, which changes every
 * property-scoped React Query key: the new property's data is a different cache
 * entry, so the screens show skeletons and can never flash the previous property's
 * rows (docs/12 P2 gate). Persisting happens in the background; if it fails the
 * owner stays switched for this session and we simply re-read on the next load.
 *
 * Demo mode resolves to the single demo property and never writes.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { setActiveProperty } from "@/lib/actions/properties";
import { isDemoMode } from "@/lib/demo-mode";
import { propertyKeys, useProperties, type PropertySummary } from "@/lib/hooks/useProperties";

interface ActivePropertyValue {
  properties: PropertySummary[];
  activePropertyId: string | null;
  activeProperty: PropertySummary | null;
  canAddProperty: boolean;
  isLoading: boolean;
  demo: boolean;
  switchTo: (propertyId: string) => void;
}

const ActivePropertyContext = createContext<ActivePropertyValue | null>(null);

export function ActivePropertyProvider({ children }: { children: React.ReactNode }) {
  const { data, isLoading } = useProperties();
  const queryClient = useQueryClient();
  // Local override wins until the next successful list refetch — it is what makes
  // a switch feel instant and what re-keys the property-scoped caches.
  const [override, setOverride] = useState<string | null>(null);

  // Memoised so the context value below is stable between renders.
  const properties = useMemo(() => data?.properties ?? [], [data?.properties]);
  const resolvedId =
    (override && properties.some((p) => p.id === override) ? override : null) ??
    data?.activePropertyId ??
    null;

  const switchTo = useCallback(
    (propertyId: string) => {
      if (propertyId === resolvedId) return;
      setOverride(propertyId);
      if (isDemoMode()) return;
      void setActiveProperty(propertyId).then(() => {
        queryClient.invalidateQueries({ queryKey: propertyKeys.all });
      });
    },
    [resolvedId, queryClient],
  );

  const value = useMemo<ActivePropertyValue>(
    () => ({
      properties,
      activePropertyId: resolvedId,
      activeProperty: properties.find((p) => p.id === resolvedId) ?? null,
      canAddProperty: data?.canAddProperty ?? false,
      isLoading,
      demo: isDemoMode(),
      switchTo,
    }),
    [properties, resolvedId, data?.canAddProperty, isLoading, switchTo],
  );

  return <ActivePropertyContext.Provider value={value}>{children}</ActivePropertyContext.Provider>;
}

/** Full active-property state. Safe outside the provider (returns an empty state). */
export function useActiveProperty(): ActivePropertyValue {
  return (
    useContext(ActivePropertyContext) ?? {
      properties: [],
      activePropertyId: null,
      activeProperty: null,
      canAddProperty: false,
      isLoading: false,
      demo: false,
      switchTo: () => {},
    }
  );
}

/**
 * Just the active property id — what property-scoped query keys and optimistic
 * cache writes need. Null while the list is still loading; property-scoped queries
 * stay disabled until it resolves so nothing is fetched for "no property".
 */
export function useActivePropertyId(): string | null {
  return useActiveProperty().activePropertyId;
}

/**
 * LAYER 1 (docs/12 P3): the property a FORM is writing to, latched the moment the
 * form opened. Every write form uses this instead of the live active id, so that
 * switching properties mid-flow cannot silently retarget a save that is already in
 * progress — the write lands on the property the owner was looking at when they
 * started. The server re-proves it (Layer 2).
 *
 * Latches the first NON-null value, so a form that mounts while the property list
 * is still loading still captures a real id rather than freezing on null.
 */
export function useCapturedPropertyId(): string | null {
  const active = useActivePropertyId();
  const captured = useRef<string | null>(null);
  if (captured.current === null && active !== null) captured.current = active;
  return captured.current;
}
