import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * One-shot Telegram webhook setup for @MERCHANT26BOT (THE-MERCHANT).
 *
 * POST /api/telegram-setup, guarded by the X-Setup-Key header. On a valid key it
 * reads getWebhookInfo, then calls setWebhook with the bot token and webhook
 * secret from the environment. The key, token, secret and raw Telegram errors
 * are never logged and never returned.
 */

const TELEGRAM_API = "https://api.telegram.org";
const TELEGRAM_TIMEOUT_MS = 10_000;
const WEBHOOK_URL = "https://refiner-m2be.vercel.app/api/telegram";

type TelegramEnvelope<T> = {
  ok?: boolean;
  result?: T;
};

type WebhookInfo = {
  url?: string;
  pending_update_count?: number;
  last_error_date?: number;
  last_error_message?: string;
};

type SetupWebhook = {
  url: string;
  pending_update_count: number;
  last_error_date?: number;
  last_error_message?: string;
};

type CallResult<T> = { ok: boolean; result?: T };

/** Compare two keys by their SHA-256 hashes, so lengths are always equal. */
export function setupKeyMatches(header: string | null, expected: string): boolean {
  if (!header || !expected) return false;
  try {
    const headerHash = createHash("sha256").update(header).digest();
    const expectedHash = createHash("sha256").update(expected).digest();
    return timingSafeEqual(headerHash, expectedHash);
  } catch {
    return false;
  }
}

function headerValue(
  headers: IncomingMessage["headers"],
  name: string,
): string | null {
  const value = headers[name];
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? null;
  return null;
}

async function callTelegram<T>(
  token: string,
  method: string,
  body?: Record<string, unknown>,
): Promise<CallResult<T>> {
  const init: RequestInit = {
    method: body ? "POST" : "GET",
    signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
  };
  if (body) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`${TELEGRAM_API}/bot${token}/${method}`, init);
  const data = (await response.json().catch(() => null)) as
    | TelegramEnvelope<T>
    | null;
  if (!response.ok || !data?.ok || data.result === undefined) {
    return { ok: false };
  }
  return { ok: true, result: data.result };
}

function sendJson(
  response: ServerResponse,
  status: number,
  payload: unknown,
): void {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(payload));
}

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "POST") {
    response.statusCode = 405;
    response.setHeader("allow", "POST");
    response.end();
    return;
  }

  const setupKey = process.env.TELEGRAM_SETUP_KEY ?? "";
  const header = headerValue(request.headers, "x-setup-key");
  if (!setupKey || !setupKeyMatches(header, setupKey)) {
    response.statusCode = 401;
    response.end();
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  if (!token || !secret) {
    sendJson(response, 500, { ok: false, error: "not configured" });
    return;
  }

  try {
    const info = await callTelegram<WebhookInfo>(token, "getWebhookInfo");
    if (!info.ok) {
      sendJson(response, 502, {
        ok: false,
        webhook: { url: "", pending_update_count: 0 },
      });
      return;
    }

    const set = await callTelegram<boolean>(token, "setWebhook", {
      url: WEBHOOK_URL,
      secret_token: secret,
      allowed_updates: ["message"],
      drop_pending_updates: true,
    });
    if (!set.ok) {
      sendJson(response, 502, {
        ok: false,
        webhook: { url: "", pending_update_count: 0 },
      });
      return;
    }

    const webhook: SetupWebhook = {
      url: WEBHOOK_URL,
      pending_update_count: 0,
    };
    if (typeof info.result?.last_error_date === "number") {
      webhook.last_error_date = info.result.last_error_date;
    }
    if (typeof info.result?.last_error_message === "string") {
      webhook.last_error_message = info.result.last_error_message;
    }

    sendJson(response, 200, { ok: true, webhook });
  } catch (error) {
    const kind = error instanceof Error ? error.name : "UnknownError";
    console.error(`telegram-setup: request failed (${kind})`);
    sendJson(response, 502, {
      ok: false,
      webhook: { url: "", pending_update_count: 0 },
    });
  }
}
