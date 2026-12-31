import type {AudioEngine} from './types';

/** The one audio engine of the page. Nothing touches Web Audio until `unlock` is called. */
export function createAudioEngine(): AudioEngine {
  throw new Error('not implemented');
}
