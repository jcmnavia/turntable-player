import type {ViewerPart} from './types';

/** Shows one 3D part alone on a neutral floor. Completed with the world core (task T9). */
export async function showModel(
  _canvas: HTMLCanvasElement,
  _part: Extract<ViewerPart, {kind: 'model'}>,
): Promise<void> {
  throw new Error('not implemented');
}
