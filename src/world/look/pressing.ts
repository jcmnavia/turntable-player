/**
 * What a coloured record looks like, worked out in the shader from its two colours. The pattern
 * lies in the record's own frame (`positionLocal.xz`, metres from the spindle), so it turns with
 * the record.
 */

import {Color, type Node} from 'three/webgpu';
import {
  cos,
  float,
  length,
  max,
  mix,
  mx_noise_float,
  mx_worley_noise_float_2d,
  positionLocal,
  sin,
  smoothstep,
  step,
  uniform,
  vec2,
} from 'three/tsl';
import type {Pressing, PressingPattern} from '../../data/types';

/** Share of its opacity that vinyl as clear as glass lets go of. */
const CLEARED = 0.93;
/** How much of that clearness the second colour has: less shows through where it lies. */
const SECOND_CLEAR = 0.35;

export function seeThrough(pressing: Pressing): boolean {
  return (pressing.clear ?? 0) > 0;
}

/** How opaque the vinyl is where its own colour lies, and where the second colour lies. */
export function opacityOf(pressing: Pressing): {first: number; second: number} {
  const clear = pressing.clear ?? 0;
  return {first: 1 - CLEARED * clear, second: 1 - CLEARED * clear * SECOND_CLEAR};
}

/** A number in [0, 1) that places the pattern: the same every time for the same pressing. */
export function seedOf({color, second, pattern}: Pressing): number {
  // FNV-1a, 32 bits.
  let hash = 0x811c9dc5;
  for (const character of [color, second ?? '', pattern].join()) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193);
  }
  return (hash >>> 0) / 2 ** 32;
}

/** The share of the second colour, 0..1, at `at`; `offset` moves the pattern about. */
type Share = (at: Node<'vec2'>, offset: Node<'vec2'>) => Node<'float'>;

/** How far the veins of a marble turn about the spindle on their way out, in radians a metre. */
const SWIRL = 15;

/**
 * Soft, smoky veins. The press squeezes the vinyl outwards and round, so they run in arcs about
 * the spindle: noise bent by more noise, wound into a spiral and drawn out along it.
 */
const marble: Share = (at, offset) => {
  const turn = length(at).mul(SWIRL);
  const wound = vec2(
    at.x.mul(cos(turn)).sub(at.y.mul(sin(turn))),
    at.x.mul(sin(turn)).add(at.y.mul(cos(turn))),
  );
  const p = wound.mul(vec2(6, 13)).add(offset);
  const warp = vec2(mx_noise_float(p), mx_noise_float(p.add(vec2(5.2, 1.3))));
  const veins = mx_noise_float(p.mul(1.8).add(warp.mul(1.4)));
  const fine = mx_noise_float(p.mul(6).add(warp.mul(2)));
  return smoothstep(-0.15, 0.55, veins.add(fine.mul(0.25)));
};

/** Spreads from the label and ends in a ragged edge, about 94 mm from the spindle. */
const splash: Share = (at, offset) => {
  const wobble = mx_noise_float(at.mul(16).add(offset))
    .mul(0.016)
    .add(mx_noise_float(at.mul(55).add(offset)).mul(0.004));
  const d = length(at).add(wobble);
  const inside = smoothstep(0.088, 0.1, d).oneMinus();
  // A little paler towards the label, full in a ring before the edge.
  return inside.mul(mix(float(0.9), float(1), smoothstep(0.045, 0.085, d)));
};

/** Drops, small and large: a disc around some of the points of two scatterings. */
const splatter: Share = (at, offset) => {
  const small = mx_worley_noise_float_2d(at.mul(70).add(offset));
  const large = mx_worley_noise_float_2d(at.mul(24).add(offset));
  return max(smoothstep(0.1, 0.16, small).oneMinus(), smoothstep(0.06, 0.1, large).oneMinus());
};

const SHARES: Record<PressingPattern, Share> = {
  plain: () => float(0),
  marble,
  splash,
  splatter,
};

/**
 * The nodes of a pressed record's surface. Colours, seed and opacities are uniforms, so that two
 * pressings of one pattern share a compiled shader.
 */
export function pressed(pressing: Pressing) {
  const first = uniform(new Color(pressing.color));
  const second = uniform(new Color(pressing.second ?? pressing.color));
  const seed = uniform(seedOf(pressing));
  const opacity = opacityOf(pressing);
  const share = SHARES[pressing.pattern](positionLocal.xz, vec2(seed.mul(37), seed.mul(91)));
  return {
    share,
    color: mix(first, second, share),
    /** The same with a hard edge between the two colours, for flat shading. */
    flat: mix(first, second, step(0.5, share)),
    opacity: mix(uniform(opacity.first), uniform(opacity.second), share),
  };
}
