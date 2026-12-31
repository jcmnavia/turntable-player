import {DECK, FORMATS, omegaOf, PITCH_DETENT, PITCH_RANGE, STYLI} from './constants';
import {brushTurns} from './dust';
import {locate, radiusOf} from './groove';
import {stepPlatter} from './platter';
import {approach, clamp, damp, stepSpring} from './springs';
import {radiusAtYaw, yawForRadius} from './tonearm';
import type {
  DeckCommand,
  DeckEvent,
  DeckState,
  LoadedRecord,
  PlatterDrive,
  SourceFeed,
} from './types';

/**
 * The deck as a machine: `command` is a finger on a part, `stepDeck` is time passing. Both
 * return what happened, for the sound and the interface to react to. Nothing here knows about
 * three.js, audio or the DOM.
 */

const {restYaw, maxYaw} = DECK.arm;
const TURN = Math.PI * 2;

/** The lever lowers the arm slowly (it is damped) and raises it briskly. */
const LOWER_RATE = 3.2;
const RAISE_RATE = 9;
/** Below this lift the stylus counts as touching. */
const TOUCH = 0.02;
/** Fastest an automatic move swings the arm, rad/s. */
const ARM_SPEED = 1.3;
/** Let go within this of the rest, the arm settles into it. */
const REST_CATCH = 0.03;
/** Platter revolutions the stylus takes through the lead-in, a gap, and before the arm goes home. */
const LEAD_IN_TURNS = 1.2;
const GAP_TURNS = 1.5;
const RUN_OUT_TURNS = 2;
/** Seconds the stylus sits on the mat or the label before the deck saves it. */
const MAT_SECONDS = 1;
const LABEL_SECONDS = 0.6;

export function createDeck(): DeckState {
  return {
    time: 0,
    power: false,
    motor: false,
    speed: 33,
    pitch: 0,
    platter: {angle: 0, omega: 0},
    hand: {on: false, omega: 0},
    arm: {
      yaw: restYaw,
      yawVel: 0,
      lift: 1,
      liftVel: 0,
      cueUp: true,
      held: false,
      heldYaw: restYaw,
      target: null,
      lowerAtTarget: false,
      onRest: true,
    },
    stylus: 'elliptical',
    cover: {x: 0, v: 0, open: false},
    brushDown: false,
    record: null,
    needle: {where: 'up'},
    targetLight: {x: 0, v: 0},
    glow: 0,
    stopWhenRested: false,
  };
}

/** The fitted tip cannot play this record, and the record's sound is one we must not spoil. */
function tipRefused(deck: DeckState, record: LoadedRecord | null): boolean {
  if (!record || !record.sealed) return false;
  return STYLI[deck.stylus].groove !== FORMATS[record.format].groove;
}

/** The stylus is over the record. */
function overRecord(deck: DeckState): boolean {
  if (!deck.record) return false;
  return radiusAtYaw(deck.arm.yaw) <= FORMATS[deck.record.format].outerRadius;
}

function liftNeedle(deck: DeckState, events: DeckEvent[]): void {
  if (deck.needle.where === 'up') return;
  deck.needle = {where: 'up'};
  events.push({type: 'needleUp'});
}

function sendHome(deck: DeckState): void {
  deck.arm.held = false;
  deck.arm.cueUp = true;
  deck.arm.target = restYaw;
  deck.arm.lowerAtTarget = false;
}

