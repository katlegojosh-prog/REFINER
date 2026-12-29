/**
 * The lesson file.
 *
 * One shape, read by the Today card. The owner's assistant will replace this
 * list with a much larger one: nothing here depends on 30 being the count, so
 * 30 or 500 lessons work the same way.
 *
 * `where` is the tab the "Show me" button opens.
 */
export type LessonTarget = "today" | "stock" | "add" | "report" | "team" | "settings";

export type Lesson = {
  id: string;
  theme: string;
  title: string;
  /** One short sentence. */
  lesson: string;
  /** One short sentence: why it matters on this shelf. */
  why: string;
  where: LessonTarget;
};

export const LESSONS: readonly Lesson[] = [
  {
    id: "expiry-check-daily",
    theme: "expiry",
    title: "Check the date, not the label",
    lesson: "Read the printed date on the pack every time, never the shelf label.",
    why: "A label is typed by hand; the pack is what the customer eats.",
    where: "stock",
  },
  {
    id: "expiry-rotate-first",
    theme: "expiry",
    title: "Oldest at the front",
    lesson: "Put the shortest-dated stock at the front of the shelf.",
    why: "The first pack a customer reaches should be the one that runs out of time first.",
    where: "stock",
  },
  {
    id: "expiry-tomorrow-is-today",
    theme: "expiry",
    title: "Tomorrow is today's job",
    lesson: "Work tomorrow's dates today while the aisle is still quiet.",
    why: "A line that expires tomorrow cannot be sold at full price tomorrow morning.",
    where: "today",
  },
  {
    id: "expiry-markdown-early",
    theme: "expiry",
    title: "Mark down before the last day",
    lesson: "Put a markdown on a line two days before its date, not on the day.",
    why: "A markdown needs a day to sell; on the last day it is a write-off.",
    where: "report",
  },
  {
    id: "expiry-write-off",
    theme: "expiry",
    title: "Write off, do not hide",
    lesson: "Set expired stock aside and record it the same day.",
    why: "A line that disappears without a record looks like a theft at month end.",
    where: "stock",
  },
  {
    id: "expiry-note-the-shelf",
    theme: "expiry",
    title: "Write the note on the line",
    lesson: "Use the note field for what the next person must know.",
    why: "A note lives with the line, not in someone's head or a WhatsApp message.",
    where: "add",
  },
  {
    id: "stock-count-small-often",
    theme: "stock",
    title: "Count little and often",
    lesson: "Count the fast movers daily and the slow movers weekly.",
    why: "A wrong count on a fast mover costs a sale today, not next month.",
    where: "stock",
  },
  {
    id: "stock-low-line",
    theme: "stock",
    title: "Set the low line honestly",
    lesson: "Set the low stock number to the point where you would still order.",
    why: "Too low and you run out before the delivery; too high and you bury money.",
    where: "settings",
  },
  {
    id: "stock-one-barcode",
    theme: "stock",
    title: "One line per barcode",
    lesson: "Merge a second delivery into the line that already has the barcode.",
    why: "Two rows for one product make both counts wrong.",
    where: "add",
  },
  {
    id: "stock-search-beats-scroll",
    theme: "stock",
    title: "Search, do not scroll",
    lesson: "Search the barcode or the first word of the name.",
    why: "A search answers in one second; a long shelf wastes a minute.",
    where: "stock",
  },
  {
    id: "stock-filter-attention",
    theme: "stock",
    title: "Filter to what matters",
    lesson: "Use the expiry filter instead of reading the whole list.",
    why: "The lines you must act on are a small part of the shelf.",
    where: "stock",
  },
  {
    id: "stock-quantity-truth",
    theme: "stock",
    title: "The count is the truth",
    lesson: "Fix the quantity the moment you notice it is wrong.",
    why: "Every later decision, from ordering to markdown, reads that number.",
    where: "stock",
  },
  {
    id: "money-cost-price",
    theme: "money",
    title: "Fill in the cost price",
    lesson: "Type the cost price as well as the shelf price.",
    why: "Without the cost you cannot see which lines make money.",
    where: "add",
  },
  {
    id: "money-negative-margin",
    theme: "money",
    title: "Watch a negative margin",
    lesson: "The form warns you when the shelf price is below the cost.",
    why: "Selling below cost on purpose is a decision; doing it by accident is a loss.",
    where: "add",
  },
  {
    id: "money-at-risk",
    theme: "money",
    title: "Money at risk",
    lesson: "Read the value at cost before you order again.",
    why: "It is the money already on the shelf that may not come back.",
    where: "report",
  },
  {
    id: "money-markdown-list",
    theme: "money",
    title: "Type the markdown list",
    lesson: "Copy the report's markdown plan into the aisle.",
    why: "A plan in the app only works when someone carries it to the shelf.",
    where: "report",
  },
  {
    id: "money-currency",
    theme: "money",
    title: "Use the shop's money",
    lesson: "Set the money code once in Settings, in three letters.",
    why: "Every figure on every screen uses it, so one wrong code is everywhere.",
    where: "settings",
  },
  {
    id: "scan-hold-steady",
    theme: "scan",
    title: "Hold steady for a second",
    lesson: "Hold the camera still until the barcode fills the frame.",
    why: "A moving frame reads as noise, and noise is thrown away.",
    where: "add",
  },
  {
    id: "scan-type-fallback",
    theme: "scan",
    title: "Type it when the camera fails",
    lesson: "Type the digits when the camera cannot read the pack.",
    why: "A scan is a shortcut, not the only way in.",
    where: "add",
  },
  {
    id: "scan-check-digits",
    theme: "scan",
    title: "Count the digits",
    lesson: "A real barcode is six to fourteen digits.",
    why: "A short number is a shelf code or a mistake, not a product.",
    where: "add",
  },
  {
    id: "scan-delivery-rhythm",
    theme: "scan",
    title: "Scan the delivery once",
    lesson: "Scan each pack as it comes off the truck, not from the invoice later.",
    why: "The invoice says what was ordered; the shelf holds what arrived.",
    where: "add",
  },
  {
    id: "team-one-owner",
    theme: "team",
    title: "One owner",
    lesson: "The person who made the store is the owner, and that cannot be handed over.",
    why: "One owner means one person who can never be locked out.",
    where: "team",
  },
  {
    id: "team-staff-read",
    theme: "team",
    title: "Staff can read, not change",
    lesson: "Give staff a read-only role until they are trained.",
    why: "A wrong edit is harder to find than a missing one.",
    where: "team",
  },
  {
    id: "team-manager-shelf",
    theme: "team",
    title: "Managers run the shelf",
    lesson: "A manager can add, edit and delete stock.",
    why: "The person on the floor when the delivery arrives must be able to act.",
    where: "team",
  },
  {
    id: "team-remove-quietly",
    theme: "team",
    title: "Remove access the same day",
    lesson: "Remove a person the day they leave.",
    why: "Old access is a quiet risk that no one checks again.",
    where: "team",
  },
  {
    id: "settings-text-size",
    theme: "settings",
    title: "Make the words bigger",
    lesson: "Use Large or Extra large text if the aisle light is poor.",
    why: "A date you cannot read is a date you will not check.",
    where: "settings",
  },
  {
    id: "settings-compact-rows",
    theme: "settings",
    title: "Fit more on the screen",
    lesson: "Compact rows show more lines on a small phone.",
    why: "Fewer swipes means fewer lines skipped.",
    where: "settings",
  },
  {
    id: "settings-dark-aisle",
    theme: "settings",
    title: "Dark for a dim store room",
    lesson: "Use dark mode when the store room light is low.",
    why: "A bright screen in a dark room hides the shelf behind it.",
    where: "settings",
  },
  {
    id: "today-five-things",
    theme: "today",
    title: "Five things, then stop",
    lesson: "Work the Today list from the top and tick as you go.",
    why: "A short list you finish beats a long list you read.",
    where: "today",
  },
  {
    id: "today-tick-is-a-promise",
    theme: "today",
    title: "Tick only what is done",
    lesson: "Tick a task when the shelf is actually changed.",
    why: "The tick is a promise to the next shift, not a memory aid.",
    where: "today",
  },
];

