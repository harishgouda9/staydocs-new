"use client";

/**
 * Global error boundary (02-TRD §7) — the last resort if the ROOT layout itself
 * throws. Must render its own <html>/<body>. Uses inline styles (named tokens)
 * since the stylesheet may not have loaded, and reports to Sentry once.
 */
import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#FBF9F6",
          color: "#1F1D1B",
          fontFamily: "Inter, system-ui, sans-serif",
          padding: "0 32px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: 360 }}>
          <h1 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 8px" }}>
            Something went wrong
          </h1>
          <p style={{ fontSize: 14, color: "#6B6560", margin: "0 0 20px", lineHeight: 1.5 }}>
            The app hit an unexpected error. Please try again.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              height: 48,
              padding: "0 24px",
              borderRadius: 999,
              border: "none",
              background: "#1F1D1B",
              color: "#FFFFFF",
              fontSize: 15,
              fontWeight: 500,
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
