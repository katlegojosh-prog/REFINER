import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import handler, { cleanBarcode, resetCache } from "./product-lookup";

const SUPABASE_URL = "https://example.supabase.co";
const SERVICE_KEY = "sb_secret_test_key";
const FIRECRAWL_KEY = "fc_test_key";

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

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => payload,
  };
}

const EMPTY_LOOKUP = {
  found: false,
  barcode: "6001234567890",
  name: null,
  brand: null,
  size: null,
  imageUrl: null,
  source: null,
  sourceUrl: null,
};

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
    vi.stubEnv("FIRECRAWL_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns a catalogue hit and queries Supabase with the service key", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", FIRECRAWL_KEY);
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse([
        {
          barcode: "6001234567890",
          name: "Bakers Salticrax",
          brand: "Bakers",
          size: "200g",
          image_url: "https://example.com/img.jpg",
        },
      ]),
    );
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
      source: "catalogue",
      sourceUrl: null,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      `${SUPABASE_URL}/rest/v1/catalogue_products?barcode=eq.6001234567890&select=barcode,name,brand,size,image_url&limit=1`,
    );
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe(SERVICE_KEY);
    expect(headers.Authorization).toBe(`Bearer ${SERVICE_KEY}`);
  });

  it("returns found false for a miss", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual(EMPTY_LOOKUP);
    expect(fetchMock).toHaveBeenCalledTimes(3);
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

  it("still tries Open Food Facts when no keys are configured", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("VITE_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("SUPABASE_SERVICE_KEY", "");
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ status: 0 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual(EMPTY_LOOKUP);
    // Open Food Facts + upc.dev (600 prefix) are both tried without keys.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("caches a hit by barcode and leaves another barcode uncached", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const barcode = url.includes("6001234567890")
        ? "6001234567890"
        : "6009999999999";
      return jsonResponse([
        { barcode, name: `Product ${barcode}` },
      ]);
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = makeResponse();
    const second = makeResponse();
    const other = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      first,
    );
    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      second,
    );
    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6009999999999" }) }),
      other,
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(second.body).name).toBe("Product 6001234567890");
    expect(JSON.parse(other.body).name).toBe("Product 6009999999999");
  });

  it("caches a miss so another request does not call the services again", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", FIRECRAWL_KEY);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/rest/v1/catalogue_products")) return jsonResponse([]);
      if (url.includes("world.openfoodfacts.org")) return jsonResponse({ status: 0 });
      if (url.includes("upc.dev/v1/product")) return jsonResponse({ ok: false });
      if (url.endsWith("/v2/search")) {
        return jsonResponse({ success: true, data: { web: [] } });
      }
      throw new Error(`unexpected fetch: ${url}`);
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

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(JSON.parse(second.body)).toEqual(EMPTY_LOOKUP);
  });

  it("uses Firecrawl search and scrape on a catalogue miss, then caches by barcode", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", FIRECRAWL_KEY);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/rest/v1/catalogue_products")) return jsonResponse([]);
      if (url.includes("world.openfoodfacts.org")) return jsonResponse({ status: 0 });
      if (url.includes("upc.dev/v1/product")) return jsonResponse({ ok: false });
      if (url === "https://api.firecrawl.dev/v2/search") {
        return jsonResponse({
          success: true,
          data: {
            web: [
              {
                title: "Bakers Salticrax 200g | SPAR",
                description: "Product barcode 6001234567890",
                url: "https://spar.co.za/p/123",
              },
            ],
          },
        });
      }
      if (url === "https://api.firecrawl.dev/v2/scrape") {
        return jsonResponse({
          success: true,
          data: {
            markdown: "Barcode: 6001234567890\nBakers Salticrax 200g",
            metadata: { title: "Bakers Salticrax 200g | SPAR" },
          },
        });
      }
      throw new Error(`unexpected fetch: ${url}`);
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

    const expected = {
      found: true,
      barcode: "6001234567890",
      name: "Bakers Salticrax 200g",
      brand: null,
      size: "200g",
      imageUrl: null,
      source: "firecrawl",
      sourceUrl: "https://spar.co.za/p/123",
    };
    expect(first.statusCode).toBe(200);
    expect(JSON.parse(first.body)).toEqual(expected);
    expect(JSON.parse(second.body)).toEqual(expected);
    expect(fetchMock).toHaveBeenCalledTimes(5);

    const [searchUrl, searchInit] = fetchMock.mock.calls[3] as unknown as [
      string,
      RequestInit,
    ];
    expect(searchUrl).toBe("https://api.firecrawl.dev/v2/search");
    expect(searchInit.method).toBe("POST");
    const searchHeaders = searchInit.headers as Record<string, string>;
    expect(searchHeaders.Authorization).toBe(`Bearer ${FIRECRAWL_KEY}`);
    expect(JSON.parse(String(searchInit.body))).toMatchObject({
      query: "6001234567890 product",
      limit: 3,
    });

    const [scrapeUrl, scrapeInit] = fetchMock.mock.calls[4] as unknown as [
      string,
      RequestInit,
    ];
    expect(scrapeUrl).toBe("https://api.firecrawl.dev/v2/scrape");
    const scrapeHeaders = scrapeInit.headers as Record<string, string>;
    expect(scrapeHeaders.Authorization).toBe(`Bearer ${FIRECRAWL_KEY}`);
    expect(JSON.parse(String(scrapeInit.body))).toMatchObject({
      url: "https://spar.co.za/p/123",
      formats: ["markdown"],
    });

    expect(first.body).not.toContain(FIRECRAWL_KEY);
    expect(second.body).not.toContain(FIRECRAWL_KEY);
  });

  it("rejects a Firecrawl page that does not show the barcode", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", FIRECRAWL_KEY);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/rest/v1/catalogue_products")) return jsonResponse([]);
      if (url.endsWith("/v2/search")) {
        return jsonResponse({
          success: true,
          data: {
            web: [
              {
                title: "Bakers Salticrax 200g | SPAR",
                description: "Shop online",
                url: "https://spar.co.za/p/999",
              },
            ],
          },
        });
      }
      if (url.endsWith("/v2/scrape")) {
        return jsonResponse({
          success: true,
          data: {
            markdown: "Bakers Salticrax 200g",
            metadata: { title: "Bakers Salticrax 200g | SPAR" },
          },
        });
      }
      throw new Error(`unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual(EMPTY_LOOKUP);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("does not read a VITE_ key for Firecrawl", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    vi.stubEnv("VITE_FIRECRAWL_API_KEY", "vite_key_must_not_be_used");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ body: JSON.stringify({ barcode: "6001234567890" }) }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual(EMPTY_LOOKUP);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain("firecrawl");
  });
});
