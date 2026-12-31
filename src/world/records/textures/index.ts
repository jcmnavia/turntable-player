import type {SideLayout} from '../../../sim/types';
import type {GrooveProfile, RecordArt} from '../../types';

/** Anything with the 2D drawing calls: a canvas context, or a recording fake in tests. */
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * The centre label of a record, drawn to fill a square of `size` pixels (the label is the
 * circle inscribed in it). Artist, title, side letter, speed, the side's track list, in the
 * record's palette. Our own design: no real label's name, logo or layout.
 */
export function drawLabel(_ctx: Ctx2D, _size: number, _art: RecordArt): void {
  throw new Error('not implemented');
}

/**
 * How grooved the surface is at each radius, for the vinyl material: `steps` values from the
 * label edge (index 0) to the disc edge (last). Bands are grooved (around 200, with a fine
 * ripple so they are not flat), gaps and the lead-in and run-out are smooth (around 40) with a
 * few single spiral lines.
 */
export function grooveProfile(_layout: SideLayout, _steps = 2048): GrooveProfile {
  throw new Error('not implemented');
}

/** A generated front cover for a jacket, `size` pixels square, used until real art loads. */
export function drawFrontCover(_ctx: Ctx2D, _size: number, _art: RecordArt): void {
  throw new Error('not implemented');
}

/** The back of the jacket: both sides' track lists with running times, credits, the year. */
export function drawBackCover(_ctx: Ctx2D, _size: number, _art: RecordArt): void {
  throw new Error('not implemented');
}

/** The spine: artist and title along a strip `width` by `height` pixels (width is the long side). */
export function drawSpine(_ctx: Ctx2D, _width: number, _height: number, _art: RecordArt): void {
  throw new Error('not implemented');
}

/** The printed face of a 78's paper sleeve, `size` pixels square: kraft paper, period type. */
export function drawPaperSleeve(_ctx: Ctx2D, _size: number, _art: RecordArt): void {
  throw new Error('not implemented');
}

/** The tab of a crate divider with the genre's name, `width` by `height` pixels. */
export function drawDivider(_ctx: Ctx2D, _width: number, _height: number, _label: string): void {
  throw new Error('not implemented');
}
