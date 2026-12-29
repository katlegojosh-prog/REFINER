/** Resize and compress one pack-label photo on the phone before upload. */

const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_INPUT_SIDE = 12_000;
const MAX_DATA_URL_BYTES = 400 * 1024;

const STEPS: readonly { side: number; quality: number }[] = [
  { side: 1280, quality: 0.75 },
  { side: 1024, quality: 0.65 },
  { side: 800, quality: 0.55 },
];

function isImage(file: Blob): boolean {
  return typeof file.type === "string" && file.type.startsWith("image/");
}

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Math.floor((base64.length * 3) / 4);
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file is not an image."));
    };
    image.src = url;
  });
}

function fitSide(
  width: number,
  height: number,
  maxSide: number,
): { width: number; height: number } {
  const scale = Math.min(maxSide / width, maxSide / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function render(image: HTMLImageElement, side: number, quality: number): string {
  const { width, height } = fitSide(image.width, image.height, side);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot resize photos.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

/** Returns a JPEG data URL small enough for mobile data, kept legible for text. */
export async function compressPackPhoto(file: Blob): Promise<string> {
  if (!isImage(file)) throw new Error("That file is not an image.");
  if (typeof file.size === "number" && file.size > MAX_INPUT_BYTES) {
    throw new Error("That photo is too large. Take a new photo.");
  }

  const image = await loadImage(file);
  if (image.width > MAX_INPUT_SIDE || image.height > MAX_INPUT_SIDE) {
    throw new Error("That photo is too large. Take a new photo.");
  }

  let last = "";
  for (const step of STEPS) {
    last = render(image, step.side, step.quality);
    if (dataUrlBytes(last) <= MAX_DATA_URL_BYTES) return last;
  }
  throw new Error("That photo is still too large. Take a closer photo.");
}
