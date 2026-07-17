/**
 * WhatsApp daily-summary orchestrator — SERVER side (02-TRD §5, docs/05 §6).
 *
 * Split for testability, mirroring the iCal sync engine:
 *   - planSummaries(...)      PURE: which enabled, non-empty properties get a
 *                             message, with the exact variables and recipients.
 *                             Skips disabled / no-active-recipient properties.
 *   - sendWithRetry(...)      retry ×2 with backoff (injectable sleep + sender).
 *   - executeSummaryPlan(...) sends per recipient, logs every attempt, raises ONE
 *                             whatsapp_failed notification per property that had a
 *                             failure. Never throws — one bad recipient can't crash
 *                             the cron. Persistence is behind an injectable SINK so
 *                             the failure/retry/notify path is unit-tested with no DB.
 *   - supabaseSink(...)       the real sink (service-role client; log INSERT is
 *                             server-only per docs/05 §8).
 *   - sendDailySummaries(...) load → plan → execute. The cron route calls this.
 *
 * Idempotent: a recipient already logged 'sent' today is skipped, so a re-run
 * never double-sends or double-bills.
 */
import type { TypedSupabaseClient } from "./supabase";
import {
  buildSummaryBody,
  summaryVariables,
  type SummaryBooking,
  type WaTemplateVariables,
} from "./whatsapp";
import { sendWhatsAppTemplate, type BspSendArgs, type BspSendResult } from "./whatsapp-bsp";
import { createNotification } from "./notifications";
import { todayIST } from "./utils";

// ── Inputs / outputs ──────────────────────────────────────────────────────────

export interface PropertyInput {
  propertyId: string;
  propertyName: string;
  ownerId: string | null;
  enabled: boolean;
  /** All recipients; only `active` ones are sent to. */
  recipients: { phone: string; name: string | null; active: boolean }[];
  /** Today's non-cancelled bookings for this property (arrivals + departures). */
  bookings: SummaryBooking[];
}

export interface SummaryPlanItem {
  propertyId: string;
  ownerId: string | null;
  propertyName: string;
  variables: WaTemplateVariables;
  recipients: { phone: string; name: string | null }[];
}

export interface ExecuteResult {
  /** Properties actually processed (enabled + ≥1 active recipient). */
  properties: number;
  sent: number;
  failed: number;
  /** Recipients skipped because already delivered today. */
  skipped: number;
  /** Properties that raised a whatsapp_failed notification. */
  notified: number;
}

// ── Pure planner ────────────────────────────────────────────────────────────

/**
 * Decide which properties get a summary today. A property is included only if the
 * summary is enabled AND it has at least one active recipient (the cron "skips
 * disabled/empty properties"). The body is built once per property; the preview
 * uses the same `summaryVariables`, so what's planned equals what's previewed.
 */
export function planSummaries(props: PropertyInput[], today: string): SummaryPlanItem[] {
  const plan: SummaryPlanItem[] = [];
  for (const p of props) {
    if (!p.enabled) continue;
    const active = p.recipients.filter((r) => r.active);
    if (active.length === 0) continue;
    plan.push({
      propertyId: p.propertyId,
      ownerId: p.ownerId,
      propertyName: p.propertyName,
      variables: summaryVariables(p.propertyName, today, p.bookings),
      recipients: active.map((r) => ({ phone: r.phone, name: r.name })),
    });
  }
  return plan;
}

// ── Retry with backoff ──────────────────────────────────────────────────────

export type WhatsAppSender = (args: BspSendArgs) => Promise<BspSendResult>;

export interface RetryOptions {
  /** Retries AFTER the first attempt (so attempts = maxRetries + 1). Default 2. */
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  baseDelayMs?: number;
}

export interface SendAttempt {
  ok: boolean;
  messageId?: string;
  error?: string;
  attempts: number;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Send with up to `maxRetries` retries and exponential backoff. Never throws. */
export async function sendWithRetry(
  send: WhatsAppSender,
  args: BspSendArgs,
  opts: RetryOptions = {},
): Promise<SendAttempt> {
  const maxRetries = opts.maxRetries ?? 2;
  const sleep = opts.sleep ?? realSleep;
  const baseDelay = opts.baseDelayMs ?? 500;

  let lastError = "Send failed.";
  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      const { messageId } = await send(args);
      return { ok: true, messageId, attempts: attempt };
    } catch (err) {
      lastError = errorMessage(err);
      if (attempt <= maxRetries) await sleep(baseDelay * 2 ** (attempt - 1));
    }
  }
  return { ok: false, error: lastError, attempts: maxRetries + 1 };
}

