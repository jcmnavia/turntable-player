/**
 * The pure part of the house engine: reads a decoded track as a stylus reads a groove, at any
 * speed and in either direction. No Web Audio here, so it is tested in Node.
 */

export interface Voice {
  /** One Float32Array per channel (1 or 2), all the same length. */
  channels: Float32Array[];
  /** Sample rate of that data. */
  sampleRate: number;
  /** Read position in frames of the data, fractional. */
  position: number;
  /** Needle down. */
  engaged: boolean;
  /** Fade gain 0..1: ramps to 1 while engaged, to 0 while not. */
  gain: number;
}

export const FADE_SECONDS = 0.005;

/** At this speed or slower, either way, the platter counts as standing still. */
export const STOPPED_RATE = 0.02;

export function createVoice(channels: Float32Array[], sampleRate: number): Voice {
  return {channels, sampleRate, position: 0, engaged: false, gain: 0};
}

function at(data: Float32Array, index: number): number {
  return index >= 0 && index < data.length ? data[index] : 0;
}

/** 4-point Catmull-Rom (cubic Hermite) value of `data` at a fractional frame. */
function interpolate(data: Float32Array, position: number): number {
  const i = Math.floor(position);
  const t = position - i;
  const p0 = at(data, i - 1);
  const p1 = at(data, i);
  const p2 = at(data, i + 1);
  const p3 = at(data, i + 2);
  return (
    p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
  );
}

/**
 * Renders `outL.length` frames. `rate` is the playback rate relative to real time, one value
 * for the block or one per frame; negative plays backwards. Returns true when the read
 * position reached the end of the data going forwards during this block.
 */
export function renderVoice(
  voice: Voice,
  outL: Float32Array,
  outR: Float32Array,
  rate: number | Float32Array,
  outputSampleRate: number,
): boolean {
  const left = voice.channels[0];
  const right = voice.channels[1] ?? left;
  const last = left.length - 1;
  const fade = 1 / (FADE_SECONDS * outputSampleRate);
  const ratio = voice.sampleRate / outputSampleRate;
  let ended = false;

  for (let n = 0; n < outL.length; n++) {
    outL[n] = interpolate(left, voice.position) * voice.gain;
    outR[n] = interpolate(right, voice.position) * voice.gain;

    voice.gain = voice.engaged ? Math.min(1, voice.gain + fade) : Math.max(0, voice.gain - fade);

    const step = (typeof rate === 'number' ? rate : rate[n]) * ratio;
    voice.position = Math.max(0, voice.position + step);
    if (voice.position >= last) {
      voice.position = last;
      // Only a needle that is down, and moving forwards, has a track to finish.
      if (voice.engaged && step > 0) {
        voice.engaged = false;
        ended = true;
      }
    }
  }
  return ended;
}
