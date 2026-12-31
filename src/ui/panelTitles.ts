import type {Panel} from '../state/types';

export type PanelId = Exclude<Panel, 'none'>;

/** Each panel's heading, which is also the label of the button that opens it. */
export const PANEL_TITLES: Readonly<Record<PanelId, string>> = {
  library: 'Records',
  controls: 'Deck controls',
  settings: 'Settings',
  help: 'Help',
};
