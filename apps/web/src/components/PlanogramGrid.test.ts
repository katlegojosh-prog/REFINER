import { describe, expect, it } from 'vitest';

type Placement = { shelf: string; position: number; sku: string };
type Fridge = { fridge_id: string; category: string; placements: Placement[] };
type Planogram = { fridges: Fridge[] };

/** Planogram with 8 fridges F1-F8, matching header colours from the shop owner's design */
const planogram: Planogram = {
  fridges: [
    { fridge_id: 'F1', category: 'Drinks', placements: [{ shelf: '300ml', position: 1, sku: 'Coke Original 300ml' }] },
    { fridge_id: 'F2', category: 'Drinks', placements: [] },
    { fridge_id: 'F3', category: 'Drinks', placements: [{ shelf: '1L', position: 2, sku: 'Fanta 1L' }] },
    { fridge_id: 'F4', category: 'Dairy', placements: [] },
    { fridge_id: 'F5', category: 'Dairy', placements: [] },
    { fridge_id: 'F6', category: 'Other', placements: [] },
    { fridge_id: 'F7', category: 'Drinks', placements: [] },
    { fridge_id: 'F8', category: 'Household', placements: [] },
  ],
};

describe('planogram JSON shape', () => {
  it('has correct fridge structure for F1', () => {
    const f1 = planogram.fridges[0];
    if (!f1) throw new Error('F1 is missing.');
    expect(f1.fridge_id).toBe('F1');
    expect(f1.category).toBe('Drinks');
    expect(Array.isArray(f1.placements)).toBe(true);
  });

  it('F2 has no placements', () => {
    const f2 = planogram.fridges[1];
    if (!f2) throw new Error('F2 is missing.');
    expect(f2.placements).toHaveLength(0);
  });

  it('F1 placement is preserved', () => {
    const f1 = planogram.fridges[0];
    if (!f1) throw new Error('F1 is missing.');
    const placement = f1.placements[0];
    if (!placement) throw new Error('The F1 placement is missing.');
    expect(placement.sku).toBe('Coke Original 300ml');
    expect(placement.shelf).toBe('300ml');
    expect(placement.position).toBe(1);
  });
});
