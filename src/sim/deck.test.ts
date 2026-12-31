import {describe, expect, it} from 'vitest';
import {DECK, FORMATS, omegaOf} from './constants';
import {command, createDeck, stepDeck} from './deck';
import {layoutSide, radiusOf} from './groove';
import {radiusAtYaw, yawForRadius} from './tonearm';
import type {DeckEvent, DeckState, LoadedRecord, SourceFeed} from './types';

const DT = 1 / 120;

function record(overrides: Partial<LoadedRecord> = {}): LoadedRecord {
  return {
    id: 'test',
    side: 0,
    format: 'lp12',
    layout: layoutSide('lp12', [200, 200, 200]),
    sealed: false,
    dust: 0.5,
    ...overrides,
  };
}

/** Steps the deck for `seconds`, feeding it with `feed`, and returns every event. */
function run(
  deck: DeckState,
  seconds: number,
  feed: SourceFeed | null | ((deck: DeckState) => SourceFeed | null) = null,
): DeckEvent[] {
  const events: DeckEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    events.push(...stepDeck(deck, DT, typeof feed === 'function' ? feed(deck) : feed));
  }
  return events;
}

const types = (events: DeckEvent[]): string[] => events.map((e) => e.type);

/** A powered deck with a record on, the motor at speed and the arm in its rest. */
function playing(overrides: Partial<LoadedRecord> = {}): DeckState {
  const deck = createDeck();
  command(deck, {type: 'power'});
  command(deck, {type: 'place', record: record(overrides)});
  command(deck, {type: 'startStop'});
  run(deck, 2);
  return deck;
}

describe('power and motor', () => {
  it('starts dark, stopped, with the arm in its rest and the cue lever up', () => {
    const deck = createDeck();
    expect(deck.power).toBe(false);
    expect(deck.arm.onRest).toBe(true);
    expect(deck.arm.cueUp).toBe(true);
    expect(deck.needle.where).toBe('up');
  });

  it('refuses to start without power, and clicks all the same', () => {
    const deck = createDeck();
    const events = command(deck, {type: 'startStop'});
    expect(deck.motor).toBe(false);
    expect(events).toContainEqual({type: 'click', part: 'start'});
    expect(events).toContainEqual({type: 'refused', part: 'start', reason: 'noPower'});
  });

  it('brings the platter to the selected speed', () => {
    const deck = createDeck();
    command(deck, {type: 'power'});
    expect(command(deck, {type: 'startStop'})).toContainEqual({type: 'motor', on: true});
    run(deck, 1.5);
    expect(deck.platter.omega).toBeCloseTo(omegaOf(33), 2);
  });

  it('brakes when stopped, and coasts when the power goes instead', () => {
    const braked = playing();
    command(braked, {type: 'startStop'});
    run(braked, 0.7);
    expect(braked.platter.omega).toBe(0);

    const coasting = playing();
    command(coasting, {type: 'power'});
    expect(coasting.motor).toBe(false);
    run(coasting, 0.7);
    expect(coasting.platter.omega).toBeGreaterThan(1);
    run(coasting, 9);
    expect(coasting.platter.omega).toBe(0);
  });

  it('fades the lights in and out with the power', () => {
    const deck = createDeck();
    command(deck, {type: 'power'});
    run(deck, 1);
    expect(deck.glow).toBeGreaterThan(0.95);
    command(deck, {type: 'power'});
    run(deck, 1.5);
    expect(deck.glow).toBeLessThan(0.05);
  });
});

describe('speed and pitch', () => {
  it('takes the speed of the record that lands on the platter', () => {
    const deck = createDeck();
    const events = command(deck, {
      type: 'place',
      record: record({format: 'shellac10', layout: layoutSide('shellac10', [180])}),
    });
    expect(deck.speed).toBe(78);
    expect(events).toContainEqual({type: 'speedChanged', speed: 78});
    expect(events).toContainEqual({type: 'recordSeated', id: 'test', side: 0});
  });

  it('changes speed and pitch freely on a house record', () => {
    const deck = playing();
    expect(command(deck, {type: 'speed', speed: 45})).toContainEqual({
      type: 'speedChanged',
      speed: 45,
    });
    command(deck, {type: 'pitch', value: 0.05});
    run(deck, 2);
    expect(deck.platter.omega).toBeCloseTo(omegaOf(45, 0.05), 2);
  });

  it('keeps speed and pitch locked on a sealed record', () => {
    const deck = playing({sealed: true});
    expect(command(deck, {type: 'speed', speed: 45})).toContainEqual({
      type: 'refused',
      part: 'speed',
      reason: 'sealed',
    });
    expect(deck.speed).toBe(33);
    expect(command(deck, {type: 'pitch', value: 0.04})).toContainEqual({
      type: 'refused',
      part: 'pitch',
      reason: 'sealed',
    });
    expect(deck.pitch).toBe(0);
  });

  it('lets a sealed record be set to its own speed without complaint', () => {
    const deck = playing({sealed: true});
    expect(types(command(deck, {type: 'speed', speed: 33}))).not.toContain('refused');
  });

  it('clamps the pitch and snaps to a detent at zero', () => {
    const deck = playing();
    command(deck, {type: 'pitch', value: 0.5});
    expect(deck.pitch).toBe(0.08);
    const events = command(deck, {type: 'pitch', value: 0.002});
    expect(deck.pitch).toBe(0);
    expect(events).toContainEqual({type: 'click', part: 'detent'});
    expect(types(command(deck, {type: 'pitch', value: -0.001}))).not.toContain('click');
  });
});

