import {BAND_GAP, FORMATS} from './constants';
import {clamp} from './springs';
import type {GroovePosition, RecordFormat, SideLayout} from './types';

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/**
 * Lays the tracks of one side out as bands between the format's `firstRadius` and `lastRadius`.
 *
 * Each band's width is proportional to its duration, after taking `BAND_GAP` between
 * neighbours out of the span. Bands are ordered from the edge inwards and never overlap.
 * A side with no tracks has no bands. Durations of 0 or less count as 1 second.
 */
export function layoutSide(format: RecordFormat, durations: readonly number[]): SideLayout {
  const {firstRadius, lastRadius} = FORMATS[format];
  const times = durations.map((duration) => (duration > 0 ? duration : 1));
  const total = sum(times);
  const usable = firstRadius - lastRadius - BAND_GAP * (times.length - 1);
  let start = firstRadius;
  const bands = times.map((time) => {
    const band = {start, end: start - (usable * time) / total};
    start = band.end - BAND_GAP;
    return band;
  });
  return {format, bands, durations: times};
}

/**
 * Where `radius` falls on the side. Boundaries, from the edge inwards:
 * above `outerRadius` is `outside`; down to the first band's start is `leadIn`; inside a band
 * is `band` with `fraction` 0 at its start and 1 at its end; between two bands is `gap` with
 * `next` the band further in; below the last band down to `labelRadius` is `runOut`; below
 * that is `label`. A side with no bands is `leadIn` down to `runOutRadius`, then `runOut`.
 */
export function locate(layout: SideLayout, radius: number): GroovePosition {
  const {outerRadius, runOutRadius, labelRadius} = FORMATS[layout.format];
  const {bands} = layout;
  if (radius > outerRadius) return {zone: 'outside'};
  const inLeadIn = bands.length > 0 ? radius > bands[0].start : radius >= runOutRadius;
  if (inLeadIn) return {zone: 'leadIn'};
  // The first band, from the edge inwards, that ends at or inside this radius.
  const band = bands.findIndex(({end}) => radius >= end);
  if (band >= 0) {
    const {start, end} = bands[band];
    if (radius > start) return {zone: 'gap', next: band};
    return {zone: 'band', band, fraction: (start - radius) / (start - end)};
  }
  return radius >= labelRadius ? {zone: 'runOut'} : {zone: 'label'};
}

/** Radius of the point `fraction` (clamped to 0..1) through band `band`. */
export function radiusOf(layout: SideLayout, band: number, fraction: number): number {
  const found = layout.bands[band];
  if (!found) throw new RangeError(`This side has no band ${band}`);
  const t = clamp(fraction, 0, 1);
  // Written this way so that 0 and 1 give the band's own edges exactly.
  return found.start * (1 - t) + found.end * t;
}

/**
 * Splits an album's track durations into two sides of running time as equal as possible while
 * keeping the order: returns the number of tracks on side A (at least 1 when there are two or
 * more tracks, and never all of them).
 */
export function splitSides(durations: readonly number[]): number {
  const total = sum(durations);
  let onSideA = Math.min(durations.length, 1);
  let smallest = Infinity;
  let played = 0;
  for (let count = 1; count < durations.length; count++) {
    played += durations[count - 1];
    const difference = Math.abs(played - (total - played));
    if (difference < smallest) {
      smallest = difference;
      onSideA = count;
    }
  }
  return onSideA;
}
