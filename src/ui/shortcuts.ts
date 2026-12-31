/** The keyboard shortcuts: what the help tables and what the keys do. */

export interface Shortcut {
  /** As the help shows them. */
  show: readonly string[];
  label: string;
}

export const SHORTCUTS: readonly Shortcut[] = [
  {show: ['Space'], label: 'Start or stop'},
  {show: ['C'], label: 'Cue lever up or down'},
  {show: ['→'], label: 'Next track'},
  {show: ['←'], label: 'Previous track'},
  {show: ['F'], label: 'Flip the record'},
  {show: ['B'], label: 'Brush the record'},
  {show: ['L'], label: 'Next look'},
  {show: ['1', '2', '3'], label: 'Speed 33, 45, 78'},
  {show: ['K'], label: 'Deck controls'},
  {show: ['R', '/'], label: 'Records'},
  {show: ['Esc'], label: 'Close the panel, or back to the room'},
];
