import type {StylusTone} from '../sim/types';

/** A point on a side: track `track`, `fraction` (0..1) of the way through it. */
export interface PlayPoint {
  track: number;
  fraction: number;
}

export interface Transport {
  /** The needle is down on this source (it may still be silent: platter stopped, buffering). */
  engaged: boolean;
  /** Sound is coming out. */
  playing: boolean;
  buffering: boolean;
  track: number;
  /** 0..1 through the track, as the source counts it. */
  fraction: number;
  /** Seconds into the track. */
  time: number;
  /**
   * Seconds the source will actually play of this track. For Spotify without a sign-in this is
   * the preview clip (about 15 s), not the album track's length.
   */
  duration: number;
}

export type SourceEvent =
  | {type: 'transport'; transport: Transport}
  /** The engaged track played to its end. */
  | {type: 'ended'; track: number}
  /** Playback was started or paused by someone else (the user, inside the Spotify card). */
  | {type: 'external'; playing: boolean}
  /**
   * `gesture`: the browser will not start sound without a tap inside the player.
   * `unavailable`: the player could not be loaded at all.
   */
  | {type: 'blocked'; reason: 'gesture' | 'unavailable'}
  /** A `blocked` state has cleared. */
  | {type: 'unblocked'};

export interface SourceTrack {
  title: string;
  /** Nominal length in seconds (the album track's). */
  duration: number;
  /** `spotify:track:<id>`, for the Spotify source. */
  spotifyUri?: string;
  /** URL of the audio file, for the house source. */
  url?: string;
}

/**
 * Something that can play the tracks of one side of a record. The deck owns the sequencing:
 * a source plays one track at a time, from where the needle lands, and says when it ended.
 */
export interface MusicSource {
  readonly kind: 'house' | 'spotify';
  /** True when the page cannot alter or hear the sound (Spotify). */
  readonly sealed: boolean;
  /** Prepares the tracks of a side. Resolves when the first engage can be answered quickly. */
  load(tracks: readonly SourceTrack[]): Promise<void>;
  /** Needle down at `at`. Sound starts as soon as the rate allows. */
  engage(at: PlayPoint): void;
  /** Needle up. Sound stops; the position is forgotten. */
  disengage(): void;
  /**
   * Speed of the groove under the needle relative to the record's own speed: 1 = exact,
   * 0 = stopped, negative = backwards. Called every frame.
   *
   * House: the sound follows the rate exactly. Sealed: the sound plays only while the rate is
   * within 3 % of 1, and is paused otherwise.
   */
  setRate(rate: number): void;
  getTransport(): Transport;
  /** Returns the function that unsubscribes. */
  subscribe(listener: (event: SourceEvent) => void): () => void;
  dispose(): void;
}

/** The Spotify source also has to be put on the page, visibly and unaltered. */
export interface SpotifySource extends MusicSource {
  readonly kind: 'spotify';
  /** Gives the source the element the Spotify card is created in. Call once. */
  mount(host: HTMLElement): void;
  /** Tries to load the player again after `blocked: unavailable`. */
  retry(): void;
}

export interface Levels {
  /** 0..1, smoothed peak of each channel. */
  left: number;
  right: number;
  /** 0..1, energy below about 150 Hz. */
  bass: number;
}

export type ClickKind = 'button' | 'key' | 'lever' | 'detent' | 'switch';

/** Mechanical sounds, all synthesised. Every call is safe before the context is unlocked. */
export interface Sfx {
  click(kind: ClickKind): void;
  /** Stylus landing. `strength` 0..1, default 0.6. */
  thump(strength?: number): void;
  /** Continuous motor hum, `level` 0..1 (0 stops it). Call when the level changes. */
  motor(level: number): void;
  /** One tick of the locked groove. */
  runOutTick(): void;
  /** A record sliding out of or into paper. */
  sleeve(): void;
  /** The dust cover landing. `strength` 0..1, default 0.5. */
  coverThud(strength?: number): void;
  /** Continuous brush swish, `level` 0..1 (0 stops it). */
  brush(level: number): void;
  /** A stylus clicking on or off the cartridge. */
  tipSnap(): void;
  /**
   * While ducked nothing is audible and nothing new is scheduled: used whenever Spotify is
   * sounding, because its terms forbid overlapping its content with other audio.
   */
  setDucked(ducked: boolean): void;
}

export interface AudioEngine {
  /** Null until `unlock` has run. */
  readonly context: AudioContext | null;
  /**
   * Creates or resumes the audio context and loads the worklet. Must be called from a user
   * gesture. Safe to call again.
   */
  unlock(): Promise<void>;
  /** Plays our own files through the simulated cartridge. */
  readonly house: MusicSource;
  readonly sfx: Sfx;
  /** Master volume 0..1 (house music and effects). */
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  /** Character of the fitted tip. `mismatch`: the tip does not fit the groove (thin, noisy). */
  setTone(tone: StylusTone, mismatch: boolean): void;
  /**
   * Surface noise. `level` 0..1 from `crackleLevel`; `contact`: the stylus is in a groove;
   * `rate`: platter speed relative to nominal (noise pitch and density follow it; 0 is silent).
   */
  setSurface(surface: {level: number; contact: boolean; rate: number}): void;
  /** Signal levels after the master gain, for the VU meters and speaker cones. */
  levels(): Levels;
  dispose(): void;
}
