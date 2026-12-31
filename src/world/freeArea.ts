/** A rectangle of the screen in CSS pixels, its edges measured from the screen's top left corner. */
export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Room kept between a subject and the interface beside it, in pixels. */
const MARGIN = 8;
/** A free part smaller than these shares of the screen is not worth squeezing a subject into. */
const LEAST = {width: 0.3, height: 0.15};

/**
 * The part of a `width` by `height` screen, clear of every obstacle, in which a subject `aspect`
 * times as wide as it is high can be shown largest. When the interface leaves next to nothing,
 * it is the whole screen: a subject half covered beats one the size of a stamp.
 */
export function freeArea(
  width: number,
  height: number,
  obstacles: readonly ScreenRect[],
  aspect: number,
): ScreenRect {
  const whole = {left: 0, top: 0, right: width, bottom: height};
  // Each obstacle with its margin, cut down to the screen.
  const blocks = obstacles
    .filter((o) => o.right > o.left && o.bottom > o.top)
    .map((o) => ({
      left: Math.max(0, o.left - MARGIN),
      top: Math.max(0, o.top - MARGIN),
      right: Math.min(width, o.right + MARGIN),
      bottom: Math.min(height, o.bottom + MARGIN),
    }))
    .filter((o) => o.right > o.left && o.bottom > o.top);
  if (blocks.length === 0) return whole;

  // The best free rectangle has each edge on the screen's edge or on an obstacle's.
  const xs = [...new Set([0, width, ...blocks.flatMap((o) => [o.left, o.right])])].sort(byValue);
  const ys = [...new Set([0, height, ...blocks.flatMap((o) => [o.top, o.bottom])])].sort(byValue);

  let best = whole;
  let bestSize = 0;
  let bestArea = 0;
  for (let l = 0; l < xs.length; l++) {
    for (let r = xs.length - 1; r > l; r--) {
      const left = xs[l]!;
      const right = xs[r]!;
      // Narrower ones on this side can only do worse once the width is what limits the subject.
      if (right - left < bestSize) break;
      for (let t = 0; t < ys.length; t++) {
        for (let b = ys.length - 1; b > t; b--) {
          const top = ys[t]!;
          const bottom = ys[b]!;
          // The width of the largest subject that fits.
          const size = Math.min(right - left, (bottom - top) * aspect);
          if (size < bestSize) break;
          const area = (right - left) * (bottom - top);
          if (size === bestSize && area <= bestArea) continue;
          const candidate = {left, top, right, bottom};
          if (blocks.some((o) => overlaps(o, candidate))) continue;
          best = candidate;
          bestSize = size;
          bestArea = area;
        }
      }
    }
  }

  const tooSmall =
    best.right - best.left < width * LEAST.width || best.bottom - best.top < height * LEAST.height;
  return tooSmall ? whole : best;
}

const byValue = (a: number, b: number): number => a - b;

function overlaps(a: ScreenRect, b: ScreenRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
