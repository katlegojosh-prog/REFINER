import { friendlyError } from "./errors";

export type ErrorSource = "background-read" | "user-action";
export type ErrorLane = "banner" | "quiet";

/**
 * The lane rule: background reads never use the global banner. Only an action
 * the person starts gets the banner with its plain line.
 */
export function laneFor(source: ErrorSource): ErrorLane {
  return source === "background-read" ? "quiet" : "banner";
}

/** HTTP status or PostgREST code on an error, when it has one. */
export function statusFromError(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const record = error as {
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
    message?: unknown;
  };
  if (typeof record.status === "number") return record.status;
  if (typeof record.statusCode === "number") return record.statusCode;
  const code = typeof record.code === "string" ? record.code : "";
  const message =
    typeof record.message === "string"
      ? record.message
      : error instanceof Error
        ? error.message
        : "";
  if (code === "PGRST301" || code === "PGRST302" || code === "PGRST303") {
    return 401;
  }
  if (code === "42501") return 403;
  if (/permission denied|row-level security|insufficient privilege/i.test(message)) {
    return 403;
  }
  if (/jwt expired|invalid jwt|unauthenticated|not authenticated|sign in again/i.test(message)) {
    return 401;
  }
  return null;
}

export type LaneSinks = {
  /** The one plain line in the global alert. */
  banner: (line: string | null) => void;
  /** The quiet strip: true means this background read is failing. */
  quiet: (label: string, failing: boolean) => void;
};

export type ErrorLanes = {
  background(label: string): (caught: unknown) => void;
  backgroundOk(label: string): void;
  action(caught: unknown): void;
};

export function createErrorLanes(sinks: LaneSinks): ErrorLanes {
  const failures = new Map<string, number>();

  return {
    background(label) {
      return (caught: unknown) => {
        if (laneFor("background-read") !== "quiet") return;
        const count = (failures.get(label) ?? 0) + 1;
        failures.set(label, count);
        const status = statusFromError(caught);
        const raw = caught instanceof Error ? caught.message : String(caught);
        const where = status === null ? label : `${label}, ${String(status)}`;
        const what =
          count > 1
            ? `background read still failing (attempt ${String(count)})`
            : "background read failed";
        console.warn(`[refiner] ${what} (${where}): ${raw}`);
        sinks.quiet(label, true);
      };
    },

    backgroundOk(label) {
      if (!failures.has(label)) return;
      failures.delete(label);
      sinks.quiet(label, false);
    },

    action(caught) {
      if (laneFor("user-action") !== "banner") return;
      sinks.banner(friendlyError(caught));
    },
  };
}
