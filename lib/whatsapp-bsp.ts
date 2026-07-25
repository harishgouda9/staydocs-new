/**
 * WhatsApp BSP send — SERVER ONLY (02-TRD §5, §8). The ONLY place the BSP API key
 * is read; never import this from client code. One StayDocs WhatsApp Business
 * number sends to every property's staff (02-TRD §5 sender model) using ONE
 * approved Utility template, with the per-day lines carried in variable {{3}}.
 *
 * Wiring is provider-agnostic over the canonical WhatsApp template-message shape
 * that BSPs (AiSensy / Interakt / WATI) proxy: POST the template name + ordered
 * body parameters with the API key as a Bearer token. Set the three env vars
 * (server-only, never committed — 02-TRD §10):
 *   BSP_API_URL      the BSP's send endpoint
 *   BSP_API_KEY      the BSP API key (Bearer)
 *   BSP_TEMPLATE_ID  the approved Utility template name/id
 *   BSP_TEMPLATE_LANG optional, default "en"
 *
 * Throws on a missing config, a non-2xx response, or a transport error — the
 * orchestrator (lib/whatsapp-send.ts) catches, retries, logs, and notifies.
 */
export interface BspSendArgs {
  /** Strict E.164, e.g. "+919876543210". */
  phone: string;
  /**
   * The template's ordered body parameters. Each approved template defines its own
   * ordering — the daily summary is [property, date, body], the feedback request is
   * [property, guest, link] — so this is the shared "ordered text params" shape.
   */
  variables: readonly string[];
}

export interface BspSendResult {
  messageId: string;
}

interface BspConfig {
  url: string;
  apiKey: string;
  templateId: string;
  lang: string;
}

/**
 * Read the shared BSP config for ONE approved template.
 *
 * `templateEnv` names the env var holding that template's id, because a template
 * is approved per message TYPE: the daily summary (BSP_TEMPLATE_ID) and the guest
 * feedback request (BSP_FEEDBACK_TEMPLATE_ID) are different content and each
 * needs its own approval. A missing id throws, which keeps that message type
 * inert until it has actually been approved.
 */
function readConfig(templateEnv: string): BspConfig {
  const url = process.env.BSP_API_URL;
  const apiKey = process.env.BSP_API_KEY;
  const templateId = process.env[templateEnv];
  if (!url || !apiKey || !templateId) {
    throw new Error(
      `WhatsApp BSP is not configured. Set BSP_API_URL, BSP_API_KEY, and ${templateEnv} (server-only).`,
    );
  }
  return { url, apiKey, templateId, lang: process.env.BSP_TEMPLATE_LANG || "en" };
}

/** Send the approved daily-summary template to one number. Throws on any failure. */
export async function sendWhatsAppTemplate(args: BspSendArgs): Promise<BspSendResult> {
  return postTemplate(readConfig("BSP_TEMPLATE_ID"), args);
}

/**
 * Send the approved guest-feedback template to one number (docs/12 P5 Part C).
 * SEPARATE template, separate approval — until BSP_FEEDBACK_TEMPLATE_ID is set
 * this throws and the feedback cron logs a failure without sending anything.
 */
export async function sendFeedbackTemplate(args: BspSendArgs): Promise<BspSendResult> {
  return postTemplate(readConfig("BSP_FEEDBACK_TEMPLATE_ID"), args);
}

async function postTemplate(cfg: BspConfig, args: BspSendArgs): Promise<BspSendResult> {
  // WhatsApp Cloud "to" is digits only (no +); BSPs accept the same.
  const to = args.phone.replace(/^\+/, "");

  const payload = {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: cfg.templateId,
      language: { code: cfg.lang },
      components: [
        {
          type: "body",
          parameters: args.variables.map((text) => ({ type: "text", text })),
        },
      ],
    },
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`BSP send failed (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }

  const json = (await res.json().catch(() => ({}))) as unknown;
  return { messageId: extractMessageId(json) };
}

/** Pull a message id out of the varied BSP response shapes; never throws. */
function extractMessageId(json: unknown): string {
  if (json && typeof json === "object") {
    const obj = json as Record<string, unknown>;
    const messages = obj.messages;
    if (Array.isArray(messages) && messages[0] && typeof messages[0] === "object") {
      const id = (messages[0] as Record<string, unknown>).id;
      if (typeof id === "string") return id;
    }
    for (const key of ["messageId", "message_id", "id"]) {
      const v = obj[key];
      if (typeof v === "string") return v;
    }
  }
  return "sent";
}
