import {
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Raycaster,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';
import {describe, expect, it, vi} from 'vitest';
import type {BuildContext} from '../types';
import {buildDeck} from './model';

// The printed legends need a real canvas; the keys do not.
vi.mock('./legend', () => ({
  legend: () => new Mesh(new PlaneGeometry(0.01, 0.004), new MeshBasicMaterial()),
}));

const mesh = (geometry: BufferGeometry) => new Mesh(geometry, new MeshBasicMaterial());
const ctx = {part: mesh, glow: mesh, setLevel() {}, setMap() {}} as unknown as BuildContext;

function setup() {
  const deck = buildDeck(ctx);
  deck.root.updateMatrixWorld(true);
  const keys: Record<string, Object3D> = {
    power: deck.keys.power,
    start: deck.keys.start,
    33: deck.keys.speed[33],
    45: deck.keys.speed[45],
    78: deck.keys.speed[78],
  };
  const centre = (name: string) => keys[name]!.getWorldPosition(new Vector3());
  /** The key a fingertip coming straight down `dx`, `dz` metres off a key's middle lands on. */
  const pressed = (name: string, dx = 0, dz = 0): string | null => {
    const from = centre(name).add(new Vector3(dx, 0.5, dz));
    const ray = new Raycaster(from, new Vector3(0, -1, 0));
    let nearest: {name: string; distance: number} | null = null;
    for (const [each, key] of Object.entries(keys)) {
      const met = ray.intersectObject(key, true)[0];
      if (met && (!nearest || met.distance < nearest.distance)) {
        nearest = {name: each, distance: met.distance};
      }
    }
    return nearest?.name ?? null;
  };
  return {deck, centre, pressed};
}

describe("the deck's small keys", () => {
  it('each answer a fingertip on them', () => {
    const {pressed} = setup();
    for (const name of ['power', 'start', '33', '45', '78']) expect(pressed(name)).toBe(name);
  });

  it('answer a fingertip that lands a little beside them', () => {
    const {pressed} = setup();
    // A speed key is 7.8 mm in radius and the power key 9.2 mm: these all miss the key itself.
    for (const name of ['33', '45', '78']) {
      expect(pressed(name, 0.0105), `${name} right`).toBe(name);
      expect(pressed(name, -0.0105), `${name} left`).toBe(name);
      expect(pressed(name, 0, 0.014), `${name} front`).toBe(name);
      expect(pressed(name, 0, -0.014), `${name} back`).toBe(name);
    }
    expect(pressed('power', 0.011)).toBe('power');
    expect(pressed('power', -0.011)).toBe('power');
    expect(pressed('power', 0, 0.014)).toBe('power');
    expect(pressed('start', 0, 0.014)).toBe('start');
  });

  it('share the strip between them without overlapping', () => {
    const {centre, pressed} = setup();
    // Just either side of the middle between two neighbours belongs to the nearer one.
    const pairs = [
      ['power', 'start'],
      ['start', '33'],
      ['33', '45'],
      ['45', '78'],
    ] as const;
    for (const [left, right] of pairs) {
      const gap = centre(right).x - centre(left).x;
      const edge = left === 'start' ? 0.03 : right === 'start' ? gap - 0.03 : gap / 2;
      expect(pressed(left, edge - 0.0015), `${left} before ${right}`).toBe(left);
      expect(pressed(left, edge + 0.0015), `${right} after ${left}`).toBe(right);
    }
  });

  it('keep their touch targets out of sight and out of the highlight', () => {
    const {deck} = setup();
    const targets: Mesh[] = [];
    deck.keys.power.traverse((child) => {
      if (child instanceof Mesh && child.userData.target) targets.push(child);
    });
    expect(targets).toHaveLength(1);
    expect(targets[0]!.visible).toBe(false);
  });
});
