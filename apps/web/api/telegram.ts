import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * Telegram webhook for @MERCHANT26BOT (THE-MERCHANT).
 *
 * One small route: POST /api/telegram. It checks the secret Telegram sends,
 * answers /start and plain words with fixed text, and links a staff account
 * from a one-time code. The bot token is only ever sent to Telegram; it is
 * never logged and never returned. The Supabase publishable key is only sent
 * to Supabase and is never logged or returned either.
 */

const TELEGRAM_API = "https://api.telegram.org";
const SEND_TIMEOUT_MS = 10_000;
const REDEEM_TIMEOUT_MS = 10_000;

export const HELLO_TEXT =
  "Hello from The-Merchant. This bot is connected. Staff sign-in and stock alerts come next.";

export const GOT_IT_TEXT =
  "I got your message. This bot is connected. Commands come next.";

export const WRONG_CODE_TEXT =
  "That code is wrong or has expired. Sign in, open Settings, and make a new code.";

export const LINK_ERROR_TEXT = "Something went wrong. Try again in a minute.";

type TelegramUpdate = {
  update_id?: number;
  message?: {
    chat?: { id?: number | string };
    text?: string;
  };
};

type RequestWithBody = IncomingMessage & { body?: unknown };

type RedeemRow = {
  user_id?: string;
  store_id?: string;
  full_name?: string;
  store_name?: string;
};

type RedeemResult =
  | { kind: "linked"; text: string }
  | { kind: "wrong" }
  | { kind: "error"; errorName: string };

/** Compare two secrets by their SHA-256 hashes, so lengths never matter. */
export function secretMatches(header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const headerHash = createHash("sha256").update(header).digest();
  const secretHash = createHash("sha256").update(secret).digest();
  return timingSafeEqual(headerHash, secretHash);
}

/** Pick the reply. `/start` and `/help` get the hello text. */
export function replyFor(text: string): string {
  const command = (text.trim().split(/\s+/)[0] ?? "").toLowerCase();
  const bare = command.split("@")[0] ?? "";
  return bare === "/start" || bare === "/help" ? HELLO_TEXT : GOT_IT_TEXT;
}

/**
 * Find a link code in a message. Two shapes:
 *   "/link CODE" or "/link@MERCHANT26BOT CODE" -> the word after /link
 *   a bare code of exactly 8 characters from A-Z and 2-9 (lowercase allowed)
 * Anything else returns null, so the old hello / got-it replies stay.
 */
export function parseLinkCode(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(/\s+/);
  const head = (parts[0] ?? "").toLowerCase();
  const bare = head.split("@")[0] ?? "";
  if (bare === "/link") {
    const token = (parts[1] ?? "").trim();
    return token ? token.toUpperCase() : null;
  }
  if (parts.length !== 1) return null;
  return /^[A-Za-z2-9]{8}$/.test(parts[0] ?? "")
    ? (parts[0] ?? "").toUpperCase()
    : null;
}

async function redeemCode(code: string, chatId: number): Promise<RedeemResult> {
  const url = (process.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!url || !key) {
    return { kind: "error", errorName: "ConfigMissing" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDEEM_TIMEOUT_MS);
  try {
    const response = await fetch(`${url}/rest/v1/rpc/redeem_telegram_code`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ p_code: code, p_chat_id: chatId }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { kind: "error", errorName: `Http${response.status}` };
    }
    const data: unknown = await response.json().catch(() => null);
    if (!Array.isArray(data)) {
      return { kind: "error", errorName: "BadResponse" };
    }
    if (data.length === 0) return { kind: "wrong" };
    const row = (data[0] ?? {}) as RedeemRow;
    const name =
      typeof row.full_name === "string" && row.full_name.trim()
        ? row.full_name.trim()
        : "Staff";
    const store =
      typeof row.store_name === "string" && row.store_name.trim()
        ? row.store_name.trim()
        : "your shop";
    return {
      kind: "linked",
      text: `Linked to ${name} at ${store}. This chat now belongs to that account.`,
    };
  } catch (error) {
    const kind = error instanceof Error ? error.name : "UnknownError";
    return { kind: "error", errorName: kind };
  } finally {
    clearTimeout(timer);
  }
}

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

function headerValue(
  headers: IncomingMessage["headers"],
  name: string,
): string | null {
  const value = headers[name];
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? null;
  return null;
}

async function sendMessage(
  token: string,
  chatId: number,
  text: string,
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const response = await fetch(
      `${TELEGRAM_API}/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
        signal: controller.signal,
      },
    );
    // The status is safe to report; the URL holds the token, so it is not.
    if (!response.ok) {
      throw new Error(`sendMessage answered ${response.status}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

async function attemptSend(
  token: string,
  chatId: number,
  text: string,
  updateId: number | string,
): Promise<void> {
  try {
    await sendMessage(token, chatId, text);
  } catch (error) {
    const kind = error instanceof Error ? error.name : "UnknownError";
    console.error(`telegram: sendMessage failed for update ${updateId} (${kind})`);
  }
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

  const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  const header = headerValue(
    request.headers,
    "x-telegram-bot-api-secret-token",
  );
  if (!secretMatches(header, secret)) {
    response.statusCode = 401;
    response.end();
    return;
  }

  let update: TelegramUpdate | null = null;
  try {
    const raw = await readBody(request as RequestWithBody);
    update = raw ? (JSON.parse(raw) as TelegramUpdate) : null;
  } catch {
    // Bad JSON: tell Telegram it is fine, there is nothing to retry.
    response.statusCode = 200;
    response.end();
    return;
  }

  const text = update?.message?.text;
  const chatId = update?.message?.chat?.id;
  if (typeof text !== "string" || chatId === undefined || chatId === null) {
    response.statusCode = 200;
    response.end();
    return;
  }

  const chatNumber = Number(chatId);
  if (!Number.isSafeInteger(chatNumber)) {
    // Not a real chat id: ignore, there is nothing safe to call.
    response.statusCode = 200;
    response.end();
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
  if (!token) {
    console.error("telegram: TELEGRAM_BOT_TOKEN is not set");
    response.statusCode = 200;
    response.end();
    return;
  }

  const updateId = update?.update_id ?? "unknown";
  const code = parseLinkCode(text);

  if (code) {
    const result = await redeemCode(code, chatNumber);
    let reply: string;
    if (result.kind === "linked") {
      reply = result.text;
    } else if (result.kind === "wrong") {
      reply = WRONG_CODE_TEXT;
    } else {
      console.error(
        `telegram: redeem failed for update ${updateId} (${result.errorName})`,
      );
      reply = LINK_ERROR_TEXT;
    }
    await attemptSend(token, chatNumber, reply, updateId);
  } else {
    await attemptSend(token, chatNumber, replyFor(text), updateId);
  }

  response.statusCode = 200;
  response.end();
}
