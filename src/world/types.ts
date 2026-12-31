import type {BufferGeometry, Group, Material, Mesh, Object3D, Texture} from 'three/webgpu';
import type {CatalogRecord, Pressing} from '../data/types';
import type {SideLayout, Speed} from '../sim/types';

/**
 * Shapes shared by everything that builds or shows 3D. World coordinates: metres, origin at the
 * centre of the sideboard's top surface, +X right, +Z towards the listener, +Y up.
 */

export type LookId = 'studio' | 'toon' | 'night';

export const LOOKS: readonly {id: LookId; label: string}[] = [
  {id: 'studio', label: 'Studio'},
  {id: 'toon', label: 'Toon'},
  {id: 'night', label: 'Night'},
];

/**
 * What a surface is made of. Models name a slot and never a colour or a material class, so
 * that a look can restyle the whole scene.
 */
export type MaterialSlot =
  // deck
  | 'plinth' // the deck's body: matte lacquer
  | 'plate' // its top plate: anodised aluminium
  | 'platter' // machined aluminium
  | 'mat' // felt slip mat
  | 'rubber'
  | 'metal' // satin aluminium
  | 'darkMetal' // black anodised
  | 'chrome' // polished
  | 'carbon' // arm tube
  | 'accent' // the deck's one colour accent
  | 'key' // buttons and caps: soft-touch plastic
  | 'acrylic' // dust cover: clear
  | 'ink' // printed markings
  // records
  | 'vinyl'
  | 'shellac'
  | 'paper' // inner sleeves, labels
  | 'card' // jackets
  | 'kraft' // 78 sleeves, crates' dividers
  // room
  | 'wood'
  | 'woodDark'
  | 'wall'
  | 'floor'
  | 'rug'
  | 'fabric'
  | 'cone' // speaker cones
  | 'ceramic'
  | 'leaf'
  | 'brass'
  | 'bristle' // carbon fibre brush hairs
  | 'white'
  | 'black';

export interface MaterialOptions {
  /** Replaces the slot's colour (CSS hex). */
  color?: string;
  /** Colour texture: cover art, a label, a printed face. */
  map?: Texture;
  /**
   * For `vinyl` and `shellac`: the radial groove profile from `grooveProfile`, as a texture
   * whose V axis runs from the label edge (0) to the disc edge (1).
   */
  grooves?: Texture;
  /** For `vinyl`: what the record is pressed in, when it is not black. */
  pressing?: Pressing;
  doubleSided?: boolean;
  /** The map's alpha cuts the surface out: printed legends, decals. */
  cutout?: boolean;
  /**
   * Lies flat on another part, like a record's label: a look that draws outlines gives it none
   * of its own.
   */
  inkless?: boolean;
}

/** Handed to every model builder. */
export interface BuildContext {
  /** A mesh in the current look. Casts and receives shadows. */
  part(geometry: BufferGeometry, slot: MaterialSlot, options?: MaterialOptions): Mesh;
  /** A small glowing surface (LED, bulb, meter backlight), dark until `setLevel`. */
  glow(geometry: BufferGeometry, color: string): Mesh;
  /** Brightness of a `glow` mesh, 0..1. */
  setLevel(glow: Mesh, level: number): void;
  /** Swaps the colour texture of a `part` (cover art arriving late). */
  setMap(part: Mesh, map: Texture | null): void;
}

/** A look: how slots become materials, and the lights and post-processing around them. */
export interface Look {
  readonly id: LookId;
  material(slot: MaterialSlot, options?: MaterialOptions): Material;
  glowMaterial(color: string): Material;
  setGlowLevel(material: Material, level: number): void;
}

/** Places on the sideboard and in the room. All in world coordinates. */
export const LAYOUT = {
  sideboard: {width: 2.4, depth: 0.48, height: 0.62},
  floorY: -0.62,
  wallZ: -0.27,
  /** Where the deck's origin (centre of the plinth top) sits. */
  deck: {x: -0.1, y: 0.074, z: 0.02},
  amp: {x: 0.52, z: -0.02},
  tipTray: {x: 0.215, z: 0.155},
  brushStand: {x: 0.215, z: 0.02},
  crates: [
    {x: -0.99, z: 0},
    {x: -0.63, z: 0},
  ],
  /** The wall ledge that shows the jacket of the record on the platter. */
  ledge: {x: -0.1, y: 0.62, z: -0.25},
  speakers: [
    {x: -1.52, z: -0.02},
    {x: 1.52, z: -0.02},
  ],
  lamp: {x: 0.99, z: -0.06},
  plant: {x: 2.15, z: 0.05},
  window: {x: -1.9, y: 0.75, width: 1.1, height: 1.5},
} as const;

export interface RoomModel {
  root: Group;
  /** The lamp's bulb, a `glow` mesh. */
  lampBulb: Mesh;
  /** Click target that toggles the lamp. */
  lampSwitch: Object3D;
  /** Each leaf pivots at its base; sway them a few degrees about X and Z. */
  leaves: Object3D[];
}

export interface AmpModel {
  root: Group;
  /** VU needles, left then right. Rotation about their local Z: -0.6 (rest) to 0.6 (peak). */
  needles: [Object3D, Object3D];
  /** Backlights of the two meters, `glow` meshes. */
  meterLights: [Mesh, Mesh];
  /** Turns about its local Z: -2.4 (silent) to 2.4 (full). */
  volumeKnob: Object3D;
  powerLamp: Mesh;
  inputLamps: {phono: Mesh; stream: Mesh};
}

export interface SpeakerModel {
  root: Group;
  /** Moves along its local Z by up to 3 mm with the bass. */
  woofer: Object3D;
  tweeter: Object3D;
}

/** What the generated artwork of a record needs. */
export interface RecordArt {
  record: CatalogRecord;
  /** 0 = A, 1 = B. */
  side: number;
  speed: Speed;
}

/** One entry of the model viewer (`/viewer.html?part=<name>`), found in any `*.viewer.ts`. */
export type ViewerPart =
  | {
      kind: 'model';
      build(ctx: BuildContext): Object3D;
      /** Called every frame with seconds since start. */
      animate?(time: number, dt: number): void;
      /** Camera: distance from the target, and the target. Defaults fit a 0.5 m object. */
      distance?: number;
      target?: [number, number, number];
    }
  | {
      kind: 'flat';
      /** Appends canvases or other elements to `container`. */
      draw(container: HTMLElement): void;
    };

/** The export every `*.viewer.ts` file has. */
export type ViewerParts = Record<string, ViewerPart>;

/** Used by the generated groove texture. */
export interface GrooveProfile {
  /** 0..255 per radial step, index 0 at the label edge, the last at the disc edge. */
  data: Uint8Array;
  layout: SideLayout;
}
