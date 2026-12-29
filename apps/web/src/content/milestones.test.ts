import { describe, expect, it } from "vitest";

import {
  MISSIONS,
  MARKS,
  MARK_META,
  NEEDS_YOU,
  MILESTONES,
  countMarks,
  headlineScore,
  TOTAL_MILESTONES,
  type Mark,
} from "./milestones";

const VALID_MARKS: readonly Mark[] = [
  "done",
  "part",
  "next",
  "hold",
  "not-started",
];

describe("the milestone file", () => {
  it("has six missions", () => {
    expect(MISSIONS.length).toBe(6);
  });

  it("has seventeen milestones in total", () => {
    expect(TOTAL_MILESTONES).toBe(17);
    expect(MILESTONES.length).toBe(17);
  });

  it("has unique mission ids", () => {
    const ids = MISSIONS.map((mission) => mission.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique milestone ids across missions", () => {
    const ids = MILESTONES.map((milestone) => milestone.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(17);
  });

  it("uses only the five marks", () => {
    for (const milestone of MILESTONES) {
      expect(VALID_MARKS).toContain(milestone.mark);
    }
  });

  it("gives every milestone a title and a short note", () => {
    for (const milestone of MILESTONES) {
      expect(milestone.title.length).toBeGreaterThan(0);
      expect(milestone.note.length).toBeGreaterThan(0);
    }
  });

  it("has marks for every milestone", () => {
    for (const milestone of MILESTONES) {
      expect(milestone.mark).toBeTruthy();
    }
  });

  it("counts 7 done, 4 part, 6 open", () => {
    const counts = countMarks();
    expect(counts.done).toBe(7);
    expect(counts.part).toBe(4);
    expect(counts.open).toBe(6);
  });

  it("computes the headline as 9 of 17", () => {
    expect(headlineScore()).toBe(9);
  });

  it("has a needs-you list", () => {
    expect(NEEDS_YOU.length).toBeGreaterThan(0);
  });

  it("has mark meta for all five marks", () => {
    for (const mark of MARKS) {
      expect(MARK_META[mark].word.length).toBeGreaterThan(0);
      expect(MARK_META[mark].symbol.length).toBeGreaterThan(0);
    }
  });
});