export function command(deck: DeckState, cmd: DeckCommand): DeckEvent[] {
  const events: DeckEvent[] = [];
  const {arm} = deck;

  switch (cmd.type) {
    case 'power':
      deck.power = !deck.power;
      events.push({type: 'click', part: 'power'});
      if (!deck.power && deck.motor) {
        deck.motor = false;
        events.push({type: 'motor', on: false});
      }
      break;

    case 'startStop':
      events.push({type: 'click', part: 'start'});
      if (!deck.power) {
        events.push({type: 'refused', part: 'start', reason: 'noPower'});
        break;
      }
      deck.motor = !deck.motor;
      deck.stopWhenRested = false;
      events.push({type: 'motor', on: deck.motor});
      break;

    case 'speed': {
      events.push({type: 'click', part: 'speed'});
      const own = deck.record ? FORMATS[deck.record.format].speed : null;
      if (deck.record?.sealed && cmd.speed !== own) {
        events.push({type: 'refused', part: 'speed', reason: 'sealed'});
        break;
      }
      if (cmd.speed !== deck.speed) {
        deck.speed = cmd.speed;
        events.push({type: 'speedChanged', speed: cmd.speed});
      }
      break;
    }

    case 'pitch': {
      if (deck.record?.sealed) {
        deck.pitch = 0;
        if (Math.abs(cmd.value) >= PITCH_DETENT) {
          events.push({type: 'refused', part: 'pitch', reason: 'sealed'});
        }
        break;
      }
      const wanted = clamp(cmd.value, -PITCH_RANGE, PITCH_RANGE);
      const next = Math.abs(wanted) < PITCH_DETENT ? 0 : wanted;
      if (next === 0 && deck.pitch !== 0) events.push({type: 'click', part: 'detent'});
      deck.pitch = next;
      break;
    }

    case 'cue': {
      const up = cmd.up ?? !arm.cueUp;
      if (up === arm.cueUp) break;
      if (!up && !arm.onRest && overRecord(deck) && tipRefused(deck, deck.record)) {
        events.push({type: 'refused', part: 'cue', reason: 'wrongTip'});
        break;
      }
      arm.cueUp = up;
      events.push({type: 'click', part: 'cue'});
      break;
    }

    case 'armGrab':
      arm.held = true;
      arm.heldYaw = arm.yaw;
      arm.target = null;
      arm.onRest = false;
      deck.stopWhenRested = false;
      break;

    case 'armDrag':
      if (arm.held) arm.heldYaw = clamp(cmd.yaw, restYaw, maxYaw);
      break;

    case 'armRelease':
      if (!arm.held) break;
      arm.held = false;
      // Where the fingers were heading counts, not how far the arm had got.
      if (Math.min(arm.yaw, arm.heldYaw) - restYaw < REST_CATCH) {
        sendHome(deck);
      } else if (!arm.cueUp && overRecord(deck) && tipRefused(deck, deck.record)) {
        arm.cueUp = true;
        events.push({type: 'refused', part: 'cue', reason: 'wrongTip'});
      }
      break;

    case 'armTo': {
      const {record} = deck;
      if (!record || !record.layout.bands[cmd.band]) {
        events.push({type: 'refused', part: 'cue', reason: 'noRecord'});
        break;
      }
      arm.held = false;
      arm.onRest = false;
      arm.cueUp = true;
      arm.target = yawForRadius(radiusOf(record.layout, cmd.band, cmd.fraction ?? 0));
      arm.lowerAtTarget = cmd.lower;
      deck.stopWhenRested = false;
      break;
    }

    case 'armReturn':
      if (!arm.onRest) sendHome(deck);
      break;

    case 'cover':
      deck.cover.open = cmd.open ?? !deck.cover.open;
      break;

    case 'place': {
      if (!arm.onRest) sendHome(deck);
      liftNeedle(deck, events);
      deck.record = cmd.record;
      const own = FORMATS[cmd.record.format].speed;
      if (deck.speed !== own) {
        deck.speed = own;
        events.push({type: 'speedChanged', speed: own});
      }
      if (cmd.record.sealed) deck.pitch = 0;
      events.push({type: 'recordSeated', id: cmd.record.id, side: cmd.record.side});
      break;
    }

    case 'remove': {
      const {record} = deck;
      if (!record) break;
      liftNeedle(deck, events);
      if (!arm.onRest) sendHome(deck);
      deck.record = null;
      deck.hand.on = false;
      deck.brushDown = false;
      events.push({type: 'recordRemoved', id: record.id});
      break;
    }

    case 'stylus':
      if (!arm.onRest) {
        events.push({type: 'refused', part: 'tip', reason: 'armBusy'});
        break;
      }
      if (cmd.id !== deck.stylus) {
        deck.stylus = cmd.id;
        events.push({type: 'click', part: 'tip'}, {type: 'stylusChanged', id: cmd.id});
      }
      break;

    case 'handOn':
      if (deck.record?.sealed) {
        events.push({type: 'refused', part: 'scratch', reason: 'sealed'});
        break;
      }
      deck.hand.on = true;
      deck.hand.omega = deck.platter.omega;
      break;

    case 'handMove':
      if (deck.hand.on) deck.hand.omega = cmd.omega;
      break;

    case 'handOff':
      deck.hand.on = false;
      break;

    case 'brush':
      deck.brushDown = cmd.down && deck.record !== null;
      break;
  }

  return events;
}

