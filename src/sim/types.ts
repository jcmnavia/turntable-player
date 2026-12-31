/**
 * Shared shapes of the simulation. Pure data: no DOM, no three.js.
 *
 * Units: metres, seconds, radians. Deck coordinates: origin at the centre of the plinth's top
 * surface, +X right, +Z towards the listener, +Y up. The platter turns clockwise seen from above;
 * `angle` and `omega` count that clockwise turn as positive.
 */

export type Speed = 33 | 45 | 78;
export type RecordFormat = 'lp12' | 'shellac10';
export type GrooveType = 'microgroove' | 'coarse';
export type StylusId = 'conical' | 'elliptical' | 'microline' | 'sp78';

/** Radii of a disc format, from the edge inwards. */
export interface FormatSpec {
  outerRadius: number;
  /** A needle dropped between here and `firstRadius` slides into the first band. */
  leadInRadius: number;
  /** Start of the first track band. */
  firstRadius: number;
  /** End of the last track band. */
  lastRadius: number;
  /** The locked groove at the end of the side. */
  runOutRadius: number;
  labelRadius: number;
  thickness: number;
  speed: Speed;
  groove: GrooveType;
}

export interface StylusTone {
  /** Cut-off of the low-pass that gives the tip its character, in Hz. */
  lowpassHz: number;
  /** Shelf gain above 4 kHz, in dB. */
  presenceDb: number;
  /** How much surface noise this tip picks up, 1 = reference. */
  noise: number;
}

export interface StylusSpec {
  id: StylusId;
  name: string;
  /** One line shown in the interface. */
  blurb: string;
  groove: GrooveType;
  /** Colour of the stylus grip, CSS hex. */
  color: string;
  tone: StylusTone;
}

/** A value with velocity, moved by `stepSpring`. */
export interface Spring {
  x: number;
  v: number;
}

export interface PlatterState {
  /** Accumulated clockwise turn, radians. */
  angle: number;
  /** Clockwise angular speed, radians per second. Negative while scratched backwards. */
  omega: number;
}

export type PlatterDrive =
  /** Motor powered: accelerates towards `targetOmega`. */
  | {mode: 'motor'; targetOmega: number}
  /** Stop pressed with power on: electronic brake. */
  | {mode: 'brake'}
  /** No power: bearing friction only. */
  | {mode: 'coast'}
  /** A hand on the record: follows `handOmega` almost rigidly. */
  | {mode: 'hand'; handOmega: number};

/** One track on the disc. Radii in metres, `start` > `end`. */
export interface Band {
  start: number;
  end: number;
}

export interface SideLayout {
  format: RecordFormat;
  bands: Band[];
  /** Nominal running time of each band in seconds, same order as `bands`. */
  durations: number[];
}

/** Where a radius falls on a side. */
export type GroovePosition =
  /** Beyond the edge of the disc. */
  | {zone: 'outside'}
  /** Between the edge and the first band. */
  | {zone: 'leadIn'}
  /** Inside band `band`; `fraction` runs 0 at its outer edge to 1 at its inner edge. */
  | {zone: 'band'; band: number; fraction: number}
  /** In the silent gap before band `next`. */
  | {zone: 'gap'; next: number}
  /** Past the last band, down to the label. */
  | {zone: 'runOut'}
  | {zone: 'label'};

/** The record on the platter, one side up. */
export interface LoadedRecord {
  id: string;
  /** 0 = side A, 1 = side B. */
  side: number;
  format: RecordFormat;
  layout: SideLayout;
  /**
   * Sound the page cannot touch (Spotify). Speed and pitch stay locked at the record's own,
   * the record cannot be scratched, and the wrong tip will not lower.
   */
  sealed: boolean;
  /** 0 = clean, 1 = filthy. */
  dust: number;
}

export interface ArmState {
  /** Heading of the arm about its pivot; see `stylusPosition` in tonearm.ts. */
  yaw: number;
  yawVel: number;
  /** 0 = stylus resting on the surface, 1 = fully raised. */
  lift: number;
  liftVel: number;
  /** Position of the cue lever. */
  cueUp: boolean;
  /** Held in the user's fingers. */
  held: boolean;
  /** Yaw the fingers are asking for while `held`. */
  heldYaw: number;
  /** Yaw an automatic move is heading for (auto-cue, return); null when none. */
  target: number | null;
  /** After reaching `target`, lower the cue lever. */
  lowerAtTarget: boolean;
  /** Sitting in its rest. */
  onRest: boolean;
}