describe('cue lever and needle', () => {
  it('moves to a band, lowers, and reports where the needle landed', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 1, lower: true});
    const events = run(deck, 4);
    const landing = events.find((e) => e.type === 'needleDown');
    expect(landing).toMatchObject({type: 'needleDown', on: 'groove', band: 1});
    expect(deck.needle).toMatchObject({where: 'groove', band: 1});
    expect(deck.arm.lift).toBe(0);
    expect(deck.arm.onRest).toBe(false);
  });

  it('takes longer to lower than to raise', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 0, lower: false});
    run(deck, 3);
    expect(deck.arm.lift).toBeGreaterThan(0.95);
    command(deck, {type: 'cue', up: false});
    run(deck, 0.45);
    expect(deck.needle.where).toBe('up');
    run(deck, 1.2);
    expect(deck.needle.where).toBe('groove');
    command(deck, {type: 'cue', up: true});
    const events = run(deck, 0.45);
    expect(types(events)).toContain('needleUp');
    expect(deck.arm.lift).toBeGreaterThan(0.9);
  });

  it('leaves the arm in its rest when the lever is lowered there', () => {
    const deck = playing();
    command(deck, {type: 'cue', up: false});
    run(deck, 2);
    expect(deck.arm.onRest).toBe(true);
    expect(deck.needle.where).toBe('up');
  });

  it('slides from the lead-in into the first band', () => {
    const deck = playing();
    const leadIn = (FORMATS.lp12.leadInRadius + FORMATS.lp12.firstRadius) / 2;
    command(deck, {type: 'armGrab'});
    command(deck, {type: 'armDrag', yaw: yawForRadius(leadIn)});
    run(deck, 1);
    command(deck, {type: 'cue', up: false});
    command(deck, {type: 'armRelease'});
    const events = run(deck, 6);
    expect(events).toContainEqual({type: 'needleDown', on: 'leadIn'});
    expect(events).toContainEqual({type: 'bandStart', band: 0});
    expect(deck.needle).toMatchObject({where: 'groove', band: 0});
  });

  it('follows the source through a band', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 0, lower: true});
    run(deck, 4);
    run(deck, 1.5, {playing: true, band: 0, fraction: 0.6, ended: false});
    expect(deck.needle).toMatchObject({where: 'groove', band: 0, fraction: 0.6});
    const layout = deck.record!.layout;
    expect(radiusAtYaw(deck.arm.yaw)).toBeCloseTo(radiusOf(layout, 0, 0.6), 3);
  });

  it('ignores a feed for another band', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 0, fraction: 0.2, lower: true});
    run(deck, 4);
    run(deck, 0.5, {playing: true, band: 2, fraction: 0.9, ended: false});
    expect(deck.needle).toMatchObject({where: 'groove', band: 0});
    expect((deck.needle as {fraction: number}).fraction).toBeCloseTo(0.2, 2);
  });

  it('crosses the gap to the next band when the source ends one', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 0, lower: true});
    run(deck, 4);
    const events = run(deck, 0.1, {playing: false, band: 0, fraction: 1, ended: true});
    expect(events).toContainEqual({type: 'bandEnd', band: 0});
    expect(deck.needle.where).toBe('gap');
    const later = run(deck, 5);
    expect(later).toContainEqual({type: 'bandStart', band: 1});
    expect(deck.needle).toMatchObject({where: 'groove', band: 1, fraction: 0});
  });

  it('does not cross a gap while the platter stands still', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 0, lower: true});
    run(deck, 4);
    run(deck, 0.1, {playing: false, band: 0, fraction: 1, ended: true});
    command(deck, {type: 'startStop'});
    run(deck, 6);
    expect(deck.needle.where).toBe('gap');
  });

  it('ends the side, returns the arm and stops the motor', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 2, lower: true});
    run(deck, 4);
    const events = run(deck, 0.1, {playing: false, band: 2, fraction: 1, ended: true});
    expect(types(events)).toEqual(expect.arrayContaining(['bandEnd', 'sideEnd']));
    expect(deck.needle.where).toBe('runOut');
    const after = run(deck, 12);
    expect(after.filter((e) => e.type === 'runOutTurn').length).toBeGreaterThanOrEqual(2);
    expect(types(after)).toEqual(expect.arrayContaining(['autoReturn', 'needleUp', 'armRested']));
    expect(after).toContainEqual({type: 'motor', on: false});
    expect(deck.arm.onRest).toBe(true);
    expect(deck.motor).toBe(false);
  });

  it('lands on the mat without a record, then lifts by itself', () => {
    const deck = createDeck();
    command(deck, {type: 'power'});
    command(deck, {type: 'armGrab'});
    command(deck, {type: 'armDrag', yaw: yawForRadius(0.1)});
    run(deck, 1);
    command(deck, {type: 'cue', up: false});
    command(deck, {type: 'armRelease'});
    const events = run(deck, 2);
    expect(events).toContainEqual({type: 'needleDown', on: 'mat'});
    run(deck, 2);
    expect(deck.arm.cueUp).toBe(true);
    expect(deck.needle.where).toBe('up');
  });

  it('skates off the label and goes home', () => {
    const deck = playing();
    command(deck, {type: 'armGrab'});
    command(deck, {type: 'armDrag', yaw: DECK.arm.maxYaw});
    run(deck, 1);
    command(deck, {type: 'cue', up: false});
    command(deck, {type: 'armRelease'});
    const events = run(deck, 8);
    expect(events).toContainEqual({type: 'needleDown', on: 'label'});
    expect(deck.arm.onRest).toBe(true);
  });

  it('will not lower the wrong tip onto a sealed record', () => {
    const deck = playing({sealed: true});
    command(deck, {type: 'stylus', id: 'sp78'});
    command(deck, {type: 'armTo', band: 0, lower: true});
    const events = run(deck, 4);
    expect(events).toContainEqual({type: 'refused', part: 'cue', reason: 'wrongTip'});
    expect(deck.arm.cueUp).toBe(true);
    expect(deck.needle.where).toBe('up');
    expect(command(deck, {type: 'cue', up: false})).toContainEqual({
      type: 'refused',
      part: 'cue',
      reason: 'wrongTip',
    });
  });

  it('lets the wrong tip play a house record', () => {
    const deck = playing();
    command(deck, {type: 'stylus', id: 'sp78'});
    command(deck, {type: 'armTo', band: 0, lower: true});
    run(deck, 4);
    expect(deck.needle.where).toBe('groove');
  });
});

