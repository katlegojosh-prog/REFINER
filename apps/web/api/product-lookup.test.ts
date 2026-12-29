import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import handler, { cleanBarcode, resetCache } from "./product-lookup";

const SUPABASE_URL = "https://example.supabase.co";
const SERVICE_KEY = "sb_secret_test_key";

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

describe("cleanBarcode", () => {
  it("accepts 8 to 14 digits and rejects the rest", () => {
    expect(cleanBarcode("12345678")).toBe("12345678");
    expect(cleanBarcode(" 6001234567890 ")).toBe("6001234567890");
    expect(cleanBarcode(6001234567890)).toBe("6001234567890");
    expect(cleanBarcode("1234567")).toBeNull();
    expect(cleanBarcode("123456789012345")).toBeNull();
    expect(cleanBarcode("60012A4567890")).toBeNull();
  });
});

describe("POST /api/product-lookup", () => {
  beforeEach(() => {
    resetCache();
    vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", SERVICE_KEY);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns a hit and queries Supabase with the service key", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          barcode: "6001234567890",
          name: "Bakers Salticrax",
          brand: "Bakers",
          size: "200g",
          image_url: "https://example.com/img.jpg",
        },
      ],
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      found: true,
      barcode: "6001234567890",
      name: "Bakers Salticrax",
      brand: "Bakers",
      size: "200g",
      imageUrl: "https://example.com/img.jpg",
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      `${SUPABASE_URL}/rest/v1/catalogue_products?barcode=eq.6001234567890&select=barcode,name,brand,size,image_url&limit=1`,
    );
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe(SERVICE_KEY);
    expect(headers.Authorization).toBe(`Bearer ${SERVICE_KEY}`);
  });

  it("returns found false for a miss", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [],
    }));
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({
      found: false,
      barcode: "6001234567890",
    });
  });

  it("returns 400 for a bad barcode", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "abc" }) }),
      response,
    );

    expect(response.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 405 for other methods", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ method: "GET", body: "" }), response);

    expect(response.statusCode).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("caches a hit for a short time", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        { barcode: "6001234567890", name: "Bakers Salticrax" },
      ],
    });
    vi.stubGlobal("fetch", fetchMock);
    const first = makeResponse();
    const second = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      first,
    );
    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      second,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(second.body).found).toBe(true);
  });
});
