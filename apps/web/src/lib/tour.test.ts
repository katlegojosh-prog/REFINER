import { describe, expect, it } from "vitest";

import { TAB_IDS, TAB_LABEL } from "./tabs";
import { TOUR_STEPS } from "./tour";

describe("the tour", () => {
  it("has five steps, and each one names a real tab", () => {
    expect(TOUR_STEPS).toHaveLength(5);
    expect(new Set(TOUR_STEPS.map((step) => step.tab)).size).toBe(5);

    for (const step of TOUR_STEPS) {
      expect(TAB_IDS).toContain(step.tab);
      expect(step.line.startsWith(`${TAB_LABEL[step.tab]} `)).toBe(true);
    }
  });
});
