import { beforeEach, describe, expect, it, vi } from "vitest";

import { resizePhoto } from "./photo";

type MockImage = {
  width: number;
  height: number;
  onload: null | (() => void);
  onerror: null | (() => void);
  src: string;
};

function makeCanvasRecorder() {
  const canvases: Array<{ width: number; height: number }> = [];
  const createElement = vi.fn((tag: string) => {
    if (tag !== "canvas") throw new Error("expected canvas");
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: "",
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      }),
      toDataURL: (_type: string, _quality: number) => "data:image/jpeg;base64,AAAA",
    };
    canvases.push(canvas);
    return canvas;
  });
  return { createElement, canvases };
}

describe("resizePhoto", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the aspect ratio and returns a JPEG data URL", async () => {
    const { createElement, canvases } = makeCanvasRecorder();
    vi.stubGlobal("document", { createElement });

    const imageUrl: MockImage = { width: 320, height: 160, onload: null, onerror: null, src: "" };
    class ImageMock {
      width = 0;
      height = 0;
      onload: null | (() => void) = null;
      onerror: null | (() => void) = null;
      src = "";
      constructor() {
        const image = imageUrl;
        // Return the shared mock instance by copying callbacks later.
        return image as unknown as ImageMock;
      }
    }
    vi.stubGlobal("Image", ImageMock);
    vi.stubGlobal("URL", {
      createObjectURL: () => "blob:mock",
      revokeObjectURL: vi.fn(),
    });

    // Trigger onload after src is set.
    Object.defineProperty(imageUrl, "src", {
      set(value: string) {
        (imageUrl as { _src?: string })._src = value;
        queueMicrotask(() => imageUrl.onload?.());
      },
      get() {
        return (imageUrl as { _src?: string })._src ?? "";
      },
    });

    const file = new File(["x"], "photo.png", { type: "image/png" });
    const result = await resizePhoto(file);

    expect(result).toMatch(/^data:image\/jpeg;base64,/);
    expect(canvases[0]?.width).toBe(160);
    expect(canvases[0]?.height).toBe(80);
  });

  it("re-encodes at 120 px when the first result is over 60 KB", async () => {
    const large = "x".repeat(82 * 1024);
    const small = "data:image/jpeg;base64,AAAA";
    let calls = 0;
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() }),
      toDataURL: () => (calls++ === 0 ? large : small),
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    const imageUrl: MockImage = { width: 320, height: 160, onload: null, onerror: null, src: "" };
    class ImageMock {
      constructor() {
        return imageUrl as unknown as ImageMock;
      }
    }
    vi.stubGlobal("Image", ImageMock);
    vi.stubGlobal("URL", { createObjectURL: () => "blob:mock", revokeObjectURL: vi.fn() });
    Object.defineProperty(imageUrl, "src", {
      set(value: string) {
        (imageUrl as { _src?: string })._src = value;
        queueMicrotask(() => imageUrl.onload?.());
      },
      get() {
        return (imageUrl as { _src?: string })._src ?? "";
      },
    });

    const file = new File(["x"], "photo.png", { type: "image/png" });
    const result = await resizePhoto(file);
    expect(result).toBe(small);
    expect(canvas.width).toBe(120);
    expect(canvas.height).toBe(60);
  });

  it("rejects non-images, huge files and huge dimensions", async () => {
    const badFile = new File(["x"], "note.txt", { type: "text/plain" });
    await expect(resizePhoto(badFile)).rejects.toThrow(/not an image/i);

    const bigFile = new File(["x"], "photo.png", { type: "image/png" });
    Object.defineProperty(bigFile, "size", { value: 11 * 1024 * 1024 });
    await expect(resizePhoto(bigFile)).rejects.toThrow(/too large/i);

    const { createElement } = makeCanvasRecorder();
    vi.stubGlobal("document", { createElement });
    const hugeImage: MockImage = { width: 9000, height: 100, onload: null, onerror: null, src: "" };
    class ImageMock {
      constructor() {
        return hugeImage as unknown as ImageMock;
      }
    }
    vi.stubGlobal("Image", ImageMock);
    vi.stubGlobal("URL", { createObjectURL: () => "blob:mock", revokeObjectURL: vi.fn() });
    Object.defineProperty(hugeImage, "src", {
      set(value: string) {
        (hugeImage as { _src?: string })._src = value;
        queueMicrotask(() => hugeImage.onload?.());
      },
      get() {
        return (hugeImage as { _src?: string })._src ?? "";
      },
    });
    const file = new File(["x"], "photo.png", { type: "image/png" });
    await expect(resizePhoto(file)).rejects.toThrow(/too large/i);
  });

  it("rejects when the second encode is still over 60 KB", async () => {
    const large = "x".repeat(82 * 1024);
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() }),
      toDataURL: () => large,
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    const imageUrl: MockImage = { width: 320, height: 160, onload: null, onerror: null, src: "" };
    class ImageMock {
      constructor() {
        return imageUrl as unknown as ImageMock;
      }
    }
    vi.stubGlobal("Image", ImageMock);
    vi.stubGlobal("URL", { createObjectURL: () => "blob:mock", revokeObjectURL: vi.fn() });
    Object.defineProperty(imageUrl, "src", {
      set(value: string) {
        (imageUrl as { _src?: string })._src = value;
        queueMicrotask(() => imageUrl.onload?.());
      },
      get() {
        return (imageUrl as { _src?: string })._src ?? "";
      },
    });

    const file = new File(["x"], "photo.png", { type: "image/png" });
    await expect(resizePhoto(file)).rejects.toThrow(/still too large/i);
  });
});