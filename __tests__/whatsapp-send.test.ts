import { describe, it, expect, vi } from "vitest";
import {
  planSummaries,
  sendWithRetry,
  executeSummaryPlan,
  type PropertyInput,
  type SummarySink,
  type LogRow,
  type WhatsAppSender,
} from "@/lib/whatsapp-send";
import { buildSummaryBody, type SummaryBooking } from "@/lib/whatsapp";

const TODAY = "2026-06-06";
const noSleep = async () => {};

function prop(over: Partial<PropertyInput> = {}): PropertyInput {
  return {
    propertyId: "p1",
    propertyName: "Sea Breeze",
    ownerId: "owner-1",
    enabled: true,
    recipients: [{ phone: "+919876543210", name: "Front desk", active: true }],
    bookings: [],
    ...over,
  };
}

function fakeSink(opts: { alreadySent?: boolean } = {}) {
  const logs: LogRow[] = [];
  const notifications: { ownerId: string; propertyName: string; failedCount: number }[] = [];
  const sink: SummarySink = {
    async alreadySent() {
      return opts.alreadySent ?? false;
    },
    async logSend(row) {
      logs.push(row);
    },
    async notifyFailure(ownerId, propertyName, failedCount) {
      notifications.push({ ownerId, propertyName, failedCount });
    },
  };
  return { sink, logs, notifications };
}

describe("planSummaries — cron skips disabled/empty properties", () => {
  it("plans an enabled property with ≥1 active recipient", () => {
    const arrival: SummaryBooking = {
      guest_name: "Ravi",
      guest_phone: "+919876543210",
      total_guests: 2,
      room_name: "Garden",
      check_in: TODAY,
      check_out: "2026-06-09",
      total_amount: 5400,
      paid_amount: 2000,
    };
    const plan = planSummaries([prop({ bookings: [arrival] })], TODAY);
    expect(plan).toHaveLength(1);
    expect(plan[0].recipients).toHaveLength(1);
    expect(plan[0].variables[2]).toBe(buildSummaryBody([arrival], TODAY)); // same body the preview shows
  });

  it("skips a disabled property", () => {
    expect(planSummaries([prop({ enabled: false })], TODAY)).toHaveLength(0);
  });

  it("skips an enabled property with no active recipients", () => {
    expect(planSummaries([prop({ recipients: [] })], TODAY)).toHaveLength(0);
    expect(
      planSummaries([prop({ recipients: [{ phone: "+919876543210", name: null, active: false }] })], TODAY),
    ).toHaveLength(0);
  });
});

describe("sendWithRetry — retry ×2 with backoff", () => {
  it("returns on the first success", async () => {
    const send: WhatsAppSender = vi.fn(async () => ({ messageId: "m1" }));
    const r = await sendWithRetry(send, { phone: "+919876543210", variables: ["a", "b", "c"] }, { sleep: noSleep });
    expect(r.ok).toBe(true);
    expect(r.attempts).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("recovers after one transient failure", async () => {
    let n = 0;
    const send: WhatsAppSender = async () => {
      if (++n < 2) throw new Error("temporary");
      return { messageId: "m2" };
    };
    const r = await sendWithRetry(send, { phone: "+919876543210", variables: ["a", "b", "c"] }, { sleep: noSleep });
    expect(r.ok).toBe(true);
    expect(r.attempts).toBe(2);
  });

  it("gives up after maxRetries (3 attempts) and sleeps between tries", async () => {
    const send: WhatsAppSender = vi.fn(async () => {
      throw new Error("BSP down");
    });
    const sleep = vi.fn(noSleep);
    const r = await sendWithRetry(send, { phone: "+919876543210", variables: ["a", "b", "c"] }, { sleep });
    expect(r.ok).toBe(false);
    expect(r.attempts).toBe(3); // 1 + maxRetries(2)
    expect(send).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2); // backoff between the 3 attempts
    expect(r.error).toContain("BSP down");
  });
});

describe("executeSummaryPlan — send, log every attempt, notify on failure", () => {
  it("logs a successful send and raises no notification", async () => {
    const plan = planSummaries([prop()], TODAY);
    const { sink, logs, notifications } = fakeSink();
    const send: WhatsAppSender = async () => ({ messageId: "wamid.123" });

    const res = await executeSummaryPlan(plan, { sink, today: TODAY, send, sleep: noSleep });

    expect(res).toMatchObject({ properties: 1, sent: 1, failed: 0, skipped: 0, notified: 0 });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ status: "sent", providerMessageId: "wamid.123", date: TODAY });
    expect(notifications).toHaveLength(0);
  });

  it("a forced BSP failure logs once (after retries) and notifies the owner", async () => {
    const plan = planSummaries([prop()], TODAY);
    const { sink, logs, notifications } = fakeSink();
    const send = vi.fn(async () => {
      throw new Error("BSP rejected");
    });

    const res = await executeSummaryPlan(plan, { sink, today: TODAY, send, sleep: noSleep });

    expect(send).toHaveBeenCalledTimes(3); // retried ×2
    expect(res).toMatchObject({ sent: 0, failed: 1, notified: 1 });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ status: "failed" });
    expect(logs[0].error).toContain("BSP rejected");
    expect(notifications[0]).toMatchObject({ ownerId: "owner-1", failedCount: 1 });
  });

  it("skips a recipient already delivered today (idempotent re-run)", async () => {
    const plan = planSummaries([prop()], TODAY);
    const { sink, logs } = fakeSink({ alreadySent: true });
    const send = vi.fn(async () => ({ messageId: "x" }));

    const res = await executeSummaryPlan(plan, { sink, today: TODAY, send, sleep: noSleep });

    expect(send).not.toHaveBeenCalled();
    expect(logs).toHaveLength(0);
    expect(res).toMatchObject({ sent: 0, skipped: 1 });
  });

  it("one bad recipient never stops the others", async () => {
    const plan = planSummaries(
      [
        prop({
          recipients: [
            { phone: "+919999999999", name: "Bad", active: true },
            { phone: "+918888888888", name: "Good", active: true },
          ],
        }),
      ],
      TODAY,
    );
    const { sink, logs, notifications } = fakeSink();
    const send: WhatsAppSender = async ({ phone }) => {
      if (phone === "+919999999999") throw new Error("blocked number");
      return { messageId: "ok" };
    };

    const res = await executeSummaryPlan(plan, { sink, today: TODAY, send, sleep: noSleep });

    expect(res).toMatchObject({ sent: 1, failed: 1, notified: 1 });
    expect(logs.filter((l) => l.status === "sent")).toHaveLength(1);
    expect(logs.filter((l) => l.status === "failed")).toHaveLength(1);
    expect(notifications[0].failedCount).toBe(1);
  });
});
