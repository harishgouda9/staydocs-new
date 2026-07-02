/**
 * Vision LLM call — SERVER ONLY. The key (`OCR_API_KEY`) is read here and never
 * leaves the server (02-TRD §2/§8); this module is imported only by the route
 * handler. Model: Gemini 2.0 Flash by cost (02-TRD §1 — "GPT-4o-mini or Gemini
 * 2.0 Flash, pick by cost"); override with `OCR_MODEL`. Called via REST so we add
 * no SDK dependency. Structured-output mode (`responseMimeType: application/json`)
 * makes the model return JSON only; we still zod-validate it in the route.
 *
 * Throws on any transport/parse failure — the route catches it and returns a soft
 * failure so the UI falls back to manual entry, never a crash.
 */
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

const PROMPT = `You are reading a hotel booking screenshot — an OTA confirmation
(Airbnb, Booking.com, Agoda, MakeMyTrip), a WhatsApp message, or an email.
Extract the booking into JSON ONLY, with this exact shape:
{
  "guest_name": string|null,
  "check_in": "YYYY-MM-DD"|null,
  "check_out": "YYYY-MM-DD"|null,
  "room_hint": string|null,
  "total_amount": number|null,
  "source": "airbnb"|"booking"|"agoda"|"mmt"|"direct"|"walk_in"|"call"|null,
  "confidence": { "<field>": number between 0 and 1 }
}
Rules:
- Use null for anything you cannot read. Do not guess.
- Dates must be YYYY-MM-DD. total_amount is a plain number in rupees, no symbols.
- room_hint is the room name/number as written (e.g. "Sea View", "Room 101").
- confidence gives a 0..1 score per field you returned.
- Output JSON only — no prose, no code fences.`;

export interface VisionInput {
  imageBase64: string;
  mimeType: string;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

/** Send the image to the vision model and return the parsed JSON (unknown shape). */
export async function scanImageWithVision(input: VisionInput): Promise<unknown> {
  const apiKey = process.env.OCR_API_KEY;
  if (!apiKey) throw new Error("OCR_API_KEY is not configured");
  if (!input?.imageBase64 || !input?.mimeType) {
    throw new Error("OCR input is incomplete");
  }
  const model = process.env.OCR_MODEL || "gemini-2.0-flash";

  const res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: PROMPT },
            { inline_data: { mime_type: input.mimeType, data: input.imageBase64 } },
          ],
        },
      ],
      generationConfig: { responseMimeType: "application/json", temperature: 0 },
    }),
  });

  if (!res.ok) throw new Error(`Vision API ${res.status}`);

  const data = (await res.json()) as GeminiResponse;
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Vision API returned no content");

  // The model returns a JSON string; parsing is the caller's contract to validate.
  return JSON.parse(text);
}
