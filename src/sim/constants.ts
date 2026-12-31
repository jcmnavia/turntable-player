import type {FormatSpec, RecordFormat, Speed, StylusId, StylusSpec} from './types';

/** Revolutions per minute of each speed key. */
export const RPM: Readonly<Record<Speed, number>> = {33: 100 / 3, 45: 45, 78: 78.26};

export const SPEEDS: readonly Speed[] = [33, 45, 78];

/** The pitch fader's reach either side of exact speed. */
export const PITCH_RANGE = 0.08;

/** The fader's centre detent: closer to zero than this, the pitch is zero. */
export const PITCH_DETENT = 0.004;

/** Angular speed in rad/s of a speed key with the pitch fader at `pitch`. */
export function omegaOf(speed: Speed, pitch = 0): number {
  return ((RPM[speed] * 2 * Math.PI) / 60) * (1 + pitch);
}

export const FORMATS: Readonly<Record<RecordFormat, FormatSpec>> = {
  lp12: {
    outerRadius: 0.1508,
    leadInRadius: 0.148,
    firstRadius: 0.1455,
    lastRadius: 0.062,
    runOutRadius: 0.054,
    labelRadius: 0.05,
    thickness: 0.0018,
    speed: 33,
    groove: 'microgroove',
  },
  shellac10: {
    outerRadius: 0.125,
    leadInRadius: 0.1225,
    firstRadius: 0.12,
    lastRadius: 0.052,
    runOutRadius: 0.047,
    labelRadius: 0.04,
    thickness: 0.0022,
    speed: 78,
    groove: 'coarse',
  },
};

/** Width of the silent gap between two bands, metres. */
export const BAND_GAP = 0.0012;

/** Fixed measurements of the deck, in deck coordinates. Models and maths both read these. */
export const DECK = {
  plinth: {width: 0.45, depth: 0.4, height: 0.058, cornerRadius: 0.022},
  /** Centre of the platter. */
  spindle: {x: -0.045, z: 0},
  platter: {radius: 0.166, height: 0.022, matThickness: 0.003},
  arm: {
    /** Vertical axis the arm swings about. */
    pivot: {x: 0.16, z: -0.095},
    /** Height of the pivot's horizontal axis above the plinth top. */
    pivotY: 0.05,
    /** Pivot to stylus tip, measured in the horizontal plane. */
    length: 0.24,
    /** Yaw when sitting in the rest. */
    restYaw: 0.035,
    /** Mechanical stop towards the spindle. */
    maxYaw: 0.98,
    /** Height the stylus rises above the record surface at `lift` = 1, metres. */
    liftHeight: 0.011,
  },
} as const;

/** Height of a record's playing surface above the plinth top. */
export function surfaceY(format: RecordFormat | null): number {
  const base = DECK.platter.height + DECK.platter.matThickness;
  return format ? base + FORMATS[format].thickness : base;
}

export const STYLI: Readonly<Record<StylusId, StylusSpec>> = {
  conical: {
    id: 'conical',
    name: 'Conical',
    blurb: 'Round 0.6 mil tip. Warm and forgiving.',
    groove: 'microgroove',
    color: '#e5484d',
    tone: {lowpassHz: 11000, presenceDb: -1.5, noise: 1},
  },
  elliptical: {
    id: 'elliptical',
    name: 'Elliptical',
    blurb: '0.3 x 0.7 mil. Balanced, the everyday tip.',
    groove: 'microgroove',
    color: '#30a46c',
    tone: {lowpassHz: 16000, presenceDb: 0, noise: 0.8},
  },
  microline: {
    id: 'microline',
    name: 'MicroLine',
    blurb: 'Fine line contact. The most detail, the least noise.',
    groove: 'microgroove',
    color: '#3e63dd',
    tone: {lowpassHz: 20000, presenceDb: 2, noise: 0.6},
  },
  sp78: {
    id: 'sp78',
    name: '78 SP',
    blurb: 'Wide 3 mil tip for shellac 78s.',
    groove: 'coarse',
    color: '#ffb224',
    tone: {lowpassHz: 7000, presenceDb: 0, noise: 0.7},
  },
};

export const STYLUS_ORDER: readonly StylusId[] = ['conical', 'elliptical', 'microline', 'sp78'];
