import {
  Box3,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Texture,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three/webgpu';
import {describe, expect, it, vi} from 'vitest';
import type {CatalogRecord, Genre} from '../../data/types';
import type {BuildContext} from '../types';
import {buildCrates, Riffle} from './crates';

// The sleeves' printing needs a real canvas; what stands where does not.
vi.mock('./canvas', () => ({canvasTexture: () => new Texture()}));

const ctx = {
  part: (geometry: BufferGeometry) => new Mesh(geometry, new MeshBasicMaterial()),
  setMap: () => {},
} as unknown as BuildContext;

function record(id: string, genre: Genre): CatalogRecord {
  const side = {tracks: [{title: 'First track', duration: 200}]};
  return {
    id,
    artist: `Artist of ${id}`,
    title: id,
    year: 1970,
    genre,
    format: 'lp12',
    source: {kind: 'spotify', albumId: id},
    sides: [side, side],
    cover: {palette: ['#223344', '#ddccbb', '#ff5a1f']},
  };
}

/** The left crate: a Jazz divider, six jazz records, a Rock divider, six rock records. */
const RECORDS = [
  ...Array.from({length: 6}, (_, i) => record(`jazz-${i}`, 'jazz')),
  ...Array.from({length: 6}, (_, i) => record(`rock-${i}`, 'rock')),
];

function setup() {
  const crates = buildCrates(ctx, RECORDS);
  const riffle = new Riffle(crates);
  const mine = crates.slots.filter((slot) => slot.crate === 0);
  /** Lets the sleeves come to rest where the riffle wants them. */
  const settle = (): void => {
    for (let frame = 0; frame < 240; frame++) riffle.update(1 / 60);
    crates.root.updateMatrixWorld(true);
  };
  settle();
  /** What a pointer at the crate view's camera meets on its way to `towards`. */
  const meets = (towards: Vector3): Object3D | null => {
    const eye = new Vector3(crates.holders[0].position.x, 0.78, 0.92);
    const ray = new Raycaster(eye, towards.clone().sub(eye).normalize());
    return ray.intersectObject(crates.holders[0], true)[0]?.object ?? null;
  };
  /**
   * A point on the front cover of a sleeve, `up` of the way from its foot to its top edge, near
   * its right side, where no divider's tab stands in front of it in this crate.
   */
  const onCover = (index: number, up: number): Vector3 => {
    const {pivot, jacket} = mine[index]!;
    return pivot.localToWorld(new Vector3(0.14, jacket!.size * up, 0.003));
  };
  return {crates, riffle, mine, settle, meets, onCover};
}

describe('the crates', () => {
  it('know which sleeve or divider a mesh belongs to', () => {
    const {crates, mine} = setup();
    const sleeve = mine[3]!;
    expect(crates.slotOf(sleeve.jacket!.front)).toBe(sleeve);
    // A divider: its clear frame, and the print on its tab.
    const [sheet, tab] = mine[0]!.pivot.children;
    expect(crates.slotOf(sheet!)).toBe(mine[0]);
    expect(crates.slotOf(tab!.children[0]!)).toBe(mine[0]);
    // The wooden box is nobody's sleeve.
    const plank = crates.holders[0].children[0]!.children[0]!;
    expect(crates.slotOf(plank)).toBeNull();
  });

  it('stand a divider before each genre, then its records', () => {
    const {mine} = setup();
    expect(mine.map((slot) => slot.recordId ?? 'divider')).toEqual([
      'divider',
      ...RECORDS.slice(0, 6).map((r) => r.id),
      'divider',
      ...RECORDS.slice(6).map((r) => r.id),
    ]);
  });

  it('keep the soundtracks in the right crate, behind the oldies and before the 78s', () => {
    const right = [
      ...Array.from({length: 6}, (_, i) => record(`electronic-${i}`, 'electronic')),
      ...Array.from({length: 6}, (_, i) => record(`soul-${i}`, 'soul')),
      ...Array.from({length: 6}, (_, i) => record(`oldies-${i}`, 'oldies')),
      ...Array.from({length: 3}, (_, i) => record(`soundtrack-${i}`, 'soundtrack')),
      ...Array.from({length: 4}, (_, i) => record(`shellac-${i}`, 'shellac')),
    ];
    const slots = buildCrates(ctx, right).slots.filter((slot) => slot.crate === 1);
    const names = slots.map((slot) => slot.recordId ?? 'divider');
    expect(names.slice(20, 29)).toEqual([
      'oldies-5',
      'divider',
      'soundtrack-0',
      'soundtrack-1',
      'soundtrack-2',
      'divider',
      'shellac-0',
      'shellac-1',
      'shellac-2',
    ]);
    // Thirty things in one crate: a finger still has a centimetre of each sleeve's edge.
    expect(slots).toHaveLength(30);
    for (let i = 1; i < slots.length; i++) {
      const apart = slots[i - 1]!.pivot.position.z - slots[i]!.pivot.position.z;
      expect(apart).toBeGreaterThanOrEqual(0.01);
    }
  });
});

describe('the room round a crate', () => {
  it('takes in the tabs and the sleeves that have been flipped forward', () => {
    const {crates, riffle, mine, settle} = setup();
    const room = new Box3().setFromObject(crates.targets[0]);
    riffle.focusOn(mine[13]!);
    settle();
    for (const slot of mine) {
      for (const part of slot.pivot.children) {
        const box = new Box3().setFromObject(part);
        expect(room.containsBox(box), `slot ${slot.index}`).toBe(true);
      }
    }
  });

  it('is not seen, and is no part of what stands in the crate', () => {
    const {crates} = setup();
    for (const [index, target] of crates.targets.entries()) {
      expect(target.visible).toBe(false);
      expect(target.userData.target).toBe(true);
      let inside = false;
      crates.holders[index]!.traverse((child) => (inside ||= child === target));
      expect(inside).toBe(false);
    }
  });
});

describe('flipping through a crate', () => {
  it('opens at the sleeve that was touched', () => {
    const {riffle, mine} = setup();
    riffle.focusOn(mine[4]!);
    expect(riffle.focused(0)).toBe(mine[4]);
  });

  it('opens at the first record of a genre when its divider is touched', () => {
    const {riffle, mine} = setup();
    riffle.focusOn(mine[7]!);
    expect(mine[7]!.recordId).toBeNull();
    expect(riffle.focused(0)).toBe(mine[8]);
  });

  it('tells the sleeve it is open at from the nearest one, when that sleeve is out', () => {
    const {riffle, mine} = setup();
    expect(riffle.opened(0)).toBeNull();
    riffle.focusOn(mine[4]!);
    expect(riffle.opened(0)).toBe(mine[4]);
    mine[4]!.empty = true;
    expect(riffle.opened(0)).toBeNull();
    expect(riffle.focused(0)).toBe(mine[5]);
  });

  it('shuts again', () => {
    const {riffle, mine} = setup();
    riffle.focusOn(mine[4]!);
    riffle.close(0);
    expect(riffle.focused(0)).toBeNull();
  });

  it('shows the cover of the open sleeve to a pointer that goes down onto it', () => {
    const {crates, riffle, mine, settle, meets, onCover} = setup();
    for (const index of [1, 5, 9, 13]) {
      riffle.focusOn(mine[index]!);
      settle();
      // From just under the top edge down to where the sleeves in front begin: all that sleeve's.
      for (const up of [0.95, 0.8, 0.62]) {
        const met = meets(onCover(index, up));
        expect(met && crates.slotOf(met)?.index, `sleeve ${index} at ${up}`).toBe(index);
      }
    }
  });

  it('lets a pointer reach every sleeve of a shut crate by its top edge', () => {
    const {crates, mine, meets, onCover} = setup();
    const reached = mine
      .filter((slot) => slot.jacket)
      .map((slot) => {
        const met = meets(onCover(slot.index, 0.99));
        return met ? crates.slotOf(met)?.index : null;
      });
    expect(reached).toEqual(mine.filter((slot) => slot.jacket).map((slot) => slot.index));
  });

  it('lets a pointer through a divider to the cover behind it', () => {
    const {crates, mine, meets} = setup();
    // The middle of the first record's cover, straight through the Jazz divider in front of it.
    const {pivot, jacket} = mine[1]!;
    const met = meets(pivot.localToWorld(new Vector3(0, jacket!.size * 0.8, 0.003)));
    expect(met && crates.slotOf(met)).toBe(mine[1]);
  });

  it("opens a genre from its divider's tab, which stands above the sleeves", () => {
    const {crates, riffle, mine, meets} = setup();
    const rock = mine[7]!;
    const tab = rock.pivot.children[1]!;
    const met = meets(tab.localToWorld(new Vector3(0, 0.005, 0.002)));
    expect(met && crates.slotOf(met)).toBe(rock);
    riffle.focusOn(rock);
    expect(riffle.focused(0)?.recordId).toBe('rock-0');
  });

  it('says which sleeves are still falling into place', () => {
    const {riffle, mine, settle} = setup();
    expect(mine.some((slot) => riffle.moving(slot))).toBe(false);
    riffle.focusOn(mine[5]!);
    // A few frames in, the sleeves in front of it are on their way down; it stands still.
    for (let frame = 0; frame < 4; frame++) riffle.update(1 / 60);
    expect(riffle.moving(mine[4]!)).toBe(true);
    expect(riffle.moving(mine[5]!)).toBe(false);
    expect(riffle.moving(mine[6]!)).toBe(false);
    settle();
    expect(mine.some((slot) => riffle.moving(slot))).toBe(false);
  });

  it('steps from record to record under a sliding finger, past dividers and empty places', () => {
    const {riffle, mine} = setup();
    riffle.focusOn(mine[5]!);
    riffle.step(0, 0.5);
    expect(riffle.focused(0)).toBe(mine[5]);
    riffle.step(0, 0.5);
    expect(riffle.focused(0)).toBe(mine[6]);
    // Over the Rock divider.
    riffle.step(0, 1);
    expect(riffle.focused(0)).toBe(mine[8]);
    // A sleeve that is out is not a place to stop.
    mine[9]!.empty = true;
    riffle.step(0, 1);
    expect(riffle.focused(0)).toBe(mine[10]);
    riffle.step(0, -2);
    expect(riffle.focused(0)).toBe(mine[6]);
    // It stops at the ends.
    riffle.step(0, -40);
    expect(riffle.focused(0)).toBe(mine[1]);
    riffle.step(0, 40);
    expect(riffle.focused(0)).toBe(mine[13]);
  });

  it('opens a shut crate at its first record when a finger starts to slide', () => {
    const {riffle, mine} = setup();
    riffle.step(0, 1);
    expect(riffle.focused(0)).toBe(mine[1]);
  });
});
