import type {Ctx2D} from './index';

/** System stacks only: nothing to load before the first draw. */
export const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";
export const CONDENSED = "'Avenir Next Condensed', 'Arial Narrow', 'Helvetica Neue', sans-serif";
export const SERIF = "Georgia, 'Times New Roman', serif";
export const TYPEWRITER = "'Courier New', Courier, monospace";

export const condensed = (px: number) => `600 ${px}px ${CONDENSED}`;
export const bold = (px: number) => `bold ${px}px ${SANS}`;
export const plain = (px: number) => `${px}px ${SANS}`;

/** Printing ink on white and light paper. */
export const INK = '#1c1a18';

const DARK = '#111111';
const LIGHT = '#f7f3ea';

function channels(hex: string): number[] {
  const digits = hex.slice(1);
  const long = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  return [0, 2, 4].map((at) => parseInt(long.slice(at, at + 2), 16));
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}

/** The dark or the light ink, whichever reads better on `hex`. */
export function contrastOn(hex: string): string {
  return contrast(hex, DARK) >= contrast(hex, LIGHT) ? DARK : LIGHT;
}

/** `hex` mixed towards white (`amount` > 0) or black (< 0), `amount` in -1..1. */
export function shade(hex: string, amount: number): string {
  const by = Math.max(-1, Math.min(1, amount));
  const towards = by > 0 ? 255 : 0;
  const mixed = channels(hex).map((c) => Math.round(c + (towards - c) * Math.abs(by)));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The largest whole-pixel size from `maxSize` down at which `text` is no wider than `maxWidth`,
 * or `minSize` when none is. Leaves `ctx.font` set to the size returned.
 */
export function fitText(
  ctx: Ctx2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  font: (size: number) => string,
): number {
  for (let size = Math.floor(maxSize); size > minSize; size--) {
    ctx.font = font(size);
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  ctx.font = font(minSize);
  return minSize;
}

/** `text`, or as much of it as fits `maxWidth` at the current font, ending in an ellipsis. */
export function ellipsise(ctx: Ctx2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = [...text];
  let cut: string;
  do {
    chars.pop();
    cut = `${chars.join('').trimEnd()}…`;
  } while (chars.length > 0 && ctx.measureText(cut).width > maxWidth);
  return cut;
}

/** One line of type, shrunk from `maxSize` towards `minSize` and then cut to fit `maxWidth`. */
export function drawFitted(
  ctx: Ctx2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  font: (size: number) => string,
): void {
  fitText(ctx, text, maxWidth, maxSize, Math.round(minSize), font);
  ctx.fillText(ellipsise(ctx, text, maxWidth), x, y);
}

const oneSpaced = (text: string) => text.trim().replace(/\s+/g, ' ');

/** Greedy word wrap at the current font. What does not fit ends in an ellipsis. */
export function wrapLines(ctx: Ctx2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of oneSpaced(text).split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(longer).width <= maxWidth) {
      line = longer;
    } else {
      lines.push(line);
      line = word;
    }
  }
  lines.push(line);
  if (lines.length > maxLines) lines.push(lines.splice(maxLines - 1).join(' '));
  return lines.map((each) => ellipsise(ctx, each, maxWidth));
}

/** `wrapLines` at the largest size from `maxSize` down at which nothing has to be cut. */
export function fitLines(
  ctx: Ctx2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  maxSize: number,
  minSize: number,
  font: (size: number) => string,
): {size: number; lines: string[]} {
  for (let size = Math.floor(maxSize); size > minSize; size--) {
    ctx.font = font(size);
    const lines = wrapLines(ctx, text, maxWidth, maxLines);
    if (lines.join(' ') === oneSpaced(text)) return {size, lines};
  }
  ctx.font = font(minSize);
  return {size: minSize, lines: wrapLines(ctx, text, maxWidth, maxLines)};
}

/**
 * Letter-spaced type, to be drawn letter by letter: `x` is the middle of each one from the
 * left end. `tracking` is the space between letters as a fraction of the size. The type shrinks
 * from `maxSize` to fit `maxWidth`, and at `minSize` loses letters for an ellipsis.
 */
export function spacedLetters(
  ctx: Ctx2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  tracking: number,
  font: (size: number) => string,
): {size: number; width: number; letters: {char: string; x: number}[]} {
  const set = (chars: string[], size: number) => {
    ctx.font = font(size);
    let end = -tracking * size;
    const letters = chars.map((char) => {
      const width = ctx.measureText(char).width;
      const x = end + tracking * size + width / 2;
      end = x + width / 2;
      return {char, x};
    });
    return {size, width: end, letters};
  };

  let chars = [...text];
  let size = Math.floor(maxSize);
  let spaced = set(chars, size);
  while (spaced.width > maxWidth && size > minSize) spaced = set(chars, --size);
  while (spaced.width > maxWidth && chars.length > 1) {
    chars = [...chars.slice(0, chars.at(-1) === '…' ? -2 : -1), '…'];
    spaced = set(chars, size);
  }
  return spaced;
}

/** Running time as `m:ss`. */
export function formatDuration(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** 32-bit FNV-1a, so that a record's variations follow from its id. */
export function hash(id: string): number {
  let value = 0x811c9dc5;
  for (let at = 0; at < id.length; at++) {
    value = Math.imul(value ^ id.charCodeAt(at), 0x01000193);
  }
  return value >>> 0;
}

/** Mulberry32: numbers from 0 to 1, the same for the same seed. */
export function prng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
