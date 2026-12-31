import {
  Box3,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Texture,
  type BufferGeometry,
} from 'three/webgpu';
import {describe, expect, it, vi} from 'vitest';
import type {CatalogRecord, Pressing} from '../../data/types';
import {LAYOUT, type BuildContext, type MaterialOptions, type MaterialSlot} from '../types';
import {buildSpares} from './spares';

// A label is printed on a canvas, which this test has no use for.
vi.mock('./canvas', () => ({canvasTexture: () => new Texture()}));

const ctx = {
  part: (geometry: BufferGeometry, slot: MaterialSlot, options: MaterialOptions = {}) => {
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    mesh.userData.part = {slot, options};
    return mesh;
  },
} as unknown as BuildContext;

const SIDE = {tracks: [{title: 'First track', duration: 200}]};
function lp(id: string, pressing?: Pressing): CatalogRecord {
  return {
    id,
    artist: 'A Band',
    title: id,
    year: 1970,
    genre: 'rock',
    format: 'lp12',
    ...(pressing && {pressing}),
    source: {kind: 'spotify', albumId: id},
    sides: [SIDE, SIDE],
    cover: {palette: ['#223344', '#ddccbb', '#ff5a1f']},
  };
}
const a78 = (id: string): CatalogRecord => ({
  ...lp(id),
  genre: 'shellac',
  format: 'shellac10',
  source: {kind: 'house', credit: 'c', sourceUrl: 'u', licence: 'l'},
});

const BROWN: Pressing = {name: 'Brown', color: '#84421a', pattern: 'marble', second: '#1c0d07'};
const GOLD: Pressing = {name: 'Gold', color: '#9a7826', pattern: 'marble', second: '#456f1c'};
const ORANGE: Pressing = {name: 'Orange', color: '#ff5500', pattern: 'plain', clear: 0.15};
const RED: Pressing = {name: 'Red', color: '#c8202a', pattern: 'plain'};
const SPLASH: Pressing = {
  name: 'Splash',
  color: '#e9f1f2',
  pattern: 'splash',
  second: '#2f8fd8',
  clear: 0.85,
};

const RECORDS = [
  lp('black-1'),
  lp('black-2'),
  lp('brown', BROWN),
  lp('gold', GOLD),
  lp('orange', ORANGE),
  lp('red', RED),
  lp('splash', SPLASH),
  a78('a-78'),
  a78('another-78'),
];

/** What each stand-in's playing surface was asked to be made of. */
function faces(records: CatalogRecord[]) {
  const spares = buildSpares(ctx, records);
  return spares.children
    .filter((child) => child.name === 'disc')
    .map(
      (disc) =>
        disc.getObjectByName('surface:0')!.userData.part as {
          slot: MaterialSlot;
          options: MaterialOptions;
        },
    );
}

describe('the spare records', () => {
  it('are one for each kind of record there is: by format, pattern, and solid or see-through', () => {
    expect(faces(RECORDS).map(({slot, options}) => [slot, options.pressing?.name])).toEqual([
      ['vinyl', undefined],
      // Two marbles differ in colour only: one stand-in does for both.
      ['vinyl', 'Brown'],
      ['vinyl', 'Orange'],
      ['vinyl', 'Red'],
      ['vinyl', 'Splash'],
      ['shellac', undefined],
    ]);
  });

  it('have grooves and a printed label, as the records they stand for', () => {
    const spares = buildSpares(ctx, RECORDS);
    for (const disc of spares.children.filter((child) => child.name === 'disc')) {
      expect(disc.getObjectByName('surface:0')!.userData.part.options.grooves).toBeDefined();
      expect(disc.getObjectByName('label:0')!.userData.part.options.map).toBeDefined();
    }
  });

  it('carry dust', () => {
    const spares = buildSpares(ctx, RECORDS);
    expect(spares.children.filter((child) => child instanceof InstancedMesh)).toHaveLength(1);
  });

  it('stand behind the wall, where no view looks', () => {
    const spares = buildSpares(ctx, RECORDS);
    spares.updateMatrixWorld(true);
    expect(new Box3().setFromObject(spares).max.z).toBeLessThan(LAYOUT.wallZ - 0.1);
  });

  it('are none for an empty catalogue, but for the dust', () => {
    expect(faces([])).toEqual([]);
  });
});
