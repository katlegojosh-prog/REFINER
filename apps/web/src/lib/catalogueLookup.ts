export type CatalogueHit = {
  name: string | null;
  brand: string | null;
  size: string | null;
  imageUrl: string | null;
};

export type CatalogueFormFields = {
  name: string;
  size: string;
  brand: string;
};

export type CatalogueFillFlags = {
  name: boolean;
  size: boolean;
  brand: boolean;
};

export type CatalogueApplyResult = {
  fields: CatalogueFormFields;
  flags: CatalogueFillFlags;
  applied: boolean;
};

/**
 * Fill empty fields from a catalogue hit. A field that staff typed keeps its
 * value; a field that an earlier lookup filled may be refilled.
 */
export function applyCatalogueHit(
  current: CatalogueFormFields,
  flags: CatalogueFillFlags,
  hit: CatalogueHit | null,
): CatalogueApplyResult {
  const next: CatalogueFormFields = { ...current };
  const nextFlags: CatalogueFillFlags = { ...flags };
  let applied = false;

  if (hit) {
    if (hit.name && (current.name.trim() === "" || flags.name)) {
      next.name = hit.name;
      nextFlags.name = true;
      applied = true;
    } else if (current.name.trim() !== "") {
      nextFlags.name = false;
    }

    if (hit.size && (current.size.trim() === "" || flags.size)) {
      next.size = hit.size;
      nextFlags.size = true;
      applied = true;
    } else if (current.size.trim() !== "") {
      nextFlags.size = false;
    }

    if (hit.brand && (current.brand.trim() === "" || flags.brand)) {
      next.brand = hit.brand;
      nextFlags.brand = true;
      applied = true;
    } else if (current.brand.trim() !== "") {
      nextFlags.brand = false;
    }
  }

  return { fields: next, flags: nextFlags, applied };
}

// Aliases for callers and tests that use other names for the same rule.
export const applyCatalogueLookup = applyCatalogueHit;
export const fillFromCatalogue = applyCatalogueHit;
export const mergeCatalogueIntoForm = applyCatalogueHit;