// ── Persistence sink (injectable) ───────────────────────────────────────────

export interface LogRow {
  propertyId: string;
  phone: string;
  date: string;
  status: "sent" | "failed";
  providerMessageId?: string | null;
  error?: string | null;
}

export interface SummarySink {
  alreadySent(propertyId: string, phone: string, date: string): Promise<boolean>;
  logSend(row: LogRow): Promise<void>;
  notifyFailure(ownerId: string, propertyName: string, failedCount: number, date: string): Promise<void>;
}

/** The real sink — writes whatsapp_log + notifications with the service role. */
export function supabaseSink(supabase: TypedSupabaseClient): SummarySink {
  return {
    async alreadySent(propertyId, phone, date) {
      const { data } = await supabase
        .from("whatsapp_log")
        .select("id")
        .eq("property_id", propertyId)
        .eq("recipient_phone", phone)
        .eq("send_date", date)
        .eq("status", "sent")
        .maybeSingle();
      return !!data;
    },
    async logSend(row) {
      await supabase.from("whatsapp_log").insert({
        property_id: row.propertyId,
        recipient_phone: row.phone,
        send_date: row.date,
        status: row.status,
        provider_message_id: row.providerMessageId ?? null,
        error: row.error ?? null,
      });
    },
    async notifyFailure(ownerId, propertyName, failedCount) {
      // No related_entity_id (this is property-level) — the executor already raises
      // at most one per property per run, so we don't need 24h dedupe here.
      await createNotification(supabase, {
        ownerId,
        type: "whatsapp_failed",
        title: "Daily summary didn't send",
        body: `We couldn't send today's summary for ${propertyName} to ${failedCount} number${failedCount === 1 ? "" : "s"}. We'll try again tomorrow.`,
        relatedEntityType: "whatsapp",
      });
    },
  };
}

// ── Executor ────────────────────────────────────────────────────────────────

export interface ExecuteOptions {
  sink: SummarySink;
  today: string;
  send?: WhatsAppSender;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
}

/** Send the plan: per recipient send+log, per property notify on any failure. */
export async function executeSummaryPlan(
  plan: SummaryPlanItem[],
  opts: ExecuteOptions,
): Promise<ExecuteResult> {
  const send = opts.send ?? sendWhatsAppTemplate;
  const result: ExecuteResult = { properties: plan.length, sent: 0, failed: 0, skipped: 0, notified: 0 };

  for (const item of plan) {
    let failedCount = 0;
    for (const recipient of item.recipients) {
      try {
        if (await opts.sink.alreadySent(item.propertyId, recipient.phone, opts.today)) {
          result.skipped++;
          continue;
        }
        const attempt = await sendWithRetry(
          send,
          { phone: recipient.phone, variables: item.variables },
          { sleep: opts.sleep, maxRetries: opts.maxRetries },
        );
        if (attempt.ok) {
          await opts.sink.logSend({
            propertyId: item.propertyId,
            phone: recipient.phone,
            date: opts.today,
            status: "sent",
            providerMessageId: attempt.messageId ?? null,
          });
          result.sent++;
        } else {
          await safeLogFailure(opts.sink, item.propertyId, recipient.phone, opts.today, attempt.error);
          result.failed++;
          failedCount++;
        }
      } catch (err) {
        // A sink/log error must never crash the cron for one recipient.
        await safeLogFailure(opts.sink, item.propertyId, recipient.phone, opts.today, errorMessage(err));
        result.failed++;
        failedCount++;
      }
    }

    if (failedCount > 0 && item.ownerId) {
      try {
        await opts.sink.notifyFailure(item.ownerId, item.propertyName, failedCount, opts.today);
        result.notified++;
      } catch {
        // Notification is best-effort; a failure here doesn't fail the cron.
      }
    }
  }

  return result;
}

async function safeLogFailure(
  sink: SummarySink,
  propertyId: string,
  phone: string,
  date: string,
  error?: string,
): Promise<void> {
  try {
    await sink.logSend({ propertyId, phone, date, status: "failed", error: error ?? "Send failed." });
  } catch {
    // last-resort: swallow so one log failure can't crash the whole run
  }
}

