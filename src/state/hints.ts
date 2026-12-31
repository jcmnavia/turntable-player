import type {Hint} from './types';

/**
 * What the hint line says of Spotify's player. Said there, and never at the card: the card's
 * place must not change size with a message.
 */
export const SPOTIFY_HINTS = {
  loading: {text: 'Connecting to Spotify…', tone: 'info'},
  needsTap: {text: 'Tap play on the Spotify card to start it.', tone: 'warn'},
  unavailable: {text: "Spotify can't be reached. The deck still works.", tone: 'warn', retry: true},
} as const satisfies Record<string, Hint>;
