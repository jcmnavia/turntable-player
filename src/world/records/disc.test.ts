import {Mesh, MeshBasicMaterial, Raycaster, Vector3} from 'three/webgpu';
import {describe, expect, it} from 'vitest';
import type {Pressing} from '../../data/types';
import {FORMATS} from '../../sim/constants';
import type {RecordFormat} from '../../sim/types';
import type {BuildContext, MaterialOptions, MaterialSlot} from '../types';
import {buildDisc, type DiscModel} from './disc';

/** Builds bare meshes that remember what they were asked to be made of. */
const ctx: BuildContext = {
  part(geometry, slot, options = {}) {
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.part = {slot, options};
    return mesh;
  },
  glow: (geometry) => new Mesh(geometry),
  setLevel: () => {},
  setMap: () => {},
};

const SOLID: Pressing = {
  name: 'Brown marbled vinyl',
  color: '#7a3b14',
  pattern: 'marble',
  second: '#1c0d07',
};
const TINTED: Pressing = {
  name: 'Neon orange vinyl',
  color: '#ff5412',
  pattern: 'plain',
  clear: 0.25,
};
const CLEAR: Pressing = {
  name: 'Clear vinyl with a blue splash',
  color: '#e9f1f2',
  pattern: 'splash',
  second: '#2f8fd8',
  clear: 0.85,
};

const build = (pressing?: Pressing, format: RecordFormat = 'lp12'): DiscModel =>
  buildDisc(ctx, format, [{}, {}], '#e4572e', pressing);

const asked = (mesh: Mesh): {slot: MaterialSlot; options: MaterialOptions} =>
  mesh.userData.part as {slot: MaterialSlot; options: MaterialOptions};

/** The one part that is neither a playing surface nor a label. */
function bodyOf({root, surfaces, labels}: DiscModel): Mesh {
  const faces: unknown[] = [...surfaces, ...labels];
  const rest = root.children.filter((child) => !faces.includes(child));
  expect(rest).toHaveLength(1);
  return rest[0] as Mesh;
}

/** The distance of each vertex from the spindle's axis. */
function radii(mesh: Mesh): number[] {
  const at = mesh.geometry.getAttribute('position');
  return Array.from({length: at.count}, (_, i) => Math.hypot(at.getX(i), at.getZ(i)));
}

describe('buildDisc', () => {
  it('asks for an LP in its pressing, and for paper labels without one', () => {
    const disc = build(CLEAR);
    for (const mesh of [bodyOf(disc), ...disc.surfaces]) {
      expect(asked(mesh).slot).toBe('vinyl');
      expect(asked(mesh).options.pressing).toBe(CLEAR);
    }
    for (const label of disc.labels) {
      expect(asked(label).slot).toBe('paper');
      expect(asked(label).options.pressing).toBeUndefined();
    }
  });

  it('asks for labels that lie on the record without an outline of their own', () => {
    for (const disc of [build(), build(CLEAR), build(undefined, 'shellac10')]) {
      for (const label of disc.labels) expect(asked(label).options.inkless).toBe(true);
    }
  });

  it('keeps the shadow of one label off the other, which shows through a clear record', () => {
    expect(build(CLEAR).labels.map((label) => label.receiveShadow)).toEqual([false, false]);
    expect(build(TINTED).labels.map((label) => label.receiveShadow)).toEqual([false, false]);
    expect(build(SOLID).labels.map((label) => label.receiveShadow)).toEqual([true, true]);
    expect(build().labels.map((label) => label.receiveShadow)).toEqual([true, true]);
  });

  it('asks for a 78 in shellac, whatever pressing it is given', () => {
    const disc = build(CLEAR, 'shellac10');
    for (const mesh of [bodyOf(disc), ...disc.surfaces]) {
      expect(asked(mesh).slot).toBe('shellac');
      expect(asked(mesh).options.pressing).toBeUndefined();
    }
  });

  it('keeps both playing surfaces in the frame of the record', () => {
    const disc = build();
    disc.surfaces.forEach((surface, side) => {
      expect(surface.rotation.x).toBe(0);
      const normals = surface.geometry.getAttribute('normal');
      for (let i = 0; i < normals.count; i++) {
        expect(normals.getY(i)).toBeCloseTo(side === 0 ? 1 : -1, 6);
      }
    });
  });

  it('shows side A from above and side B from below', () => {
    const disc = build();
    disc.root.updateMatrixWorld(true);
    const firstHit = (fromY: number) =>
      new Raycaster(new Vector3(0.1, fromY, 0.01), new Vector3(0, -Math.sign(fromY), 0))
        .intersectObject(disc.root, true)
        .at(0)?.object;
    expect(firstHit(0.1)).toBe(disc.surfaces[0]);
    expect(firstHit(-0.1)).toBe(disc.surfaces[1]);
  });

  it('has a body that reaches the spindle hole when it is solid', () => {
    for (const pressing of [undefined, SOLID]) {
      expect(Math.min(...radii(bodyOf(build(pressing))))).toBeCloseTo(0.0037, 6);
    }
  });

  it('has only its rim for a body when it is see-through', () => {
    const rim = FORMATS.lp12.outerRadius - 0.0005;
    for (const pressing of [TINTED, CLEAR]) {
      expect(Math.min(...radii(bodyOf(build(pressing))))).toBeGreaterThan(rim - 1e-6);
    }
  });

  const shadows = (disc: DiscModel) => ({
    body: bodyOf(disc).castShadow,
    surfaces: disc.surfaces.map((surface) => surface.castShadow),
    labels: disc.labels.map((label) => label.castShadow),
  });

  it('casts the shadow of its labels and rim when it is mostly clear', () => {
    expect(shadows(build(CLEAR))).toEqual({
      body: true,
      surfaces: [false, false],
      labels: [true, true],
    });
  });

  it('casts the shadow of its whole face when it is at most half clear', () => {
    for (const clear of [0.25, 0.5]) {
      expect(shadows(build({...TINTED, clear}))).toEqual({
        body: true,
        surfaces: [true, true],
        labels: [true, true],
      });
    }
  });

  it('leaves the shadow of a solid record to its body', () => {
    for (const disc of [build(), build(SOLID), build(CLEAR, 'shellac10')]) {
      expect(shadows(disc)).toEqual({
        body: true,
        surfaces: [false, false],
        labels: [false, false],
      });
    }
  });
});
