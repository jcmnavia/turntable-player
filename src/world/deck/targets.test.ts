import {
  Box3,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Raycaster,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';
import {describe, expect, it, vi} from 'vitest';
import {STYLUS_ORDER} from '../../sim/constants';
import {VIEWS} from '../camera';
import {LAYOUT, type BuildContext} from '../types';
import {buildBrush} from './brush';
import {buildDeck} from './model';
import {buildTipTray} from './tips';

// The printed legends need a real canvas; the parts do not.
vi.mock('./legend', () => ({
  legend: () => new Mesh(new PlaneGeometry(0.01, 0.004), new MeshBasicMaterial()),
}));

const mesh = (geometry: BufferGeometry) => new Mesh(geometry, new MeshBasicMaterial());
const ctx = {part: mesh, glow: mesh, setLevel() {}, setMap() {}} as unknown as BuildContext;

/** The deck, the tray of tips and the brush where they stand in the room. */
function setup() {
  const deck = buildDeck(ctx);
  deck.root.position.set(LAYOUT.deck.x, LAYOUT.deck.y, LAYOUT.deck.z);
  const tray = buildTipTray(ctx);
  tray.root.position.set(LAYOUT.tipTray.x, 0, LAYOUT.tipTray.z);
  const brush = buildBrush(ctx);
  brush.root.position.set(LAYOUT.brushStand.x, 0, LAYOUT.brushStand.z);
  brush.root.rotation.y = Math.PI / 2;
  for (const root of [deck.root, tray.root, brush.root]) root.updateMatrixWorld(true);

  /** Everything here that answers the pointer, by name, as the app wires it. */
  const answering: Record<string, Object3D> = {
    power: deck.keys.power,
    start: deck.keys.start,
    33: deck.keys.speed[33],
    45: deck.keys.speed[45],
    78: deck.keys.speed[78],
    pitch: deck.targets.pitch,
    cue: deck.targets.cueLever,
    arm: deck.targets.headshell,
    record: deck.targets.platter,
    brush: brush.target,
  };
  for (const id of STYLUS_ORDER) answering[`tip ${id}`] = tray.targets[id];

  /** The middle of what is drawn of each small part: where a finger aims. */
  const aims: Record<string, Vector3> = {
    power: deck.keys.power.getWorldPosition(new Vector3()).add(new Vector3(0, 0.003, 0)),
    start: deck.keys.start.getWorldPosition(new Vector3()).add(new Vector3(0, 0.006, 0)),
    pitch: deck.pitchKnob.getWorldPosition(new Vector3()).add(new Vector3(0, 0.008, 0)),
  };
  for (const speed of [33, 45, 78] as const) {
    aims[speed] = deck.keys.speed[speed]
      .getWorldPosition(new Vector3())
      .add(new Vector3(0, 0.003, 0));
  }
  for (const id of STYLUS_ORDER) {
    aims[`tip ${id}`] = new Box3().setFromObject(tray.tips[id]).getCenter(new Vector3());
  }

  /** The part a pointer aiming at `at` from the direction `from` lands on. */
  const lands = (at: Vector3, from: Vector3): string | null => {
    const ray = new Raycaster(at.clone().addScaledVector(from, 2), from.clone().negate());
    let nearest: {name: string; distance: number} | null = null;
    for (const [name, object] of Object.entries(answering)) {
      const met = ray.intersectObject(object, true)[0];
      if (met && (!nearest || met.distance < nearest.distance)) {
        nearest = {name, distance: met.distance};
      }
    }
    return nearest?.name ?? null;
  };
  return {aims, lands};
}

/**
 * The directions a part is seen from in a view: along the view's own line, and a little to
 * each side of it and above and below, as at the edges of the picture.
 */
function directions(view: keyof typeof VIEWS): Vector3[] {
  const {position, target} = VIEWS[view];
  const line = new Vector3(...position).sub(new Vector3(...target)).normalize();
  const up = new Vector3(0, 1, 0);
  const side = new Vector3().crossVectors(up, line).normalize();
  const turned = (yaw: number, pitch: number) =>
    line.clone().applyAxisAngle(up, yaw).applyAxisAngle(side, pitch).normalize();
  return [turned(0, 0), turned(0.2, 0), turned(-0.2, 0), turned(0, 0.12), turned(0, -0.12)];
}

describe('what a finger lands on', () => {
  it.each(['deck', 'top', 'stylus'] as const)(
    'is the part it aims at, seen from the %s view: no invisible target hides its neighbour',
    (view) => {
      const {aims, lands} = setup();
      const wrong: string[] = [];
      for (const [index, from] of directions(view).entries()) {
        // Below the horizon nothing of the sideboard is seen.
        if (from.y <= 0.05) continue;
        for (const [name, at] of Object.entries(aims)) {
          const got = lands(at, from);
          if (got !== name) wrong.push(`${name} from direction ${index}: lands on ${got}`);
        }
      }
      expect(wrong).toEqual([]);
    },
  );
});
