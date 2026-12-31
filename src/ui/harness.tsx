import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {initialState, unboundActions, useApp} from '../state/store';
import type {AppActions, AppState} from '../state/types';
import '../styles.css';
import {App} from './App';
import {HOUSE_78, SAMPLE_CATALOG} from './sampleCatalog';

/** The interface alone, in the state `?state=` names: a development page, not in the build. */

const RECORD = SAMPLE_CATALOG.find((record) => record.id === 'beyonce-lemonade')!;

const entered: Partial<AppState> = {phase: 'entered'};

const onPlatter: Partial<AppState> = {
  ...entered,
  station: 'deck',
  onPlatter: {recordId: RECORD.id, side: 0},
  spotify: 'ready',
  deck: {
    ...initialState.deck,
    power: true,
    motor: true,
    atSpeed: true,
    cueUp: false,
    armOnRest: false,
    sealed: true,
  },
};

const house: Partial<AppState> = {
  ...entered,
  station: 'deck',
  onPlatter: {recordId: HOUSE_78.id, side: 0},
  nowPlaying: {record: HOUSE_78, side: 0, track: 0, fraction: 0.38, playing: true},
  hover: 'Stylus tray',
  deck: {...initialState.deck, power: true, motor: true, speed: 78, stylus: 'sp78', pitch: 0.012},
};

const STATES: Record<string, Partial<AppState>> = {
  loading: {phase: 'loading', progress: 0.45},
  ready: {phase: 'ready', progress: 1},
  entered,
  inHand: {...entered, station: 'jacket', inHand: {recordId: RECORD.id, back: false}},
  onPlatter: {...onPlatter, hover: 'Cue lever'},
  spotifyNeedsTap: {
    ...onPlatter,
    spotify: 'needsTap',
    hint: {text: 'The needle is down. Spotify is waiting for you.', tone: 'info'},
  },
  spotifyUnavailable: {
    ...onPlatter,
    spotify: 'unavailable',
    hint: {text: 'The deck still works. House records play normally.', tone: 'warn'},
  },
  house,
  library: {...onPlatter, panel: 'library'},
  controls: {...onPlatter, panel: 'controls'},
  settings: {...onPlatter, panel: 'settings'},
  help: {...onPlatter, panel: 'help'},
  toasts: {
    ...house,
    toasts: [
      {id: 1, text: '78 SP stylus fitted.', tone: 'info'},
      {id: 2, text: 'The cover art could not be loaded.', tone: 'warn'},
    ],
  },
  refusal: {...onPlatter, refusal: 'sealed'},
  unsupported: {phase: 'unsupported'},
};

/** Stands where Spotify's card goes, at its size. */
function placeholder(host: HTMLElement) {
  const card = document.createElement('div');
  card.textContent = 'Spotify card, 320 × 152';
  card.style.cssText =
    'display:grid;place-items:center;width:100%;height:152px;border-radius:12px;background:#8d8d8d;color:#111';
  host.append(card);
}

const logging = Object.fromEntries(
  Object.keys(unboundActions).map((name) => [
    name,
    (...args: unknown[]) => console.log(name, ...args),
  ]),
) as unknown as AppActions;

// The few actions that also change the state here, so that the page can be clicked through.
const actions: AppActions = {
  ...logging,
  enter: () => useApp.setState({phase: 'entered'}),
  goTo: (station) => useApp.setState({station}),
  setPanel: (panel) => useApp.setState({panel}),
  setMuted: (muted) => useApp.setState({muted}),
  dismissToast: (id) => useApp.setState((s) => ({toasts: s.toasts.filter((t) => t.id !== id)})),
  mountSpotify: placeholder,
};

const wanted = new URLSearchParams(location.search).get('state') ?? 'entered';
useApp.setState({...STATES[wanted], catalog: SAMPLE_CATALOG, actions});

createRoot(document.getElementById('ui')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