/** A new lesson every three hours. */
export const LESSON_SLOT_HOURS = 3;
export const SLOTS_PER_DAY = 24 / LESSON_SLOT_HOURS;
export const LESSONS_PER_DAY = Math.max(5, Math.floor(SLOTS_PER_DAY));

/** UTC day key, so the rotation is the same on every device. */
export function dayKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** 0-based slot inside the UTC day. */
export function slotOf(now: Date): number {
  return Math.floor(now.getUTCHours() / LESSON_SLOT_HOURS);
}

function daySeed(now: Date): number {
  let hash = 0;
  for (const char of dayKey(now)) hash = (hash * 31 + char.charCodeAt(0)) % 100_000;
  return hash;
}

/**
 * The lesson for this slot. It depends only on the day and the slot, so the
 * same lesson shows all three hours, a new one appears on the next slot, and
 * a reload does not reshuffle the day. Within a day the slots step through the
 * list without repeating, as long as the file holds at least one lesson per
 * slot (30 and 500 both do).
 */
export function lessonAt(
  list: readonly Lesson[],
  now: Date,
  step = 0,
): Lesson {
  if (list.length === 0) throw new Error("The lesson file is empty.");
  const stride = Math.max(1, Math.floor(list.length / SLOTS_PER_DAY));
  const index =
    (daySeed(now) + (slotOf(now) + step) * stride) % list.length;
  return list[index] ?? list[0]!;
}

/** Every lesson the day will show, in order — used by the rotation test. */
export function lessonsForDay(list: readonly Lesson[], now: Date): Lesson[] {
  return Array.from({ length: SLOTS_PER_DAY }, (_, slot) => {
    const at = new Date(now);
    at.setUTCHours(slot * LESSON_SLOT_HOURS, 0, 0, 0);
    return lessonAt(list, at);
  });
}
