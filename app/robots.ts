import type { MetadataRoute } from "next";

/**
 * StayDocs is a private, auth-gated app (every real route sits behind a session),
 * so there is nothing for search engines to index. Tell crawlers to stay out —
 * it keeps app routes off search results and trims casual bot/scraper traffic.
 * This is a hint, not a control; the real protection is auth + RLS on every route.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
  };
}
