import {
  BoxGeometry,
  Group,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  type BufferGeometry,
  type Mesh,
  type Object3D,
} from 'three/webgpu';
import {GENRES, type CatalogRecord, type Genre} from '../../data/types';
import {smooth, stepSpring} from '../../sim/springs';
import type {Spring} from '../../sim/types';
import {roundedBox} from '../geo';
import {LAYOUT, type BuildContext} from '../types';
import {canvasTexture} from './canvas';
import {buildJacket, JACKET_SIZE, type JacketModel} from './jacket';
import {drawDivider} from './textures';

/** Which genres stand in which crate, front to back. */
const CRATE_GENRES: Genre[][] = [
  ['jazz', 'rock', 'indie', 'pop'],
  ['electronic', 'soul', 'oldies', 'soundtrack', 'shellac'],
];

const CRATE = {width: 0.345, depth: 0.37, height: 0.19, wall: 0.009};
/** A divider's tab: the only part of it that stands above the sleeves. */
const TAB = {width: 0.11, height: 0.0275, above: 0.022};
/**
 * The room round a crate: up past the tabs, and forward past the sleeves that lean out over
 * its front when they are flipped.
 */
const ROOM = {
  width: CRATE.width + 0.03,
  height: JACKET_SIZE.lp12 + 0.12,
  depth: CRATE.depth + 0.2,
  forward: 0.06,
};
/** A divider: a clear frame the size of a sleeve, so that the cover behind it shows untouched. */
const DIVIDER = {width: 0.312, height: JACKET_SIZE.lp12, border: 0.009};

/** The divider's frame, standing on its bottom edge in the XY plane. */
function frame(): BufferGeometry {
  const {width, height, border} = DIVIDER;
  const half = width / 2;
  const outline = new Shape();
  outline.moveTo(-half, 0);
  outline.lineTo(half, 0);
  outline.lineTo(half, height);
  outline.lineTo(-half, height);
  outline.closePath();
  const opening = new Shape();
  opening.moveTo(-half + border, border);
  opening.lineTo(-half + border, height - border);
  opening.lineTo(half - border, height - border);
  opening.lineTo(half - border, border);
  opening.closePath();
  outline.holes.push(opening);
  return new ShapeGeometry(outline);
}
/** How far a sleeve leans away from the viewer at rest, and towards them when flipped forward. */
const LEAN_BACK = -0.2;
const LEAN_FORWARD = 0.42;
/** A sleeve tipping slower than this, in radians a second, has come to rest. */
const STILL = 0.4;

export interface Slot {
  crate: number;
  /** Position in the crate, 0 at the front. */
  index: number;
  /** Tips about its bottom edge: `rotation.x`. Holds the jacket or a divider. */
  pivot: Group;
  lean: Spring;
  jacket: JacketModel | null;
  recordId: string | null;
  /** The jacket is out of the crate. */
  empty: boolean;
}

export interface CratesModel {
  root: Group;
  slots: Slot[];
  /** Each crate with everything that stands in it: what the pointer goes over. */
  holders: [Group, Group];
  /**
   * An invisible box round each crate, tabs and flipped sleeves included: the room a hand
   * needs to flip through it. A sleeve moves away from under a still pointer; the box does not.
   */
  targets: [Mesh, Mesh];
  jackets: Map<string, JacketModel>;
  /** The sleeve or divider a mesh belongs to, while it stands in its crate. */
  slotOf(object: Object3D): Slot | null;
}

function buildBox(ctx: BuildContext): Group {
  const box = new Group();
  const {width, depth, height, wall} = CRATE;
  const floor = ctx.part(roundedBox(width, wall, depth, 0.002, 1), 'wood');
  floor.position.y = wall / 2;
  box.add(floor);
  for (const side of [-1, 1]) {
    const plank = ctx.part(roundedBox(depth, height, wall, 0.002, 1), 'wood');
    plank.rotation.y = Math.PI / 2;
    plank.position.set(side * (width / 2 - wall / 2), height / 2, 0);
    box.add(plank);
  }
  // Front and back are slatted, so the sleeves show between the boards.
  for (const end of [-1, 1]) {
    for (const row of [0, 1]) {
      const slat = ctx.part(roundedBox(width, height * 0.36, wall, 0.002, 1), 'wood');
      slat.position.set(0, height * (0.2 + row * 0.6), end * (depth / 2 - wall / 2));
      box.add(slat);
    }
  }
  return box;
}

