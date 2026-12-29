/**
 * The milestone plan for SEDIBA SPAR EXPRESS, frozen at 16 Dec 2026.
 *
 * Read only: the panel computes the headline from these marks. Updating a
 * mark is a one line edit here. done counts as 1, part counts as a half.
 */

export type Mark = "done" | "part" | "next" | "hold" | "not-started";

export type MarkMeta = {
  /** The plain word for the mark, so colour is never the only signal. */
  word: string;
  /** The symbol for the mark. */
  symbol: string;
};

export const MARK_META: Readonly<Record<Mark, MarkMeta>> = {
  done: { word: "Done", symbol: "✓" },
  part: { word: "Part", symbol: "◐" },
  next: { word: "Next", symbol: "→" },
  hold: { word: "Hold", symbol: "⏸" },
  "not-started": { word: "Not started", symbol: "○" },
};

export type Milestone = {
  id: string;
  title: string;
  mark: Mark;
  /** One short line. */
  note: string;
};

export type Mission = {
  id: string;
  title: string;
  milestones: readonly Milestone[];
};

export const MISSIONS: readonly Mission[] = [
  {
    id: "M0",
    title: "Mission 0 — Foundation",
    milestones: [
      { id: "0.1", title: "Shop created and named", mark: "done", note: "The shop exists with a name and money code." },
      { id: "0.2", title: "Sign-in and roles set up", mark: "hold", note: "Waiting on the owner's account and role check." },
    ],
  },
  {
    id: "M1",
    title: "Mission 1 — Stock and expiry",
    milestones: [
      { id: "1.1", title: "Add a stock line", mark: "done", note: "A line can be added with barcode, name and count." },
      { id: "1.2", title: "Expiry dates on every line", mark: "part", note: "Most lines carry a date; a few still need one." },
    ],
  },
  {
    id: "M2",
    title: "Mission 2 — Money and markdowns",
    milestones: [
      { id: "2.1", title: "Cost and sell price on a line", mark: "done", note: "Both prices are typed when a line is added." },
      { id: "2.2", title: "Negative margin warning", mark: "done", note: "The form warns when sell is below cost." },
      { id: "2.3", title: "Markdown a line", mark: "done", note: "A line can be marked down with a record." },
      { id: "2.4", title: "Money at risk report", mark: "next", note: "Next to land: the value at cost on the shelf." },
    ],
  },
  {
    id: "M3",
    title: "Mission 3 — Team and access",
    milestones: [
      { id: "3.1", title: "Invite a team member", mark: "not-started", note: "Email invites are not wired yet." },
      { id: "3.2", title: "Staff read-only role", mark: "hold", note: "Held until invites land." },
      { id: "3.3", title: "Remove access the same day", mark: "part", note: "Removal works; the same-day rule is manual." },
    ],
  },
  {
    id: "M4",
    title: "Mission 4 — Planogram and shelf",
    milestones: [
      { id: "4.1", title: "Planogram grid", mark: "part", note: "The grid shows; filling cells is partial." },
      { id: "4.2", title: "Shelf check walk", mark: "not-started", note: "The walk-through is not built yet." },
      { id: "4.3", title: "Shelf tags print", mark: "not-started", note: "Tag printing is not built yet." },
    ],
  },
  {
    id: "M5",
    title: "Mission 5 — Reporting and learning",
    milestones: [
      { id: "5.1", title: "Daily report", mark: "done", note: "The report shows lines and value." },
      { id: "5.2", title: "Lesson card", mark: "part", note: "Lessons show; rotation is partial." },
      { id: "5.3", title: "Tip card", mark: "done", note: "Tips show from the shelf's own data." },
    ],
  },
];

/** Open items the shop owner must settle. Plain text. */
export const NEEDS_YOU: readonly string[] = [
  "Shop day: set the shop's trading hours and busy days.",
  "Old row prices and sizes: correct prices and sizes on old stock rows.",
  "Supplier names: add supplier names to the lines that have none.",
];

/** Alias kept for tests that read the flat milestone list. */
export const MILESTONES = MISSIONS.flatMap((mission) => mission.milestones);
export const milestones = MILESTONES;
export const missions = MISSIONS;
export const needsYou = NEEDS_YOU;

export const MARKS = ["done", "part", "next", "hold", "not-started"] as const;

export const TOTAL_MILESTONES = MISSIONS.reduce(
  (sum, mission) => sum + mission.milestones.length,
  0,
);

export function countMarks(): { done: number; part: number; open: number } {
  let done = 0;
  let part = 0;
  for (const mission of MISSIONS) {
    for (const milestone of mission.milestones) {
      if (milestone.mark === "done") done += 1;
      else if (milestone.mark === "part") part += 1;
    }
  }
  const open = TOTAL_MILESTONES - done - part;
  return { done, part, open };
}

/** done + 0.5 * part, rounded to the nearest half. */
export function headlineScore(): number {
  const { done, part } = countMarks();
  const raw = done + part * 0.5;
  return Math.round(raw * 2) / 2;
}
