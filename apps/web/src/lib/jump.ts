import { settingSections } from "../components/SettingsPanel";
import { TAB_IDS, TAB_LABEL, type Tab } from "./tabs";

/** One row in the global jump search: a tab or a Settings section. */
export type JumpEntry = {
  id: string;
  label: string;
  group: string;
  tab: Tab;
  anchor?: string;
  keywords: string[];
};

/** Words that find each tab in the palette. */
const TAB_KEYWORDS: Record<Tab, string[]> = {
  today: ["today", "tasks", "shift", "home", "checks"],
  stock: ["products", "dates", "expired", "search"],
  planogram: ["fridge", "shelf", "layout"],
  add: ["new", "product", "scan", "barcode"],
  report: ["waste", "markdown", "savings", "charts"],
  progress: ["missions", "milestones"],
  team: ["staff", "invite", "access"],
  settings: ["appearance", "notifications", "account"],
};

/**
 * One keyword list per Settings section id. A new Settings section appears in
 * the palette only after its entry joins this list.
 */
const SETTINGS_KEYWORDS: Record<string, string[]> = {
  "settings-saves": ["counts", "week"],
  "settings-appearance": [
    "dark",
    "light",
    "theme",
    "colour",
    "text",
    "size",
    "density",
    "photos",
    "freshness",
    "motion",
  ],
  "settings-lists": ["sizes", "categories"],
  "settings-notifications": ["reminders", "alerts", "quiet", "hours", "daily", "time"],
  "settings-telegram": ["bot", "connect"],
  "settings-learn": ["lessons"],
  "settings-helper": ["ask", "button"],
  "settings-account": ["password", "lock", "sign", "out", "phone", "code"],
  "settings-shop": ["shop", "name", "money", "address", "low", "stock", "urgent", "days"],
  "settings-help": ["how", "to", "use"],
  "settings-backup": ["copy", "save", "load"],
  "settings-tour": ["show", "tabs", "again"],
  "settings-people": ["your", "name"],
};

/**
 * The full jump list, in display order: visible tabs first, then every
 * Settings section when the Settings tab is visible.
 */
export function buildJumpEntries(visibleTabIds: readonly Tab[]): JumpEntry[] {
  const visible = new Set<Tab>(visibleTabIds);
  const entries: JumpEntry[] = [];

  for (const id of TAB_IDS) {
    if (!visible.has(id)) continue;
    entries.push({
      id,
      label: TAB_LABEL[id],
      group: "Tab",
      tab: id,
      keywords: TAB_KEYWORDS[id],
    });
  }

  if (visible.has("settings")) {
    for (const section of settingSections) {
      const keywords = SETTINGS_KEYWORDS[section.id];
      if (!keywords) continue;
      entries.push({
        id: section.id,
        label: section.label,
        group: "Settings",
        tab: "settings",
        anchor: section.id,
        keywords,
      });
    }
  }

  return entries;
}

/**
 * Filter and rank the jump list. An empty query returns every entry in its
 * original order. A label that starts with the query ranks before a label
 * that only contains it, and both rank before a keyword or group match.
 */
export function searchJump(
  entries: readonly JumpEntry[],
  query: string,
): JumpEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...entries];

  const ranked: Array<{ entry: JumpEntry; rank: number; order: number }> = [];

  entries.forEach((entry, order) => {
    const label = entry.label.toLowerCase();
    const group = entry.group.toLowerCase();
    const keywords = entry.keywords.map((word) => word.toLowerCase());
    let rank = -1;

    if (label.startsWith(needle)) {
      rank = 0;
    } else if (label.includes(needle)) {
      rank = 1;
    } else if (
      keywords.some((word) => word.includes(needle)) ||
      keywords.join(" ").includes(needle) ||
      group.includes(needle)
    ) {
      rank = 2;
    }

    if (rank >= 0) ranked.push({ entry, rank, order });
  });

  ranked.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return ranked.map((item) => item.entry);
}
