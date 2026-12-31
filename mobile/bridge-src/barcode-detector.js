/**
 * A small BarcodeDetector look-alike for Android WebView.
 *
 * Android System WebView does not ship the Shape Detection BarcodeDetector
 * API, so the live site would otherwise show "This browser cannot decode
 * barcodes natively" and never open the camera. This uses the free, pure-JS
 * ZXing decoder on frames from the existing <video> element. The web app's
 * scanner code stays untouched: it still calls `new BarcodeDetector(...)` and
 * `detect(video)`.
 */
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  HTMLCanvasElementLuminanceSource,
  MultiFormatReader,
} from "@zxing/library";

const FORMATS = {
  ean_13: BarcodeFormat.EAN_13,
  ean_8: BarcodeFormat.EAN_8,
  upc_a: BarcodeFormat.UPC_A,
  upc_e: BarcodeFormat.UPC_E,
  code_128: BarcodeFormat.CODE_128,
  code_39: BarcodeFormat.CODE_39,
  code_93: BarcodeFormat.CODE_93,
  itf: BarcodeFormat.ITF,
  codabar: BarcodeFormat.CODABAR,
  qr_code: BarcodeFormat.QR_CODE,
  data_matrix: BarcodeFormat.DATA_MATRIX,
};

const NAMES = {};
Object.keys(FORMATS).forEach((name) => {
  NAMES[FORMATS[name]] = name;
});

const ALL_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "code_93",
  "itf",
  "codabar",
  "qr_code",
  "data_matrix",
];

const MAX_EDGE = 1080;

function sourceSize(source) {
  if (!source) return { width: 0, height: 0 };
  return {
    width: Number(source.videoWidth || source.naturalWidth || source.width || 0),
    height: Number(source.videoHeight || source.naturalHeight || source.height || 0),
  };
}

export class ZxingBarcodeDetector {
  constructor(options = {}) {
    const requested = Array.isArray(options.formats) ? options.formats : [];
    const selected = requested
      .map((name) => FORMATS[String(name).toLowerCase()])
      .filter((format) => format !== undefined);
    this.formats = selected.length > 0 ? selected : ALL_FORMATS.map((name) => FORMATS[name]);
    this.reader = new MultiFormatReader();
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, this.formats);
    hints.set(DecodeHintType.TRY_HARDER, true);
    this.reader.setHints(hints);
    this.canvas = document.createElement("canvas");
  }

  static getSupportedFormats() {
    return Promise.resolve(ALL_FORMATS.slice());
  }

  async detect(source) {
    const { width, height } = sourceSize(source);
    if (!width || !height) return [];

    // A phone camera frame can be 1920x1080. Shrinking to 1080 on the long
    // edge keeps ZXing quick enough for a scan loop while keeping EAN bars
    // sharp enough to read.
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = this.canvas;
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return [];
    try {
      context.drawImage(source, 0, 0, w, h);
      const luminance = new HTMLCanvasElementLuminanceSource(canvas);
      const bitmap = new BinaryBitmap(new HybridBinarizer(luminance));
      const result = this.reader.decodeWithState(bitmap);
      if (!result) return [];
      return [
        {
          rawValue: result.getText(),
          format: NAMES[result.getBarcodeFormat()] || "unknown",
          boundingBox: null,
          cornerPoints: [],
        },
      ];
    } catch (error) {
      // NotFoundException is the normal case between frames.
      return [];
    } finally {
      this.reader.reset();
    }
  }
}

export function installBarcodeDetector(scope = window) {
  // Keep a real native implementation when the device WebView has one.
  if (typeof scope.BarcodeDetector === "function") return false;
  scope.BarcodeDetector = ZxingBarcodeDetector;
  return true;
}
