/**
 * Typed errors (docs/02-TRD.md §165). Every network action maps failures to one
 * of these, and the UI renders friendly copy — never a raw Supabase code or a
 * stack trace. Sentence case, no exclamation marks (04-UIUX-BRIEF §3).
 */
export type AppErrorKind =
  | "ConflictError"
  | "QuotaExceeded"
  | "AuthError"
  | "NetworkError"
  | "ServerError"
  | "ScopeError";

export class AppError extends Error {
  readonly kind: AppErrorKind;
  /** Friendly, owner-facing copy safe to render directly. */
  readonly friendly: string;
  constructor(kind: AppErrorKind, friendly: string, message?: string) {
    super(message ?? friendly);
    this.name = kind;
    this.kind = kind;
    this.friendly = friendly;
  }
}

export class ConflictError extends AppError {
  constructor(friendly: string, message?: string) {
    super("ConflictError", friendly, message);
  }
}
export class QuotaExceeded extends AppError {
  constructor(friendly: string, message?: string) {
    super("QuotaExceeded", friendly, message);
  }
}
export class AuthError extends AppError {
  constructor(friendly: string, message?: string) {
    super("AuthError", friendly, message);
  }
}
export class NetworkError extends AppError {
  constructor(friendly = "You're offline — reconnect and try again.", message?: string) {
    super("NetworkError", friendly, message);
  }
}
export class ServerError extends AppError {
  constructor(
    friendly = "Something went wrong on our end. Please try again.",
    message?: string,
  ) {
    super("ServerError", friendly, message);
  }
}

/**
 * A write that referenced a row belonging to a DIFFERENT property than the one it
 * declared (docs/12 P3). Multi-property's real risk isn't double-booking — the
 * exclusion constraint already makes that impossible — it's writing to the wrong
 * property. This is what the Layer 2 guard returns.
 */
export class ScopeError extends AppError {
  constructor(friendly = "That belongs to a different property.", message?: string) {
    super("ScopeError", friendly, message);
  }
}

/**
 * Friendly, owner-facing copy for ANY caught error (route error boundaries). An
 * AppError carries its own copy; otherwise we map by shape, never leaking a raw
 * code or stack (02-TRD §7). Sentence case, no exclamation (04-UIUX-BRIEF).
 */
export function friendlyMessage(error: unknown): string {
  if (error instanceof AppError) return error.friendly;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "You're offline. Reconnect and try again.";
  }
  return "Something went wrong on our end. Please try again.";
}

interface SupabaseLikeError {
  message?: string;
  status?: number;
  code?: string;
  name?: string;
}

/**
 * Map a Supabase auth error to friendly copy for the Login / Signup screens.
 * Falls back to a generic AuthError so we never leak a raw code.
 */
export function mapAuthError(error: unknown): AuthError {
  if (typeof error === "object" && error !== null && "message" in error) {
    const e = error as SupabaseLikeError;
    const msg = (e.message ?? "").toLowerCase();

    if (e.name === "AuthRetryableFetchError" || msg.includes("fetch")) {
      return new AuthError(
        "We couldn't reach the server. Check your connection and try again.",
        e.message,
      );
    }
    if (msg.includes("invalid login credentials")) {
      return new AuthError("That email or password doesn't match.", e.message);
    }
    if (msg.includes("email not confirmed")) {
      return new AuthError(
        "Confirm your email first — check your inbox for the link.",
        e.message,
      );
    }
    if (msg.includes("already registered") || e.code === "user_already_exists") {
      return new AuthError(
        "An account with this email already exists. Try signing in.",
        e.message,
      );
    }
    if (msg.includes("password") && msg.includes("at least")) {
      return new AuthError("Use a password with at least 8 characters.", e.message);
    }
    if (e.status === 429 || msg.includes("rate limit")) {
      return new AuthError("Too many attempts — wait a moment and try again.", e.message);
    }
    return new AuthError("We couldn't sign you in. Please try again.", e.message);
  }
  return new AuthError("We couldn't sign you in. Please try again.");
}
