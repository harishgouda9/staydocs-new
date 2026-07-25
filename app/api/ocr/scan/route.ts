/**
 * POST /api/ocr/scan — the only place the vision LLM (and its key) is reached
 * (02-TRD §2/§4). Order matters:
 *   1. auth (session required);
 *   2. per-user rate limit (1 / 5s) — stop accidental loops before any work;
 *   3. usage cap — checked BEFORE spending a vision call; a free user at the cap
 *      gets a soft `capped` outcome, never an error (02-TRD §4);
 *   4. vision call → zod-validate → soft `failed` (manual fallback) on any problem;
 *   5. meter ONLY a usable read, atomically, so a retry never double-counts.
 *
 * Demo mode never reaches here (the client short-circuits to a canned read).
 */
import { NextResponse } from "next/server";
import { getCurrentUser, getServerClient } from "@/lib/supabase";
import { scanImageWithVision } from "@/lib/ocr-vision";
import { propertyTier } from "@/lib/tiers";
import {
  currentOcrMonth,
  isOcrCapped,
  parseOcrResult,
  withinRateLimit,
  FREE_OCR_CAP,
  OCR_MAX_IMAGE_BYTES,
  type OcrScanResponse,
} from "@/lib/ocr";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Best-effort per-user throttle. Per server instance — enough to stop loops. */
const lastScanAt = new Map<string, number>();

const FAILED: OcrScanResponse = {
  status: "failed",
  friendly: "We couldn't read that screenshot. Add it manually?",
};

export async function POST(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json<OcrScanResponse>(
      { status: "failed", friendly: "Your session expired. Please sign in again." },
      { status: 401 },
    );
  }

  const now = Date.now();
  if (!withinRateLimit(lastScanAt.get(user.id), now)) {
    return NextResponse.json<OcrScanResponse>({ status: "rate_limited" });
  }

  let body: { imageBase64?: unknown; mimeType?: unknown; propertyId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json<OcrScanResponse>(FAILED);
  }
  const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "image/jpeg";
  const requestedPropertyId = typeof body.propertyId === "string" ? body.propertyId : "";
  if (!imageBase64) return NextResponse.json<OcrScanResponse>(FAILED);
  if (imageBase64.length * 0.75 > OCR_MAX_IMAGE_BYTES) {
    return NextResponse.json<OcrScanResponse>({
      status: "failed",
      friendly: "That image is too large — try a screenshot instead.",
    });
  }

  const supabase = await getServerClient();

  // Metering and the paid check are per property (docs/12 P1/P5), against the
  // property the SCREEN declared — never "the owner's first property", which
  // metered and capped the wrong one the moment an account held two. RLS scopes
  // this read to the owner, so an id that isn't theirs simply doesn't resolve.
  const { data: property } = await supabase
    .from("properties")
    .select("id")
    .eq("id", requestedPropertyId)
    .maybeSingle();
  if (!property) return NextResponse.json<OcrScanResponse>(FAILED);
  const propertyId = property.id;

  const tier = await propertyTier(supabase, propertyId);
  const isPro = tier !== "free";

  // Cap check BEFORE the vision call so a capped user never spends money.
  const month = currentOcrMonth();
  const { data: usage, error: usageError } = await supabase
    .from("ocr_usage")
    .select("scan_count")
    .eq("property_id", propertyId)
    .eq("month", month)
    .maybeSingle();
  // Fail CLOSED on a free property: if the meter can't be read we can't prove this
  // scan is under the cap, and a vision call costs real money. Coercing a failed
  // read to 0 would spend COGS for an already-capped owner. Paid plans are
  // uncapped, so a meter blip never blocks them.
  if (usageError && !isPro) {
    return NextResponse.json<OcrScanResponse>({ status: "capped" });
  }
  const scanCount = usage?.scan_count ?? 0;
  if (isOcrCapped(scanCount, isPro)) {
    return NextResponse.json<OcrScanResponse>({ status: "capped" });
  }

  // A real attempt is starting — open the rate-limit window now.
  lastScanAt.set(user.id, now);

  let raw: unknown;
  try {
    raw = await scanImageWithVision({ imageBase64, mimeType });
  } catch {
    return NextResponse.json<OcrScanResponse>(FAILED); // no meter on failure
  }

  const parsed = parseOcrResult(raw);
  if (!parsed.ok) return NextResponse.json<OcrScanResponse>(FAILED); // no meter on failure

  // Usable read → count it exactly once (atomic upsert-increment in SQL).
  let remaining: number | null = null;
  if (!isPro) {
    const { data: newCount } = await supabase.rpc("increment_ocr_usage", { p_property_id: propertyId });
    const used = typeof newCount === "number" ? newCount : scanCount + 1;
    remaining = Math.max(0, FREE_OCR_CAP - used);
  }

  return NextResponse.json<OcrScanResponse>({ status: "ok", result: parsed.result, remaining });
}