function drive(deck: DeckState): PlatterDrive {
  if (deck.hand.on) return {mode: 'hand', handOmega: deck.hand.omega};
  if (!deck.power) return {mode: 'coast'};
  if (deck.motor) return {mode: 'motor', targetOmega: omegaOf(deck.speed, deck.pitch)};
  return {mode: 'brake'};
}

function stepCover(deck: DeckState, dt: number, events: DeckEvent[]): void {
  const {cover} = deck;
  if (cover.open) {
    stepSpring(cover, 1, 60, 0.62, dt);
    return;
  }
  // Shut and at rest.
  if (cover.x === 0 && cover.v === 0) return;
  // It falls under its own weight, slowed by the hinges, and meets the plinth with a thud.
  stepSpring(cover, -0.18, 26, 0.75, dt);
  if (cover.x <= 0) {
    const hard = cover.v < -0.5;
    if (hard) events.push({type: 'coverLanded', open: false});
    cover.x = 0;
    cover.v = hard ? -cover.v * 0.2 : 0;
  }
}

function stepArm(deck: DeckState, dt: number, events: DeckEvent[]): void {
  const {arm} = deck;

  if (arm.held) {
    arm.yaw = damp(arm.yaw, arm.heldYaw, 18, dt);
    arm.lift = damp(arm.lift, 1, 14, dt);
    return;
  }

  if (arm.target !== null) {
    arm.onRest = false;
    arm.lift = damp(arm.lift, 1, RAISE_RATE, dt);
    if (arm.lift < 0.9) return;
    const distance = Math.abs(arm.target - arm.yaw);
    const speed = Math.min(ARM_SPEED, 5 * distance + 0.06);
    arm.yaw = approach(arm.yaw, arm.target, speed * dt);
    if (arm.yaw !== arm.target) return;

    if (arm.target === restYaw) {
      arm.onRest = true;
      arm.lift = 1;
      events.push({type: 'armRested'});
      if (deck.stopWhenRested) {
        deck.stopWhenRested = false;
        if (deck.motor) {
          deck.motor = false;
          events.push({type: 'motor', on: false});
        }
      }
    } else if (arm.lowerAtTarget) {
      if (tipRefused(deck, deck.record)) {
        events.push({type: 'refused', part: 'cue', reason: 'wrongTip'});
      } else {
        arm.cueUp = false;
        events.push({type: 'click', part: 'cue'});
      }
    }
    arm.target = null;
    arm.lowerAtTarget = false;
    return;
  }

  if (arm.onRest) return;
  if (arm.cueUp) {
    arm.lift = damp(arm.lift, 1, RAISE_RATE, dt);
    if (arm.lift > 0.999) arm.lift = 1;
  } else {
    arm.lift = damp(arm.lift, 0, LOWER_RATE, dt);
    if (arm.lift < TOUCH) arm.lift = 0;
  }
}

/** The stylus has just come down: what is it on? */
function touchDown(deck: DeckState, events: DeckEvent[]): void {
  const radius = radiusAtYaw(deck.arm.yaw);
  // Beside the platter the lifter holds the arm over the plinth: it touches nothing.
  if (radius > DECK.platter.radius) return;
  const {record} = deck;
  const place = record ? locate(record.layout, radius) : null;
  if (!place || place.zone === 'outside') {
    deck.needle = {where: 'mat', since: 0};
    events.push({type: 'needleDown', on: 'mat'});
    return;
  }
  switch (place.zone) {
    case 'leadIn':
      deck.needle = {where: 'leadIn', progress: 0};
      events.push({type: 'needleDown', on: 'leadIn'});
      break;
    case 'band':
      deck.needle = {where: 'groove', band: place.band, fraction: place.fraction};
      events.push({type: 'needleDown', on: 'groove', band: place.band, fraction: place.fraction});
      break;
    case 'gap':
      deck.needle = {where: 'gap', next: place.next, progress: 0.5};
      events.push({type: 'needleDown', on: 'leadIn'});
      break;
    case 'runOut':
      deck.needle = {where: 'runOut', turns: 0};
      events.push({type: 'needleDown', on: 'runOut'});
      break;
    case 'label':
      deck.needle = {where: 'label', since: 0};
      events.push({type: 'needleDown', on: 'label'});
      break;
  }
}

/** Moves the arm so the stylus sits at `radius`, as the groove would carry it. */
function carry(deck: DeckState, radius: number, dt: number): void {
  deck.arm.yaw = damp(deck.arm.yaw, yawForRadius(radius), 6, dt);
}

