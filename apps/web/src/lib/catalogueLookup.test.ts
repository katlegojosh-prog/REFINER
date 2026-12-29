import { describe, expect, it } from "vitest";
import { applyCatalogueHit } from "./catalogueLookup";

describe("applyCatalogueHit", () => {
  it("fills empty fields", () => {
    const result = applyCatalogueHit(
      { name: "", size: "", brand: "" },
      { name: false, size: false, brand: false },
      { name: "Bakers Salticrax", brand: "Bakers", size: "200g", imageUrl: null },
    );
    expect(result.fields).toEqual({
      name: "Bakers Salticrax",
      size: "200g",
      brand: "Bakers",
    });
    expect(result.flags).toEqual({ name: true, size: true, brand: true });
    expect(result.applied).toBe(true);
  });

  it("keeps typed text", () => {
    const result = applyCatalogueHit(
      { name: "My name", size: "1 L", brand: "My brand" },
      { name: false, size: false, brand: false },
      { name: "Catalogue name", brand: "Catalogue brand", size: "200g", imageUrl: null },
    );
    expect(result.fields).toEqual({
      name: "My name",
      size: "1 L",
      brand: "My brand",
    });
    expect(result.flags).toEqual({ name: false, size: false, brand: false });
  });

  it("refills only lookup-filled fields on a second scan", () => {
    const first = applyCatalogueHit(
      { name: "", size: "", brand: "" },
      { name: false, size: false, brand: false },
      { name: "First name", brand: "First brand", size: "100g", imageUrl: null },
    );
    const second = applyCatalogueHit(
      first.fields,
      first.flags,
      { name: "Second name", brand: null, size: "200g", imageUrl: null },
    );
    expect(second.fields.name).toBe("Second name");
    expect(second.fields.size).toBe("200g");
    expect(second.fields.brand).toBe("First brand");
  });
});
