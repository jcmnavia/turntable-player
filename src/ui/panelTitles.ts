import type {Panel} from '../state/types';

/** Each panel's heading, which is also the label of the button that opens it. */
export const PANEL_TITLES: Readonly<Record<Exclude<Panel, 'none'>, string>> = {
  library: 'Records',
  controls: 'Deck controls',
  settings: 'Settings',
  help: 'Help',
};
