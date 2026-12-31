/**
 * Geometry of the tonearm, in deck coordinates, read from `DECK` in constants.ts.
 *
 * `yaw` is the heading of the line from the pivot to the stylus tip, measured from +Z (towards
 * the listener) and growing as the arm swings towards the spindle (towards -X):
 *
 *   stylus = pivot + length * (-sin(yaw), cos(yaw))        (x, z)
 *
 * With the constants as they are: the rest is at yaw 0.035, the first LP groove (radius
 * 0.1455) at about 0.504, the LP run-out (0.054) at about 0.913.
 */

/** Position of the stylus tip in the deck's XZ plane. */
export function stylusPosition(_yaw: number): {x: number; z: number} {
  throw new Error('not implemented');
}

/** Distance from the spindle to the stylus tip at `yaw`. */
export function radiusAtYaw(_yaw: number): number {
  throw new Error('not implemented');
}

/**
 * The yaw at which the stylus is `radius` from the spindle, on the outward side of the arc
 * (the only side a record uses). Inverse of `radiusAtYaw` to within 0.1 mm for radii from 0.03
 * to 0.2. Radii the arm cannot reach are clamped to the nearest it can.
 */
export function yawForRadius(_radius: number): number {
  throw new Error('not implemented');
}

/**
 * The yaw that brings the stylus closest to the point (`x`, `z`) of the deck plane, clamped to
 * `DECK.arm.restYaw`..`DECK.arm.maxYaw`. Used while the headshell is dragged.
 */
export function yawTowards(_x: number, _z: number): number {
  throw new Error('not implemented');
}
