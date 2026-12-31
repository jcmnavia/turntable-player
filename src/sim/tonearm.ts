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

import {DECK} from './constants';
import {clamp} from './springs';

const {spindle} = DECK;
const {pivot, length, restYaw, maxYaw} = DECK.arm;

/** The line from the spindle to the arm's pivot: its length and its heading from +X towards -Z. */
const apart = Math.hypot(pivot.x - spindle.x, pivot.z - spindle.z);
const bearing = Math.atan2(spindle.z - pivot.z, pivot.x - spindle.x);

/** Position of the stylus tip in the deck's XZ plane. */
export function stylusPosition(yaw: number): {x: number; z: number} {
  return {x: pivot.x - length * Math.sin(yaw), z: pivot.z + length * Math.cos(yaw)};
}

/** Distance from the spindle to the stylus tip at `yaw`. */
export function radiusAtYaw(yaw: number): number {
  const {x, z} = stylusPosition(yaw);
  return Math.hypot(x - spindle.x, z - spindle.z);
}

/**
 * The yaw at which the stylus is `radius` from the spindle, on the outward side of the arc
 * (the only side a record uses). Inverse of `radiusAtYaw` to within 0.1 mm for radii from 0.03
 * to 0.2. Radii the arm cannot reach are clamped to the nearest it can.
 */
export function yawForRadius(radius: number): number {
  // Law of cosines in the triangle spindle, pivot, stylus.
  const sine = (apart ** 2 + length ** 2 - radius ** 2) / (2 * length * apart);
  return Math.asin(clamp(sine, -1, 1)) - bearing;
}

/**
 * The yaw that brings the stylus closest to the point (`x`, `z`) of the deck plane, clamped to
 * `DECK.arm.restYaw`..`DECK.arm.maxYaw`. Used while the headshell is dragged.
 */
export function yawTowards(x: number, z: number): number {
  return clamp(Math.atan2(pivot.x - x, z - pivot.z), restYaw, maxYaw);
}
