import type { IncomingMessage, ServerResponse } from "node:http";

import type { PackPhotoDetails } from "../src/lib/packPhotoRead";

const GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/" +
  `${GEMINI_MODEL}:generateContent`;
const GEMINI_TIMEOUT_MS = 15_000;
const MAX_IMAGE_CHARS = 2_000_000;

export const NOT_CONFIGURED_MESSAGE =
  "Photo read is not set up. Add GEMINI_API_KEY on the server.";
export const READ_FAILED_MESSAGE =
  "The photo could not be read. Try again or type the details.";

const PROMPT = `Read one photo of a product pack label for a shop stock form.
Return only JSON with exactly three string fields: name, size, expiry.
- name: the product name printed on the pack. Do not add words that are not printed. Use an empty string if it is not readable.
- size: the pack size printed on the pack, for example 200 g or 1 L. Use an empty string if it is not readable.
- expiry: the expiry or use-by date printed on the pack, written as YYYY-MM-DD. Only return a date when the day, month and year are all readable. Use an empty string if it is not printed or not readable.
Do not guess. Do not use any other source. If a field is not readable, return an empty string for that field.`;

function sendJson(response: ServerResponse, status: number, payload: unknown): void {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(payload));
}

type RequestWithBody = IncomingMessage & { body?: unknown };

/** Vercel often pre-parses the body; otherwise read the stream ourselves. */
async function readBody(req: RequestWithBody): Promise<string> {
  if (typeof req.body === "string") return req.body;
  if (req.body && typeof req.body === "object") return JSON.stringify(req.body);

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Only the server-only key is used. A VITE_ key is never read. */
function geminiKey(): string {
  const value = process.env.GEMINI_API_KEY;
  return typeof value === "string" ? value.trim() : "";
}

function parseImage(value: unknown): { mimeType: string; data: string } | null {
  if (typeof value !== "string") return null;
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    value,
  );
  if (!match) return null;
  const mimeType = match[1] === "image/jpg" ? "image/jpeg" : (match[1] ?? "");
  const data = (match[2] ?? "").replace(/\s+/g, "");
  if (!data || data.length > MAX_IMAGE_CHARS) return null;
  return { mimeType, data };
}

function fieldText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (!text) return "";
  if (/^(n\/a|none|null|unknown|not visible|not readable|unreadable|-)$/i.test(text)) {
    return "";
  }
  return text.slice(0, maxLength).trim();
}

function validIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function fieldExpiry(value: unknown): string {
  const text = fieldText(value, 10);
  return text && validIsoDate(text) ? text : "";
}

function geminiText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates)) return null;
  const parts: string[] = [];
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const content = (candidate as { content?: unknown }).content;
    if (!content || typeof content !== "object") continue;
    const contentParts = (content as { parts?: unknown }).parts;
    if (!Array.isArray(contentParts)) continue;
    for (const part of contentParts) {
      if (!part || typeof part !== "object") continue;
      const text = (part as { text?: unknown }).text;
      if (typeof text === "string" && text.trim()) parts.push(text.trim());
    }
  }
  return parts.length > 0 ? parts.join("\n") : null;
}

export function parsePackPhotoResponse(payload: unknown): PackPhotoDetails | null {
  const raw = geminiText(payload);
  if (!raw) return null;
  let text = raw.trim();
  text = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const row = parsed as Record<string, unknown>;
  return {
    name: fieldText(row.name, 120),
    size: fieldText(row.size, 40),
    expiry: fieldExpiry(row.expiry),
  };
}

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method === "GET") {
    sendJson(response, 200, { configured: Boolean(geminiKey()) });
    return;
  }
  if (request.method !== "POST") {
    response.statusCode = 405;
    response.setHeader("allow", "GET, POST");
    response.end();
    return;
  }

  const key = geminiKey();
  if (!key) {
    sendJson(response, 503, {
      error: "not_configured",
      message: NOT_CONFIGURED_MESSAGE,
    });
    return;
  }

  let image: { mimeType: string; data: string } | null = null;
  try {
    const raw = await readBody(request as RequestWithBody);
    const parsed = raw ? (JSON.parse(raw) as { image?: unknown }) : null;
    image = parseImage(parsed?.image);
  } catch {
    sendJson(response, 400, { error: "bad_request", message: "Send one photo." });
    return;
  }
  if (!image) {
    sendJson(response, 400, {
      error: "bad_image",
      message: "Send one JPEG, PNG or WebP photo.",
    });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  try {
    const res = await fetch(GEMINI_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: PROMPT },
              {
                inline_data: {
                  mime_type: image.mimeType,
                  data: image.data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              name: { type: "STRING" },
              size: { type: "STRING" },
              expiry: { type: "STRING" },
            },
            required: ["name", "size", "expiry"],
          },
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      sendJson(response, 502, { error: "gemini_failed", message: READ_FAILED_MESSAGE });
      return;
    }
    const payload: unknown = await res.json().catch(() => null);
    const details = parsePackPhotoResponse(payload);
    if (!details) {
      sendJson(response, 502, { error: "bad_result", message: READ_FAILED_MESSAGE });
      return;
    }
    sendJson(response, 200, details);
  } catch {
    sendJson(response, 502, { error: "gemini_failed", message: READ_FAILED_MESSAGE });
  } finally {
    clearTimeout(timer);
  }
}
