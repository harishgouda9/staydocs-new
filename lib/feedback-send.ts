/**
 * Guest feedback requests — the cron orchestrator, SERVER side (docs/12 P5 Part C).
 *
 * Split exactly like lib/whatsapp-send.ts, for the same reason: the decision of
 * WHO gets a message is pure and unit-testable, and the failure/retry/log path is
 * behind an injectable sink so it can be proven with no DB.
 *
 *   - planFeedback(...)        PURE: which Max, enabled, review-link-having
 *                              properties message which guests today.
 *   - executeFeedbackPlan(...) sends per guest, logs every attempt, retries ×2,
 *                              and NEVER throws — one bad recipient can't crash
 *                              the run for the rest of the property, let alone
 *                              for other properties.
 *   - supabaseFeedbackSink()   the real sink (service role; feedback_log INSERT is
 *                              server-only per 0011).
 *   - sendFeedbackRequests()   load → plan → execute. The cron route calls this.
 *
 * Idempotent: a booking already logged 'sent' is skipped, and 0011's unique index
 * on (booking_id) where status='sent' makes double-sending impossible even under a
 * concurrent re-run. A guest is asked once, ever.
 *
 * INERT until a SEPARATE approved template exists: sendFeedbackTemplate throws
 * without BSP_FEEDBACK_TEMPLATE_ID, so every attempt logs a failure and nothing is
 * delivered — the same shape the daily summary had before its template landed.
 */
import type { TypedSupabaseClient } from "./supabase";
import type { PlanTier } from "./database.types";
import {
  dueForFeedback,
  feedbackReady,
  feedbackVariables,
  maskedGuestRef,
  type FeedbackCandidate,
  type FeedbackSettings,
} from "./feedback";
import { sendFeedbackTemplate, type BspSendArgs, type BspSendResult } from "./whatsapp-bsp";
import { sendWithRetry } from "./whatsapp-send";
import { todayIST } from "./utils";

// ── Inputs / outputs ──────────────────────────────────────────────────────────

export interface FeedbackPropertyInput {
  propertyId: string;
  propertyName: string;
  /** This property's OWN tier — the feature is Max-only (docs/12 P5). */
  tier: PlanTier;
  settings: FeedbackSettings | null;
  /** This property's bookings that checked out today. */
  candidates: FeedbackCandidate[];
}

export interface FeedbackPlanItem {
  propertyId: string;
  propertyName: string;
  reviewUrl: string;
  guests: FeedbackCandidate[];
}

export interface FeedbackResult {
  /** Properties that actually had someone to message. */
  properties: number;
  sent: number;
  failed: number;
  /** Guests skipped because they were already asked. */
  skipped: number;
}

// ── Pure planner ──────────────────────────────────────────────────────────────

/**
 * Decide who gets asked today. A property is included only if it is on MAX, has
 * the feature enabled, has a review link, and has at least one eligible guest.
 * The Max check lives here so the tier is the FIRST thing that can exclude a
 * property — a downgraded account stops sending immediately, without needing its
 * settings row touched.
 */
export function planFeedback(
  props: readonly FeedbackPropertyInput[],
  today: string,
): FeedbackPlanItem[] {
  const plan: FeedbackPlanItem[] = [];
  for (const p of props) {
    if (p.tier !== "max") continue;
    if (!feedbackReady(p.settings)) continue;
    const reviewUrl = p.settings?.google_review_url?.trim();
    if (!reviewUrl) continue;

    const guests = dueForFeedback(p.candidates, today);
    if (guests.length === 0) continue;

    plan.push({
      propertyId: p.propertyId,
      propertyName: p.propertyName,
      reviewUrl,
      guests,
    });
  }
  return plan;
}

// ── Persistence sink (injectable) ─────────────────────────────────────────────

export interface FeedbackLogInput {
  propertyId: string;
  bookingId: string;
  guestRef: string;
  date: string;
  status: "sent" | "failed";
  providerMessageId?: string | null;
  error?: string | null;
}

export interface FeedbackSink {
  alreadyAsked(bookingId: string): Promise<boolean>;
  logSend(row: FeedbackLogInput): Promise<void>;
}

/** The real sink — writes feedback_log with the service role. */
export function supabaseFeedbackSink(supabase: TypedSupabaseClient): FeedbackSink {
  return {
    async alreadyAsked(bookingId) {
      const { data } = await supabase
        .from("feedback_log")
        .select("id")
        .eq("booking_id", bookingId)
        .eq("status", "sent")
        .maybeSingle();
      return !!data;
    },
    async logSend(row) {
      await supabase.from("feedback_log").insert({
        property_id: row.propertyId,
        booking_id: row.bookingId,
        guest_ref: row.guestRef,
        send_date: row.date,
        status: row.status,
        provider_message_id: row.providerMessageId ?? null,
        error: row.error ?? null,
      });
    },
  };
}

// ── Executor ──────────────────────────────────────────────────────────────────

export type FeedbackSender = (args: BspSendArgs) => Promise<BspSendResult>;

export interface ExecuteFeedbackOptions {
  sink: FeedbackSink;
  today: string;
  send?: FeedbackSender;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
}

/**
 * Send the plan: per guest send + log. Every failure is contained to that guest —
 * a thrown sender, a thrown sink, a bad number: the loop logs and moves on, so one
 * bad recipient never costs the rest of the property (or the next property) their
 * message.
 */
