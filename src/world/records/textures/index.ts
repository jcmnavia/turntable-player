import type {RecordArt} from '../../types';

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

export {grooveProfile} from './grooves';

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
