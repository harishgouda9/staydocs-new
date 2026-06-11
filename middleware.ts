import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Keep in sync with DEMO_COOKIE in lib/demo-mode.ts. Inlined so middleware
// (edge runtime) doesn't bundle the React hooks that module also exports.
const DEMO_COOKIE = "sd_demo";

// Routes that require a real session. Demo mode (sd_demo cookie) bypasses these.
// /login and /signup are public; /onboarding needs auth (it writes the property).
const PROTECTED_PREFIXES = ["/today", "/calendar", "/bookings", "/settings", "/onboarding"];

export async function middleware(request: NextRequest) {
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

  // IMPORTANT: refreshes the session and revalidates the auth cookie.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  const isDemo = request.cookies.get(DEMO_COOKIE)?.value === "1";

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