export function buildCrates(ctx: BuildContext, records: readonly CatalogRecord[]): CratesModel {
  const root = new Group();
  root.name = 'crates';
  const slots: Slot[] = [];
  const jackets = new Map<string, JacketModel>();
  const holders: Group[] = [];
  const targets: Mesh[] = [];
  const byPivot = new Map<Object3D, Slot>();

  CRATE_GENRES.forEach((genres, crate) => {
    const holder = new Group();
    holder.position.set(LAYOUT.crates[crate].x, 0, LAYOUT.crates[crate].z);
    holder.add(buildBox(ctx));
    root.add(holder);

    // What stands in this crate, front to back: a divider, then its genre's records.
    const items: ({divider: string} | {record: CatalogRecord})[] = [];
    for (const genre of genres) {
      const mine = records.filter((record) => record.genre === genre);
      if (mine.length === 0) continue;
      items.push({divider: GENRES.find((g) => g.id === genre)?.label ?? genre});
      for (const record of mine) items.push({record});
    }

    const usable = CRATE.depth - 2 * CRATE.wall - 0.05;
    const pitch = items.length > 1 ? Math.min(0.016, usable / (items.length - 1)) : 0;
    const front = (pitch * (items.length - 1)) / 2;

    items.forEach((item, index) => {
      const pivot = new Group();
      pivot.position.set(0, CRATE.wall + 0.001, front - index * pitch);
      pivot.rotation.x = LEAN_BACK;
      holder.add(pivot);
      const slot: Slot = {
        crate,
        index,
        pivot,
        lean: {x: LEAN_BACK, v: 0},
        jacket: null,
        recordId: null,
        empty: false,
      };

      if ('divider' in item) {
        // A clear frame, which hides no cover, and the genre's name on a tab above the sleeves.
        const {height} = DIVIDER;
        const sheet = ctx.part(frame(), 'acrylic', {doubleSided: true});
        sheet.castShadow = false;
        sheet.receiveShadow = false;
        const tab = new Group();
        const card = ctx.part(roundedBox(TAB.width, TAB.height, 0.002, 0.0008, 1), 'kraft');
        const name = canvasTexture(256, 64, (c) => drawDivider(c, 256, 64, item.divider));
        // Read from the front, and from behind once the divider has been flipped forward.
        for (const side of [1, -1]) {
          const print = ctx.part(new PlaneGeometry(TAB.width, TAB.height), 'kraft', {map: name});
          print.position.z = side * 0.0011;
          if (side < 0) print.rotation.y = Math.PI;
          print.castShadow = false;
          tab.add(print);
        }
        tab.add(card);
        // Tabs step across the crate so each one can be read.
        const step = slots.filter((s) => s.crate === crate && s.recordId === null).length;
        tab.position.set(-0.1 + (step % 3) * 0.1, height + TAB.above - TAB.height / 2, 0);
        pivot.add(sheet, tab);
      } else {
        const jacket = buildJacket(ctx, item.record);
        jacket.root.position.y = jacket.size / 2;
        pivot.add(jacket.root);
        slot.jacket = jacket;
        slot.recordId = item.record.id;
        jackets.set(item.record.id, jacket);
      }
      slots.push(slot);
      byPivot.set(pivot, slot);
    });
    holders.push(holder);

    // Beside the crate, not in it: a ray into the crate has to meet the sleeves themselves.
    const target = ctx.part(new BoxGeometry(ROOM.width, ROOM.height, ROOM.depth), 'black');
    target.visible = false;
    target.castShadow = false;
    target.userData.target = true;
    target.position.set(holder.position.x, ROOM.height / 2, holder.position.z + ROOM.forward);
    root.add(target);
    targets.push(target);
  });

  return {
    root,
    slots,
    holders: holders as [Group, Group],
    targets: targets as [Mesh, Mesh],
    jackets,
    slotOf(object) {
      for (let node: Object3D | null = object; node; node = node.parent) {
        const slot = byPivot.get(node);
        if (slot) return slot;
      }
      return null;
    },
  };
}

