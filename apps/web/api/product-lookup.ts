import type { IncomingMessage, ServerResponse } from "node:http";

export type CatalogueLookup = {
  found: boolean;
  barcode: string | null;
  name: string | null;
  brand: string | null;
  size: string | null;
  imageUrl: string | null;
};

const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { expires: number; value: CatalogueLookup }>();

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

function sendJson(response: ServerResponse, status: number, payload: unknown): void {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(payload));
}

async function readBody(req: IncomingMessage): Promise<string> {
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
    const raw = await readBody(request);
    if (raw) {
      const parsed = JSON.parse(raw) as { barcode?: unknown };
      barcode = parsed?.barcode ?? null;
    }
  } catch {
    sendJson(response, 400, {
      found: false,
      barcode: null,
      name: null,
      brand: null,
      size: null,
      imageUrl: null,
    });
    return;
  }

  const cleaned = cleanBarcode(barcode);
  if (!cleaned) {
    sendJson(response, 400, {
      found: false,
      barcode: null,
      name: null,
      brand: null,
      size: null,
      imageUrl: null,
    });
    return;
  }

  const cached = cache.get(cleaned);
  if (cached && cached.expires > Date.now()) {
    sendJson(response, 200, cached.value);
    return;
  }

  const url = supabaseUrl();
  const key = serviceKey();
  if (!url || !key) {
    sendJson(response, 500, {
      found: false,
      barcode: cleaned,
      name: null,
      brand: null,
      size: null,
      imageUrl: null,
    });
    return;
  }

  try {
    const endpoint = `${url.replace(/\/+$/, "")}/rest/v1/catalogue_products?barcode=eq.${cleaned}&select=barcode,name,brand,size,image_url&limit=1`;
    const res = await fetch(endpoint, {
      method: "GET",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    });

    if (!res.ok) {
      sendJson(response, 502, {
        found: false,
        barcode: cleaned,
        name: null,
        brand: null,
        size: null,
        imageUrl: null,
      });
      return;
    }

    const rows = (await res.json().catch(() => [])) as Array<{
      barcode?: string;
      name?: string | null;
      brand?: string | null;
      size?: string | null;
      image_url?: string | null;
    }>;
    const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    const value: CatalogueLookup = row
      ? {
          found: true,
          barcode: cleaned,
          name: typeof row.name === "string" ? row.name : null,
          brand: typeof row.brand === "string" ? row.brand : null,
          size: typeof row.size === "string" ? row.size : null,
          imageUrl:
            typeof row.image_url === "string" ? row.image_url : null,
        }
      : {
          found: false,
          barcode: cleaned,
          name: null,
          brand: null,
          size: null,
          imageUrl: null,
        };

    cache.set(cleaned, { expires: Date.now() + CACHE_TTL_MS, value });
    sendJson(response, 200, value);
  } catch {
    sendJson(response, 502, {
      found: false,
      barcode: cleaned,
      name: null,
      brand: null,
      size: null,
      imageUrl: null,
    });
  }
}
