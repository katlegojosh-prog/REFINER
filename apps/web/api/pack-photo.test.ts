import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import handler, {
  NOT_CONFIGURED_MESSAGE,
  parsePackPhotoResponse,
} from "./pack-photo";

const GEMINI_KEY = "gm_test_key";
const IMAGE = "data:image/jpeg;base64,AAAA";

type FakeResponse = ServerResponse & {
  statusCode: number;
  body: string;
  headers: Record<string, string>;
};

function makeRequest(options: { method?: string; body?: string }): IncomingMessage {
  const stream = Readable.from([Buffer.from(options.body ?? "")]) as unknown as IncomingMessage;
  (stream as unknown as { method: string }).method = options.method ?? "POST";
  (stream as unknown as { headers: Record<string, string> }).headers = {
    "content-type": "application/json",
  };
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

function geminiResponse(text: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text }] } }],
    }),
  };
}

describe("parsePackPhotoResponse", () => {
  it("accepts JSON inside a markdown fence and forces bad dates empty", () => {
    const parsed = parsePackPhotoResponse({
      candidates: [
        {
          content: {
            parts: [
              {
                text: '```json\n{"name":"Bakers Salticrax","size":"200 g","expiry":"2027-02-30"}\n```',
              },
            ],
          },
        },
      ],
    });
    expect(parsed).toEqual({
      name: "Bakers Salticrax",
      size: "200 g",
      expiry: "",
    });
  });

  it("returns null when Gemini sends no JSON", () => {
    expect(parsePackPhotoResponse({ candidates: [{ content: { parts: [{ text: "not json" }] } }] })).toBeNull();
  });
});

describe("/api/pack-photo", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", GEMINI_KEY);
    vi.stubEnv("VITE_GEMINI_API_KEY", "vite_key_must_not_be_used");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns the three readable fields and does not cache the photo read", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      geminiResponse(
        JSON.stringify({
          name: "Bakers Salticrax",
          size: "200 g",
          expiry: "2027-06-30",
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const first = makeResponse();
    const second = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ image: IMAGE }) }),
      first,
    );
    await handler(
      makeRequest({ body: JSON.stringify({ image: IMAGE }) }),
      second,
    );

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(JSON.parse(first.body)).toEqual({
      name: "Bakers Salticrax",
      size: "200 g",
      expiry: "2027-06-30",
    });
    expect(JSON.parse(second.body)).toEqual(JSON.parse(first.body));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe(GEMINI_KEY);
    expect(url).not.toContain(GEMINI_KEY);
    const body = JSON.parse(String(init.body)) as {
      contents: Array<{
        parts: Array<{
          text?: string;
          inline_data?: { mime_type?: string; data?: string };
        }>;
      }>;
    };
    expect(body.contents[0]?.parts[1]?.inline_data).toEqual({
      mime_type: "image/jpeg",
      data: "AAAA",
    });
    expect(body.contents[0]?.parts[0]?.text).toContain("Do not guess");
    expect(first.body).not.toContain(GEMINI_KEY);
    expect(second.body).not.toContain(GEMINI_KEY);
  });

  it("returns empty strings for fields that are not readable, with no guessing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      geminiResponse(
        JSON.stringify({
          name: "Clover Full Cream Milk",
          size: "",
          expiry: "not clear",
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ image: IMAGE }) }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      name: "Clover Full Cream Milk",
      size: "",
      expiry: "",
    });
  });

  it("fails loudly when GEMINI_API_KEY is missing and never reads a VITE_ key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const status = makeResponse();
    const response = makeResponse();

    await handler(makeRequest({ method: "GET", body: "" }), status);
    await handler(
      makeRequest({ body: JSON.stringify({ image: IMAGE }) }),
      response,
    );

    expect(status.statusCode).toBe(200);
    expect(JSON.parse(status.body)).toEqual({ configured: false });
    expect(response.statusCode).toBe(503);
    expect(JSON.parse(response.body)).toEqual({
      error: "not_configured",
      message: NOT_CONFIGURED_MESSAGE,
    });
    expect(String(JSON.parse(response.body).message)).toContain("not set up");
    expect(response.body).not.toContain("vite_key_must_not_be_used");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports the endpoint as configured on GET when the key exists", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ method: "GET", body: "" }), response);

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ configured: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 400 for a missing or non-image photo", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ image: "not-a-data-url" }) }),
      response,
    );

    expect(response.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails clearly when Gemini itself fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ image: IMAGE }) }),
      response,
    );

    expect(response.statusCode).toBe(502);
    expect(JSON.parse(response.body).message).toContain("could not be read");
  });
});
