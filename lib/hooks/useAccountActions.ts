"use client";

/**
 * Shared account navigation + session exits for the profile circle's Account
 * sheet (T1) and the Profile page. Centralised so the server-safe sign-out runs
 * the same way everywhere: end the Supabase session, reset analytics identity,
 * drop the cached data, and route out. Demo exits clear the demo cookie/store
 * first so the next screen is a clean real-account flow (03-APP-FLOW Flow E).
 */
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { signOut } from "@/lib/supabase";
import { clearDemoMode } from "@/lib/demo-mode";
import { resetAnalytics } from "@/lib/analytics";

export interface AccountActions {
  /** Sign out a real session and return to /login. */
  logout: () => Promise<void>;
  /** Leave demo mode for a fresh real-account flow. */
  exitDemo: (path: "/login" | "/signup") => void;
  /** Push to an in-app route (e.g. Profile / Settings). */
  navigate: (path: string) => void;
}

export function useAccountActions(): AccountActions {
  const router = useRouter();
  const queryClient = useQueryClient();

  async function logout() {
    // End the session server-safe; clear the local copy either way so nothing
    // leaks into the next person on this device.
    try {
      await signOut();
    } catch {
      // Already signed out / offline — fall through and clear locally anyway.
    }
    resetAnalytics();
    queryClient.clear();
    router.replace("/login");
  }

  function exitDemo(path: "/login" | "/signup") {
    clearDemoMode();
    resetAnalytics();
    queryClient.clear();
    router.replace(path);
  }

  return {
    logout,
    exitDemo,
    navigate: (path: string) => router.push(path),
  };
}
