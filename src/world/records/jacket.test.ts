import {
  Box3,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Texture,
  Vector3,
  type BufferGeometry,
} from 'three/webgpu';
import {describe, expect, it, vi} from 'vitest';
import {FORMATS} from '../../sim/constants';
import {HOUSE_78, SAMPLE_CATALOG} from '../../ui/sampleCatalog';
import type {BuildContext, MaterialOptions, MaterialSlot} from '../types';
import {buildJacket, type JacketModel} from './jacket';

// The sleeves' printing needs a real canvas; what stands where does not.
vi.mock('./canvas', () => ({canvasTexture: () => new Texture()}));

const ctx = {
  part: (geometry: BufferGeometry, slot: MaterialSlot, options?: MaterialOptions) => {
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    mesh.userData.part = {slot, options};
    return mesh;
  },
  setMap: () => {},
} as unknown as BuildContext;

const LP = SAMPLE_CATALOG[0]!;
/** From the middle of an LP to either of its faces. */
const HALF_RECORD = FORMATS.lp12.thickness / 2;
/** From the middle of an LP's jacket to either of its faces. */
const HALF_JACKET = 0.0018;

/** The inner sleeve's two sheets of paper, front then back. */
function sheetsOf(jacket: JacketModel): [Mesh, Mesh] {
  const sheet = (name: string): Mesh => {
    const found = jacket.inner?.getObjectByName(name);
    expect(found, name).toBeDefined();
    return found as Mesh;
  };
  return [sheet('sheet:front'), sheet('sheet:back')];
}

describe('the inner sleeve', () => {
  it('keeps an LP between two sheets of paper', () => {
    const jacket = buildJacket(ctx, LP);
    const disc = jacket.prepare();
    const [front, back] = sheetsOf(jacket);
    expect(jacket.inner!.children).toHaveLength(3);
    for (const child of [front, back, disc.root]) {
      expect(jacket.inner!.children).toContain(child);
    }
    expect(front.userData.part.slot).toBe('paper');
    expect(back.userData.part.slot).toBe('paper');
    expect(front.position.z).toBeGreaterThan(HALF_RECORD);
    expect(front.position.z).toBeLessThan(HALF_JACKET);
    expect(back.position.z).toBeLessThan(-HALF_RECORD);
    expect(back.position.z).toBeGreaterThan(-HALF_JACKET);
  });

  it('has a window over the label in each sheet', () => {
    const jacket = buildJacket(ctx, LP);
    jacket.prepare();
    jacket.root.updateMatrixWorld(true);
    const [front, back] = sheetsOf(jacket);
    /** What a look straight at the sleeve from `z` meets, `x` from its middle, nearest first. */
    const meets = (x: number, z: number) =>
      new Raycaster(new Vector3(x, 0, z), new Vector3(0, 0, -Math.sign(z)))
        .intersectObject(jacket.inner!, true)
        .map((hit) => hit.object);
    for (const middle of [meets(0, 1), meets(0, -1)]) {
      expect(middle).not.toContain(front);
      expect(middle).not.toContain(back);
    }
    expect(meets(0.046, 1)[0]).toBe(front);
    expect(meets(0.046, -1)[0]).toBe(back);
  });

  it('is a little smaller than the jacket', () => {
    const jacket = buildJacket(ctx, LP);
    for (const sheet of sheetsOf(jacket)) {
      const size = new Box3().setFromObject(sheet).getSize(new Vector3());
      expect(size.x).toBeCloseTo(jacket.size - 0.012, 6);
      expect(size.y).toBeCloseTo(jacket.size - 0.012, 6);
    }
  });

  it('stays hidden until it is slid out', () => {
    const jacket = buildJacket(ctx, LP);
    expect(jacket.inner!.visible).toBe(false);
    jacket.prepare();
    expect(jacket.inner!.visible).toBe(false);
  });

  it('is not there for a 78, whose record stands in the jacket itself', () => {
    const jacket = buildJacket(ctx, HOUSE_78);
    expect(jacket.inner).toBeNull();
    const disc = jacket.prepare();
    expect(disc.root.parent).toBe(jacket.root);
  });
});
