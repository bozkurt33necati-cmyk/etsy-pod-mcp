export interface RemoveBackgroundOptions {
  /** Background colour as [r, g, b]. Detected from the image corners when omitted. */
  color?: [number, number, number];
  /** 0-100: how far a pixel's colour may differ from the background and still count as background. */
  tolerance: number;
}

export interface RemoveBackgroundResult {
  color: [number, number, number] | null;
  removedPixels: number;
}

type Rgb = [number, number, number];

export function parseHexColor(hex: string): Rgb {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!match) throw new Error(`"${hex}" is not a 6-digit hex colour such as #ffffff.`);
  return [parseInt(match[1] as string, 16), parseInt(match[2] as string, 16), parseInt(match[3] as string, 16)];
}

/**
 * Makes the background transparent by flood-filling inwards from the image border, so colours that
 * match the background but sit inside the artwork (white eyes, white text) are kept.
 * Works on solid-colour backgrounds; photos and gradients need an ML tool instead.
 * Edits `data` (RGBA, 4 bytes per pixel) in place.
 */
export function removeBackground(
  data: Uint8Array,
  width: number,
  height: number,
  options: RemoveBackgroundOptions,
): RemoveBackgroundResult {
  const total = width * height;
  const tol = Math.round(options.tolerance * 2.55);
  const isTransparent = (i: number) => (data[i * 4 + 3] as number) <= 16;

  const corners = [0, width - 1, total - width, total - 1];
  let color = options.color ?? null;
  if (!color) {
    const opaque = corners.filter((i) => !isTransparent(i));
    if (opaque.length === 0) return { color: null, removedPixels: 0 }; // already transparent
    const near = (a: number, b: number, limit: number) =>
      Math.max(
        Math.abs((data[a * 4] as number) - (data[b * 4] as number)),
        Math.abs((data[a * 4 + 1] as number) - (data[b * 4 + 1] as number)),
        Math.abs((data[a * 4 + 2] as number) - (data[b * 4 + 2] as number)),
      ) <= limit;
    const best = opaque
      .map((candidate) => ({ candidate, votes: corners.filter((i) => !isTransparent(i) && near(candidate, i, Math.max(tol, 8))).length }))
      .sort((a, b) => b.votes - a.votes)[0] as { candidate: number; votes: number };
    if (best.votes < 3) {
      throw new Error(
        "The image corners have different colours, so the background cannot be detected. " +
          "Pass background_color (for example #ffffff) or use a tool that supports photo backgrounds.",
      );
    }
    color = [data[best.candidate * 4] as number, data[best.candidate * 4 + 1] as number, data[best.candidate * 4 + 2] as number];
  }
  const [br, bg, bb] = color;

  const matches = (i: number, limit: number) =>
    isTransparent(i) ||
    Math.max(
      Math.abs((data[i * 4] as number) - br),
      Math.abs((data[i * 4 + 1] as number) - bg),
      Math.abs((data[i * 4 + 2] as number) - bb),
    ) <= limit;

  const visited = new Uint8Array(total);
  const stack = new Int32Array(total);
  let top = 0;
  const push = (i: number) => {
    if (!visited[i] && matches(i, tol)) {
      visited[i] = 1;
      stack[top++] = i;
    }
  };
  for (let x = 0; x < width; x++) {
    push(x);
    push(total - width + x);
  }
  for (let y = 0; y < height; y++) {
    push(y * width);
    push(y * width + width - 1);
  }

  let removed = 0;
  while (top > 0) {
    const i = stack[--top] as number;
    data[i * 4 + 3] = 0;
    removed++;
    const x = i % width;
    if (x > 0) push(i - 1);
    if (x < width - 1) push(i + 1);
    if (i >= width) push(i - width);
    if (i < total - width) push(i + width);
  }

  // One pass over pixels that touch the removed area and are only slightly further from the
  // background colour: clears the anti-aliased fringe that would otherwise print as a halo.
  const fringeLimit = Math.round(tol * 2.5);
  const touchesRemoved = (i: number) => {
    const x = i % width;
    return (
      (x > 0 && visited[i - 1] === 1) ||
      (x < width - 1 && visited[i + 1] === 1) ||
      (i >= width && visited[i - width] === 1) ||
      (i < total - width && visited[i + width] === 1)
    );
  };
  const fringe: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!visited[i] && touchesRemoved(i) && matches(i, fringeLimit)) fringe.push(i);
  }
  for (const i of fringe) {
    data[i * 4 + 3] = 0;
    removed++;
  }

  return { color, removedPixels: removed };
}

/** Bounding box of pixels that are not fully transparent, or null when there are none. */
export function opaqueBounds(data: Uint8Array, width: number, height: number) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if ((data[(row + x) * 4 + 3] as number) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}
