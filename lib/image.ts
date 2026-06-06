"use client";

/**
 * Client-side image compression for OCR (02-TRD §4/§6 — "always compress before
 * upload; never ship raw screenshots over the wire"). Scales the long edge down
 * to `maxEdge` and re-encodes as JPEG, which cuts vision cost and bandwidth and
 * speeds the scan. Browser-only (uses canvas).
 */
export interface CompressedImage {
  /** Base64 WITHOUT the `data:` prefix — ready for the API's inline image field. */
  base64: string;
  mimeType: string;
}

/** Scale (down only) so the longest edge is at most `maxEdge`. */
function fitWithin(w: number, h: number, maxEdge: number): { width: number; height: number } {
  const longest = Math.max(w, h);
  if (longest <= maxEdge) return { width: w, height: h };
  const scale = maxEdge / longest;
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to the <img> path (some formats/SVGs)
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not load image"));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function dimensions(src: ImageBitmap | HTMLImageElement): { w: number; h: number } {
  return src instanceof HTMLImageElement
    ? { w: src.naturalWidth, h: src.naturalHeight }
    : { w: src.width, h: src.height };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result);
      resolve(dataUrl.slice(dataUrl.indexOf(",") + 1)); // strip "data:...;base64,"
    };
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(blob);
  });
}

/** Compress to ≤ maxEdge px on the long side, JPEG at `quality`. */
export async function compressImage(
  file: Blob,
  maxEdge = 1600,
  quality = 0.7,
): Promise<CompressedImage> {
  const source = await loadBitmap(file);
  const { w, h } = dimensions(source);
  const { width, height } = fitWithin(w, h, maxEdge);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");
  ctx.drawImage(source, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality),
  );
  if (!blob) throw new Error("Could not compress image");

  return { base64: await blobToBase64(blob), mimeType: "image/jpeg" };
}
