import type {GroovePosition, RecordFormat, SideLayout} from './types';

/**
 * Lays the tracks of one side out as bands between the format's `firstRadius` and `lastRadius`.
 *
 * Each band's width is proportional to its duration, after taking `BAND_GAP` between
 * neighbours out of the span. Bands are ordered from the edge inwards and never overlap.
 * A side with no tracks has no bands. Durations of 0 or less count as 1 second.
 */
export function layoutSide(_format: RecordFormat, _durations: readonly number[]): SideLayout {
  throw new Error('not implemented');
}

/**
 * Where `radius` falls on the side. Boundaries, from the edge inwards:
 * above `outerRadius` is `outside`; down to the first band's start is `leadIn`; inside a band
 * is `band` with `fraction` 0 at its start and 1 at its end; between two bands is `gap` with
 * `next` the band further in; below the last band down to `labelRadius` is `runOut`; below
 * that is `label`. A side with no bands is `leadIn` down to `runOutRadius`, then `runOut`.
 */
export function locate(_layout: SideLayout, _radius: number): GroovePosition {
  throw new Error('not implemented');
}

/** Radius of the point `fraction` (clamped to 0..1) through band `band`. */
export function radiusOf(_layout: SideLayout, _band: number, _fraction: number): number {
  throw new Error('not implemented');
}

/**
 * Splits an album's track durations into two sides of running time as equal as possible while
 * keeping the order: returns the number of tracks on side A (at least 1 when there are two or
 * more tracks, and never all of them).
 */
export function splitSides(_durations: readonly number[]): number {
  throw new Error('not implemented');
}
