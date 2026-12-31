import {describe, expect, it} from 'vitest';
import {renderCrackle} from './crackle';

const RATE = 44100;
/** Above this a sample can only be a pop: the hiss stays far below it. */
const POP = 0.15;

function popsIn(samples: Float32Array): number {
  let pops = 0;
  for (let i = 1; i < samples.length; i++) {
    if (Math.abs(samples[i - 1]) <= POP && Math.abs(samples[i]) > POP) pops++;
  }
  return pops;
}

function hissRms(samples: Float32Array): number {
  let sum = 0;
  let count = 0;
  for (const sample of samples) {
    if (Math.abs(sample) > POP) continue;
    sum += sample * sample;
    count++;
  }
  return Math.sqrt(sum / count);
}

describe('renderCrackle', () => {
  const [left, right] = renderCrackle(4, RATE, 78);

  it('lasts as long as asked, in stereo', () => {
    expect(left).toHaveLength(4 * RATE);
    expect(right).toHaveLength(4 * RATE);
  });

  it('is the same for the same seed and differs for another', () => {
    expect(renderCrackle(4, RATE, 78)).toEqual([left, right]);
    expect(renderCrackle(4, RATE, 79)[0]).not.toEqual(left);
  });

  it('holds only numbers between -1 and 1', () => {
    for (const channel of [left, right]) {
      expect(channel.length).toBeGreaterThan(0);
      expect(channel.every((s) => Number.isFinite(s) && s >= -1 && s <= 1)).toBe(true);
    }
  });

  it('pops a few times a second', () => {
    for (const channel of [left, right]) {
      expect(popsIn(channel)).toBeGreaterThanOrEqual(8);
      expect(popsIn(channel)).toBeLessThanOrEqual(60);
    }
  });

  it('puts each pop in both channels, at its own weight in each', () => {
    let together = 0;
    let unequal = 0;
    for (let i = 0; i < left.length; i++) {
      if (Math.abs(left[i]) <= 0.3) continue;
      if (Math.sign(right[i]) === Math.sign(left[i]) && Math.abs(right[i]) > 0.05) together++;
      if (Math.abs(left[i] - right[i]) > 0.05) unequal++;
    }
    expect(together).toBeGreaterThan(30);
    expect(unequal).toBeGreaterThan(30);
  });

  it('lets a pop die away within a few milliseconds', () => {
    let longest = 0;
    let run = 0;
    for (const sample of left) {
      run = Math.abs(sample) > 0.05 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeGreaterThan(0.0003 * RATE);
    expect(longest).toBeLessThan(0.003 * RATE);
  });

  it('hisses steadily underneath, separately on each side', () => {
    for (const channel of [left, right]) {
      for (let second = 0; second < 4; second++) {
        const rms = hissRms(channel.subarray(second * RATE, (second + 1) * RATE));
        expect(rms).toBeGreaterThan(0.003);
        expect(rms).toBeLessThan(0.03);
      }
    }
    expect(left.subarray(0, 100)).not.toEqual(right.subarray(0, 100));
  });
});
