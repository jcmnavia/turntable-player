import {create} from 'zustand';
import type {AppActions, AppState} from './types';

const noop = (): void => {};

/** Actions do nothing until the controller binds the real ones with `bindActions`. */
export const unboundActions: AppActions = {
  enter: noop,
  goTo: noop,
  setPanel: noop,
  power: noop,
  startStop: noop,
  setSpeed: noop,
  setPitch: noop,
  cue: noop,
  toBand: noop,
  nextBand: noop,
  previousBand: noop,
  returnArm: noop,
  toggleCover: noop,
  brush: noop,
  setStylus: noop,
  pick: noop,
  turnJacket: noop,
  putBack: noop,
  playSide: noop,
  putAway: noop,
  skip: noop,
  setVolume: noop,
  setMuted: noop,
  toggleLamp: noop,
  setLook: noop,
  setQuality: noop,
  mountSpotify: noop,
  retrySpotify: noop,
  dismissToast: noop,
};

export const initialState: Omit<AppState, 'actions'> = {
  phase: 'loading',
  progress: 0,
  station: 'overview',
  hover: null,
  hint: null,
  toasts: [],
  panel: 'none',
  look: 'studio',
  quality: 'high',
  autoQuality: true,
  muted: false,
  volume: 0.8,
  lampOn: true,
  reducedMotion: false,
  catalog: [],
  inHand: null,
  onPlatter: null,
  busy: false,
  handingOver: false,
  deck: {
    power: false,
    motor: false,
    speed: 33,
    pitch: 0,
    atSpeed: false,
    cueUp: true,
    armOnRest: true,
    needle: 'up',
    band: null,
    coverOpen: false,
    stylus: 'elliptical',
    sealed: false,
    dust: null,
  },
  nowPlaying: null,
  spotify: 'idle',
  refusal: null,
};

export const useApp = create<AppState>(() => ({...initialState, actions: unboundActions}));

/** Called once by the controller. */
export function bindActions(actions: AppActions): void {
  useApp.setState({actions});
}
