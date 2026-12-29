/** Resize and compress a picked photo before it is saved. */

const MAX_INPUT_BYTES = 10 * 1024 * 1024;
const MAX_INPUT_SIDE = 8000;
const FIRST_SIDE = 160;
const FIRST_QUALITY = 0.65;
const SECOND_SIDE = 120;
const SECOND_QUALITY = 0.5;
const MAX_DATA_URL_BYTES = 60 * 1024;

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

function fitSide(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(maxSide / width, maxSide / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function render(image: HTMLImageElement, maxSide: number, quality: number): string {
  const { width, height } = fitSide(image.width, image.height, maxSide);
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

export async function resizePhoto(file: Blob): Promise<string> {
  if (!isImage(file)) {
    throw new Error("That file is not an image.");
  }
  if (typeof file.size === "number" && file.size > MAX_INPUT_BYTES) {
    throw new Error("That photo is too large.");
  }

  const image = await loadImage(file);
  if (image.width > MAX_INPUT_SIDE || image.height > MAX_INPUT_SIDE) {
    throw new Error("That photo is too large.");
  }

  const first = render(image, FIRST_SIDE, FIRST_QUALITY);
  if (dataUrlBytes(first) <= MAX_DATA_URL_BYTES) return first;

  const second = render(image, SECOND_SIDE, SECOND_QUALITY);
  if (dataUrlBytes(second) <= MAX_DATA_URL_BYTES) return second;

  throw new Error("That photo is still too large. Pick a smaller one.");
}

export const resizeImage = resizePhoto;
export const compressPhoto = resizePhoto;
export const resizeImageToDataUrl = resizePhoto;

export default resizePhoto;