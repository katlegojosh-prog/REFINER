import type { IncomingMessage, ServerResponse } from "node:http";

import type { ProductLookupHit } from "../src/lib/productLookup";

export type CatalogueLookup = ProductLookupHit;

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 60 * 60 * 1000;
const FIRECRAWL_BASE = "https://api.firecrawl.dev/v2";
const FIRECRAWL_TIMEOUT_MS = 6_000;
const FIRECRAWL_RESULT_LIMIT = 3;

const cache = new Map<string, { expires: number; value: CatalogueLookup }>();

const OFF_TIMEOUT_MS = 5_000;
const UPCDEV_BASE = "https://upc.dev/v1";
const UPCDEV_TIMEOUT_MS = 5_000;

export function resetCache(): void {
  cache.clear();
}

export const resetLookupCache = resetCache;
export const clearLookupCache = resetCache;

export function cleanBarcode(value: unknown): string | null {
  const text =
    typeof value === "string"
      ? value.trim()
      : typeof value === "number" && Number.isSafeInteger(value)
        ? String(value)
        : "";
  if (!/^\d{8,14}$/.test(text)) return null;
  return text;
}

function emptyLookup(
  barcode: string | null,
  source: CatalogueLookup["source"] = null,
  sourceUrl: string | null = null,
): CatalogueLookup {
  return {
    found: false,
    barcode,
    name: null,
    brand: null,
    size: null,
    imageUrl: null,
    source,
    sourceUrl,
  };
}

function sendJson(response: ServerResponse, status: number, payload: unknown): void {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(payload));
}

function sendLookup(response: ServerResponse, status: number, value: CatalogueLookup): void {
  sendJson(response, status, value);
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

function envValue(name: string): string {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : "";
}

function supabaseUrl(): string {
  return envValue("SUPABASE_URL") || envValue("VITE_SUPABASE_URL");
}

function serviceKey(): string {
  return (
    envValue("SUPABASE_SERVICE_ROLE_KEY") || envValue("SUPABASE_SERVICE_KEY")
  );
}

/** Firecrawl's key is server-only. Never read a VITE_ variable for it. */
function firecrawlKey(): string {
  return envValue("FIRECRAWL_API_KEY");
}

type SupabaseRow = {
  barcode?: string;
  name?: string | null;
  brand?: string | null;
  size?: string | null;
  image_url?: string | null;
};

async function lookupCatalogue(
  url: string,
  key: string,
  barcode: string,
): Promise<{ hit: CatalogueLookup | null; status: number }> {
  try {
    const endpoint = `${url.replace(/\/+$/, "")}/rest/v1/catalogue_products?barcode=eq.${barcode}&select=barcode,name,brand,size,image_url&limit=1`;
    const res = await fetch(endpoint, {
      method: "GET",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    });

    if (!res.ok) return { hit: null, status: res.status };

    const rows = (await res.json().catch(() => [])) as SupabaseRow[];
    const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    if (!row) return { hit: null, status: res.status };

    return {
      hit: {
        found: true,
        barcode,
        name: typeof row.name === "string" ? row.name : null,
        brand: typeof row.brand === "string" ? row.brand : null,
        size: typeof row.size === "string" ? row.size : null,
        imageUrl: typeof row.image_url === "string" ? row.image_url : null,
        source: "catalogue",
        sourceUrl: null,
      },
      status: res.status,
    };
  } catch (caught) {
    return { hit: null, status: 0 };
  }
}

type FirecrawlSearchItem = {
  title: string;
  description: string;
  url: string;
  markdown: string;
};

type FirecrawlScrape = {
  title: string;
  description: string;
  markdown: string;
};

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isWebUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function parseSearchItems(payload: unknown): FirecrawlSearchItem[] {
  const data =
    payload && typeof payload === "object"
      ? (payload as { data?: unknown }).data
      : null;
  const lists: unknown[] = [];
  if (Array.isArray(data)) {
    lists.push(data);
  } else if (data && typeof data === "object") {
    for (const key of ["web", "results", "news"]) {
      const value = (data as Record<string, unknown>)[key];
      if (Array.isArray(value)) lists.push(value);
    }
  }

  const items: FirecrawlSearchItem[] = [];
  for (const entry of lists.flat()) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const metadata =
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {};
    const url = asText(row.url) || asText(metadata.sourceURL) || asText(metadata.url);
    if (!isWebUrl(url)) continue;
    const title = asText(row.title) || asText(metadata.title);
    const description =
      asText(row.description) ||
      asText(row.snippet) ||
      asText(metadata.description);
    items.push({
      title,
      description,
      url,
      markdown: asText(row.markdown),
    });
  }
  return items;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function firecrawlSearch(
  key: string,
  barcode: string,
): Promise<FirecrawlSearchItem[]> {
  try {
    const res = await fetchWithTimeout(
      `${FIRECRAWL_BASE}/search`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          query: `${barcode} product`,
          limit: FIRECRAWL_RESULT_LIMIT,
        }),
      },
      FIRECRAWL_TIMEOUT_MS,
    );
    if (!res.ok) return [];
    const payload: unknown = await res.json().catch(() => null);
    return parseSearchItems(payload);
  } catch {
    return [];
  }
}

