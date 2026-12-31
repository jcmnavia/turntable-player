import {
  DataTexture,
  DoubleSide,
  Texture,
  type Material,
  type MeshStandardNodeMaterial,
} from 'three/webgpu';
import {describe, expect, it} from 'vitest';
import type {MaterialSlot} from '../types';
import {getLook} from '.';
import {createNightLook} from './night';
import {createStudioLook} from './studio';

/** Every slot; the type makes a new one fail the type check until it is listed here. */
const EVERY_SLOT: Record<MaterialSlot, true> = {
  plinth: true,
  plate: true,
  platter: true,
  mat: true,
  rubber: true,
  metal: true,
  darkMetal: true,
  chrome: true,
  carbon: true,
  accent: true,
  key: true,
  acrylic: true,
  ink: true,
  vinyl: true,
  shellac: true,
  paper: true,
  card: true,
  kraft: true,
  wood: true,
  woodDark: true,
  wall: true,
  floor: true,
  rug: true,
  fabric: true,
  cone: true,
  ceramic: true,
  leaf: true,
  brass: true,
  bristle: true,
  white: true,
  black: true,
};
const SLOTS = Object.keys(EVERY_SLOT) as MaterialSlot[];

type Coloured = Material & MeshStandardNodeMaterial;

/** What `setGlowLevel` changes on a glow material. */
function brightness(material: Material): number {
  return (material as Coloured).emissiveIntensity;
}

describe.each([
  ['studio', createStudioLook],
  ['night', createNightLook],
])('the %s look', (id, create) => {
  it('has its id', () => {
    expect(create().id).toBe(id);
  });

  it('makes one material per slot and colour', () => {
    const look = create();
    for (const slot of SLOTS) {
      const material = look.material(slot);
      expect(material, slot).toBeDefined();
      expect(look.material(slot), slot).toBe(material);
      expect(look.material(slot, {color: '#123456'}), slot).not.toBe(material);
    }
  });

  it('shows a map untinted, unless a colour is given', () => {
    const look = create();
    const map = new Texture();
    for (const slot of SLOTS) {
      const plain = look.material(slot, {map}) as Coloured;
      expect(plain.map, slot).toBe(map);
      expect(plain.color.getHexString(), slot).toBe('ffffff');
      const tinted = look.material(slot, {map, color: '#ff0000'}) as Coloured;
      expect(tinted.color.getHexString(), slot).toBe('ff0000');
    }
  });

  it('cuts a printed legend out of its surface', () => {
    const material = create().material('ink', {map: new Texture(), cutout: true}) as Coloured;
    expect(material.alphaTest).toBeGreaterThan(0);
    expect(material.depthWrite).toBe(false);
    expect(material.polygonOffset).toBe(true);
  });

  it('shows both sides when asked', () => {
    const look = create();
    for (const slot of SLOTS) {
      expect(look.material(slot, {doubleSided: true}).side, slot).toBe(DoubleSide);
    }
  });

  it('draws the grooves of a record', () => {
    const look = create();
    const grooves = new DataTexture(new Uint8Array([40, 200]), 1, 2);
    for (const slot of ['vinyl', 'shellac'] as const) {
      const cut = look.material(slot, {grooves}) as Coloured;
      expect(cut).not.toBe(look.material(slot));
      expect(cut.colorNode).not.toBeNull();
    }
  });

  it('makes a new glow material each time and lights it', () => {
    const look = create();
    const glow = look.glowMaterial('#ff5a1f');
    expect(look.glowMaterial('#ff5a1f')).not.toBe(glow);
    look.setGlowLevel(glow, 0);
    const dark = brightness(glow);
    look.setGlowLevel(glow, 1);
    expect(brightness(glow)).toBeGreaterThan(dark);
  });

  it('keeps one hover material per material', () => {
    const look = create();
    const material = look.material('key');
    const lit = look.hover(material);
    expect(lit).not.toBe(material);
    expect(look.hover(material)).toBe(lit);
  });
});

describe('the night look', () => {
  it('uses the same surfaces as Studio', () => {
    const studio = createStudioLook();
    const night = createNightLook();
    for (const slot of SLOTS) {
      const day = studio.material(slot) as Coloured;
      const dark = night.material(slot) as Coloured;
      expect(dark.type, slot).toBe(day.type);
      expect(dark.color.getHex(), slot).toBe(day.color.getHex());
      expect(dark.roughness, slot).toBe(day.roughness);
    }
  });

  it('glows 1.6 times brighter than Studio', () => {
    const studio = createStudioLook();
    const night = createNightLook();
    const day = studio.glowMaterial('#bcd9ff');
    const dark = night.glowMaterial('#bcd9ff');
    studio.setGlowLevel(day, 0.35);
    night.setGlowLevel(dark, 0.35);
    expect(brightness(dark)).toBeCloseTo(brightness(day) * 1.6);
  });
});

describe('getLook', () => {
  it('gives the look asked for', () => {
    expect(getLook('studio').id).toBe('studio');
    expect(getLook('night').id).toBe('night');
  });
});
