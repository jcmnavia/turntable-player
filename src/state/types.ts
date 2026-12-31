import type {CatalogRecord} from '../data/types';
import type {NeedleState, RefusalReason, Speed, StylusId} from '../sim/types';
import type {LookId} from '../world/types';

/**
 * What the interface (React) knows and can ask for. The controller in `src/app` keeps this
 * current and implements the actions; components only read it and call actions.
 */

export type StationId =
  | 'overview'
  | 'deck'
  | 'top'
  | 'stylus'
  | 'crate'
  /** The jacket held up to the camera. */
  | 'jacket'
  /** The jacket beside the platter while its record comes out or goes back in. */
  | 'handover';

export const STATIONS: readonly {id: StationId; label: string}[] = [
  {id: 'overview', label: 'Room'},
  {id: 'crate', label: 'Crates'},
  {id: 'deck', label: 'Deck'},
  {id: 'top', label: 'Top'},
  {id: 'stylus', label: 'Stylus'},
];

export type Quality = 'high' | 'medium' | 'low';

export type Phase =
  /** Loading the scene. */
  | 'loading'
  /** Loaded, waiting for the first click ("Drop the needle"). */
  | 'ready'
  /** In the room. */
  | 'entered'
  /** Neither WebGPU nor WebGL2. */
  | 'unsupported';

export interface Hint {
  text: string;
  tone: 'info' | 'warn';
  /** Offers to try Spotify again, in the hint itself. */
  retry?: boolean;
}

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'warn';
}

/** A slow copy of the deck's state, refreshed about ten times a second. */
export interface DeckSnapshot {
  power: boolean;
  motor: boolean;
  speed: Speed;
  /** -0.08..0.08 */
  pitch: number;
  /** The platter is within 1 % of the selected speed. */
  atSpeed: boolean;
  cueUp: boolean;
  armOnRest: boolean;
  needle: NeedleState['where'];
  /** Band under the stylus, or the one it is heading for. */
  band: number | null;
  coverOpen: boolean;
  stylus: StylusId;
  /** Speed and pitch are locked because the record's sound is sealed. */
  sealed: boolean;
  /** Dust on the record on the platter, 0..1, or null without a record. */
  dust: number | null;
}

export interface NowPlaying {
  record: CatalogRecord;
  /** 0 = A, 1 = B. */
  side: number;
  /** Index into the side's tracks, or null between tracks. */
  track: number | null;
  /** 0..1 through that track. */
  fraction: number;
  playing: boolean;
}

export type SpotifyStatus =
  /** No Spotify record on the deck. */
  | 'idle'
  | 'loading'
  | 'ready'
  /** The browser wants a tap inside the Spotify card. */
  | 'needsTap'
  | 'unavailable';

export type Panel = 'none' | 'library' | 'controls' | 'settings' | 'help';

export interface AppActions {
  /** The first click: unlocks sound and enters the room. */
  enter(): void;
  goTo(station: StationId): void;
  setPanel(panel: Panel): void;

  power(): void;
  startStop(): void;
  setSpeed(speed: Speed): void;
  setPitch(pitch: number): void;
  /** Toggles the cue lever. */
  cue(): void;
  /** Moves the needle to the start of a band and lowers it. */
  toBand(band: number): void;
  nextBand(): void;
  previousBand(): void;
  returnArm(): void;
  toggleCover(): void;
  brush(): void;
  setStylus(id: StylusId): void;

  /** Pulls a jacket out of its crate into the hand. */
  pick(recordId: string): void;
  /** Turns the jacket in the hand over. */
  turnJacket(): void;
  /** Puts the jacket in the hand back in its crate. */
  putBack(): void;
  /** Plays a side: from the jacket in the hand, or by flipping the record on the platter. */
  playSide(side: number): void;
  /** Takes the record off the platter and puts it away. */
  putAway(): void;
  /** Hurries the hand-over that is running to its end. */
  skip(): void;

  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  toggleLamp(): void;
  setLook(look: LookId): void;
  /** `auto` lets the app step quality down by itself. */
  setQuality(quality: Quality | 'auto'): void;

  /** Gives the Spotify card its element. Called once by the dock when it mounts. */
  mountSpotify(host: HTMLElement): void;
  retrySpotify(): void;
  dismissToast(id: number): void;
}

export interface AppState {
  phase: Phase;
  /** 0..1 while `phase` is `loading`. */
  progress: number;
  station: StationId;
  /** Name of the part under the pointer, e.g. "Cue lever". */
  hover: string | null;
  hint: Hint | null;
  toasts: Toast[];
  panel: Panel;

  look: LookId;
  quality: Quality;
  autoQuality: boolean;
  muted: boolean;
  /** 0..1 */
  volume: number;
  lampOn: boolean;
  reducedMotion: boolean;

  catalog: CatalogRecord[];
  /** The jacket held up to the camera. `back`: its back cover is showing. */
  inHand: {recordId: string; back: boolean} | null;
  onPlatter: {recordId: string; side: number} | null;
  /** A hand animation is running; record actions queue behind it. */
  busy: boolean;
  /** A record is on its way out of its sleeve or back into it: `skip` hurries that. */
  handingOver: boolean;

  deck: DeckSnapshot;
  nowPlaying: NowPlaying | null;
  spotify: SpotifyStatus;
  /** Why the last action was refused, for the hint line. Cleared after a few seconds. */
  refusal: RefusalReason | null;

  actions: AppActions;
}