async function firecrawlScrape(
  key: string,
  url: string,
): Promise<FirecrawlScrape | null> {
  try {
    const res = await fetchWithTimeout(
      `${FIRECRAWL_BASE}/scrape`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          url,
          formats: ["markdown"],
          onlyMainContent: true,
        }),
      },
      FIRECRAWL_TIMEOUT_MS,
    );
    if (!res.ok) return null;
    const payload: unknown = await res.json().catch(() => null);
    const data =
      payload && typeof payload === "object"
        ? (payload as { data?: unknown }).data
        : null;
    if (!data || typeof data !== "object") return null;
    const row = data as Record<string, unknown>;
    const metadata =
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {};
    return {
      title: asText(metadata.title),
      description: asText(metadata.description),
      markdown: asText(row.markdown) || asText(row.content),
    };
  } catch {
    return null;
  }
}

function containsBarcode(text: string, barcode: string): boolean {
  return text.includes(barcode);
}

function cleanProductTitle(raw: string, barcode: string): string {
  let title = raw.replace(/\s+/g, " ").trim();
  if (!title) return "";
  title = title.replace(new RegExp(barcode, "g"), " ");
  const parts = title
    .split(/\s+[|–—]\s+|\s+-\s+|::/)
    .map((part) => part.trim())
    .filter((part) => /[A-Za-z]/.test(part));
  const longest = parts.sort((a, b) => b.length - a.length)[0] ?? title;
  return longest
    .replace(/\s+/g, " ")
    .replace(/^[\s:,-]+|[\s:,-]+$/g, "")
    .slice(0, 120)
    .trim();
}

