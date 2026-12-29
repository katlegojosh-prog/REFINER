import { TAB_LABEL, type Tab } from "./tabs";

/**
 * The five-step tour. Each line starts with the tab's real name, and each
 * step points at a tab that exists and a button that is on it.
 */
export type TourStep = {
  tab: Tab;
  line: string;
};

export const TOUR_STEPS: readonly TourStep[] = [
  { tab: "today", line: "Today shows this shift. Tick each job." },
  { tab: "stock", line: "Stock shows every product. Tap a row to change units." },
  { tab: "add", line: "Add puts a new product on the shelf." },
  { tab: "planogram", line: "Planogram shows the fridges. Start a shelf check." },
  { tab: "report", line: "Report shows the money and what to order." },
];

/** The step's tab name, for the picture and the label. */
export function stepTabLabel(step: TourStep): string {
  return TAB_LABEL[step.tab];
}

const seenKey = (uid: string): string => `merchant.tour.${uid}.v1`;

/** True once this phone has shown the tour to this account. */
export function tourSeen(uid: string): boolean {
  try {
    return window.localStorage.getItem(seenKey(uid)) === "1";
  } catch {
    return false;
  }
}

export function markTourSeen(uid: string): void {
  try {
    window.localStorage.setItem(seenKey(uid), "1");
  } catch {
    // A blocked store only means the tour shows once more.
  }
}
