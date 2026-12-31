import {Quaternion, Vector3, type Object3D} from 'three/webgpu';

/** Something that calls back every frame with the seconds since the last one. */
export type FrameSource = (callback: (dt: number) => void) => () => void;

export type Ease = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  inOut: (t: number) => t * t * (3 - 2 * t),
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t ** 3,
  /** Overshoots a little and settles: a thing put down by hand. */
  settle: (t: number) => {
    const s = 1.4;
    const u = t - 1;
    return 1 + u * u * ((s + 1) * u + s);
  },
} satisfies Record<string, Ease>;

/** A position and an orientation. */
export interface Pose {
  position: Vector3;
  quaternion: Quaternion;
}

export function poseOf(object: Object3D): Pose {
  return {position: object.position.clone(), quaternion: object.quaternion.clone()};
}

/**
 * Timed animation on top of the frame loop. Every method resolves when its motion is done, so
 * a sequence reads top to bottom with `await`.
 */
export class Tweens {
  /** Multiplies every duration: 0 jumps straight to the end (reduced motion, tests). */
  speed = 1;
  /**
   * Runs time that much faster for the motions under way and for those that start later.
   * `until` is not hurried: it waits for the world.
   */
  rush = 1;

  constructor(private readonly frames: FrameSource) {}

  /** Calls `update` with 0..1 (eased) for `seconds`. */
  run(seconds: number, update: (t: number) => void, easing: Ease = ease.inOut): Promise<void> {
    const duration = seconds * this.speed;
    if (duration <= 0) {
      update(1);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let elapsed = 0;
      const stop = this.frames((dt) => {
        elapsed += dt * this.rush;
        const t = Math.min(1, elapsed / duration);
        update(easing(t));
        if (t >= 1) {
          stop();
          resolve();
        }
      });
    });
  }

  /** Moves and turns `object` to `to` (in its parent's space), optionally arcing upwards by `lift`. */
  move(
    object: Object3D,
    to: Pose,
    seconds: number,
    options: {easing?: Ease; lift?: number} = {},
  ): Promise<void> {
    const from = poseOf(object);
    const lift = options.lift ?? 0;
    return this.run(
      seconds,
      (t) => {
        object.position.lerpVectors(from.position, to.position, t);
        if (lift) object.position.y += Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) * lift;
        object.quaternion.slerpQuaternions(from.quaternion, to.quaternion, t);
      },
      options.easing,
    );
  }

  wait(seconds: number): Promise<void> {
    return this.run(seconds, () => {}, ease.linear);
  }

  /**
   * Resolves on the first frame `done()` is true, or after `timeout` seconds. It waits for the
   * world (a platter up to speed, an arm back home), so `speed` does not shorten it.
   */
  until(done: () => boolean, timeout = 8): Promise<void> {
    if (done()) return Promise.resolve();
    return new Promise((resolve) => {
      let elapsed = 0;
      const stop = this.frames((dt) => {
        elapsed += dt;
        if (done() || elapsed >= timeout) {
          stop();
          resolve();
        }
      });
    });
  }
}

/** A pose from plain numbers: position, then Euler angles in radians (applied in YXZ order). */
export function pose(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Pose {
  const qx = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), rx);
  const qy = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ry);
  const qz = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), rz);
  return {position: new Vector3(x, y, z), quaternion: qy.multiply(qx).multiply(qz)};
}
