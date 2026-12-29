import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { Product, ProductInput } from "../data/types";
import { formatMoney } from "../lib/format";
import type { PackPhotoDetails } from "../lib/packPhotoRead";
import type { ProductLookupHit } from "../lib/productLookup";
import {
  ExistingProductSheet,
  LookupConfirmSheet,
  PackPhotoConfirmSheet,
  ScanSheet,
} from "./ProductPopups";

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    schemaVersion: 4,
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    category: "Dairy",
    qty: 6,
    buy: 15.99,
    sell: 21.99,
    expiry: "2026-12-10",
    note: "Chilled aisle",
    createdBy: "uid_owner",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  } as Product;
}

function input(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    category: "Dairy",
    qty: 3,
    buy: 16.5,
    sell: 22.5,
    expiry: "2026-12-18",
    note: "New delivery",
    ...overrides,
  };
}

function lookupHit(overrides: Partial<ProductLookupHit> = {}): ProductLookupHit {
  return {
    found: true,
    barcode: "6001234567890",
    name: "Bakers Salticrax 200g",
    brand: null,
    size: "200g",
    imageUrl: null,
    source: "firecrawl",
    sourceUrl: "https://www.spar.co.za/p/123",
    ...overrides,
  };
}

function renderLookup(
  overrides: Partial<Parameters<typeof LookupConfirmSheet>[0]> = {},
) {
  return renderToStaticMarkup(
    createElement(LookupConfirmSheet, {
      hit: lookupHit(),
      onConfirm: () => {},
      onClose: () => {},
      ...overrides,
    }),
  );
}

function renderExisting(
  overrides: Partial<Parameters<typeof ExistingProductSheet>[0]> = {},
) {
  return renderToStaticMarkup(
    createElement(ExistingProductSheet, {
      product: product(),
      input: input(),
      currency: "ZAR",
      busy: false,
      error: null,
      onMerge: () => {},
      onClose: () => {},
      ...overrides,
    }),
  );
}