function stepNeedle(
  deck: DeckState,
  dt: number,
  turned: number,
  feed: SourceFeed | null,
  events: DeckEvent[],
): void {
  const {arm, record} = deck;
  const down = !arm.onRest && !arm.held && arm.target === null && arm.lift === 0;

  if (!down) {
    liftNeedle(deck, events);
    return;
  }
  if (deck.needle.where === 'up') {
    touchDown(deck, events);
    if (deck.needle.where === 'up') return;
  }

  const needle = deck.needle;
  const forwards = Math.max(0, turned) / TURN;

  if (needle.where === 'mat') {
    needle.since += dt;
    if (needle.since >= MAT_SECONDS) {
      arm.cueUp = true;
      events.push({type: 'click', part: 'cue'});
    }
    return;
  }

  if (!record) {
    liftNeedle(deck, events);
    return;
  }
  const {layout} = record;
  const spec = FORMATS[record.format];
  const last = layout.bands.length - 1;

  switch (needle.where) {
    case 'label':
      needle.since += dt;
      if (needle.since >= LABEL_SECONDS) sendHome(deck);
      break;

    case 'leadIn': {
      needle.progress = Math.min(1, needle.progress + forwards / LEAD_IN_TURNS);
      const first = layout.bands[0];
      const goal = first ? first.start : spec.runOutRadius;
      const radius = radiusAtYaw(arm.yaw);
      carry(deck, radius + (goal - radius) * needle.progress, dt);
      if (needle.progress >= 1) {
        if (first) {
          deck.needle = {where: 'groove', band: 0, fraction: 0};
          events.push({type: 'bandStart', band: 0});
        } else {
          deck.needle = {where: 'runOut', turns: 0};
          events.push({type: 'sideEnd'});
        }
      }
      break;
    }

    case 'groove': {
      const mine = feed && feed.band === needle.band ? feed : null;
      if (mine) needle.fraction = clamp(mine.fraction, 0, 1);
      carry(deck, radiusOf(layout, needle.band, needle.fraction), dt);
      if (mine?.ended || needle.fraction >= 0.9995) {
        events.push({type: 'bandEnd', band: needle.band});
        if (needle.band < last) {
          deck.needle = {where: 'gap', next: needle.band + 1, progress: 0};
        } else {
          deck.needle = {where: 'runOut', turns: 0};
          events.push({type: 'sideEnd'});
        }
      }
      break;
    }

    case 'gap': {
      needle.progress = Math.min(1, needle.progress + forwards / GAP_TURNS);
      const from = layout.bands[needle.next - 1]?.end ?? spec.firstRadius;
      const to = layout.bands[needle.next].start;
      carry(deck, from + (to - from) * needle.progress, dt);
      if (needle.progress >= 1) {
        deck.needle = {where: 'groove', band: needle.next, fraction: 0};
        events.push({type: 'bandStart', band: needle.next});
      }
      break;
    }

    case 'runOut': {
      carry(deck, spec.runOutRadius, dt);
      const before = Math.floor(needle.turns);
      needle.turns += forwards;
      if (Math.floor(needle.turns) > before) events.push({type: 'runOutTurn'});
      if (needle.turns >= RUN_OUT_TURNS) {
        events.push({type: 'autoReturn'});
        deck.stopWhenRested = true;
        sendHome(deck);
      }
      break;
    }
  }
}

/**
 * Advances the deck by `dt` seconds. `feed` is what the music source reports for the band under
 * the stylus, or null when it has nothing to say.
 */
export function stepDeck(deck: DeckState, dt: number, feed: SourceFeed | null): DeckEvent[] {
  const events: DeckEvent[] = [];
  deck.time += dt;
  deck.glow = damp(deck.glow, deck.power ? 1 : 0, deck.power ? 8 : 5, dt);

  const before = deck.platter.angle;
  stepPlatter(deck.platter, drive(deck), dt);
  const turned = deck.platter.angle - before;

  stepCover(deck, dt, events);
  stepArm(deck, dt, events);
  stepNeedle(deck, dt, turned, feed, events);

  if (deck.brushDown && deck.record) {
    deck.record.dust = brushTurns(deck.record.dust, Math.max(0, turned) / TURN);
  }

  const overPlatter = !deck.arm.onRest && radiusAtYaw(deck.arm.yaw) < DECK.platter.radius + 0.02;
  stepSpring(deck.targetLight, deck.power && overPlatter ? 1 : 0, 90, 0.85, dt);

  return events;
}
