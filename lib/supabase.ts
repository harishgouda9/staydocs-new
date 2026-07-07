/**
 * Supabase clients + typed auth helpers (@supabase/ssr).
 *
 * - getBrowserClient(): singleton client for Client Components.
 * - getServerClient(): per-request client for Server Components / Actions
 *   (dynamically imports next/headers so this module stays safe to import from
 *   the browser).
 * - getCurrentUser / signIn / signUp / signOut: typed convenience wrappers.
 *
 * Secrets stay server-only; only the public anon key is exposed to the browser
 * (docs/02-TRD.md). Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
 * in .env.local.
 */
import { createBrowserClient, createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User, type Session } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type TypedSupabaseClient = SupabaseClient<Database>;

function supabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "Missing Supabase env. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
    );
  }
  return { url, anonKey };
}

// ── Browser client (singleton) ──────────────────────────────────────────────
let browserClient: TypedSupabaseClient | undefined;

/** Supabase client for Client Components. Reuses one instance per tab. */
export function getBrowserClient(): TypedSupabaseClient {
  if (browserClient) return browserClient;
  const { url, anonKey } = supabaseEnv();
  browserClient = createBrowserClient<Database>(url, anonKey);
  return browserClient;
}

// ── Server client (per request) ───────────────────────────────────────────────
/**
 * Supabase client for Server Components and Server Actions. Reads/writes auth
 * cookies via next/headers (imported lazily to keep this module browser-safe).
 */
export async function getServerClient(): Promise<TypedSupabaseClient> {
  const { url, anonKey } = supabaseEnv();
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies(); // async request API (Next 15)

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component (read-only cookies). Safe to ignore —
          // middleware refreshes the session on the next request.
        }
      },
    },
  });
}

// ── Service-role client (server-only, bypasses RLS) ───────────────────────────
/**
 * Privileged client for trusted server work that has NO user session — the iCal
 * sync cron writing imported bookings, sync_conflicts, and notifications across
 * owners (docs/05 §8: those tables are server-insert only). NEVER import this
 * into client code; it reads SUPABASE_SERVICE_ROLE_KEY (server-only secret,
 * 02-TRD §8). Callers must scope every query by property/owner themselves, since
 * this key ignores Row-Level Security.
 */
export function getServiceRoleClient(): TypedSupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "Missing service-role env. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (server-only).",
    );
  }
  return createClient<Database>(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// ── Auth helpers ──────────────────────────────────────────────────────────────

/** The current authenticated user, or null. Server-side (Components/Actions). */
export async function getCurrentUser(): Promise<User | null> {
  const supabase = await getServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** Sign in with email + password (Client Components). Throws on failure. */
export async function signIn(params: {
  email: string;
  password: string;
}): Promise<{ user: User; session: Session }> {
  const supabase = getBrowserClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: params.email,
    password: params.password,
  });
  if (error) throw error;
  return { user: data.user, session: data.session };
}

export interface SignUpResult {
  user: User | null;
  session: Session | null;
  /** True when email confirmation is on and there's no session yet. */
  needsEmailConfirmation: boolean;
}

/** Create an account (Client Components). fullName → user metadata. */
export async function signUp(params: {
  email: string;
  password: string;
  fullName: string;
}): Promise<SignUpResult> {
  const supabase = getBrowserClient();
  const { data, error } = await supabase.auth.signUp({
    email: params.email,
    password: params.password,
    options: { data: { full_name: params.fullName } },
  });
  if (error) throw error;
  return {
    user: data.user,
    session: data.session,
    needsEmailConfirmation: data.session === null,
  };
}

/**
 * Send a password-reset email (Client Components). The link returns the user to
 * /reset-password with a short-lived recovery session in the URL, where they set
 * a new password. Supabase does not reveal whether the email exists (no account
 * enumeration) and rate-limits sends server-side.
 */
export async function sendPasswordReset(email: string): Promise<void> {
  const supabase = getBrowserClient();
  const redirectTo =
    typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}

/** Set a new password for the user in the active (recovery) session. */
export async function updatePassword(password: string): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

/** Sign out the current user (Client Components). */
export async function signOut(): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/** Update the signed-in user's display name → user metadata (Client Components). */
export async function updateFullName(fullName: string): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.auth.updateUser({ data: { full_name: fullName } });
  if (error) throw error;
}
