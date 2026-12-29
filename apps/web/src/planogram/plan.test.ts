import { describe, expect, it } from "vitest";

import {
  clearSlot,
  emptyPlanogram,
  lineCount,
  normalisePlan,
  rowFacings,
  setSlot,
  slotAt,
} from "./plan";

const milk = {
  row: 2,
  position: 3,
  productId: "p1",
  name: "Clover Full Cream Milk",
  size: "1 L",
  facings: 2,
  unitsPerFacing: 6,
};

describe("planogram rules", () => {
  it("adds a cell and reads it back", () => {
    const plan = setSlot(emptyPlanogram(), 1, milk);
    const fridge = plan.fridges[0]!;

    expect(slotAt(fridge, 2, 3)).toMatchObject({
      name: "Clover Full Cream Milk",
      facings: 2,
    });
    // The other seven fridges stay empty.
    expect(plan.fridges[1]?.slots).toHaveLength(0);
  });

  it("clears one cell and leaves its neighbours alone", () => {
    const filled = setSlot(
      setSlot(emptyPlanogram(), 1, milk),
      1,
      { ...milk, position: 4, name: "Albany Bread" },
    );
    const cleared = clearSlot(filled, 1, 2, 3);

    expect(slotAt(cleared.fridges[0]!, 2, 3)).toBeUndefined();
    expect(slotAt(cleared.fridges[0]!, 2, 4)?.name).toBe("Albany Bread");
  });

  it("counts the facings in each size row", () => {
    let plan = setSlot(emptyPlanogram(), 1, milk);
    plan = setSlot(plan, 1, { ...milk, position: 5, facings: 3 });
    plan = setSlot(plan, 1, { ...milk, row: 3, position: 1, facings: 4 });

    const fridge = plan.fridges[0]!;
    expect(rowFacings(fridge, 2)).toBe(5);
    expect(rowFacings(fridge, 3)).toBe(4);
    expect(rowFacings(fridge, 1)).toBe(0);
  });

  it("counts the lines of each fridge and size for the overview", () => {
    let plan = setSlot(emptyPlanogram(), 1, milk);
    plan = setSlot(plan, 1, { ...milk, position: 5, name: "Yoghurt" });
    plan = setSlot(plan, 2, { ...milk, row: 1, position: 1, name: "Coke" });

    expect(lineCount(plan.fridges[0]!, 2)).toBe(2);
    expect(lineCount(plan.fridges[0]!, 1)).toBe(0);
    expect(lineCount(plan.fridges[1]!, 1)).toBe(1);
  });

  it("drops a stored cell outside the fridge", () => {
    const plan = normalisePlan({
      fridges: [{ id: 1, name: "DAIRY", slots: [{ ...milk, row: 9 }] }],
    });

    expect(plan.fridges[0]?.name).toBe("DAIRY");
    expect(plan.fridges[0]?.slots).toHaveLength(0);
    expect(plan.fridges).toHaveLength(8);
  });
});
