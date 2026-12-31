import {
  DataTexture,
  DoubleSide,
  FrontSide,
  MeshToonNodeMaterial,
  NearestFilter,
  Texture,
  type Material,
  type MeshStandardNodeMaterial,
} from 'three/webgpu';
import {describe, expect, it} from 'vitest';
import type {Pressing} from '../../data/types';
import type {MaterialSlot} from '../types';
import {getLook} from '.';
import {createNightLook} from './night';
import {createStudioLook} from './studio';
import {createToonLook} from './toon';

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

const ORANGE: Pressing = {name: 'Neon orange vinyl', color: '#ff5412', pattern: 'plain'};
const CLEAR: Pressing = {
  name: 'Clear vinyl with a blue splash',
  color: '#e9f1f2',
  pattern: 'splash',
  second: '#2f8fd8',
  clear: 0.6,
};

/** A groove profile of two steps, enough to tell a playing surface from the body. */
const someGrooves = (): DataTexture => new DataTexture(new Uint8Array([40, 200]), 1, 2);

/** What `setGlowLevel` changes on a glow material: a uniform in Toon, emissive elsewhere. */
function brightness(material: Material): number {
  const glow = material as Coloured & {brightness?: {value: number}};
  return glow.brightness?.value ?? glow.emissiveIntensity;
}

