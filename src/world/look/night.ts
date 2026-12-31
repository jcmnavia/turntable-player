import {createPhysicalLook, type Mood} from './studio';
import type {FullLook} from './types';

/** The same room after dark: moonlight, the lamp as the main light, the deck's lights glowing. */
const NIGHT: Mood = {
  id: 'night',
  background: '#07070c',
  exposure: 0.95,
  environment: 0.06,
  sky: {above: '#27314f', below: '#0c0a10', intensity: 0.35},
  sun: {color: '#8fa8ff', intensity: 0.35},
  lamp: {color: '#ffae5e', gain: 2.6, reach: 4, shadow: {mapSize: 1024, bias: -0.002}},
  deckLights: 1.6,
  glow: 1.6,
  bloom: {strength: 0.55, radius: 0.7, threshold: 0.75},
  vignette: 0.55,
};

export function createNightLook(): FullLook {
  return createPhysicalLook(NIGHT);
}
