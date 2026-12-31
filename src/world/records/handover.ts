import {Vector3} from 'three/webgpu';
import {DECK, FORMATS} from '../../sim/constants';
import {pose, type Pose} from '../choreo/tween';
import {LAYOUT} from '../types';
import {JACKET_SIZE} from './jacket';

/**
 * The hand-over: a record leaving its sleeve for the platter, or going back into it. The jacket
 * is stood up beside the deck, turned a little towards the platter, where the view of the same
 * name (`handover` in `camera.ts`) holds it and the platter together.
 *
 * It stands forward of the crates: the sleeves that lean out of an open crate reach z = 0.28.
 */
export const SHOWN: Pose = pose(LAYOUT.deck.x - 0.46, 0.38, 0.32, -0.1, 0.3, 0);

/** How far things slide along the jacket's opening (its +X), in metres. */
export const OUT = {
  /** The inner sleeve out of the jacket: its window, with the label in it, comes clear. */
  sleeve: 0.24,
  /** The record out of the inner sleeve: clear of the paper before it turns. */
  record: 0.31,
  /** A 78 out of its paper sleeve, which has no inner one. */
  bare: 0.3,
} as const;

/** Points round a circle of `radius` about `centre`, in the plane of `across` and `up`. */
function rim(centre: Vector3, across: Vector3, up: Vector3, radius: number): Vector3[] {
  return Array.from({length: 8}, (_, i) => {
    const angle = (i / 8) * Math.PI * 2;
    return centre
      .clone()
      .addScaledVector(across, Math.cos(angle) * radius)
      .addScaledVector(up, Math.sin(angle) * radius);
  });
}

/**
 * What the shot has to hold, in world coordinates: the corners of an LP's jacket at `SHOWN`, the
 * rim of its record when it is all the way out, and the rim of the platter.
 */
export function shotPoints(): Vector3[] {
  const across = new Vector3(1, 0, 0).applyQuaternion(SHOWN.quaternion);
  const up = new Vector3(0, 1, 0).applyQuaternion(SHOWN.quaternion);
  const half = JACKET_SIZE.lp12 / 2;
  const corners = [-1, 1].flatMap((x) =>
    [-1, 1].map((y) =>
      SHOWN.position
        .clone()
        .addScaledVector(across, x * half)
        .addScaledVector(up, y * half),
    ),
  );
  const out = SHOWN.position.clone().addScaledVector(across, OUT.sleeve + OUT.record);
  const platter = new Vector3(
    LAYOUT.deck.x + DECK.spindle.x,
    LAYOUT.deck.y + DECK.platter.height,
    LAYOUT.deck.z + DECK.spindle.z,
  );
  return [
    ...corners,
    ...rim(out, across, up, FORMATS.lp12.outerRadius),
    ...rim(platter, new Vector3(1, 0, 0), new Vector3(0, 0, 1), DECK.platter.radius),
  ];
}
