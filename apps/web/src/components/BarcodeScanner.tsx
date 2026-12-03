import { useBarcodeScanner } from "../lib/scanner";

type Props = {
  onDetected: (code: string) => void;
};

export function BarcodeScanner({ onDetected }: Props) {
  const { videoRef, status, message, start, stop } = useBarcodeScanner(onDetected);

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
