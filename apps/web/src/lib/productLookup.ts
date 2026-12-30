export type ProductLookupSource =
  | "catalogue"
  | "openfoodfacts"
  | "upcdev"
  | "firecrawl";

export type ProductLookupHit = {
  found: boolean;
  barcode: string | null;
  name: string | null;
  brand: string | null;
  size: string | null;
  imageUrl: string | null;
  source: ProductLookupSource | null;
  sourceUrl: string | null;
};

export function lookupSourceLabel(source: ProductLookupSource | null): string {
  if (source === "firecrawl") return "Web search";
  if (source === "openfoodfacts") return "Open Food Facts";
  if (source === "upcdev") return "upc.dev";
  if (source === "catalogue") return "Shop catalogue";
  return "Product lookup";
}

export function lookupSourceHost(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}
