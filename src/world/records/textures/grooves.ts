import {FORMATS} from '../../../sim/constants';
import type {SideLayout} from '../../../sim/types';
import type {GrooveProfile} from '../../types';
import {prng} from './text';

const SMOOTH = 40;
const LINE = 160;
const GROOVED = 200;

/**
 * How grooved the surface is at each radius, for the vinyl material: `steps` values from the
 * label edge (index 0) to the disc edge (last). Bands are grooved (around 200, with a fine
 * ripple so they are not flat), gaps and the lead-in and run-out are smooth (around 40) with a
 * few single spiral lines.
 */
export function grooveProfile(layout: SideLayout, steps = 2048): GrooveProfile {
  const {labelRadius, outerRadius} = FORMATS[layout.format];
  const span = outerRadius - labelRadius;
  const random = prng(steps);
  const data = new Uint8Array(steps);

  for (let i = 0; i < steps; i++) {
    const radius = labelRadius + (span * i) / (steps - 1);
    const grooved = layout.bands.some((band) => radius <= band.start && radius >= band.end);
    const value = grooved ? GROOVED + 25 * Math.sin(i * 0.9) + (random() * 20 - 10) : SMOOTH;
    data[i] = Math.max(0, Math.min(255, Math.round(value)));
  }

  /** `count` single lines evenly spaced between two radii, not on either of them. */
  const spiral = (inner: number, outer: number, count: number) => {
    for (let k = 1; k <= count; k++) {
      const radius = inner + ((outer - inner) * k) / (count + 1);
      data[Math.round(((radius - labelRadius) / span) * (steps - 1))] = LINE;
    }
  };
  const first = layout.bands[0];
  const last = layout.bands.at(-1);
  if (first && last) {
    spiral(first.start, outerRadius, 3);
    spiral(labelRadius, last.end, 4);
  }

  return {data, layout};
}
