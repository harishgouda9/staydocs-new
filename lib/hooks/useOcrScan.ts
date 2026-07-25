"use client";

/**
 * Scan-a-screenshot mutation (03-APP-FLOW Flow C). Compresses the image client-
 * side, posts it to `/api/ocr/scan`, and returns the route's typed
 * `OcrScanResponse`. Demo mode never calls the network (02-TRD §7) — it returns a
 * canned read after a short pause so the "reading" skeleton still shows.
 *
 * The route owns auth, the cap, and metering; this hook only transports and maps
 * transport failures to the same soft `failed` outcome (→ manual fallback).
 */
import { useMutation } from "@tanstack/react-query";
import { isDemoMode } from "@/lib/demo-mode";
import { useCapturedPropertyId } from "@/components/providers/ActivePropertyProvider";
import { demoOcrCapReached, recordDemoScan } from "@/lib/demo-store";
import { compressImage } from "@/lib/image";
import { demoOcrResult, type OcrScanResponse } from "@/lib/ocr";

async function scanScreenshot(file: Blob, propertyId: string): Promise<OcrScanResponse> {
  // The route meters per property (docs/12 P5). Without a resolved id it would
  // fail with a misleading "couldn't read that screenshot" — the screen gates the
  // trigger on readiness, and this backstop keeps the copy honest if it slips.
  if (!isDemoMode() && !propertyId) {
    return { status: "failed", friendly: "Still loading your rooms — try again in a moment." };
  }
  if (isDemoMode()) {
    // Demo never calls the network (02-TRD §7). Honour the same 10-scan free cap as
    // the real route so the sales flow shows the upsell (03-APP-FLOW Flow E).
    if (demoOcrCapReached()) return { status: "capped" };
    await new Promise((r) => setTimeout(r, 600)); // let the reading skeleton breathe
    recordDemoScan(); // a usable read counts toward the demo cap
    return { status: "ok", result: demoOcrResult(), remaining: null };
  }

  let payload;
  try {
    payload = await compressImage(file);
  } catch {
    return { status: "failed", friendly: "We couldn't read that image. Add it manually?" };
  }

  try {
    const res = await fetch("/api/ocr/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // propertyId is what the route meters against (docs/12 P5) — the property
      // captured when the scan screen opened, not the account's first one.
      body: JSON.stringify({
        imageBase64: payload.base64,
        mimeType: payload.mimeType,
        propertyId,
      }),
    });
    const data = (await res.json().catch(() => null)) as OcrScanResponse | null;
    if (data) return data;
    return { status: "failed", friendly: "We couldn't read that screenshot. Add it manually?" };
  } catch {
    return { status: "failed", friendly: "You're offline — add it manually for now." };
  }
}

export function useScanScreenshot() {
  const propertyId = useCapturedPropertyId();
  return useMutation<OcrScanResponse, Error, Blob>({
    mutationFn: (file) => scanScreenshot(file, propertyId ?? ""),
  });
}
