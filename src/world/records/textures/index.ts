/** Anything with the 2D drawing calls: a canvas context, or a recording fake in tests. */
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export {drawBackCover, drawFrontCover, drawSpine} from './covers';
export {grooveProfile} from './grooves';
export {drawLabel} from './label';
export {drawDivider, drawPaperSleeve} from './sleeve';