export async function executeFeedbackPlan(
  plan: readonly FeedbackPlanItem[],
  opts: ExecuteFeedbackOptions,
): Promise<FeedbackResult> {
  const send = opts.send ?? sendFeedbackTemplate;
  const result: FeedbackResult = { properties: plan.length, sent: 0, failed: 0, skipped: 0 };

  for (const item of plan) {
    for (const guest of item.guests) {
      const guestRef = maskedGuestRef(guest.guestName, guest.guestPhone);
      try {
        if (await opts.sink.alreadyAsked(guest.bookingId)) {
          result.skipped++;
          continue;
        }

        const attempt = await sendWithRetry(
          send,
          {
            phone: guest.guestPhone ?? "",
            variables: feedbackVariables(item.propertyName, guest.guestName, item.reviewUrl),
          },
          { sleep: opts.sleep, maxRetries: opts.maxRetries },
        );

        if (attempt.ok) {
          await opts.sink.logSend({
            propertyId: item.propertyId,
            bookingId: guest.bookingId,
            guestRef,
            date: opts.today,
            status: "sent",
            providerMessageId: attempt.messageId ?? null,
          });
          result.sent++;
        } else {
          await safeLogFailure(opts.sink, item.propertyId, guest.bookingId, guestRef, opts.today, attempt.error);
          result.failed++;
        }
      } catch (err) {
        // A sink/log error must never crash the cron for one guest.
        await safeLogFailure(
          opts.sink,
          item.propertyId,
          guest.bookingId,
          guestRef,
          opts.today,
          errorMessage(err),
        );
        result.failed++;
      }
    }
  }

  return result;
}

async function safeLogFailure(
  sink: FeedbackSink,
  propertyId: string,
  bookingId: string,
  guestRef: string,
  date: string,
  error?: string,
): Promise<void> {
  try {
    await sink.logSend({
      propertyId,
      bookingId,
      guestRef,
      date,
      status: "failed",
      error: error ?? "Send failed.",
    });
  } catch {
    // last-resort: swallow so one log failure can't crash the whole run
  }
}

// ── Data loading (impure) ─────────────────────────────────────────────────────

/**
 * Read everything the planner needs for `today`: enabled settings, their
 * properties (with each property's OWN tier), and the bookings that checked out
 * today in those properties' rooms.
 */
export async function loadFeedbackData(
  supabase: TypedSupabaseClient,
  today: string,
): Promise<FeedbackPropertyInput[]> {
  const { data: settingsRows } = await supabase
    .from("feedback_settings")
    .select("property_id,enabled,send_time_local,google_review_url,timezone")
    .eq("enabled", true);
  const enabledIds = (settingsRows ?? []).map((s) => s.property_id);
  if (enabledIds.length === 0) return [];

  const [propsRes, roomsRes] = await Promise.all([
    supabase.from("properties").select("id,name").in("id", enabledIds),
    supabase.from("rooms").select("id,property_id").in("property_id", enabledIds),
  ]);

  const rooms = roomsRes.data ?? [];
  const propertyByRoom = new Map(rooms.map((r) => [r.id, r.property_id]));
  const roomIds = rooms.map((r) => r.id);

  // Today's check-OUTS only — the request goes out the day the guest leaves.
  let bookingRows: {
    id: string;
    room_id: string;
    guest_name: string;
    guest_phone: string | null;
    source: string;
    check_out: string;
    feedback_opt_in: boolean | null;
  }[] = [];
  if (roomIds.length > 0) {
    const { data } = await supabase
      .from("bookings")
      .select("id,room_id,guest_name,guest_phone,source,check_out,feedback_opt_in")
      .in("room_id", roomIds)
      .neq("status", "cancelled")
      .eq("check_out", today);
    bookingRows = (data ?? []) as typeof bookingRows;
  }

  const candidatesByProp = new Map<string, FeedbackCandidate[]>();
  for (const b of bookingRows) {
    const propertyId = propertyByRoom.get(b.room_id);
    if (!propertyId) continue;
    const list = candidatesByProp.get(propertyId) ?? [];
    list.push({
      bookingId: b.id,
      guestName: b.guest_name,
      guestPhone: b.guest_phone,
      source: b.source as FeedbackCandidate["source"],
      checkOut: b.check_out,
      feedbackOptIn: b.feedback_opt_in === true,
    });
    candidatesByProp.set(propertyId, list);
  }

  const settingsByProp = new Map(
    (settingsRows ?? []).map((s) => [
      s.property_id,
      {
        enabled: s.enabled,
        send_time_local: s.send_time_local,
        google_review_url: s.google_review_url,
        timezone: s.timezone,
      } as FeedbackSettings,
    ]),
  );

  // Each property's OWN tier — the cron never asks an account-level question.
  const tiers = new Map<string, PlanTier>();
  await Promise.all(
    enabledIds.map(async (id) => {
      const { data } = await supabase.rpc("property_tier", { p_property_id: id });
      tiers.set(id, data === "pro" || data === "max" ? data : "free");
    }),
  );

  return (propsRes.data ?? []).map((p) => ({
    propertyId: p.id,
    propertyName: p.name,
    tier: tiers.get(p.id) ?? "free",
    settings: settingsByProp.get(p.id) ?? null,
    candidates: candidatesByProp.get(p.id) ?? [],
  }));
}

// ── Cron entry ────────────────────────────────────────────────────────────────

export interface SendFeedbackOptions {
  today?: string;
  send?: FeedbackSender;
  sink?: FeedbackSink;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
}

/** load → plan → execute. Returns a per-run summary. Never throws. */
export async function sendFeedbackRequests(
  supabase: TypedSupabaseClient,
  opts: SendFeedbackOptions = {},
): Promise<FeedbackResult> {
  const today = opts.today ?? todayIST();
  const props = await loadFeedbackData(supabase, today);
  const plan = planFeedback(props, today);
  return executeFeedbackPlan(plan, {
    sink: opts.sink ?? supabaseFeedbackSink(supabase),
    today,
    send: opts.send,
    sleep: opts.sleep,
    maxRetries: opts.maxRetries,
  });
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Send failed.";
}
