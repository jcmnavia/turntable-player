import type {CatalogRecord} from '../../src/data/types';
import {hash} from './hash';

export type Palette = CatalogRecord['cover']['palette'];

type Rgb = [number, number, number];

const LIGHT = '#f1ece2';
const DARK = '#1b1820';
/** Two colours closer than this (Euclidean distance in RGB) read as the same one. */
const APART = 60;

function hex(rgb: Rgb): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

function distance(a: Rgb, b: Rgb): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** HSL saturation, counting for less when the colour is very dark or very light. */
function vividness(rgb: Rgb): number {
  const max = Math.max(...rgb) / 255;
  const min = Math.min(...rgb) / 255;
  if (max === min) return 0;
  const lightness = (max + min) / 2;
  const saturation = (max - min) / (1 - Math.abs(2 * lightness - 1));
  return saturation * (lightness >= 0.25 && lightness <= 0.75 ? 1 : 0.4);
}

/** Relative luminance of an sRGB colour, 0 to 1. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Hue in degrees, saturation and lightness from 0 to 1. */
function fromHsl(hue: number, saturation: number, lightness: number): Rgb {
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return 255 * (lightness - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

/** Colours grouped to 16 levels per channel, the most frequent first, each with its average. */
function buckets(pixels: Uint8Array): {colour: Rgb; share: number}[] {
  const sums = new Map<number, {count: number; total: Rgb}>();
  for (let i = 0; i < pixels.length; i += 3) {
    const [r, g, b] = pixels.subarray(i, i + 3);
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const {count, total} = sums.get(key) ?? {count: 0, total: [0, 0, 0]};
    sums.set(key, {count: count + 1, total: [total[0] + r, total[1] + g, total[2] + b]});
  }
  return [...sums.values()]
    .sort((a, b) => b.count - a.count)
    .map(({count, total}) => ({
      colour: [total[0] / count, total[1] / count, total[2] / count],
      share: count / (pixels.length / 3),
    }));
}

/** Dominant, secondary and accent colour of a picture given as RGB triples. */
export function palette(pixels: Uint8Array): Palette {
  const found = buckets(pixels);
  const dominant = found[0].colour;

  let secondary = dominant.map((channel) => channel * 0.65) as Rgb;
  let furthest = APART;
  for (const {colour, share} of found) {
    if (share >= 0.03 && distance(colour, dominant) > furthest) {
      secondary = colour;
      furthest = distance(colour, dominant);
    }
  }

  const [accent] = found
    .filter(
      ({colour, share}) =>
        share >= 0.01 && [dominant, secondary].every((other) => distance(colour, other) >= APART),
    )
    .map(({colour}) => colour)
    .sort((a, b) => vividness(b) - vividness(a));

  const fallback = luminance(dominant) < 0.35 ? LIGHT : DARK;
  return [hex(dominant), hex(secondary), accent ? hex(accent) : fallback];
}

/** The colours of an album whose cover cannot be read: always the same ones for the same id. */
export function fallbackPalette(id: string): Palette {
  const hue = hash(id) % 360;
  return [hex(fromHsl(hue, 0.45, 0.3)), hex(fromHsl(hue + 150, 0.55, 0.55)), LIGHT];
}
