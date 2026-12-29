import { describe, expect, it } from "vitest";

import {
  LESSONS,
  SLOTS_PER_DAY,
  lessonAt,
  lessonsForDay,
  type Lesson,
} from "./lessons";

const NOON = new Date("2026-12-09T12:00:00.000Z");

function lesson(id: string): Lesson {
  return {
    id,
    theme: "test",
    title: id,
    lesson: "one sentence",
    why: "one sentence",
    where: "today",
  };
}

describe("the lesson file", () => {
  it("holds at least thirty lessons, each with the whole shape", () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(30);
    for (const entry of LESSONS) {
      expect(entry.id.length).toBeGreaterThan(0);
      expect(entry.theme.length).toBeGreaterThan(0);
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.lesson.length).toBeGreaterThan(0);
      expect(entry.why.length).toBeGreaterThan(0);
      expect(["today", "stock", "add", "report", "team", "settings"]).toContain(
        entry.where,
      );
    }
    const ids = new Set(LESSONS.map((entry) => entry.id));
    expect(ids.size).toBe(LESSONS.length);
  });

  it("keeps the same lesson inside one three-hour slot", () => {
    const start = new Date("2026-12-09T09:00:00.000Z");
    const end = new Date("2026-12-09T11:59:59.000Z");
    expect(lessonAt(LESSONS, start).id).toBe(lessonAt(LESSONS, end).id);
  });

  it("gives a new lesson after three hours", () => {
    const first = lessonAt(LESSONS, NOON);
    const next = lessonAt(LESSONS, new Date("2026-12-09T15:00:00.000Z"));
    expect(next.id).not.toBe(first.id);
  });

  it("does not repeat a lesson in the same day", () => {
    const day = lessonsForDay(LESSONS, NOON);
    expect(day).toHaveLength(SLOTS_PER_DAY);
    expect(new Set(day.map((entry) => entry.id)).size).toBe(day.length);
  });

  it("still does not repeat with a file of 500 lessons", () => {
    const big: Lesson[] = Array.from({ length: 500 }, (_, index) =>
      lesson(`l-${String(index)}`),
    );
    const day = lessonsForDay(big, NOON);
    expect(new Set(day.map((entry) => entry.id)).size).toBe(day.length);
  });

  it("gives another lesson for the next arrow, without moving the slot", () => {
    const shown = lessonAt(LESSONS, NOON);
    const next = lessonAt(LESSONS, NOON, 1);
    expect(next.id).not.toBe(shown.id);
    // Asking twice in the same slot gives the same answer, so the arrow is stable.
    expect(lessonAt(LESSONS, NOON, 1).id).toBe(next.id);
  });

  it("survives an empty theme list by throwing a clear error", () => {
    expect(() => lessonAt([], NOON)).toThrow();
  });
});