// ── Data loading (impure) ───────────────────────────────────────────────────

const SUMMARY_BOOKING_COLS =
  "room_id,guest_name,guest_phone,total_guests,check_in,check_out,total_amount,paid_amount,complimentary_breakfast,status";

/**
 * Read everything the planner needs for `today`: enabled settings, their
 * properties, active recipients, and today's arrivals/departures with room names.
 * Uses whatever client is passed (the cron passes the service role).
 */
export async function loadSummaryData(
  supabase: TypedSupabaseClient,
  today: string,
): Promise<PropertyInput[]> {
  const { data: settings } = await supabase
    .from("whatsapp_settings")
    .select("property_id,enabled")
    .eq("enabled", true);
  const enabledIds = (settings ?? []).map((s) => s.property_id);
  if (enabledIds.length === 0) return [];

  const [propsRes, recipientsRes, roomsRes] = await Promise.all([
    supabase.from("properties").select("id,name,owner_id").in("id", enabledIds),
    supabase
      .from("whatsapp_recipients")
      .select("property_id,name,phone_e164,active")
      .in("property_id", enabledIds)
      .eq("active", true),
    supabase.from("rooms").select("id,name,property_id").in("property_id", enabledIds),
  ]);

  const rooms = roomsRes.data ?? [];
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const roomIds = rooms.map((r) => r.id);

  // Today's relevant (arrivals OR departures), non-cancelled, across all rooms.
  let bookingRows: {
    room_id: string;
    guest_name: string;
    guest_phone: string | null;
    total_guests: number | null;
    check_in: string;
    check_out: string;
    total_amount: number | null;
    paid_amount: number | null;
    complimentary_breakfast: boolean | null;
    status: string;
  }[] = [];
  if (roomIds.length > 0) {
    const { data } = await supabase
      .from("bookings")
      .select(SUMMARY_BOOKING_COLS)
      .in("room_id", roomIds)
      .neq("status", "cancelled")
      .or(`check_in.eq.${today},check_out.eq.${today}`);
    bookingRows = (data ?? []) as typeof bookingRows;
  }

  const recipientsByProp = new Map<string, PropertyInput["recipients"]>();
  for (const r of recipientsRes.data ?? []) {
    const list = recipientsByProp.get(r.property_id) ?? [];
    list.push({ phone: r.phone_e164, name: r.name, active: r.active });
    recipientsByProp.set(r.property_id, list);
  }

  const bookingsByProp = new Map<string, SummaryBooking[]>();
  for (const b of bookingRows) {
    const room = roomById.get(b.room_id);
    if (!room) continue;
    const list = bookingsByProp.get(room.property_id) ?? [];
    list.push({
      guest_name: b.guest_name,
      guest_phone: b.guest_phone,
      total_guests: b.total_guests,
      room_name: room.name,
      check_in: b.check_in,
      check_out: b.check_out,
      total_amount: b.total_amount,
      paid_amount: b.paid_amount,
      complimentary_breakfast: b.complimentary_breakfast,
    });
    bookingsByProp.set(room.property_id, list);
  }

  return (propsRes.data ?? []).map((p) => ({
    propertyId: p.id,
    propertyName: p.name,
    ownerId: p.owner_id,
    enabled: true,
    recipients: recipientsByProp.get(p.id) ?? [],
    bookings: bookingsByProp.get(p.id) ?? [],
  }));
}

// ── Cron entry ──────────────────────────────────────────────────────────────

export interface SendDailySummariesOptions {
  today?: string;
  send?: WhatsAppSender;
  sink?: SummarySink;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
}

/** load → plan → execute. Returns a per-run summary. Never throws. */
export async function sendDailySummaries(
  supabase: TypedSupabaseClient,
  opts: SendDailySummariesOptions = {},
): Promise<ExecuteResult> {
  const today = opts.today ?? todayIST();
  const props = await loadSummaryData(supabase, today);
  const plan = planSummaries(props, today);
  return executeSummaryPlan(plan, {
    sink: opts.sink ?? supabaseSink(supabase),
    today,
    send: opts.send,
    sleep: opts.sleep,
    maxRetries: opts.maxRetries,
  });
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Send failed.";
}

// Re-export so the body builder is reachable wherever the send module is.
export { buildSummaryBody };
