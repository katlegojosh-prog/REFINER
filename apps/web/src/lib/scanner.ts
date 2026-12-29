import { useCallback, useEffect, useRef, useState } from "react";
import { createBarcodeScanLoop } from "@refiner/contract";

/**
 * Camera scanning.
 *
 * Uses the platform's `BarcodeDetector` rather than shipping a decoder: it is
 * hardware-accelerated where it exists, and where it does not the honest
 * answer is "type the digits", not a 300 KB blob that still cannot see in the
 * dark. Everything that is not browser plumbing lives in the contract's
 * `createBarcodeScanLoop`, which is tested at a fixed clock.
 */

export type BarcodeDetection = { rawValue: string };

export type BarcodeDetectorLike = {
  detect(source: CanvasImageSource): Promise<BarcodeDetection[]>;
};

type DetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

const WANTED_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "itf",
  "codabar",
  "qr_code",
];

/** Resolved per call so a test (or a polyfill) can install one after load. */
export function getBarcodeDetector(): BarcodeDetectorLike | null {
  const scope = globalThis as { BarcodeDetector?: DetectorConstructor };
  const Constructor = scope.BarcodeDetector;
  if (typeof Constructor !== "function") return null;

  try {
    return new Constructor({ formats: WANTED_FORMATS });
  } catch {
    try {
      return new Constructor();
    } catch {
      return null;
    }
  }
}

export type CameraProblem = "denied" | "missing" | "busy" | "unknown";

export function classifyCameraError(error: unknown): CameraProblem {
  const name = (error as { name?: string } | null)?.name ?? "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "missing";
    case "NotReadableError":
    case "AbortError":
      return "busy";
    default:
      return "unknown";
  }
}

export const CAMERA_MESSAGE: Record<CameraProblem, string> = {
  denied:
    "Camera permission was refused. Allow it in the browser, or type the barcode below.",
  missing: "No camera on this device. Type the barcode below.",
  busy: "The camera is in use by another app. Close it and try again.",
  unknown: "The camera could not start. Type the barcode below.",
};

export type ScanStatus =
  | "idle"
  | "starting"
  | "scanning"
  | "denied"
  | "unsupported"
  | "unavailable"
  | "error";

export type UseScanner = {
  videoRef: React.RefObject<HTMLVideoElement>;
  status: ScanStatus;
  message: string | null;
  start: () => Promise<void>;
  stop: () => void;
};

export function useBarcodeScanner(onCode: (code: string) => void): UseScanner {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<{ stop: () => void } | null>(null);
  const [status, setStatus] = useState<ScanStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);

  /** Release the camera and the loop. Safe to call repeatedly. */
  const release = useCallback(() => {
    loopRef.current?.stop();
    loopRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const stop = useCallback(() => {
    release();
    setStatus("idle");
    setMessage(null);
  }, [release]);

  const start = useCallback(async () => {
    setMessage(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("unavailable");
      setMessage(
        "This page cannot reach a camera (it needs https, or localhost). Type the barcode below.",
      );
      return;
    }

    const detector = getBarcodeDetector();
    if (!detector) {
      setStatus("unsupported");
      setMessage(
        "This browser cannot decode barcodes natively. Type the barcode below, or open the app in Chrome on Android.",
      );
      return;
    }

    setStatus("starting");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        release();
        setStatus("idle");
        return;
      }

      video.srcObject = stream;
      video.muted = true;
      // Do not wait for playback to settle: some browsers leave this promise
      // pending, which used to freeze the panel on "Starting the camera…".
      // The decoder reads the element either way.
      void video.play().catch(() => undefined);

      const loop = createBarcodeScanLoop({
        decode: async () => {
          const results = await detector.detect(video);
          return results.map((result) => result.rawValue);
        },
        onCode: (code) => {
          release();
          setStatus("idle");
          setMessage(`Scanned ${code}.`);
          onCode(code);
        },
        // Motion blur and half-visible barcodes are normal; keep looking.
        onError: () => undefined,
      });

      loopRef.current = loop;
      loop.start();
      setStatus("scanning");
    } catch (error) {
      release();
      const problem = classifyCameraError(error);
      setStatus(problem === "denied" ? "denied" : "error");
      setMessage(CAMERA_MESSAGE[problem]);
    }
  }, [onCode, release]);

  // Leaving the screen must not leave the camera light on.
  useEffect(() => release, [release]);

  return {
    videoRef: videoRef as React.RefObject<HTMLVideoElement>,
    status,
    message,
    start,
    stop,
  };
}
