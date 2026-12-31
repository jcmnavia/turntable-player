import {describe, expect, it} from 'vitest';
import {createVoice, FADE_SECONDS, renderVoice, type Voice} from './platterDsp';

const OUT = 48000;
const FADE_FRAMES = Math.round(FADE_SECONDS * OUT);

function sine(hz: number, seconds: number, sampleRate = OUT): Float32Array {
  return Float32Array.from(
    {length: Math.round(seconds * sampleRate)},
    (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / sampleRate),
  );
}

const flat = (length: number, value = 0.5) => new Float32Array(length).fill(value);

function needleDown(channels: Float32Array[], sampleRate = OUT, position = 0): Voice {
  const voice = createVoice(channels, sampleRate);
  voice.position = position;
  voice.engaged = true;
  return voice;
}

/** Renders `frames` in blocks of 128, as the worklet does, over outputs that start dirty. */
function play(voice: Voice, frames: number, rate = 1) {
  const left = new Float32Array(frames).fill(9);
  const right = new Float32Array(frames).fill(9);
  let ends = 0;
  for (let at = 0; at < frames; at += 128) {
    const end = Math.min(frames, at + 128);
    if (renderVoice(voice, left.subarray(at, end), right.subarray(at, end), rate, OUT)) ends++;
  }
  return {left, right, ends};
}

function crossings(samples: Float32Array): number {
  let count = 0;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i - 1] < 0 !== samples[i] < 0) count++;
  }
  return count;
}

function largestStep(samples: Float32Array): number {
  let largest = 0;
  for (let i = 1; i < samples.length; i++) {
    largest = Math.max(largest, Math.abs(samples[i] - samples[i - 1]));
  }
  return largest;
}

function largestError(samples: Float32Array, expected: (i: number) => number, from: number) {
  let largest = 0;
  for (let i = from; i < samples.length; i++) {
    largest = Math.max(largest, Math.abs(samples[i] - expected(i)));
  }
  return largest;
}

const loudest = (samples: Float32Array) => largestError(samples, () => 0, 0);

describe('createVoice', () => {
  it('starts at the beginning with the needle up and silent', () => {
    const channels = [flat(10)];
    expect(createVoice(channels, 44100)).toEqual({
      channels,
      sampleRate: 44100,
      position: 0,
      engaged: false,
      gain: 0,
    });
  });
});

