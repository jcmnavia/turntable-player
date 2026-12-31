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
/** The share of the largest size a subject may be shown at for a place in the middle. */
const CENTRAL = 0.8;
/** Two sizes this close, as a share of the larger, are the same size to the eye. */
const SAME = 0.95;

/**
 * The part of a `width` by `height` screen, clear of every obstacle, in which a subject `aspect`
 * times as wide as it is high can be shown largest. A part that holds the middle of the screen
 * is taken first if it shows the subject at four fifths of that size or more: a little smaller
 * and in the middle looks better than pushed into a corner. When the interface leaves next to
 * nothing, it is the whole screen: a subject half covered beats one the size of a stamp.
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

  const anywhere = largest(width, height, blocks, aspect, false);
  const central = largest(width, height, blocks, aspect, true);
  const best = central.size >= anywhere.size * CENTRAL ? central.area : anywhere.area;

  const tooSmall =
    best.right - best.left < width * LEAST.width || best.bottom - best.top < height * LEAST.height;
  return tooSmall ? whole : best;
}

/**
 * The free rectangle that shows the subject largest, and the width it shows it at. Of those
 * that show it at much the same size (`SAME`), the roomiest: a subject a hair larger is not
 * worth a squeeze. With `central`, only rectangles that hold the middle of the screen count.
 * `size` is 0 when there is none.
 */
function largest(
  width: number,
  height: number,
  blocks: readonly ScreenRect[],
  aspect: number,
  central: boolean,
): {area: ScreenRect; size: number} {
  // The best free rectangle has each edge on the screen's edge or on an obstacle's.
  const xs = [...new Set([0, width, ...blocks.flatMap((o) => [o.left, o.right])])].sort(byValue);
  const ys = [...new Set([0, height, ...blocks.flatMap((o) => [o.top, o.bottom])])].sort(byValue);

  /** Calls `each` with every free rectangle that shows the subject at `least` or more. */
  const search = (least: () => number, each: (area: ScreenRect, size: number) => void): void => {
    for (let l = 0; l < xs.length; l++) {
      for (let r = xs.length - 1; r > l; r--) {
        const left = xs[l]!;
        const right = xs[r]!;
        // Narrower ones on this side can only show it smaller.
        if (right - left < least()) break;
        if (central && (left > width / 2 || right < width / 2)) continue;
        for (let t = 0; t < ys.length; t++) {
          for (let b = ys.length - 1; b > t; b--) {
            const top = ys[t]!;
            const bottom = ys[b]!;
            // The width of the largest subject that fits; lower ones on this side fit less.
            const size = Math.min(right - left, (bottom - top) * aspect);
            if (size < least()) break;
            if (central && (top > height / 2 || bottom < height / 2)) continue;
            const area = {left, top, right, bottom};
            if (!blocks.some((o) => overlaps(o, area))) each(area, size);
          }
        }
      }
    }
  };

  let size = 0;
  search(
    () => size,
    (_, found) => (size = Math.max(size, found)),
  );

  let area = {left: 0, top: 0, right: width, bottom: height};
  let room = 0;
  search(
    () => size * SAME,
    (found) => {
      const its = (found.right - found.left) * (found.bottom - found.top);
      if (its <= room) return;
      area = found;
      room = its;
    },
  );
  return {area, size};
}

const byValue = (a: number, b: number): number => a - b;

function overlaps(a: ScreenRect, b: ScreenRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
