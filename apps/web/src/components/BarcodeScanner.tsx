import { useCallback, useEffect, useRef } from "react";
import { useBarcodeScanner } from "../lib/scanner";

type Props = {
  onDetected: (code: string) => void;
  /** Start the camera by itself when the scanner mounts (the scan pop-up). */
  autoStart?: boolean;
};

export function BarcodeScanner({ onDetected, autoStart = false }: Props) {
  // Keep the latest callback without restarting the camera on every render.
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
  const handleDetected = useCallback((code: string) => {
    onDetectedRef.current(code);
  }, []);

  const { videoRef, status, message, start, stop } =
    useBarcodeScanner(handleDetected);

  // The timer keeps StrictMode's double effect from starting two streams.
  // Closing the pop-up clears a pending start; the hook's own cleanup stops a
  // stream that is already live or still resolving.
  useEffect(() => {
    if (!autoStart) return;
    const id = window.setTimeout(() => {
      void start();
    }, 0);
    return () => window.clearTimeout(id);
  }, [autoStart, start]);

  const live = status === "scanning";
  const starting = status === "starting";

  return (
    <div className="scanner">
      <div className="scanner__head">
        <strong>Scan barcode</strong>
        <span className="muted small">
          The camera stream never leaves this device.
        </span>
      </div>

      <div className={live ? "scanner__stage is-live" : "scanner__stage"}>
        <video ref={videoRef} muted playsInline aria-label="Camera preview" />
        {!live ? (
          <p className="scanner__hint">
            {starting
              ? "Starting the camera…"
              : "Point the camera at the barcode on the pack."}
          </p>
        ) : (
          <span className="scanner__reticle" aria-hidden="true" />
        )}
      </div>

      {message ? (
        <p
          className={
            status === "denied" || status === "error"
              ? "alert alert--error"
              : "alert alert--soft"
          }
          role="status"
        >
          {message}
        </p>
      ) : null}

      <div className="form__actions">
        {live ? (
          <button className="btn btn--ghost" type="button" onClick={stop}>
            Stop camera
          </button>
        ) : (
          <button
            className="btn btn--primary"
            type="button"
            disabled={starting}
            onClick={() => void start()}
          >
            {starting ? "Starting…" : "Start camera"}
          </button>
        )}
        <span className="muted small">
          No camera? Type the digits in the barcode field.
        </span>
      </div>
    </div>
  );
}
