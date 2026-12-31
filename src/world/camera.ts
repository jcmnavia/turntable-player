import {Vector3, type PerspectiveCamera} from 'three/webgpu';
import {clamp, stepSpring} from '../sim/springs';
import type {Spring} from '../sim/types';
import type {StationId} from '../state/types';
import {LAYOUT} from './types';

/** Where the camera stands and what it looks at. */
export interface View {
  position: [number, number, number];
  target: [number, number, number];
  /** Vertical field of view in degrees on a wide screen. */
  fov: number;
}

const deck = LAYOUT.deck;
const crates = (LAYOUT.crates[0].x + LAYOUT.crates[1].x) / 2;

/** The stations on a wide screen. Tall screens stand further back (see `fit`). */
export const VIEWS: Record<StationId, View> = {
  overview: {position: [0.2, 0.98, 3.45], target: [0, 0.2, 0], fov: 34},
  // The deck with the stylus tray and the brush beside it.
  deck: {position: [deck.x + 0.4, 0.6, 0.98], target: [deck.x + 0.08, 0.09, 0.04], fov: 30},
  top: {position: [deck.x + 0.08, 1.02, 0.22], target: [deck.x + 0.08, 0.08, 0.05], fov: 28},
  stylus: {position: [deck.x + 0.42, 0.26, 0.44], target: [deck.x + 0.16, 0.1, 0.12], fov: 24},
  crate: {position: [crates, 0.78, 0.92], target: [crates, 0.16, 0.02], fov: 34},
  jacket: {position: [crates + 0.16, 0.56, 1.8], target: [crates + 0.1, 0.5, 0.5], fov: 30},
};

/** Width and height in metres each station has to keep in frame at its target. */
const WIDTHS: Record<StationId, number> = {
  overview: 3.5,
  deck: 0.72,
  top: 0.72,
  stylus: 0.34,
  crate: 0.84,
  jacket: 0.62,
};
const HEIGHTS: Record<StationId, number> = {
  overview: 1.3,
  deck: 0.46,
  top: 0.5,
  stylus: 0.16,
  crate: 0.6,
  jacket: 0.46,
};

const UP = new Vector3(0, 1, 0);
const ORBIT_YAW = 0.5;
const ORBIT_PITCH = 0.22;

interface Springs3 {
  x: Spring;
  y: Spring;
  z: Spring;
}

function springs(v: readonly [number, number, number]): Springs3 {
  return {x: {x: v[0], v: 0}, y: {x: v[1], v: 0}, z: {x: v[2], v: 0}};
}

/**
 * Moves the camera between stations with damped flights, lets the pointer nudge it, and keeps
 * a station's subject in frame whatever the shape of the screen.
 */
export class CameraRig {
  station: StationId = 'overview';
  reducedMotion = false;

  private readonly position = springs(VIEWS.overview.position);
  private readonly target = springs(VIEWS.overview.target);
  private readonly fov: Spring = {x: VIEWS.overview.fov, v: 0};
  private readonly nudge = {x: 0, y: 0};
  private readonly orbit = {yaw: 0, pitch: 0, zoom: 1};
  private readonly goal = {position: new Vector3(), target: new Vector3()};
  private aspect = 16 / 9;
  private readonly screen = {width: 1280, height: 720};
  /** Pixels of the screen taken by the interface, measured from its left and bottom edges. */
  private readonly insets = {left: 0, bottom: 0};
  private time = 0;
  /** A station can follow something that moves (the stylus). */
  private follow: (() => Vector3) | null = null;

  constructor(private readonly camera: PerspectiveCamera) {
    this.fit();
    this.snap();
  }

  setScreen(width: number, height: number): void {
    this.screen.width = width;
    this.screen.height = height;
    this.aspect = width / height;
    this.fit();
  }

  /**
   * Tells the camera what part of the screen the interface covers (the player card in the
   * bottom left corner, the row of buttons along the bottom): the subject of each view is kept
   * in what is left.
   */
  setInsets(left: number, bottom: number): void {
    this.insets.left = left;
    this.insets.bottom = bottom;
  }

  /** Makes a station track a moving point: its view keeps the same offset from it. */
  setFollow(follow: (() => Vector3) | null): void {
    this.follow = follow;
  }

  goTo(station: StationId, immediate = false): void {
    this.station = station;
    this.orbit.yaw = 0;
    this.orbit.pitch = 0;
    this.orbit.zoom = 1;
    this.fit();
    if (immediate || this.reducedMotion) this.snap();
  }

  /** Drag on empty space: look around the target a little. */
  orbitBy(dx: number, dy: number): void {
    this.orbit.yaw = clamp(this.orbit.yaw - dx * 0.004, -ORBIT_YAW, ORBIT_YAW);
    this.orbit.pitch = clamp(this.orbit.pitch + dy * 0.003, -ORBIT_PITCH, ORBIT_PITCH);
  }

