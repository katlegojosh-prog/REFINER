import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import handler, { setupKeyMatches } from "./telegram-setup";

const SETUP_KEY = "setup-key-value";
const TOKEN = "123456:test-token-value";
const SECRET = "test-webhook-secret";
const WEBHOOK_URL = "https://refiner-m2be.vercel.app/api/telegram";

type FakeResponse = ServerResponse & {
  statusCode: number;
  body: string;
  headers: Record<string, string>;
};

function makeRequest(options: {
  method?: string;
  key?: string | null;
  body?: string;
}): IncomingMessage {
  const stream = Readable.from([
    Buffer.from(options.body ?? ""),
  ]) as unknown as IncomingMessage;
  (stream as unknown as { method: string }).method = options.method ?? "POST";
  const headers: Record<string, string> = {};
  if (options.key !== null && options.key !== undefined) {
    headers["x-setup-key"] = options.key;
  }
  (stream as unknown as { headers: Record<string, string> }).headers = headers;
  return stream;
}

function makeResponse(): FakeResponse {
  let body = "";
  const headers: Record<string, string> = {};
  const response = {
    statusCode: 200,
    body: "",
    headers,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    end(chunk?: string) {
      if (typeof chunk === "string") body += chunk;
      response.body = body;
      return response;
    },
  };
  return response as unknown as FakeResponse;
}

function webhookInfo(extra: Record<string, unknown> = {}) {
  return {
    ok: true,
    result: {
      url: "https://old.example/api/telegram",
      pending_update_count: 3,
      ...extra,
    },
  };
}

describe("setupKeyMatches", () => {
  it("accepts the same key and rejects a different one", () => {
    expect(setupKeyMatches(SETUP_KEY, SETUP_KEY)).toBe(true);
    expect(setupKeyMatches("short", SETUP_KEY)).toBe(false);
    expect(setupKeyMatches(null, SETUP_KEY)).toBe(false);
    expect(setupKeyMatches(SETUP_KEY, "")).toBe(false);
  });
});

describe("POST /api/telegram-setup", () => {
  beforeEach(() => {
    vi.stubEnv("TELEGRAM_SETUP_KEY", SETUP_KEY);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("answers 405 to a non-POST method", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ method: "GET", key: SETUP_KEY }), response);

    expect(response.statusCode).toBe(405);
    expect(response.headers.allow).toBe("POST");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 401 when the setup key header is missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({}), response);

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 401 when the setup key header is wrong", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ key: "nope" }), response);

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 401 when TELEGRAM_SETUP_KEY is missing", async () => {
    vi.stubEnv("TELEGRAM_SETUP_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ key: SETUP_KEY }), response);

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 500 when the bot env is missing", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ key: SETUP_KEY }), response);

    expect(response.statusCode).toBe(500);
    expect(JSON.parse(response.body)).toEqual({
      ok: false,
      error: "not configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 500 when the webhook secret env is missing", async () => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ key: SETUP_KEY }), response);

    expect(response.statusCode).toBe(500);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("calls getWebhookInfo then setWebhook with the right settings", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => webhookInfo(),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: true }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ key: SETUP_KEY }), response);

    expect(response.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [infoUrl, infoInit] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(infoUrl).toBe(
      `https://api.telegram.org/bot${TOKEN}/getWebhookInfo`,
    );
    expect(infoInit.method).toBe("GET");
    expect(infoInit.signal).toBeInstanceOf(AbortSignal);

    const [setUrl, setInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(setUrl).toBe(`https://api.telegram.org/bot${TOKEN}/setWebhook`);
    expect(setInit.method).toBe("POST");
    expect(setInit.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(setInit.body))).toEqual({
      url: WEBHOOK_URL,
      secret_token: SECRET,
      allowed_updates: ["message"],
      drop_pending_updates: true,
    });

    expect(JSON.parse(response.body)).toEqual({
      ok: true,
      webhook: { url: WEBHOOK_URL, pending_update_count: 0 },
    });
  });

  it("returns ok false when Telegram fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        ok: false,
        description: `bad bot${TOKEN} secret ${SECRET}`,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ key: SETUP_KEY }), response);

    expect(JSON.parse(response.body).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns ok false when setWebhook is rejected", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => webhookInfo(),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: false, description: "nope" }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ key: SETUP_KEY }), response);

    expect(JSON.parse(response.body).ok).toBe(false);
  });

  it("never writes the token, secret or key to a log or response", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue(
        new Error(
          `bad url bot${TOKEN} secret ${SECRET} key ${SETUP_KEY}`,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = makeResponse();

    await handler(makeRequest({ key: SETUP_KEY }), response);

    expect(JSON.parse(response.body).ok).toBe(false);
    const written = [...log.mock.calls, ...error.mock.calls]
      .flat()
      .map((part) => String(part))
      .join(" ");
    expect(written).not.toContain(TOKEN);
    expect(written).not.toContain(SECRET);
    expect(written).not.toContain(SETUP_KEY);
    expect(response.body).not.toContain(TOKEN);
    expect(response.body).not.toContain(SECRET);
    expect(response.body).not.toContain(SETUP_KEY);
  });
});
