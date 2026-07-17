/**
 * Channex API client — SERVER-ONLY thin fetch wrapper (docs/07 §2, §3).
 *
 * Verified against docs.channex.io (ARI, webhook-collection, room-types-collection,
 * rate-plans-collection, booking_revisions) on build. Auth is the `user-api-key`
 * header; base URL from CHANNEX_API_URL. Every non-2xx becomes a typed ChannexError
 * (status + Channex error code). There are NO retries here — the outbox owns retry
 * and backoff (lib/channex/outbox.ts). Never import this into client code: it reads
 * the server-only CHANNEX_API_KEY.
 */
const DEFAULT_BASE_URL = "https://staging.channex.io/api/v1";

/** A typed Channex API failure. `retryable` marks 429/5xx/network for the outbox. */
export class ChannexError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ChannexError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
  /** 429, any 5xx, or a network failure — the outbox should back off and retry. */
  get retryable(): boolean {
    return (
      this.code === "network_error" || this.status === 429 || this.status >= 500
    );
  }
  get isRateLimit(): boolean {
    return this.status === 429 || this.code === "http_too_many_requests";
  }
}

interface ChannexErrorEnvelope {
  errors?: { code?: string; title?: string; details?: unknown };
}

function channexConfig(): { apiKey: string; baseUrl: string } {
  const apiKey = process.env.CHANNEX_API_KEY;
  if (!apiKey) {
    throw new ChannexError(0, "config_error", "CHANNEX_API_KEY is not set (server-only env).");
  }
  const baseUrl = (process.env.CHANNEX_API_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  return { apiKey, baseUrl };
}

type QueryParams = Record<string, string | number | boolean | undefined>;

async function channexFetch<T>(
  method: string,
  path: string,
  options: { body?: unknown; query?: QueryParams } = {},
): Promise<T> {
  const { apiKey, baseUrl } = channexConfig();
  const url = new URL(`${baseUrl}${path}`);
  if (options.query) {
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  }

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method,
      headers: {
        "user-api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
    });
  } catch (cause) {
    throw new ChannexError(0, "network_error", "Could not reach Channex.", cause);
  }

  const raw = await res.text();
  const json = raw ? safeJsonParse(raw) : undefined;

  if (!res.ok) {
    const errors = (json as ChannexErrorEnvelope | undefined)?.errors;
    throw new ChannexError(
      res.status,
      errors?.code ?? `http_${res.status}`,
      errors?.title ?? (res.statusText || "Channex request failed"),
      errors?.details,
    );
  }
  return json as T;
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// ── Request/response shapes (only what StayDocs sends/reads) ──────────────────

/** One availability change (docs/07 ARI — POST /availability). */
export interface AvailabilityValue {
  property_id: string; // Channex property UUID
  room_type_id: string; // Channex room type UUID
  date?: string;
  date_from?: string;
  date_to?: string;
  availability: number; // non-negative integer
}

/** One rate/restriction change (docs/07 ARI — POST /restrictions). */
export interface RestrictionValue {
  property_id: string;
  rate_plan_id: string;
  date?: string;
  date_from?: string;
  date_to?: string;
  /** INR sent as a decimal string ("1500.00") — Channex also accepts minor units. */
  rate?: string | number;
  min_stay_arrival?: number;
  min_stay_through?: number;
  closed_to_arrival?: boolean;
  closed_to_departure?: boolean;
  stop_sell?: boolean;
}

/**
 * ARI write ack. Note: a 200 can still carry rejected values in `meta.warnings`,
 * so callers MUST inspect warnings — a "success" status is not proof of delivery.
 */
export interface ChannexTaskResponse {
  data: Array<{ id: string; type: string }>;
  meta: { message: string; warnings: unknown[] };
}

/** JSON:API single-resource envelope for create endpoints. */
export interface ChannexResource<A = Record<string, unknown>> {
  data: {
    id: string;
    type: string;
    attributes: A;
    relationships?: Record<string, unknown>;
  };
}

/** One webhook as listed by GET /webhooks (only the fields StayDocs reads). */
export interface ChannexWebhook {
  id: string;
  type: string;
  attributes: {
    callback_url?: string;
    event_mask?: string;
    is_global?: boolean;
    is_active?: boolean;
    [key: string]: unknown;
  };
}

/** A pulled booking revision — full field mapping happens in the CX4 handler. */
export interface ChannexBookingRevision {
  id?: string;
  revision_id?: string;
  booking_id?: string;
  property_id?: string;
  status?: string; // 'new' | 'modified' | 'cancelled'
  [key: string]: unknown;
}

// ── The client ───────────────────────────────────────────────────────────────

export const channex = {
  // Setup (used by the CX5 connect flow). Callers pass the attribute object.
  createProperty(property: Record<string, unknown>) {
    return channexFetch<ChannexResource>("POST", "/properties", { body: { property } });
  },
  createRoomType(roomType: Record<string, unknown>) {
    return channexFetch<ChannexResource>("POST", "/room_types", { body: { room_type: roomType } });
  },
  createRatePlan(ratePlan: Record<string, unknown>) {
    return channexFetch<ChannexResource>("POST", "/rate_plans", { body: { rate_plan: ratePlan } });
  },
  createWebhook(webhook: Record<string, unknown>) {
    return channexFetch<ChannexResource>("POST", "/webhooks", { body: { webhook } });
  },
  /** List registered webhooks — the CX3 idempotent check-then-create reads this. */
  getWebhooks() {
    return channexFetch<{ data: ChannexWebhook[]; meta?: Record<string, unknown> }>(
      "GET",
      "/webhooks",
    );
  },

  // Outbound ARI — the outbox coalesces these and owns retries.
  postAvailability(values: readonly AvailabilityValue[]) {
    return channexFetch<ChannexTaskResponse>("POST", "/availability", { body: { values } });
  },
  postRestrictions(values: readonly RestrictionValue[]) {
    return channexFetch<ChannexTaskResponse>("POST", "/restrictions", { body: { values } });
  },

  // Inbound bookings — webhook is a trigger only; pull by id, then ack.
  getBookingRevision(id: string) {
    return channexFetch<{ data: ChannexBookingRevision }>("GET", `/booking_revisions/${id}`);
  },
  getBookingRevisionsFeed(opts: { propertyId?: string; oldestFirst?: boolean } = {}) {
    const query: QueryParams = {};
    if (opts.propertyId) query["filter[property_id]"] = opts.propertyId;
    if (opts.oldestFirst) query["order[inserted_at]"] = "asc";
    return channexFetch<{ data: ChannexBookingRevision[]; meta?: Record<string, unknown> }>(
      "GET",
      "/booking_revisions/feed",
      { query },
    );
  },
  ackBookingRevision(id: string) {
    return channexFetch<{ meta: { message: string } }>("POST", `/booking_revisions/${id}/ack`);
  },
};

export type ChannexClient = typeof channex;
