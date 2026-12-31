import {Mesh, MeshBasicMaterial, Texture, Vector3, type BufferGeometry} from 'three/webgpu';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {CatalogRecord, Genre} from '../data/types';
import type {StationId} from '../state/types';
import type {Drag, Handlers, Hit} from '../world/interaction';
import {buildCrates, Riffle, type Slot} from '../world/records/crates';
import type {BuildContext} from '../world/types';
import {wireCrates} from './crateHands';

// The sleeves' printing needs a real canvas; what stands where does not.
vi.mock('../world/records/canvas', () => ({canvasTexture: () => new Texture()}));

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
  const state = {
    touch: false,
    busy: false,
    held: false,
    station: 'crate' as StationId,
  };
  const picked: string[] = [];
  const wired = new Map<unknown, Handlers>();
  const hands = wireCrates({
    crates,
    riffle,
    add: (object, handlers) => void wired.set(object, handlers),
    touch: () => state.touch,
    busy: () => state.busy,
    held: () => state.held,
    station: () => state.station,
    goTo: (station) => void (state.station = station),
    pick: (id) => void picked.push(id),
  });
  /** What the pointer code hands over when the pointer is on a sleeve or a divider. */
  const on = (slot: Slot): Hit => ({
    point: new Vector3(),
    object: slot.jacket ? slot.jacket.front : slot.pivot.children[0]!,
  });
  const sliding = (dy: number, hit: Hit | null = null): Drag => ({
    dx: 0,
    dy,
    onPlane: () => null,
    pick: () => hit,
  });
  /** Lets the sleeves come to rest. */
  const settle = (): void => {
    for (let frame = 0; frame < 240; frame++) riffle.update(1 / 60);
  };
  settle();
  return {
    crates,
    riffle,
    mine,
    state,
    picked,
    hands,
    on,
    sliding,
    settle,
    crate: wired.get(crates.holders[0])!,
    room: wired.get(crates.targets[0])!,
    showing: () => riffle.focused(0)?.recordId ?? null,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('a mouse over a crate', () => {
  it('opens it at the sleeve it is on, and says which record that is', () => {
    const {crate, mine, on, showing, hands} = setup();
    expect(hands.showing()).toBeNull();
    crate.hoverMove!(on(mine[4]!));
    expect(showing()).toBe('jazz-3');
    expect(hands.showing()?.id).toBe('jazz-3');
  });

  it('names no record where the crate is open at a place whose sleeve is out', () => {
    const {crate, mine, on, hands} = setup();
    crate.hoverMove!(on(mine[4]!));
    // Pulled out and held up: its neighbours are not what is showing.
    mine[4]!.empty = true;
    expect(hands.showing()).toBeNull();
  });

  it('opens a genre at its first record from its divider', () => {
    const {crate, mine, on, showing} = setup();
    crate.hoverMove!(on(mine[7]!));
    expect(showing()).toBe('rock-0');
  });

  it('leaves alone a sleeve that is still falling out of the way', () => {
    const {crate, riffle, mine, on, showing} = setup();
    crate.hoverMove!(on(mine[9]!));
    for (let frame = 0; frame < 4; frame++) riffle.update(1 / 60);
    // The sleeves in front are on their way down and sweep past the pointer.
    crate.hoverMove!(on(mine[5]!));
    expect(showing()).toBe('rock-1');
  });

  it('pulls out the sleeve that shows on a click, even while it is still coming to rest', () => {
    const {crate, riffle, mine, on, picked, settle} = setup();
    crate.hoverMove!(on(mine[9]!));
    settle();
    // Back towards the front: sleeve 5 stands up again and is clicked before it is still.
    crate.hoverMove!(on(mine[5]!));
    for (let frame = 0; frame < 4; frame++) riffle.update(1 / 60);
    expect(riffle.moving(mine[5]!)).toBe(true);
    crate.click!(on(mine[5]!));
    expect(picked).toEqual(['jazz-4']);
  });

  it('opens the crate at another sleeve on a click, and pulls nothing', () => {
    const {crate, mine, on, picked, showing} = setup();
    crate.hoverMove!(on(mine[4]!));
    crate.click!(on(mine[10]!));
    expect(picked).toEqual([]);
    expect(showing()).toBe('rock-2');
  });

  it('opens the crate at a clicked sleeve also while that sleeve is still moving', () => {
    const {crate, riffle, mine, on, showing} = setup();
    crate.hoverMove!(on(mine[9]!));
    for (let frame = 0; frame < 4; frame++) riffle.update(1 / 60);
    expect(riffle.moving(mine[5]!)).toBe(true);
    crate.click!(on(mine[5]!));
    expect(showing()).toBe('jazz-4');
  });

  it('goes to the crates on a click from another view', () => {
    const {crate, mine, on, state, picked} = setup();
    state.station = 'overview';
    crate.click!(on(mine[4]!));
    expect(state.station).toBe('crate');
    expect(picked).toEqual([]);
  });

  it('does nothing on a click while the hands are moving a record', () => {
    const {crate, mine, on, state, picked, showing} = setup();
    crate.hoverMove!(on(mine[4]!));
    state.busy = true;
    crate.click!(on(mine[4]!));
    crate.click!(on(mine[9]!));
    expect(picked).toEqual([]);
    expect(showing()).toBe('jazz-3');
  });

  it('lets the crate fall shut a moment after it has left', () => {
    const {crate, mine, on, showing, hands} = setup();
    crate.hoverMove!(on(mine[4]!));
    crate.hoverEnd!();
    vi.advanceTimersByTime(1399);
    expect(showing()).toBe('jazz-3');
    vi.advanceTimersByTime(1);
    expect(showing()).toBeNull();
    expect(hands.showing()).toBeNull();
  });

  it('keeps the crate open while it is anywhere in the room round it', () => {
    const {crate, room, mine, on, showing} = setup();
    crate.hoverMove!(on(mine[4]!));
    // The sleeve flips away; the pointer is on nothing of the crate, but still within it.
    crate.hoverEnd!();
    room.hoverMove!({point: new Vector3(), object: new Mesh()});
    vi.advanceTimersByTime(5000);
    expect(showing()).toBe('jazz-3');
    room.hoverEnd!();
    vi.advanceTimersByTime(1400);
    expect(showing()).toBeNull();
  });

  it('gives the room round a crate no click and no hand for a cursor', () => {
    const {room} = setup();
    expect(room.click).toBeUndefined();
    expect(room.cursor).toBe('default');
    expect(room.yields).toBe(true);
  });

  it('flips to the sleeve the pointer is on while it is dragged', () => {
    const {crate, mine, on, sliding, showing} = setup();
    crate.dragStart!(on(mine[2]!));
    crate.drag!(sliding(-40, on(mine[9]!)));
    expect(showing()).toBe('rock-1');
  });
});

describe('what keeps a crate open', () => {
  it('a jacket in the hand: its place has to stay open for it', () => {
    const {crate, mine, on, state, showing, hands} = setup();
    crate.hoverMove!(on(mine[4]!));
    state.held = true;
    crate.hoverEnd!();
    vi.advanceTimersByTime(5000);
    expect(showing()).toBe('jazz-3');
    // Put back, and the hands are free again.
    state.held = false;
    hands.review();
    expect(showing()).toBeNull();
  });

  it('the hands at work: a sleeve may be sliding back in', () => {
    const {crate, mine, on, state, showing, hands} = setup();
    crate.hoverMove!(on(mine[4]!));
    state.busy = true;
    crate.hoverEnd!();
    vi.advanceTimersByTime(5000);
    hands.review();
    expect(showing()).toBe('jazz-3');
    state.busy = false;
    hands.review();
    expect(showing()).toBeNull();
  });

  it('the pointer in it, also when the view changes or the hands come free', () => {
    const {crate, mine, on, state, showing, hands} = setup();
    state.station = 'overview';
    crate.hoverMove!(on(mine[4]!));
    hands.review();
    expect(showing()).toBe('jazz-3');
  });
});

describe('a finger on a crate', () => {
  it('opens it with a tap, and it stays open when the finger has lifted', () => {
    const {crate, mine, on, state, showing, picked} = setup();
    state.touch = true;
    crate.click!(on(mine[4]!));
    crate.hoverEnd!();
    vi.advanceTimersByTime(10_000);
    expect(showing()).toBe('jazz-3');
    expect(picked).toEqual([]);
    crate.click!(on(mine[4]!));
    expect(picked).toEqual(['jazz-3']);
  });

  it('shuts it when the view goes away from the crates, not before', () => {
    const {crate, mine, on, state, showing, hands} = setup();
    state.touch = true;
    crate.click!(on(mine[4]!));
    crate.hoverEnd!();
    state.station = 'jacket';
    hands.review();
    expect(showing()).toBe('jazz-3');
    state.station = 'deck';
    hands.review();
    expect(showing()).toBeNull();
  });

  it('flips a record for every 16 pixels it slides, whatever it is on', () => {
    const {crate, mine, on, state, sliding, showing} = setup();
    state.touch = true;
    crate.click!(on(mine[4]!));
    crate.dragStart!(on(mine[10]!));
    expect(showing()).toBe('jazz-3');
    // Up the screen is towards the back of the crate.
    crate.drag!(sliding(-16));
    expect(showing()).toBe('jazz-4');
    crate.drag!(sliding(-8));
    crate.drag!(sliding(-8));
    expect(showing()).toBe('jazz-5');
    crate.drag!(sliding(48));
    expect(showing()).toBe('jazz-2');
  });

  it('opens a shut crate where it comes down, then flips from there', () => {
    const {crate, mine, on, state, sliding, showing} = setup();
    state.touch = true;
    crate.dragStart!(on(mine[9]!));
    expect(showing()).toBe('rock-1');
    crate.drag!(sliding(-16));
    expect(showing()).toBe('rock-2');
  });

  it('lets a crate a finger only slid over, away from the crates view, fall shut', () => {
    const {crate, mine, on, state, sliding, showing} = setup();
    state.touch = true;
    state.station = 'overview';
    crate.dragStart!(on(mine[4]!));
    crate.drag!(sliding(-16));
    crate.hoverEnd!();
    vi.advanceTimersByTime(1400);
    expect(showing()).toBeNull();
  });

  it('treats a pen that only hovers like a mouse: the crate shuts after it has gone', () => {
    const {crate, mine, on, state, showing} = setup();
    state.touch = true;
    crate.hoverMove!(on(mine[4]!));
    expect(showing()).toBe('jazz-3');
    crate.hoverEnd!();
    vi.advanceTimersByTime(1400);
    expect(showing()).toBeNull();
  });
});
