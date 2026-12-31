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
import type {CatalogRecord} from '../../data/types';
import {FORMATS} from '../../sim/constants';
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

const SIDE = {tracks: [{title: 'First track', duration: 200}]};
const LP: CatalogRecord = {
  id: 'an-lp',
  artist: 'A Band',
  title: 'An Album',
  year: 1970,
  genre: 'rock',
  format: 'lp12',
  source: {kind: 'spotify', albumId: 'an-lp'},
  sides: [SIDE, SIDE],
  cover: {palette: ['#223344', '#ddccbb', '#ff5a1f']},
};
const A_78: CatalogRecord = {
  ...LP,
  id: 'a-78',
  genre: 'shellac',
  format: 'shellac10',
  source: {
    kind: 'house',
    credit: 'c',
    sourceUrl: 'u',
    licence: 'Public domain in the United States',
  },
};
/** From the middle of an LP to either of its faces. */
const HALF_RECORD = FORMATS.lp12.thickness / 2;

/** From the middle of the jacket to either face of its card body, as it was built. */
function halfJacket(jacket: JacketModel): number {
  const body = jacket.root.children.find(
    (child) => child !== jacket.front && child.userData.part?.slot === 'card',
  );
  expect(body, 'the card body').toBeDefined();
  return new Box3().setFromObject(body!).max.z;
}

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
    // Clear of the record, and inside the jacket's card until the sleeve slides out.
    jacket.root.updateMatrixWorld(true);
    const inFront = new Box3().setFromObject(front);
    const behind = new Box3().setFromObject(back);
    expect(inFront.min.z).toBeGreaterThan(HALF_RECORD);
    expect(inFront.max.z).toBeLessThan(halfJacket(jacket));
    expect(behind.max.z).toBeLessThan(-HALF_RECORD);
    expect(behind.min.z).toBeGreaterThan(-halfJacket(jacket));
  });

  it('is made of sheets with an edge, which a look that draws outlines can ink', () => {
    const jacket = buildJacket(ctx, LP);
    for (const sheet of sheetsOf(jacket)) {
      expect(new Box3().setFromObject(sheet).getSize(new Vector3()).z).toBeCloseTo(0.0003, 6);
    }
  });

  it('has a window over the label in each sheet', () => {
    const jacket = buildJacket(ctx, LP);
    const disc = jacket.prepare();
    jacket.root.updateMatrixWorld(true);
    const [front, back] = sheetsOf(jacket);
    /** What a look straight at the sleeve from `z` meets, at (`x`, `y`) from its middle, nearest first. */
    const meets = (x: number, y: number, z: number) =>
      new Raycaster(new Vector3(x, y, z), new Vector3(0, 0, -Math.sign(z)))
        .intersectObject(jacket.inner!, true)
        .map((hit) => hit.object);
    for (const middle of [meets(0, 0, 1), meets(0, 0, -1)]) {
      expect(middle).not.toContain(front);
      expect(middle).not.toContain(back);
    }
    // Most of the label shows: 36 mm from the middle the look still meets the label first.
    expect(meets(0.03, 0.02, 1)[0]).toBe(disc.labels[0]);
    expect(meets(0.03, 0.02, -1)[0]).toBe(disc.labels[1]);
    // And at the label's edge it meets paper.
    expect(meets(0.046, 0, 1)[0]).toBe(front);
    expect(meets(0.046, 0, -1)[0]).toBe(back);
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
    const jacket = buildJacket(ctx, A_78);
    expect(jacket.inner).toBeNull();
    const disc = jacket.prepare();
    expect(disc.root.parent).toBe(jacket.root);
  });
});