describe.each([
  ['studio', createStudioLook],
  ['night', createNightLook],
  ['toon', createToonLook],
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
    const grooves = someGrooves();
    for (const slot of ['vinyl', 'shellac'] as const) {
      const cut = look.material(slot, {grooves}) as Coloured;
      expect(cut).not.toBe(look.material(slot));
      expect(cut.colorNode).not.toBeNull();
    }
  });

  it('gives a pressed record its own material, one per pressing', () => {
    const look = create();
    const material = look.material('vinyl', {pressing: ORANGE});
    expect(material).not.toBe(look.material('vinyl'));
    expect(look.material('vinyl', {pressing: {...ORANGE}})).toBe(material);
    // The name is not part of what a record looks like.
    expect(look.material('vinyl', {pressing: {...ORANGE, name: 'Orange'}})).toBe(material);
    expect(look.material('vinyl', {pressing: {...ORANGE, color: '#123456'}})).not.toBe(material);
  });

  it('tells two pressings apart by their pattern, their second colour and how clear they are', () => {
    const look = create();
    const marble: Pressing = {name: 'm', color: '#7a3b14', pattern: 'marble', second: '#1c0d07'};
    const material = look.material('vinyl', {pressing: marble});
    for (const other of [
      {...marble, pattern: 'splatter' as const},
      {...marble, second: '#1c0d08'},
      {...marble, clear: 0.5},
    ]) {
      expect(look.material('vinyl', {pressing: other})).not.toBe(material);
    }
  });

  it('leaves shellac as it is, whatever pressing it is handed', () => {
    const look = create();
    for (const options of [{}, {grooves: someGrooves()}]) {
      const plain = look.material('shellac', options) as Coloured;
      const handed = look.material('shellac', {...options, pressing: CLEAR}) as Coloured;
      expect(handed.transparent).toBe(false);
      expect(handed.opacityNode ?? null).toBeNull();
      expect(handed.colorNode == null).toBe(plain.colorNode == null);
    }
  });

  it('colours a pressed record, body and playing surface', () => {
    const look = create();
    for (const options of [{}, {grooves: someGrooves()}]) {
      const material = look.material('vinyl', {...options, pressing: ORANGE}) as Coloured;
      expect(material.colorNode).not.toBeNull();
    }
  });

  it('is see-through only when the pressing is clear', () => {
    const look = create();
    const grooves = someGrooves();
    for (const options of [{}, {grooves}]) {
      // In Toon the body of a clear record stays solid: it carries the ink line of the rim.
      const through = id !== 'toon' || 'grooves' in options;
      const clear = look.material('vinyl', {...options, pressing: CLEAR}) as Coloured;
      expect(clear.transparent).toBe(through);
      expect(clear.opacityNode != null).toBe(through);
      expect(clear.depthWrite).toBe(true);
      expect(clear.side).toBe(FrontSide);
      for (const pressing of [ORANGE, undefined]) {
        const solid = look.material('vinyl', {...options, pressing}) as Coloured;
        expect(solid.transparent).toBe(false);
        expect(solid.opacityNode ?? null).toBeNull();
      }
    }
  });

  it('keeps black vinyl solid', () => {
    const black = create().material('vinyl', {grooves: someGrooves()}) as Coloured;
    expect(black.transparent).toBe(false);
    if (id === 'toon') {
      expect(black).toBeInstanceOf(MeshToonNodeMaterial);
      expect((black as {isMeshToonMaterial?: boolean}).isMeshToonMaterial).toBe(true);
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

describe('the toon look', () => {
  /** What the ink pass asks of a material before it draws an outline around its mesh. */
  const inked = (material: Material): boolean => {
    const toon = material as {isMeshToonMaterial?: boolean; isMeshToonNodeMaterial?: boolean};
    return toon.isMeshToonMaterial === true || toon.isMeshToonNodeMaterial === true;
  };

  it('shades every slot in the same four flat steps', () => {
    const look = createToonLook();
    const first = look.material('plinth') as MeshToonNodeMaterial;
    for (const slot of SLOTS) {
      const material = look.material(slot) as MeshToonNodeMaterial;
      expect(material, slot).toBeInstanceOf(MeshToonNodeMaterial);
      expect(material.gradientMap, slot).toBe(first.gradientMap);
    }
    const steps = first.gradientMap as DataTexture;
    expect(steps.image.width).toBe(4);
    expect(steps.image.height).toBe(1);
    const levels = Array.from(steps.image.data as Uint8Array, (value) => value / 255);
    [0.45, 0.72, 0.9, 1].forEach((level, i) => expect(levels[i]).toBeCloseTo(level, 2));
    expect(steps.magFilter).toBe(NearestFilter);
    expect(steps.minFilter).toBe(NearestFilter);
    expect(steps.generateMipmaps).toBe(false);
  });

  it('paints the slots in its own flat palette', () => {
    const look = createToonLook();
    const hex = (slot: MaterialSlot): string =>
      (look.material(slot) as Coloured).color.getHexString();
    expect(hex('plinth')).toBe('f7efe2');
    expect(hex('accent')).toBe('ff6a3d');
    expect(hex('rug')).toBe('7b6fe0');
    expect(hex('black')).toBe('2b2740');
  });

  it('keeps the cover clear', () => {
    const cover = createToonLook().material('acrylic');
    expect(cover.transparent).toBe(true);
    expect(cover.opacity).toBe(0.22);
    expect(cover.depthWrite).toBe(false);
    expect(cover.side).toBe(DoubleSide);
  });

  it('inks solid parts and leaves clear, printed and glowing ones alone', () => {
    const look = createToonLook();
    const clear = look.material('acrylic');
    const print = look.material('ink', {map: new Texture(), cutout: true});
    for (const slot of SLOTS) {
      expect(inked(look.material(slot)), slot).toBe(slot !== 'acrylic');
    }
    expect(inked(look.glowMaterial('#ff5a1f'))).toBe(false);
    expect(inked(print)).toBe(false);
    // The pointer must not give them an outline.
    expect(inked(look.hover(clear))).toBe(false);
    expect(inked(look.hover(print))).toBe(false);
    expect(inked(look.hover(look.material('key')))).toBe(true);
  });

  it('leaves a part that lies flat on another without ink of its own', () => {
    const look = createToonLook();
    const map = new Texture();
    expect(inked(look.material('paper', {map}))).toBe(true);
    const label = look.material('paper', {map, inkless: true});
    expect(inked(label)).toBe(false);
    expect(label).not.toBe(look.material('paper', {map}));
    // It is solid all the same.
    expect(label.transparent).toBe(false);
    expect(label.depthWrite).toBe(true);
  });

  it('inks the body of a clear record and not its playing surfaces', () => {
    const look = createToonLook();
    const surface = look.material('vinyl', {grooves: someGrooves(), pressing: CLEAR});
    expect((surface as {isMeshToonMaterial?: boolean}).isMeshToonMaterial).toBe(false);
    const body = look.material('vinyl', {pressing: CLEAR});
    expect((body as {isMeshToonMaterial?: boolean}).isMeshToonMaterial).toBe(true);
    expect(inked(look.material('vinyl', {grooves: someGrooves(), pressing: ORANGE}))).toBe(true);
  });

  it('shows a glow at a quarter of its colour when off and all of it when on', () => {
    const look = createToonLook();
    const glow = look.glowMaterial('#ff5a1f');
    expect(brightness(glow)).toBe(0.25);
    look.setGlowLevel(glow, 1);
    expect(brightness(glow)).toBe(1);
    look.setGlowLevel(glow, 0.5);
    expect(brightness(glow)).toBe(0.625);
    look.setGlowLevel(glow, 0);
    expect(brightness(glow)).toBe(0.25);
  });

  it('lights a glow that is under the pointer', () => {
    const look = createToonLook();
    const glow = look.glowMaterial('#ff5a1f');
    const lit = look.hover(glow);
    look.setGlowLevel(lit, 1);
    expect(brightness(lit)).toBe(1);
    expect(brightness(glow)).toBe(1);
  });

  it('is 12 % lighter under the pointer', () => {
    const look = createToonLook();
    const material = look.material('rug') as Coloured;
    const lit = look.hover(material) as Coloured;
    expect(lit.color.r).toBeCloseTo(material.color.r * 1.12);
    expect(lit.color.g).toBeCloseTo(material.color.g * 1.12);
    expect(lit.color.b).toBeCloseTo(material.color.b * 1.12);
  });
});

describe('getLook', () => {
  it('gives the look asked for', () => {
    expect(getLook('studio').id).toBe('studio');
    expect(getLook('night').id).toBe('night');
    expect(getLook('toon').id).toBe('toon');
  });
});
