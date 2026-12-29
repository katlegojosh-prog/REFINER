import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import handler, {
  GOT_IT_TEXT,
  HELLO_TEXT,
  LINK_ERROR_TEXT,
  WRONG_CODE_TEXT,
  parseLinkCode,
  replyFor,
  secretMatches,
} from "./telegram";

const SUPABASE_URL = "https://example-project.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_test_key_value";

const SECRET = "test-secret";
const TOKEN = "123456:test-token-value";

type FakeResponse = ServerResponse & {
  statusCode: number;
  body: string;
  headers: Record<string, string>;
};

function makeRequest(options: {
  method?: string;
  secret?: string | null;
  body?: string;
}): IncomingMessage {
  const stream = Readable.from([
    Buffer.from(options.body ?? ""),
  ]) as unknown as IncomingMessage;
  (stream as unknown as { method: string }).method = options.method ?? "POST";
  const headers: Record<string, string> = {};
  if (options.secret !== null && options.secret !== undefined) {
    headers["x-telegram-bot-api-secret-token"] = options.secret;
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

function update(body: unknown): string {
  return JSON.stringify(body);
}

describe("secretMatches", () => {
  it("accepts the same secret and rejects a different one", () => {
    expect(secretMatches(SECRET, SECRET)).toBe(true);
    expect(secretMatches("short", SECRET)).toBe(false);
    expect(secretMatches(null, SECRET)).toBe(false);
    expect(secretMatches(SECRET, "")).toBe(false);
  });
});

describe("replyFor", () => {
  it("greets on /start and /help, answers anything else", () => {
    expect(replyFor("/start")).toBe(HELLO_TEXT);
    expect(replyFor("/help")).toBe(HELLO_TEXT);
    expect(replyFor("/start@MERCHANT26BOT")).toBe(HELLO_TEXT);
    expect(replyFor("hello there")).toBe(GOT_IT_TEXT);
  });
});

describe("POST /api/telegram", () => {
  beforeEach(() => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("answers 401 when the secret header is missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ body: update({}) }), response);

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 401 when the secret header is wrong", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ secret: "nope", body: update({}) }), response);

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the hello text to the right chat on /start", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({
          update_id: 1,
          message: { chat: { id: 555 }, text: "/start" },
        }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      chat_id: 555,
      text: HELLO_TEXT,
    });
  });

  it("sends the got-it text for other words", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({
          update_id: 2,
          message: { chat: { id: 777 }, text: "any news" },
        }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      chat_id: 777,
      text: GOT_IT_TEXT,
    });
  });

  it("ignores an update with no message text", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({ update_id: 3, edited_message: { text: "hi" } }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 200 on bad JSON", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ secret: SECRET, body: "{not json" }), response);

    expect(response.statusCode).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still answers 200 when Telegram fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 502 });
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({
          update_id: 9,
          message: { chat: { id: 42 }, text: "/start" },
        }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]?.[0])).toContain("9");
  });

  it("answers 405 to a non-POST method", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ method: "GET", secret: SECRET, body: "" }),
      response,
    );

    expect(response.statusCode).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never writes the bot token to a log", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error(`bad url bot${TOKEN}`));
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({
          update_id: 5,
          message: { chat: { id: 1 }, text: "/start" },
        }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    const written = [...log.mock.calls, ...error.mock.calls]
      .flat()
      .map((part) => String(part))
      .join(" ");
    expect(written).not.toContain(TOKEN);
    expect(response.body).not.toContain(TOKEN);
  });
});

describe("parseLinkCode", () => {
  it("takes the code after /link and after /link@MERCHANT26BOT", () => {
    expect(parseLinkCode("/link ABCD2345")).toBe("ABCD2345");
    expect(parseLinkCode("  /link@MERCHANT26BOT ABCD2345  ")).toBe("ABCD2345");
    expect(parseLinkCode("/link abcd2345")).toBe("ABCD2345");
  });

  it("accepts a bare 8-character code, lowercase too", () => {
    expect(parseLinkCode("ABCD2345")).toBe("ABCD2345");
    expect(parseLinkCode("abcd2345")).toBe("ABCD2345");
  });

  it("rejects wrong length, 0 and 1, and garbage", () => {
    expect(parseLinkCode("ABC2345")).toBeNull();
    expect(parseLinkCode("ABCD23456")).toBeNull();
    expect(parseLinkCode("ABCD0123")).toBeNull();
    expect(parseLinkCode("hello there")).toBeNull();
    expect(parseLinkCode("/start")).toBeNull();
    expect(parseLinkCode("/link")).toBeNull();
    expect(parseLinkCode("")).toBeNull();
  });
});

