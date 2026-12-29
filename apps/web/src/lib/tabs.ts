/** The tabs, in the order the bar shows them, and the words on them. */
export const TAB_IDS = [
  "today",
  "stock",
  "planogram",
  "add",
  "report",
  "progress",
  "team",
  "settings",
] as const;

export type Tab = (typeof TAB_IDS)[number];

export const TAB_LABEL: Record<Tab, string> = {
  today: "Today",
  stock: "Stock",
  planogram: "Planogram",
  add: "Add",
  report: "Report",
  progress: "Progress",
  team: "Team",
  settings: "Settings",
};