describe("ScanSheet", () => {
  it("renders the scan pop-up with the camera scanner and Close button", () => {
    const html = renderToStaticMarkup(
      createElement(ScanSheet, {
        onDetected: () => {},
        onClose: () => {},
        error: null,
      }),
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="scan-title"');
    expect(html).toContain('<h2 id="scan-title">Scan barcode</h2>');
    expect(html).toContain('aria-label="Close scanner"');
    expect(html).toContain('class="scanner"');
    expect(html).not.toContain('role="alert"');
  });

  it("shows an invalid-code error inside the pop-up", () => {
    const html = renderToStaticMarkup(
      createElement(ScanSheet, {
        onDetected: () => {},
        onClose: () => {},
        error: '"12" does not look like a barcode. Type it instead.',
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("does not look like a barcode");
  });
});

describe("ExistingProductSheet", () => {
  it("shows the existing product details and the merge preview", () => {
    const html = renderExisting();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="existing-title"');
    expect(html).toContain('<h2 id="existing-title">Already in stock</h2>');
    expect(html).toContain("Clover Full Cream Milk");
    expect(html).toContain("1L");
    expect(html).toContain("Dairy");
    expect(html).toContain("6001240100011");
    expect(html).toContain("Qty in stock");
    expect(html).toContain("10 Dec");
    expect(html).toContain(formatMoney(15.99, "ZAR"));
    expect(html).toContain(formatMoney(21.99, "ZAR"));
    expect(html).toContain("becomes 9 in stock, use by 10 Dec");
    expect(html).toContain("Merge 3 into that line");
    expect(html).toContain("Add as a second line");
    expect(html).toContain('aria-label="Close stock details"');
    expect(html).not.toContain("row-photo");
  });

  it("shows the product photo when the product has one", () => {
    const html = renderExisting({
      product: product({ photo: "data:image/jpeg;base64,abc" } as Partial<Product>),
    });
    expect(html).toContain('class="row-photo existing__photo"');
    expect(html).toContain('src="data:image/jpeg;base64,abc"');
  });

  it("says No date and hides empty size, category and price rows", () => {
    const html = renderExisting({
      product: product({
        size: "",
        category: "",
        expiry: "",
        buy: 0,
        sell: 0,
      } as Partial<Product>),
    });
    expect(html).toContain("No size");
    expect(html).toContain("No category");
    expect(html).toContain("No date");
    expect(html).not.toContain("Cost price");
    expect(html).not.toContain("Shelf price");
  });

  it("uses the earlier incoming date in the merge preview", () => {
    const html = renderExisting({
      product: product({ expiry: "2026-12-20" }),
      input: input({ expiry: "2026-12-04", qty: 2 }),
    });
    expect(html).toContain("becomes 8 in stock, use by 4 Dec");
    expect(html).toContain("Merge 2 into that line");
  });

  it("never saves or merges on render", () => {
    const onMerge = vi.fn();
    const onClose = vi.fn();
    const html = renderExisting({ onMerge, onClose });
    expect(onMerge).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(html).not.toContain('type="submit"');
  });

  it("disables the actions while busy", () => {
    const html = renderExisting({ busy: true });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Merge 3 into that line/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add as a second line/);
  });
});

describe("LookupConfirmSheet", () => {
  it("shows a web result and asks staff to confirm before using it", () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const html = renderToStaticMarkup(
      createElement(LookupConfirmSheet, {
        hit: lookupHit(),
        onConfirm,
        onClose,
      }),
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="lookup-title"');
    expect(html).toContain('<h2 id="lookup-title">Use this product?</h2>');
    expect(html).toContain("Bakers Salticrax 200g");
    expect(html).toContain("6001234567890");
    expect(html).toContain("200g");
    expect(html).toContain("Web search (spar.co.za)");
    expect(html).toContain("Check the pack before you use it.");
    expect(html).toContain("Use these details");
    expect(html).toContain("Ignore");
    expect(html).not.toContain('type="submit"');
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows a catalogue result with its brand and source", () => {
    const html = renderLookup({
      hit: lookupHit({
        brand: "Bakers",
        source: "catalogue",
        sourceUrl: null,
      }),
    });
    expect(html).toContain("Bakers");
    expect(html).toContain("Shop catalogue");
    expect(html).toContain("shop catalogue");
    expect(html).not.toContain("web search");
  });
});

describe("PackPhotoConfirmSheet", () => {
  function renderPhoto(
    details: PackPhotoDetails,
    overrides: Partial<Parameters<typeof PackPhotoConfirmSheet>[0]> = {},
  ) {
    return renderToStaticMarkup(
      createElement(PackPhotoConfirmSheet, {
        details,
        onConfirm: () => {},
        onClose: () => {},
        onEdit: () => {},
        ...overrides,
      }),
    );
  }

  it("shows all three fields with Use, Edit and Ignore", () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const onEdit = vi.fn();
    const html = renderPhoto(
      { name: "Bakers Salticrax", size: "200 g", expiry: "2027-06-30" },
      { onConfirm, onClose, onEdit },
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('<h2 id="pack-photo-title">Use these details?</h2>');
    expect(html).toContain("Bakers Salticrax");
    expect(html).toContain("200 g");
    expect(html).toContain("2027-06-30");
    expect(html).toContain("Use these details");
    expect(html).toMatch(/>Edit</);
    expect(html).toMatch(/>Ignore</);
    expect(html).not.toContain('type="submit"');
    expect(html).not.toContain("Not readable on this photo");
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("says which fields were not readable", () => {
    const html = renderPhoto({ name: "Clover Full Cream Milk", size: "", expiry: "" });
    expect(html).toContain("Clover Full Cream Milk");
    expect(html.match(/Not readable on this photo/g)).toHaveLength(2);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Use these details/);
  });

  it("disables Use when no field was readable", () => {
    const html = renderPhoto({ name: "", size: "", expiry: "" });
    expect(html.match(/Not readable on this photo/g)).toHaveLength(3);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Use these details/);
  });
});
