import {STYLI} from '../sim/constants';
import {accumulate, initialDust} from '../sim/dust';
import type {StylusId} from '../sim/types';
import type {Quality} from '../state/types';
import {LOOKS, type LookId} from '../world/types';

const KEY = 'turntable:v1';
const DAY = 86_400_000;

/** What the browser remembers between visits. */
export interface Saved {
  stylus: StylusId;
  volume: number;
  muted: boolean;
  look: LookId;
  quality: Quality | 'auto';
  lamp: boolean;
  /** Per record side (`<id>:<side>`): how dusty it was, and when (epoch ms). */
  dust: Record<string, {level: number; at: number}>;
}

export const DEFAULTS: Saved = {
  stylus: 'elliptical',
  volume: 0.8,
  muted: false,
  look: 'studio',
  quality: 'auto',
  lamp: true,
  dust: {},
};

type Reader = Pick<Storage, 'getItem'>;
type Writer = Pick<Storage, 'setItem'>;

/** Reads what was saved; anything missing, damaged or out of range falls back to its default. */
export function loadSaved(storage: Reader): Saved {
  const saved: Saved = {...DEFAULTS, dust: {}};
  let raw: unknown;
  try {
    raw = JSON.parse(storage.getItem(KEY) ?? 'null');
  } catch {
    return saved;
  }
  if (typeof raw !== 'object' || raw === null) return saved;
  const data = raw as Record<string, unknown>;

  if (typeof data.stylus === 'string' && data.stylus in STYLI)
    saved.stylus = data.stylus as StylusId;
  if (typeof data.volume === 'number' && data.volume >= 0 && data.volume <= 1) {
    saved.volume = data.volume;
  }
  if (typeof data.muted === 'boolean') saved.muted = data.muted;
  if (LOOKS.some((look) => look.id === data.look)) saved.look = data.look as LookId;
  if (['auto', 'high', 'medium', 'low'].includes(data.quality as string)) {
    saved.quality = data.quality as Saved['quality'];
  }
  if (typeof data.lamp === 'boolean') saved.lamp = data.lamp;
  if (typeof data.dust === 'object' && data.dust !== null) {
    for (const [key, entry] of Object.entries(data.dust as Record<string, unknown>)) {
      const {level, at} = (entry ?? {}) as {level?: unknown; at?: unknown};
      if (typeof level === 'number' && typeof at === 'number') saved.dust[key] = {level, at};
    }
  }
  return saved;
}

export function save(storage: Writer, saved: Saved): void {
  try {
    storage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Private windows and full disks: the page simply forgets.
  }
}

/** Dust on a record side now: what it had when last seen, plus what has settled since. */
export function dustOf(saved: Saved, key: string, now: number): number {
  const entry = saved.dust[key];
  if (!entry) return initialDust(key);
  return accumulate(entry.level, (now - entry.at) / DAY);
}

export function setDust(saved: Saved, key: string, level: number, now: number): void {
  saved.dust[key] = {level, at: now};
}