describe('renderVoice', () => {
  it('reproduces the input at rate 1 once faded in', () => {
    const data = sine(440, 0.2);
    const {left} = play(needleDown([data]), 4800);
    expect(largestError(left, (i) => data[i], FADE_FRAMES)).toBeLessThan(1e-3);
  });

  it('reads between samples with a cubic Hermite curve, exact on a parabola', () => {
    const data = Float32Array.from({length: 64}, (_, i) => (i * i) / 4096);
    const voice = needleDown([data], OUT, 10.25);
    voice.gain = 1;
    const {left} = play(voice, 1, 0);
    expect(left[0]).toBeCloseTo((10.25 * 10.25) / 4096, 7);
  });

  it('reads samples outside the data as silence', () => {
    const voice = needleDown([flat(8, 1)], OUT, 0.5);
    voice.gain = 1;
    const {left} = play(voice, 1, 0);
    // Catmull-Rom through 0, 1, 1, 1 half way between the second and third point.
    expect(left[0]).toBeCloseTo(1.0625, 6);
  });

  it('fades in over 5 ms from silence', () => {
    expect(FADE_SECONDS).toBe(0.005);
    const voice = needleDown([flat(1000)]);
    const {left} = play(voice, FADE_FRAMES - 1);
    expect(left[0]).toBe(0);
    expect(left[FADE_FRAMES / 2]).toBeCloseTo(0.25, 5);
    expect(voice.gain).toBeLessThan(0.999);
    play(voice, 1);
    expect(voice.gain).toBeCloseTo(1, 9);
    play(voice, 100);
    expect(voice.gain).toBe(1);
  });

  it('fades out over 5 ms when the needle lifts', () => {
    const voice = needleDown([flat(2000)]);
    play(voice, FADE_FRAMES);
    voice.engaged = false;
    const {left} = play(voice, 600);
    expect(left[0]).toBeCloseTo(0.5, 5);
    expect(largestStep(left)).toBeLessThan(0.005);
    expect(loudest(left.subarray(FADE_FRAMES + 1))).toBe(0);
    expect(voice.gain).toBe(0);
  });

  it('overwrites the whole block with silence while the needle is up', () => {
    const {left, right} = play(createVoice([flat(1000)], OUT), 300);
    expect(loudest(left)).toBe(0);
    expect(loudest(right)).toBe(0);
  });

  it.each([
    [1, 880],
    [0.5, 440],
    [2, 1760],
  ])('at rate %f a 440 Hz tone crosses zero %i times a second', (rate, expected) => {
    const {left} = play(needleDown([sine(440, 3)]), OUT, rate);
    expect(Math.abs(crossings(left) - expected)).toBeLessThanOrEqual(2);
  });

  it('keeps the pitch of a 44100 Hz file on a 48000 Hz output', () => {
    const {left} = play(needleDown([sine(440, 2, 44100)], 44100), OUT);
    expect(Math.abs(crossings(left) - 880)).toBeLessThan(8.8);
  });

  it('plays backwards at rate -1', () => {
    const data = sine(440, 1);
    const voice = needleDown([data], OUT, 24000);
    const {left} = play(voice, 4800, -1);
    expect(voice.position).toBeCloseTo(24000 - 4800, 6);
    expect(largestError(left, (i) => data[24000 - i], FADE_FRAMES)).toBeLessThan(1e-3);
  });

  it('holds still at rate 0', () => {
    const voice = needleDown([sine(440, 1)], OUT, 1000.3);
    const {left} = play(voice, 4800, 0);
    expect(voice.position).toBe(1000.3);
    const held = left[FADE_FRAMES + 1];
    expect(held).toBeCloseTo(0.5 * Math.sin((2 * Math.PI * 440 * 1000.3) / OUT), 4);
    expect(largestError(left, () => held, FADE_FRAMES + 1)).toBe(0);
  });

  it('says once that it reached the end, lifts the needle and fades out', () => {
    const voice = needleDown([flat(1000)]);
    const {left, ends} = play(voice, 3000);
    expect(ends).toBe(1);
    expect(voice.engaged).toBe(false);
    expect(voice.position).toBe(999);
    expect(left[999]).toBeCloseTo(0.5, 5);
    expect(largestStep(left)).toBeLessThan(0.05);
    expect(loudest(left.subarray(1000 + FADE_FRAMES))).toBe(0);
  });

  it('ends at once when the needle lands on the very last frame', () => {
    const voice = needleDown([flat(1000)], OUT, 999);
    expect(play(voice, 128).ends).toBe(1);
  });

  it('does not report the end for a needle that is already up', () => {
    const voice = needleDown([flat(1000)], OUT, 990);
    voice.engaged = false;
    voice.gain = 1;
    expect(play(voice, 300).ends).toBe(0);
    expect(voice.position).toBe(999);
  });

  it('stops at the start when played backwards, without ending', () => {
    const voice = needleDown([flat(1000)], OUT, 100);
    const {ends} = play(voice, 1000, -1);
    expect(voice.position).toBe(0);
    expect(ends).toBe(0);
    expect(voice.engaged).toBe(true);
  });

  it('follows a rate given per frame', () => {
    const data = sine(440, 1);
    const voice = needleDown([data]);
    const rate = new Float32Array(960).fill(1, 0, 480);
    const left = new Float32Array(960);
    renderVoice(voice, left, new Float32Array(960), rate, OUT);
    expect(voice.position).toBe(480);
    expect(left[300]).toBeCloseTo(data[300], 5);
    expect(largestError(left.subarray(481), () => data[480], 0)).toBeLessThan(1e-6);
  });

  it('puts mono data on both outputs', () => {
    const data = sine(440, 0.1);
    const {left, right} = play(needleDown([data]), 1000);
    expect(left[900]).toBeCloseTo(data[900], 6);
    expect(right).toEqual(left);
  });

  it('puts the two channels of stereo data left and right', () => {
    const {left, right} = play(needleDown([flat(2000, 0.5), flat(2000, -0.25)]), 1000);
    expect(left[900]).toBeCloseTo(0.5, 6);
    expect(right[900]).toBeCloseTo(-0.25, 6);
  });
});