  zoomBy(factor: number): void {
    this.orbit.zoom = clamp(this.orbit.zoom * factor, 0.62, 1.35);
  }

  /** Pointer position in -1..1 on both axes: the camera leans a little towards it. */
  pointer(x: number, y: number): void {
    this.nudge.x = x;
    this.nudge.y = y;
  }

  /** Where the current station wants the camera, for this screen shape and orbit. */
  private fit(): void {
    const view = VIEWS[this.station];
    const target = this.goal.target.set(...view.target);
    if (this.follow && this.station === 'stylus') {
      const point = this.follow();
      target.copy(point);
    }
    const offset = new Vector3(...view.position).sub(new Vector3(...view.target));

    // The part of the screen that is free of interface, as fractions of it.
    const close = this.station !== 'overview' && this.station !== 'crate';
    const left = close ? Math.min(0.45, this.insets.left / this.screen.width) : 0;
    const bottom = Math.min(0.4, this.insets.bottom / this.screen.height);
    const freeWidth = 1 - left;
    const freeHeight = 1 - bottom;

    // Stand back until the station's subject fits in that part, across and up.
    const half = (view.fov * Math.PI) / 360;
    const tall = 2 * offset.length() * Math.tan(half);
    const wide = tall * this.aspect;
    // On a tall screen the room view lets the speakers go and keeps the sideboard.
    const subject = this.station === 'overview' && this.aspect < 0.8 ? 2.6 : WIDTHS[this.station];
    const back = Math.max(
      1,
      subject / (wide * freeWidth),
      HEIGHTS[this.station] / (tall * freeHeight),
    );
    offset.multiplyScalar(back * this.orbit.zoom);

    // Aim beside the subject, so that it sits in the middle of the free part of the screen.
    const forward = offset.clone().normalize().negate();
    const right = new Vector3().crossVectors(forward, UP).normalize();
    const up = new Vector3().crossVectors(right, forward);
    target.addScaledVector(right, (-left / 2) * wide * back);
    target.addScaledVector(up, (-bottom / 2) * tall * back);

    // Orbit: turn the offset about the vertical, then tip it.
    const flat = Math.hypot(offset.x, offset.z);
    const yaw = Math.atan2(offset.x, offset.z) + this.orbit.yaw;
    const pitch = clamp(Math.atan2(offset.y, flat) + this.orbit.pitch, 0.06, 1.5);
    const length = offset.length();
    offset.set(
      Math.sin(yaw) * Math.cos(pitch) * length,
      Math.sin(pitch) * length,
      Math.cos(yaw) * Math.cos(pitch) * length,
    );
    this.goal.position.copy(target).add(offset);
  }

  private snap(): void {
    const {position, target} = this.goal;
    for (const axis of ['x', 'y', 'z'] as const) {
      this.position[axis].x = position[axis];
      this.position[axis].v = 0;
      this.target[axis].x = target[axis];
      this.target[axis].v = 0;
    }
    this.fov.x = VIEWS[this.station].fov;
    this.fov.v = 0;
    this.apply(0);
  }

  update(dt: number): void {
    this.time += dt;
    this.fit();
    const stiffness = 16;
    for (const axis of ['x', 'y', 'z'] as const) {
      stepSpring(this.position[axis], this.goal.position[axis], stiffness, 1, dt);
      stepSpring(this.target[axis], this.goal.target[axis], stiffness * 1.3, 1, dt);
    }
    stepSpring(this.fov, VIEWS[this.station].fov, stiffness, 1, dt);
    this.apply(dt);
  }

  private apply(_dt: number): void {
    const camera = this.camera;
    const target = new Vector3(this.target.x.x, this.target.y.x, this.target.z.x);
    const position = new Vector3(this.position.x.x, this.position.y.x, this.position.z.x);
    const distance = position.distanceTo(target);

    if (!this.reducedMotion) {
      // A slow breath, and a lean towards the pointer.
      const sway = distance * 0.0035;
      position.x += Math.sin(this.time * 0.31) * sway + this.nudge.x * distance * 0.022;
      position.y += Math.sin(this.time * 0.23 + 1.3) * sway * 0.6 + this.nudge.y * distance * 0.012;
    }

    camera.position.copy(position);
    camera.lookAt(target);
    if (Math.abs(camera.fov - this.fov.x) > 0.01) {
      camera.fov = this.fov.x;
      camera.updateProjectionMatrix();
    }
  }

  /** Distance from the camera to what it looks at, for focus. */
  get distance(): number {
    return Math.hypot(
      this.position.x.x - this.target.x.x,
      this.position.y.x - this.target.y.x,
      this.position.z.x - this.target.z.x,
    );
  }
}
