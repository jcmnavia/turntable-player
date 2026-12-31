/** Surface noise: the sound of the groove itself under the stylus. */

import {STOPPED_RATE} from './platterDsp';

const LOOP_SECONDS = 4;
const LOOP_SEED = 78;
const HISS_COEFFICIENT = 0.15;
const HISS_AMPLITUDE = 0.03;
const POPS_PER_SECOND = 6;
/** Time constant of a pop's decay: after 1.5 ms about 5 % of it is left. */
const POP_DECAY_SECONDS = 0.0005;

/** A small seeded generator of numbers in [0, 1). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Renders `seconds` of stereo surface noise at `sampleRate`: steady hiss plus sparse pops. Pure and deterministic for a given seed. */
export function renderCrackle(
  seconds: number,
  sampleRate: number,
  seed: number,
): [Float32Array, Float32Array] {
  const random = mulberry32(seed);
  const length = Math.round(seconds * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const decay = Math.exp(-1 / (POP_DECAY_SECONDS * sampleRate));
  const chance = POPS_PER_SECOND / sampleRate;
  let hissL = 0;
  let hissR = 0;
  let popL = 0;
  let popR = 0;

  for (let i = 0; i < length; i++) {
    hissL += HISS_COEFFICIENT * (random() * 2 - 1 - hissL);
    hissR += HISS_COEFFICIENT * (random() * 2 - 1 - hissR);
    if (random() < chance) {
      const pop = (0.2 + 0.7 * random()) * (random() < 0.5 ? -1 : 1);
      popL += pop * (0.3 + 0.7 * random());
      popR += pop * (0.3 + 0.7 * random());
    }
    left[i] = Math.max(-1, Math.min(1, hissL * HISS_AMPLITUDE + popL));
    right[i] = Math.max(-1, Math.min(1, hissR * HISS_AMPLITUDE + popR));
    popL *= decay;
    popR *= decay;
  }
  return [left, right];
}

export interface Crackle {
  readonly output: AudioNode;
  set(surface: {level: number; contact: boolean; rate: number}): void;
  dispose(): void;
}

/** A loop of surface noise that runs all the time and is heard while the stylus is in a moving groove. */
export function createCrackle(context: AudioContext): Crackle {
  const noise = renderCrackle(LOOP_SECONDS, context.sampleRate, LOOP_SEED);
  const buffer = context.createBuffer(2, noise[0].length, context.sampleRate);
  noise.forEach((samples, channel) => buffer.getChannelData(channel).set(samples));

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const output = context.createGain();
  output.gain.value = 0;
  source.connect(output);
  source.start();

  return {
    output,
    set({level, contact, rate}) {
      const speed = Math.abs(rate);
      source.playbackRate.value = Math.max(0.05, speed);
      const gain = contact && speed > STOPPED_RATE ? level : 0;
      output.gain.setTargetAtTime(gain, context.currentTime, 0.01);
    },
    dispose() {
      source.stop();
      source.disconnect();
      output.disconnect();
    },
  };
}