/** What the stylus is touching. */
export type NeedleState =
  | {where: 'up'}
  /** On the rubber mat, no record. `since` is seconds of contact. */
  | {where: 'mat'; since: number}
  /** In the lead-in, sliding towards band 0. `progress` runs 0..1. */
  | {where: 'leadIn'; progress: number}
  /** In band `band`. */
  | {where: 'groove'; band: number; fraction: number}
  /** Crossing the gap towards band `next`. `progress` runs 0..1. */
  | {where: 'gap'; next: number; progress: number}
  /** In the locked groove. `turns` counts platter revolutions since arriving. */
  | {where: 'runOut'; turns: number}
  /** Skating on the paper label. */
  | {where: 'label'; since: number};

export interface DeckState {
  /** Seconds simulated. */
  time: number;
  power: boolean;
  /** The Start/Stop latch. The motor only drives while `power` is on. */
  motor: boolean;
  speed: Speed;
  /** -0.08..0.08, 0 = exact speed. */
  pitch: number;
  platter: PlatterState;
  /** A hand resting on the record. */
  hand: {on: boolean; omega: number};
  arm: ArmState;
  stylus: StylusId;
  /** `x` runs 0 = closed to 1 = open. */
  cover: Spring & {open: boolean};
  /** The brush is resting on the record. */
  brushDown: boolean;
  record: LoadedRecord | null;
  needle: NeedleState;
  /** Target light: 0 = down, 1 = up. */
  targetLight: Spring;
  /** Power-on glow of the LEDs, 0..1. */
  glow: number;
  /** The side has played out: stop the motor once the arm is back in its rest. */
  stopWhenRested: boolean;
}

export type RefusalReason =
  /** The record's sound is sealed: speed, pitch and scratching are locked. */
  | 'sealed'
  /** The tip does not fit this record's groove. */
  | 'wrongTip'
  /** The arm has to be in its rest for this. */
  | 'armBusy'
  | 'noPower'
  | 'noRecord';

export type DeckCommand =
  | {type: 'power'}
  | {type: 'startStop'}
  | {type: 'speed'; speed: Speed}
  | {type: 'pitch'; value: number}
  /** Move the cue lever; without `up` it toggles. */
  | {type: 'cue'; up?: boolean}
  | {type: 'armGrab'}
  | {type: 'armDrag'; yaw: number}
  | {type: 'armRelease'}
  /** Lift, travel to the start of `band` (or to `fraction` inside it) and optionally lower. */
  | {type: 'armTo'; band: number; fraction?: number; lower: boolean}
  /** Lift and travel back to the rest. */
  | {type: 'armReturn'}
  /** Open or close the dust cover; without `open` it toggles. */
  | {type: 'cover'; open?: boolean}
  | {type: 'place'; record: LoadedRecord}
  | {type: 'remove'}
  | {type: 'stylus'; id: StylusId}
  | {type: 'handOn'}
  | {type: 'handMove'; omega: number}
  | {type: 'handOff'}
  | {type: 'brush'; down: boolean};

/** What the music source reports back for the band under the stylus. */
export interface SourceFeed {
  /** Sound is coming out. */
  playing: boolean;
  band: number;
  /** 0..1 through the band. */
  fraction: number;
  /** The source has finished this band. */
  ended: boolean;
}

export type ClickPart = 'power' | 'start' | 'speed' | 'cue' | 'detent' | 'tip';

export type DeckEvent =
  | {type: 'click'; part: ClickPart}
  | {
      type: 'refused';
      part: 'speed' | 'pitch' | 'cue' | 'scratch' | 'tip' | 'start';
      reason: RefusalReason;
    }
  /** The stylus touched down. In a groove the music source should start at this point. */
  | {type: 'needleDown'; on: 'groove'; band: number; fraction: number}
  | {type: 'needleDown'; on: 'mat' | 'label' | 'leadIn' | 'runOut'}
  | {type: 'needleUp'}
  /** The stylus left band `band` at its inner edge. */
  | {type: 'bandEnd'; band: number}
  /** The stylus entered band `band` from the gap or the lead-in: the source should start it at 0. */
  | {type: 'bandStart'; band: number}
  | {type: 'sideEnd'}
  /** One revolution in the locked groove. */
  | {type: 'runOutTurn'}
  | {type: 'autoReturn'}
  | {type: 'motor'; on: boolean}
  | {type: 'speedChanged'; speed: Speed}
  | {type: 'recordSeated'; id: string; side: number}
  | {type: 'recordRemoved'; id: string}
  | {type: 'stylusChanged'; id: StylusId}
  | {type: 'coverLanded'; open: boolean}
  | {type: 'armRested'};