describe('the arm in the hand', () => {
  it('follows the fingers, lifted, and stays where it is let go', () => {
    const deck = playing();
    command(deck, {type: 'armGrab'});
    command(deck, {type: 'armDrag', yaw: 0.6});
    run(deck, 1);
    expect(deck.arm.yaw).toBeCloseTo(0.6, 2);
    expect(deck.arm.lift).toBeGreaterThan(0.95);
    expect(deck.arm.onRest).toBe(false);
    command(deck, {type: 'armRelease'});
    run(deck, 0.5);
    expect(deck.arm.yaw).toBeCloseTo(0.6, 2);
    expect(deck.arm.lift).toBeGreaterThan(0.95);
  });

  it('cannot be dragged past its stops', () => {
    const deck = playing();
    command(deck, {type: 'armGrab'});
    command(deck, {type: 'armDrag', yaw: 5});
    run(deck, 1);
    expect(deck.arm.yaw).toBeLessThanOrEqual(DECK.arm.maxYaw + 1e-6);
    command(deck, {type: 'armDrag', yaw: -5});
    run(deck, 1);
    expect(deck.arm.yaw).toBeGreaterThanOrEqual(DECK.arm.restYaw - 1e-6);
  });

  it('settles into the rest when let go beside it', () => {
    const deck = playing();
    command(deck, {type: 'armGrab'});
    command(deck, {type: 'armDrag', yaw: DECK.arm.restYaw + 0.02});
    run(deck, 0.5);
    command(deck, {type: 'armRelease'});
    const events = run(deck, 1);
    expect(types(events)).toContain('armRested');
    expect(deck.arm.onRest).toBe(true);
  });

  it('goes home when flicked back to the rest and let go before it gets there', () => {
    const deck = playing();
    command(deck, {type: 'armGrab'});
    command(deck, {type: 'armDrag', yaw: 0.6});
    run(deck, 1);
    command(deck, {type: 'armDrag', yaw: DECK.arm.restYaw});
    run(deck, 0.02);
    expect(deck.arm.yaw).toBeGreaterThan(0.3);
    command(deck, {type: 'armRelease'});
    const events = run(deck, 3);
    expect(types(events)).toContain('armRested');
    expect(deck.arm.onRest).toBe(true);
  });

  it('returns home on command from anywhere', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 1, lower: true});
    run(deck, 4);
    command(deck, {type: 'armReturn'});
    const events = run(deck, 4);
    expect(types(events)).toEqual(expect.arrayContaining(['needleUp', 'armRested']));
    expect(deck.arm.yaw).toBeCloseTo(DECK.arm.restYaw, 4);
  });
});

