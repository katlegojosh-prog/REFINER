import { isPlausibleBarcode } from "./productDoc.js";

/**
 * The camera-independent half of scanning.
 *
 * The browser part (permission, getUserMedia, BarcodeDetector) is thin and
 * lives in the app. Everything that can actually be wrong — accepting a frame
 * twice, accepting camera noise as a barcode, firing after stop, firing after
 * the component unmounted — is here, pure, and tested at a fixed clock.
 */

export function shouldAcceptScan(
  code: string,
  last: { code: string; at: number } | null,
  now: number,
  cooldownMs = 2_000,
): boolean {
  if (!isPlausibleBarcode(code)) return false;
  if (!last) return true;
  if (last.code !== code) return true;
  return now - last.at >= cooldownMs;
}

export type ScanLoopOptions = {
  /** Ask the camera/decoder for codes visible in the current frame. */
  decode: () => Promise<readonly string[]>;
  onCode: (code: string) => void;
  onError?: (error: unknown) => void;
  intervalMs?: number;
  cooldownMs?: number;
  now?: () => number;
  /** Injected so tests can drive frames without timers. */
  schedule?: (run: () => void, everyMs: number) => () => void;
};

/**
 * Poll the decoder and emit each barcode once.
 *
 * Stops itself on the first accepted code: a scan is a single act, and leaving
 * the loop running is how one box of cereal gets added four times.
 */
export function createBarcodeScanLoop(options: ScanLoopOptions): {
  start: () => void;
  stop: () => void;
  isRunning: () => boolean;
} {
  const {
    decode,
    onCode,
    onError,
    intervalMs = 250,
    cooldownMs = 2_000,
    now = () => Date.now(),
    schedule = (run, everyMs) => {
      const timer = setInterval(() => {
        run();
      }, everyMs);
      return () => clearInterval(timer);
    },
  } = options;

  let cancel: (() => void) | null = null;
  let inFlight = false;
  let last: { code: string; at: number } | null = null;

  async function tick(): Promise<void> {
    if (inFlight || !cancel) return;
    inFlight = true;

    try {
      const codes = await decode();
      if (!cancel) return;

      for (const raw of codes) {
        const code = raw.trim();
        if (!shouldAcceptScan(code, last, now(), cooldownMs)) continue;

        last = { code, at: now() };
        stop();
        onCode(code);
        return;
      }
    } catch (error) {
      // A single bad frame is normal (motion blur, half a barcode in view).
      // Report it, keep scanning.
      onError?.(error);
    } finally {
      inFlight = false;
    }
  }

  function start(): void {
    if (cancel) return;
    cancel = schedule(() => {
      void tick();
    }, intervalMs);
  }

  function stop(): void {
    cancel?.();
    cancel = null;
  }

  return {
    start,
    stop,
    isRunning: () => cancel !== null,
  };
}
