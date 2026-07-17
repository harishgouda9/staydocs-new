import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Keep in sync with DEMO_COOKIE in lib/demo-mode.ts. Inlined so middleware
// (edge runtime) doesn't bundle the React hooks that module also exports.
const DEMO_COOKIE = "sd_demo";

// Routes that require a real session. Demo mode (sd_demo cookie) bypasses these.
// /login and /signup are public; /onboarding needs auth (it writes the property).
const PROTECTED_PREFIXES = ["/today", "/calendar", "/bookings", "/settings", "/onboarding"];

// Only refresh the session over the network when the access token is this close
// to expiring (or past it). Fresh tokens skip the Supabase round-trip entirely.
const EXPIRY_MARGIN_MS = 60_000;

/**
 * Expiry (ms since epoch) of the Supabase access token, read locally from the
 * sb-*-auth-token cookie — no network.
 *   - null → no auth cookies at all (signed out)
 *   - 0    → cookies exist but are unreadable (force the refresh path)
 *   - else → the token's expires_at
 * The cookie value is `base64-<base64url(JSON session)>`, possibly split across
 * `.0`/`.1` chunk cookies. Only `expires_at` is needed, so a regex is enough —
 * any parse hiccup falls back to a real getUser() refresh.
 */
function tokenExpiryMs(request: NextRequest): number | null {
  const chunks = request.cookies
    .getAll()
    .filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  if (chunks.length === 0) return null;
  try {
    let raw = chunks.map((c) => c.value).join("");
    if (raw.startsWith("base64-")) {
      raw = atob(raw.slice("base64-".length).replace(/-/g, "+").replace(/_/g, "/"));
    }
    const match = raw.match(/"expires_at"\s*:\s*(\d+)/);
    return match ? Number(match[1]) * 1000 : 0;
  } catch {
    return 0;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  const isDemo = request.cookies.get(DEMO_COOKIE)?.value === "1";

  const expiry = tokenExpiryMs(request);

  // Signed out — no session to refresh, so decide locally with zero latency.
  if (expiry === null) {
    if (isProtected && !isDemo) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  // Access token still fresh — skip the Supabase round-trip. This guard is UX
  // only: data access is enforced by RLS + getUser() in server actions, and the
  // client-settable demo cookie already bypasses it by design.
  if (expiry - Date.now() > EXPIRY_MARGIN_MS) {
    return NextResponse.next({ request });
  }

  // Token expired or about to — do the real refresh (rotates auth cookies).
  // Carries refreshed auth cookies back to the browser.
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Without env we can't refresh — let the request through; pages will surface it.
  if (!url || !anonKey) return response;

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // Refreshes the session and revalidates the auth cookie.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtected && !user && !isDemo) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  // Run on app routes only; skip static assets, image optimizer, favicon, the
  // PUBLIC tokenized iCal export feed (no session — fast + cacheable), the PWA
  // assets (manifest / service worker / Workbox), the /offline fallback, and the
  // /api/health probe — none of those should pay for or depend on an auth refresh.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|workbox-.*\\.js|api/ical/export|api/health|offline|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
