import {SPEEDS} from '../sim/constants';
import type {AppState, Panel} from '../state/types';
import {LOOKS} from '../world/types';
import {otherSide} from './sides';

/** The keyboard shortcuts: what the help tables and what the keys do. */

export interface Shortcut {
  /** `KeyboardEvent.key`, lower case. */
  keys: readonly string[];
  /** As the help shows them. */
  show: readonly string[];
  label: string;
  run(state: AppState, key: string): void;
}

const toggle = ({panel, actions}: AppState, wanted: Panel) =>
  actions.setPanel(panel === wanted ? 'none' : wanted);

export const SHORTCUTS: readonly Shortcut[] = [
  {keys: [' '], show: ['Space'], label: 'Start or stop', run: (s) => s.actions.startStop()},
  {keys: ['c'], show: ['C'], label: 'Cue lever up or down', run: (s) => s.actions.cue()},
  {keys: ['arrowright'], show: ['→'], label: 'Next track', run: (s) => s.actions.nextBand()},
  {
    keys: ['arrowleft'],
    show: ['←'],
    label: 'Previous track',
    run: (s) => s.actions.previousBand(),
  },
  {
    keys: ['f'],
    show: ['F'],
    label: 'Flip the record',
    run: ({onPlatter, actions}) => {
      if (onPlatter) actions.playSide(otherSide(onPlatter.side));
    },
  },
  {keys: ['b'], show: ['B'], label: 'Brush the record', run: (s) => s.actions.brush()},
  {
    keys: ['l'],
    show: ['L'],
    label: 'Next look',
    run: ({look, actions}) => {
      const next = LOOKS.findIndex(({id}) => id === look) + 1;
      actions.setLook(LOOKS[next % LOOKS.length]!.id);
    },
  },
  {
    keys: ['1', '2', '3'],
    show: ['1', '2', '3'],
    label: 'Speed 33, 45, 78',
    run: (s, key) => s.actions.setSpeed(SPEEDS[Number(key) - 1]!),
  },
  {keys: ['k'], show: ['K'], label: 'Deck controls', run: (s) => toggle(s, 'controls')},
  {
    keys: ['r', '/'],
    show: ['R', '/'],
    label: 'Records',
    run: (s) => s.actions.setPanel('library'),
  },
  {
    keys: ['escape'],
    show: ['Esc'],
    label: 'Close the panel, hurry a record change, or back to the room',
    run: ({panel, handingOver, actions}) => {
      if (panel !== 'none') actions.setPanel('none');
      else if (handingOver) actions.skip();
      else actions.goTo('overview');
    },
  },
];