/**
 * Flipping through the crates: sleeves in front of the focus lean towards the viewer, the rest
 * lean back, so the focused sleeve shows its cover. Each sleeve follows on a spring, which is
 * what makes them ripple.
 */
export class Riffle {
  /** Per crate: the index of the slot that is open, or null when left alone. */
  private readonly focus: (number | null)[] = [null, null];
  /** Per crate: the part of a sleeve a sliding finger has gone since the last one flipped. */
  private readonly travel = [0, 0];

  constructor(private readonly model: CratesModel) {}

  /** Opens a crate at the sleeve that was touched; at a divider, at the first record behind it. */
  focusOn(slot: Slot): void {
    this.focus[slot.crate] = slot.jacket ? slot.index : slot.index + 1;
  }

  /**
   * Moves the opening `by` records towards the back of the crate (towards the front if
   * negative), a part of a record at a time: a finger sliding over the sleeves.
   */
  step(crate: number, by: number): void {
    this.travel[crate]! += by;
    const whole = Math.trunc(this.travel[crate]!);
    if (whole === 0) return;
    this.travel[crate]! -= whole;
    const records = this.model.slots.filter((s) => s.crate === crate && s.jacket && !s.empty);
    const open = this.focused(crate);
    const from = open ? records.indexOf(open) : -1;
    const to = records[Math.min(records.length - 1, Math.max(0, from + whole))];
    if (to) this.focus[crate] = to.index;
  }

  /** Whether a sleeve is still falling into place: nothing to point at yet. */
  moving(slot: Slot): boolean {
    return Math.abs(slot.lean.v) > STILL;
  }

  /** Lets the sleeves of a crate fall back. */
  close(crate: number): void {
    this.focus[crate] = null;
    this.travel[crate] = 0;
  }

  /** Opens the crate at a record, and returns its slot. */
  open(recordId: string): Slot | null {
    const slot = this.model.slots.find((s) => s.recordId === recordId) ?? null;
    if (slot) this.focus[slot.crate] = slot.index;
    return slot;
  }

  /** The sleeve `crate` is open at, if it stands in its place: the one whose cover shows. */
  opened(crate: number): Slot | null {
    const focus = this.focus[crate];
    if (focus === null || focus === undefined) return null;
    const slot = this.model.slots.find((s) => s.crate === crate && s.index === focus);
    return slot?.jacket && !slot.empty ? slot : null;
  }

  /**
   * The sleeve a click in the open `crate` is about: the one it is open at or, where that
   * one is out, the nearest that still stands.
   */
  focused(crate: number): Slot | null {
    const focus = this.focus[crate];
    if (focus === null) return null;
    const mine = this.model.slots.filter((slot) => slot.crate === crate);
    // The nearest slot at or behind the focus that still holds a jacket.
    for (let offset = 0; offset < mine.length; offset++) {
      for (const index of [focus + offset, focus - offset]) {
        const slot = mine[index];
        if (slot?.jacket && !slot.empty) return slot;
      }
    }
    return null;
  }

  update(dt: number): void {
    for (const slot of this.model.slots) {
      const focus = this.focus[slot.crate];
      let target = LEAN_BACK;
      if (focus !== null) {
        // 0 at the focused sleeve and behind it, 1 for those in front.
        const ahead = smooth(focus - slot.index);
        target = LEAN_BACK + (LEAN_FORWARD - LEAN_BACK) * ahead;
      }
      stepSpring(slot.lean, target, 140, 0.6, dt);
      slot.pivot.rotation.x = slot.lean.x;
    }
  }
}

/** Takes a jacket out of its slot, keeping it where it is in the world. */
export function detach(slot: Slot, scene: Object3D): JacketModel | null {
  const jacket = slot.jacket;
  if (!jacket || slot.empty) return null;
  scene.attach(jacket.root);
  slot.empty = true;
  return jacket;
}

/** Puts a jacket back under its slot's pivot, keeping it where it is in the world. */
export function reattach(slot: Slot): void {
  if (!slot.jacket) return;
  slot.pivot.attach(slot.jacket.root);
  slot.empty = false;
}

/** Where a jacket rests inside its slot's pivot. */
export function restHeight(jacket: JacketModel): number {
  return jacket.size / 2;
}
