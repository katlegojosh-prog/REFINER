import type { SupabaseClient } from "@supabase/supabase-js";

import { statusFromError } from "./errorLanes";
import { getSupabase } from "./supabase";

/** Backoff between retries for a background read, in milliseconds. */
export const READ_RETRY_DELAYS_MS = [400, 1200, 3000];

export type BackgroundReadError = Error & {
  status?: number | null;
  code?: string;
};

export type BackgroundReadFailure = {
  kind: "session" | "forbidden" | "auth" | "failed";
  status: number | null;
  error: BackgroundReadError;
};

export type BackgroundReadResult<T> =
  | { ok: true; data: T | null }
  | { ok: false; failure: BackgroundReadFailure };

export type ReadResponse<T> = {
  data: T | null;
  error: unknown;
};

export type ReadOptions = {
  client?: SupabaseClient;
  delays?: number[];
  sleep?: (ms: number) => Promise<void>;
};

function toReadError(caught: unknown, status: number | null): BackgroundReadError {
  let error: BackgroundReadError;
  if (caught instanceof Error) {
    error = caught as BackgroundReadError;
  } else {
    const record =
      caught && typeof caught === "object"
        ? (caught as { message?: unknown; code?: unknown })
        : {};
    error = new Error(
      typeof record.message === "string" ? record.message : String(caught),
    ) as BackgroundReadError;
    if (typeof record.code === "string") error.code = record.code;
  }
  if (status !== null && typeof error.status !== "number") {
    error.status = status;
  }
  return error;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Run one background read only when a session is ready. A 401 refreshes the
 * session once and retries up to three times with backoff. A 403 is a
 * permission refusal: it is returned at once and never retried.
 */
export async function readWithSession<T>(
  label: string,
  run: (supabase: SupabaseClient) => PromiseLike<ReadResponse<T>>,
  options: ReadOptions = {},
): Promise<BackgroundReadResult<T>> {
  let supabase: SupabaseClient;
  try {
    supabase = options.client ?? getSupabase();
  } catch (caught) {
    return {
      ok: false,
      failure: {
        kind: "session",
        status: null,
        error: toReadError(caught, null),
      },
    };
  }

  let gate: Awaited<ReturnType<SupabaseClient["auth"]["getSession"]>>;
  try {
    gate = await supabase.auth.getSession();
  } catch (caught) {
    return {
      ok: false,
      failure: {
        kind: "session",
        status: null,
        error: toReadError(caught, null),
      },
    };
  }

  if (gate.error || !gate.data?.session) {
    return {
      ok: false,
      failure: {
        kind: "session",
        status: null,
        error: toReadError(
          gate.error ?? new Error("No sign-in session is ready."),
          null,
        ),
      },
    };
  }

  const delays = options.delays ?? READ_RETRY_DELAYS_MS;
  const sleep = options.sleep ?? wait;
  let refreshed = false;
  let last: BackgroundReadFailure | null = null;

  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    let response: ReadResponse<T>;
    try {
      response = await run(supabase);
    } catch (caught) {
      response = { data: null, error: caught };
    }

    if (!response.error) {
      return { ok: true, data: response.data };
    }

    const status = statusFromError(response.error);
    last = {
      kind: status === 403 ? "forbidden" : status === 401 ? "auth" : "failed",
      status,
      error: toReadError(response.error, status),
    };

    // A permission refusal goes to the RLS fix, not to a retry loop.
    if (status === 403) {
      return { ok: false, failure: last };
    }

    if (attempt >= delays.length) break;

    if (status === 401 && !refreshed) {
      refreshed = true;
      try {
        const next = await supabase.auth.refreshSession();
        if (next.error || !next.data?.session) {
          return {
            ok: false,
            failure: {
              kind: "auth",
              status: 401,
              error: toReadError(next.error ?? response.error, 401),
            },
          };
        }
      } catch (caught) {
        return {
          ok: false,
          failure: {
            kind: "auth",
            status: 401,
            error: toReadError(caught, 401),
          },
        };
      }
    }

    const delay = delays[attempt] ?? delays[delays.length - 1] ?? 0;
    if (delay > 0) await sleep(delay);
  }

  return {
    ok: false,
    failure:
      last ?? {
        kind: "failed",
        status: null,
        error: toReadError(new Error(`${label} could not be read.`), null),
      },
  };
}