describe("link code path", () => {
  beforeEach(() => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
    vi.stubEnv("VITE_SUPABASE_URL", SUPABASE_URL);
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE_KEY);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function rpcFetch(status: number, payload: unknown) {
    return vi.fn(async (url: string) => {
      if (String(url).endsWith("/rest/v1/rpc/redeem_telegram_code")) {
        return {
          ok: status >= 200 && status < 300,
          status,
          json: async () => payload,
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    });
  }

  function linkUpdate(text: string, chatId: unknown = 555): string {
    return update({
      update_id: 11,
      message: { chat: { id: chatId }, text },
    });
  }

  it("redeems the code and replies with the linked wording", async () => {
    const fetchMock = rpcFetch(200, [
      {
        user_id: "u1",
        store_id: "s1",
        full_name: "Katlego Josh",
        store_name: "SEDIBA SPAR EXPRESS",
      },
    ]);
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ secret: SECRET, body: linkUpdate("/link ABCD2345") }), response);

    expect(response.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [rpcUrl, rpcInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(rpcUrl).toBe(`${SUPABASE_URL}/rest/v1/rpc/redeem_telegram_code`);
    expect(rpcInit.method).toBe("POST");
    const headers = rpcInit.headers as Record<string, string>;
    expect(headers.apikey).toBe(PUBLISHABLE_KEY);
    expect(headers.Authorization).toBe(`Bearer ${PUBLISHABLE_KEY}`);
    expect(JSON.parse(String(rpcInit.body))).toEqual({
      p_code: "ABCD2345",
      p_chat_id: 555,
    });
    const [sendUrl, sendInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(sendUrl).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(JSON.parse(String(sendInit.body))).toEqual({
      chat_id: 555,
      text: "Linked to Katlego Josh at SEDIBA SPAR EXPRESS. This chat now belongs to that account.",
    });
  });

  it("accepts a bare lowercase code with the bot suffix form", async () => {
    const fetchMock = rpcFetch(200, [
      { user_id: "u1", store_id: "s1", full_name: "Katlego", store_name: "Shop" },
    ]);
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ secret: SECRET, body: linkUpdate("abcd2345", 900) }),
      response,
    );

    const [, rpcInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(rpcInit.body))).toEqual({
      p_code: "ABCD2345",
      p_chat_id: 900,
    });
  });

  it("answers the wrong-or-expired text for an empty result", async () => {
    vi.stubGlobal("fetch", rpcFetch(200, []));
    const response = makeResponse();

    await handler(
      makeRequest({ secret: SECRET, body: linkUpdate("/link@MERCHANT26BOT WRONG234") }),
      response,
    );

    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    const [, sendInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(JSON.parse(String(sendInit.body)).text).toBe(WRONG_CODE_TEXT);
    expect(response.statusCode).toBe(200);
  });

  it("answers the friendly error text when the RPC fails, and logs no secret", async () => {
    const fetchMock = rpcFetch(500, { message: `boom ${PUBLISHABLE_KEY}` });
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = makeResponse();

    await handler(makeRequest({ secret: SECRET, body: linkUpdate("/link ABCD2345") }), response);

    const [, sendInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(JSON.parse(String(sendInit.body)).text).toBe(LINK_ERROR_TEXT);
    expect(response.statusCode).toBe(200);
    const written = log.mock.calls.flat().map((part) => String(part)).join(" ");
    expect(written).toContain("11");
    expect(written).not.toContain(PUBLISHABLE_KEY);
    expect(written).not.toContain(TOKEN);
    expect(response.body).not.toContain(PUBLISHABLE_KEY);
  });

  it("ignores a chat id that is not a safe integer", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ secret: SECRET, body: linkUpdate("/link ABCD2345", "not-a-number") }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the old /start and plain text replies unchanged", async () => {
    expect(replyFor("/start")).toBe(HELLO_TEXT);
    expect(replyFor("hello there")).toBe(GOT_IT_TEXT);
  });

  it("answers the error text when Supabase env is missing, with no RPC call", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "");
    const fetchMock = rpcFetch(200, []);
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = makeResponse();

    await handler(makeRequest({ secret: SECRET, body: linkUpdate("/link ABCD2345") }), response);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [sendUrl, sendInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(sendUrl).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(JSON.parse(String(sendInit.body)).text).toBe(LINK_ERROR_TEXT);
    const written = log.mock.calls.flat().map((part) => String(part)).join(" ");
    expect(written).toContain("ConfigMissing");
    expect(written).not.toContain(PUBLISHABLE_KEY);
  });
});
