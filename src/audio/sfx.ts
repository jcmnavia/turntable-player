import type {Sfx} from './types';

/**
 * Synthesised mechanical sounds, routed into `destination`. `context` may be null before the
 * engine is unlocked: every call is then a no-op, and `attach` supplies the context later.
 */
export function createSfx(): Sfx & {
  attach(context: AudioContext, destination: AudioNode): void;
} {
  throw new Error('not implemented');
}