const SIZE_PATTERN =
  /\b(?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s?(?:kg|g|mg|ml|cl|l)\b/i;

function extractSize(...parts: string[]): string | null {
  const text = parts.filter(Boolean).join(" ");
  const match = text.match(SIZE_PATTERN);
  if (!match) return null;
  const size = match[0].replace(/\s+/g, " ").trim().slice(0, 40);
  return size || null;
}

async function lookupFirecrawl(
  key: string,
  barcode: string,
): Promise<CatalogueLookup | null> {
  const items = await firecrawlSearch(key, barcode);
  if (items.length === 0) return null;

  const snippetHasBarcode = (item: FirecrawlSearchItem): boolean =>
    containsBarcode(
      `${item.title}\n${item.description}\n${item.url}\n${item.markdown}`,
      barcode,
    );

  // Prefer a result whose own snippet shows the barcode. If none do, scrape the
  // first result and check the page itself before trusting it.
  const best = items.find(snippetHasBarcode) ?? items[0];
  if (!best) return null;

  const scraped = await firecrawlScrape(key, best.url);
  const pageText = [
    best.title,
    best.description,
    best.url,
    best.markdown,
    scraped?.title ?? "",
    scraped?.description ?? "",
    scraped?.markdown ?? "",
  ].join("\n");

  // The barcode is the identity check. A page that never shows it is not a hit.
  if (!containsBarcode(pageText, barcode)) return null;

  const rawTitle = best.title || scraped?.title || scraped?.description || "";
  const name = cleanProductTitle(rawTitle, barcode);
  if (!name) return null;

  const size = extractSize(
    best.title,
    scraped?.title ?? "",
    best.description,
    scraped?.description ?? "",
    (scraped?.markdown ?? "").slice(0, 5_000),
  );

  return {
    found: true,
    barcode,
    name,
    brand: null,
    size,
    imageUrl: null,
    source: "firecrawl",
    sourceUrl: best.url,
  };
}

async function lookupOpenFoodFacts(
  barcode: string,
): Promise<CatalogueLookup | null> {
  try {
    const res = await fetchWithTimeout(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,brands,quantity,image_url`,
      {
        method: "GET",
        headers: { "User-Agent": "Refiner/1.0 (product lookup)" },
      },
      OFF_TIMEOUT_MS,
    );
    if (!res.ok) return null;
    const payload = (await res.json().catch(() => null)) as {
      status?: number;
      product?: Record<string, unknown>;
    } | null;
    if (!payload || payload.status !== 1) return null;
    const product =
      payload.product && typeof payload.product === "object"
        ? payload.product
        : null;
    if (!product) return null;
    const name = asText(product.product_name);
    if (!name) return null;
    const brand = asText(product.brands) || null;
    const size = asText(product.quantity) || null;
    const image = asText(product.image_url) || null;
    return {
      found: true,
      barcode,
      name,
      brand,
      size,
      imageUrl: image,
      source: "openfoodfacts",
      sourceUrl: `https://world.openfoodfacts.org/product/${barcode}`,
    };
  } catch {
    return null;
  }
}

async function lookupUpcDev(barcode: string): Promise<CatalogueLookup | null> {
  // upc.dev is only used for South African GS1 prefixes (600-601).
  if (!/^60[01]/.test(barcode)) return null;
  try {
    const res = await fetchWithTimeout(
      `${UPCDEV_BASE}/product/${barcode}`,
      {
        method: "GET",
        headers: { "User-Agent": "Refiner/1.0 (product lookup)" },
      },
      UPCDEV_TIMEOUT_MS,
    );
    if (!res.ok) return null;
    const payload = (await res.json().catch(() => null)) as {
      ok?: boolean;
      data?: Record<string, unknown>;
    } | null;
    const data =
      payload && payload.ok && payload.data && typeof payload.data === "object"
        ? payload.data
        : null;
    if (!data) return null;
    const name = asText(data.name);
    if (!name) return null;
    const brand = asText(data.brand) || null;
    const image = asText(data.image_url) || null;
    return {
      found: true,
      barcode,
      name,
      brand,
      size: null,
      imageUrl: image,
      source: "upcdev",
      sourceUrl: `https://upc.dev/product/${barcode}`,
    };
  } catch {
    return null;
  }
}

async function saveCatalogueHit(
  url: string,
  key: string,
  hit: CatalogueLookup,
): Promise<void> {
  if (!hit.barcode || !hit.name) return;
  try {
    await fetchWithTimeout(
      `${url.replace(/\/+$/, "")}/rest/v1/catalogue_products`,
      {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "content-type": "application/json",
          Prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify({
          barcode: hit.barcode,
          name: hit.name,
          brand: hit.brand,
          size: hit.size,
          image_url: hit.imageUrl,
          sources: hit.source ?? "",
          updated_at: new Date().toISOString(),
        }),
      },
      5_000,
    );
  } catch {
    // A failed catalogue save must not break the lookup reply.
  }
}

function cacheValue(barcode: string, value: CatalogueLookup, miss: boolean): void {
  cache.set(barcode, {
    expires: Date.now() + (miss ? MISS_TTL_MS : CACHE_TTL_MS),
    value,
  });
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

  let barcode: unknown = null;
  try {
    const raw = await readBody(request as RequestWithBody);
    if (raw) {
      const parsed = JSON.parse(raw) as { barcode?: unknown };
      barcode = parsed?.barcode ?? null;
    }
  } catch {
    sendLookup(response, 400, emptyLookup(null));
    return;
  }

  const cleaned = cleanBarcode(barcode);
  if (!cleaned) {
    sendLookup(response, 400, emptyLookup(null));
    return;
  }

  const cached = cache.get(cleaned);
  if (cached && cached.expires > Date.now()) {
    sendLookup(response, 200, cached.value);
    return;
  }

  const url = supabaseUrl();
  const key = serviceKey();
  const webKey = firecrawlKey();
  const catalogueReady = Boolean(url && key);
  const webReady = Boolean(webKey);

  // Open Food Facts needs no key, so the chain always has at least one source.
  // There is no "no service configured" 500 path any more.

  if (catalogueReady) {
    const { hit, status } = await lookupCatalogue(url, key, cleaned);
    response.setHeader("x-catalogue-status", String(status));
    response.setHeader("x-catalogue-ready", "true");
    if (hit) {
      cacheValue(cleaned, hit, false);
      sendLookup(response, 200, hit);
      return;
    }
  } else {
    response.setHeader("x-catalogue-ready", "false");
  }

  const offHit = await lookupOpenFoodFacts(cleaned);
  if (offHit) {
    if (catalogueReady) {
      await saveCatalogueHit(url, key, offHit);
      // Do not cache the web hit: the catalogue now owns it, so the next
      // lookup falls through to the shop catalogue as source 1.
    } else {
      cacheValue(cleaned, offHit, false);
    }
    sendLookup(response, 200, offHit);
    return;
  }

  const upcHit = await lookupUpcDev(cleaned);
  if (upcHit) {
    if (catalogueReady) {
      await saveCatalogueHit(url, key, upcHit);
    } else {
      cacheValue(cleaned, upcHit, false);
    }
    sendLookup(response, 200, upcHit);
    return;
  }

  if (webReady) {
    const hit = await lookupFirecrawl(webKey, cleaned);
    if (hit) {
      cacheValue(cleaned, hit, false);
      sendLookup(response, 200, hit);
      return;
    }
  }

  const miss = emptyLookup(cleaned);
  cacheValue(cleaned, miss, true);
  sendLookup(response, 200, miss);
}