describe('records, tips, hand and brush', () => {
  it('sends the arm home before a record leaves', () => {
    const deck = playing();
    command(deck, {type: 'armTo', band: 0, lower: true});
    run(deck, 4);
    const events = command(deck, {type: 'remove'});
    expect(events).toContainEqual({type: 'recordRemoved', id: 'test'});
    expect(events).toContainEqual({type: 'needleUp'});
    expect(deck.record).toBeNull();
    run(deck, 4);
    expect(deck.arm.onRest).toBe(true);
  });

  it('changes the tip only with the arm in its rest', () => {
    const deck = playing();
    expect(command(deck, {type: 'stylus', id: 'microline'})).toContainEqual({
      type: 'stylusChanged',
      id: 'microline',
    });
    command(deck, {type: 'armTo', band: 0, lower: false});
    run(deck, 2);
    expect(command(deck, {type: 'stylus', id: 'conical'})).toContainEqual({
      type: 'refused',
      part: 'tip',
      reason: 'armBusy',
    });
    expect(deck.stylus).toBe('microline');
  });

  it('lets a hand turn a house record both ways', () => {
    const deck = playing();
    command(deck, {type: 'handOn'});
    command(deck, {type: 'handMove', omega: -6});
    run(deck, 0.3);
    expect(deck.platter.omega).toBeLessThan(-5);
    command(deck, {type: 'handOff'});
    run(deck, 2.6);
    expect(deck.platter.omega).toBeCloseTo(omegaOf(33), 2);
  });

  it('does not let a sealed record be scratched', () => {
    const deck = playing({sealed: true});
    expect(command(deck, {type: 'handOn'})).toContainEqual({
      type: 'refused',
      part: 'scratch',
      reason: 'sealed',
    });
    expect(deck.hand.on).toBe(false);
  });

  it('cleans the record under the brush as it turns', () => {
    const deck = playing({dust: 0.8});
    command(deck, {type: 'brush', down: true});
    run(deck, 3.6);
    expect(deck.record!.dust).toBeLessThan(0.8 * 0.35 ** 1.8);
    const cleaned = deck.record!.dust;
    command(deck, {type: 'brush', down: false});
    run(deck, 2);
    expect(deck.record!.dust).toBe(cleaned);
  });

  it('does not clean a record that stands still', () => {
    const deck = createDeck();
    command(deck, {type: 'place', record: record({dust: 0.8})});
    command(deck, {type: 'brush', down: true});
    run(deck, 2);
    expect(deck.record!.dust).toBe(0.8);
  });
});

describe('cover and target light', () => {
  it('opens, closes, and says when it lands shut', () => {
    const deck = createDeck();
    command(deck, {type: 'cover', open: true});
    run(deck, 2);
    expect(deck.cover.x).toBeCloseTo(1, 1);
    command(deck, {type: 'cover'});
    const events = run(deck, 2);
    expect(events.filter((e) => e.type === 'coverLanded')).toEqual([
      {type: 'coverLanded', open: false},
    ]);
    expect(deck.cover.x).toBe(0);
    expect(deck.cover.v).toBe(0);
  });

  it('raises the target light while the arm is over the platter', () => {
    const deck = playing();
    expect(deck.targetLight.x).toBeLessThan(0.05);
    command(deck, {type: 'armTo', band: 0, lower: false});
    run(deck, 3);
    expect(deck.targetLight.x).toBeGreaterThan(0.9);
    command(deck, {type: 'armReturn'});
    run(deck, 4);
    expect(deck.targetLight.x).toBeLessThan(0.1);
  });
});
