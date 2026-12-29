import { readWithSession } from "../lib/backgroundRead";
import { getSupabase } from "../lib/supabase";

/** The six things the shop's log records. */
export type EventAction = "add" | "count" | "date" | "markdown" | "clear" | "undo";

/** One row of `public.product_events`. store_id is filled by the table. */
export type ProductEvent = {
  id: string;
  product_id: string;
  product_name: string;
  action: EventAction;
  from_status: string | null;
  to_status: string | null;
  actor_id: string;
  actor_email: string;
  /** The units the change was about, or null when there is no number. */
  amount: number | null;
  /** The person's full name from their profile, or null when it has none. */
  actor_name: string | null;
  created_at: string;
};

/** A new row, before the table gives it an id and a time. */
export type NewEvent = Omit<ProductEvent, "id" | "created_at">;

const COLUMNS =
  "id, product_id, product_name, action, from_status, to_status, actor_id, actor_email, amount, actor_name, created_at";

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

/** One row in the shop's log. store_id is never sent. */
export async function writeEvent(event: NewEvent): Promise<void> {
  const { error } = await getSupabase().from("product_events").insert(event);
  if (error) throw new Error(error.message);
  notify();
}

/**
 * The shop's latest log rows, newest first. A read every 30 seconds keeps a
 * second phone in step without a realtime channel.
 */
export function watchProductEvents(
  onData: (events: ProductEvent[]) => void,
  onError: () => void,
): () => void {
  let active = true;

  const load = async () => {
    const result = await readWithSession<ProductEvent[]>(
      "product_events",
      (supabase) =>
        supabase
          .from("product_events")
          .select(COLUMNS)
          .order("created_at", { ascending: false })
          .limit(20),
    );
    if (!result.ok) {
      console.warn("[refiner] event read failed", result.failure.error);
      if (active && result.failure.kind !== "session") onError();
      return;
    }
    if (active) onData(result.data ?? []);
  };

  const listener = () => void load();
  listeners.add(listener);
  void load();
  const timer = window.setInterval(() => void load(), 30_000);

  return () => {
    active = false;
    listeners.delete(listener);
    window.clearInterval(timer);
  };
}

const VERB: Record<EventAction, string> = {
  add: "added",
  count: "counted",
  date: "changed the date on",
  markdown: "marked down",
  clear: "cleared",
  undo: "put back",
};

/** `2026-12-13T14:20:00Z` -> `14:20`, in the phone's own clock. */
export function clockOf(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
}

/** The email before the @, used only when the row has no full name. */
export function actorName(email: string): string {
  const name = (email ?? "").split("@")[0]?.trim() ?? "";
  return name || "Someone";
}

/** The row's full name, else the part before the @, else "Someone". */
export function shownName(event: ProductEvent): string {
  const name = (event.actor_name ?? "").trim();
  return name || actorName(event.actor_email);
}

/** Actions where the unit count reads with the verb. */
const SHOWS_AMOUNT: readonly EventAction[] = ["add", "count", "clear", "markdown"];

/** One plain line: "14:20 Katlego counted 12 × Coke 2L". */
export function eventLine(event: ProductEvent): string {
  const verb = VERB[event.action] ?? "changed";
  const time = clockOf(event.created_at);
  const who = shownName(event);
  const amount =
    SHOWS_AMOUNT.includes(event.action) &&
    typeof event.amount === "number" &&
    Number.isFinite(event.amount)
      ? `${String(event.amount)} × `
      : "";
  return `${time ? `${time} ` : ""}${who} ${verb} ${amount}${event.product_name}`;
}
