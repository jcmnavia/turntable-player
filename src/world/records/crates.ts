import {BoxGeometry, Group, PlaneGeometry, type Mesh, type Object3D} from 'three/webgpu';
import {GENRES, type CatalogRecord, type Genre} from '../../data/types';
import {clamp, smooth, stepSpring} from '../../sim/springs';
import type {Spring} from '../../sim/types';
import {roundedBox} from '../geo';
import {LAYOUT, type BuildContext} from '../types';
import {canvasTexture} from './canvas';
import {buildJacket, JACKET_SIZE, type JacketModel} from './jacket';
import {drawDivider} from './textures';

/** Which genres stand in which crate, front to back. */
const CRATE_GENRES: Genre[][] = [
  ['jazz', 'rock', 'indie', 'pop'],
  ['electronic', 'soul', 'oldies', 'shellac'],
];

const CRATE = {width: 0.345, depth: 0.37, height: 0.19, wall: 0.009};
/** How far a sleeve leans away from the viewer at rest, and towards them when flipped forward. */
const LEAN_BACK = -0.2;
const LEAN_FORWARD = 0.42;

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
  /** Invisible boxes over each crate that catch the pointer. */
  targets: [Mesh, Mesh];
  jackets: Map<string, JacketModel>;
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
  const targets: Mesh[] = [];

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
        const height = 0.334;
        const card = ctx.part(roundedBox(0.318, height, 0.0016, 0.0006, 1), 'kraft');
        card.position.y = height / 2;
        const tab = ctx.part(new PlaneGeometry(0.11, 0.0275), 'kraft', {
          map: canvasTexture(256, 64, (c) => drawDivider(c, 256, 64, item.divider)),
        });
        // Tabs step across the crate so each one can be read.
        const step = slots.filter((s) => s.crate === crate && s.recordId === null).length;
        tab.position.set(-0.1 + (step % 3) * 0.1, height - 0.016, 0.001);
        tab.castShadow = false;
        pivot.add(card, tab);
      } else {
        const jacket = buildJacket(ctx, item.record);
        jacket.root.position.y = jacket.size / 2;
        pivot.add(jacket.root);
        slot.jacket = jacket;
        slot.recordId = item.record.id;
        jackets.set(item.record.id, jacket);
      }
      slots.push(slot);
    });

    const target = ctx.part(
      new BoxGeometry(CRATE.width + 0.03, JACKET_SIZE.lp12 + 0.12, CRATE.depth + 0.16),
      'black',
    );
    target.visible = false;
    target.castShadow = false;
    target.userData.target = true;
    target.position.set(0, (JACKET_SIZE.lp12 + 0.12) / 2, 0.02);
    holder.add(target);
    targets.push(target);
  });

  return {root, slots, targets: targets as [Mesh, Mesh], jackets};
}

/**
 * Flipping through the crates: sleeves in front of the focus lean towards the viewer, the rest
 * lean back, so the focused sleeve shows its cover. Each sleeve follows on a spring, which is
 * what makes them ripple.
 */
export class Riffle {
  /** Per crate: which slot is open, as a fraction between slots, or null when left alone. */
  private readonly focus: (number | null)[] = [null, null];

  constructor(private readonly model: CratesModel) {}

  /** The slot index in `crate` that a point `z` (world) across its depth stands for. */
  indexAt(crate: number, z: number): number {
    const mine = this.model.slots.filter((slot) => slot.crate === crate);
    if (mine.length === 0) return 0;
    const first = mine[0].pivot;
    const last = mine[mine.length - 1].pivot;
    const holderZ = LAYOUT.crates[crate].z;
    const frontZ = holderZ + first.position.z;
    const backZ = holderZ + last.position.z;
    if (frontZ === backZ) return 0;
    return clamp(((frontZ - z) / (frontZ - backZ)) * (mine.length - 1), 0, mine.length - 1);
  }

  setFocus(crate: number, focus: number | null): void {
    this.focus[crate] = focus;
  }

  /** Opens the crate at a record, and returns its slot. */
  open(recordId: string): Slot | null {
    const slot = this.model.slots.find((s) => s.recordId === recordId) ?? null;
    if (slot) this.focus[slot.crate] = slot.index;
    return slot;
  }

  /** The record whose cover is showing in `crate`, if any. */
  focused(crate: number): Slot | null {
    const focus = this.focus[crate];
    if (focus === null) return null;
    const mine = this.model.slots.filter((slot) => slot.crate === crate);
    // The nearest slot at or behind the focus that still holds a jacket.
    const start = Math.round(focus);
    for (let offset = 0; offset < mine.length; offset++) {
      for (const index of [start + offset, start - offset]) {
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
