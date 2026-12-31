import type {RecordFormat} from '../sim/types';

export type Genre =
  'jazz' | 'rock' | 'indie' | 'pop' | 'electronic' | 'soul' | 'oldies' | 'soundtrack' | 'shellac';

/** Crates in the order they stand in the room. */
export const GENRES: readonly {id: Genre; label: string}[] = [
  {id: 'jazz', label: 'Jazz'},
  {id: 'rock', label: 'Rock'},
  {id: 'indie', label: 'Indie'},
  {id: 'pop', label: 'Pop'},
  {id: 'electronic', label: 'Electronic'},
  {id: 'soul', label: 'Soul'},
  {id: 'oldies', label: 'Oldies'},
  {id: 'soundtrack', label: 'Soundtracks'},
  {id: 'shellac', label: 'Shellac 78s'},
];

/** How a second colour lies in a record. */
export type PressingPattern =
  /** One colour. */
  | 'plain'
  /** Soft veins of the second colour all through. */
  | 'marble'
  /** The second colour spreads from the label and ends in a ragged edge. */
  | 'splash'
  /** Drops of the second colour, large and small. */
  | 'splatter';

/** What an LP is pressed in. A record without one is black. */
export interface Pressing {
  /** As a shop names it: "Neon orange vinyl". Shown with the record. */
  name: string;
  /** The vinyl's own colour, as CSS hex. */
  color: string;
  pattern: PressingPattern;
  /** The colour of the veins, the splash or the drops. Present unless the pattern is `plain`. */
  second?: string;
  /** How much shows through: 0 (or absent) nothing, 1 clear as glass. */
  clear?: number;
}

/** One album the user wants in the crates. The hand-written input of the catalogue script. */
export interface CuratedAlbum {
  artist: string;
  title: string;
  year: number;
  genre: Exclude<Genre, 'shellac'>;
  pressing?: Pressing;
}

export interface CatalogTrack {
  title: string;
  /** Seconds. */
  duration: number;
  /** `spotify:track:<id>` for Spotify records. */
  spotifyUri?: string;
  /** Path under the site root for house records, e.g. `/audio/78/dippermouth-blues.m4a`. */
  url?: string;
  /** For house records: who plays on this side, the page its recording was taken from, and its licence line. */
  credit?: string;
  sourceUrl?: string;
  licence?: string;
}

export interface CatalogSide {
  tracks: CatalogTrack[];
}

export type RecordSource =
  | {kind: 'spotify'; albumId: string}
  | {
      kind: 'house';
      /** Shown in the interface, e.g. "King Oliver's Creole Jazz Band, Gennett 5132, 1923". */
      credit: string;
      /** Page the recording was taken from. */
      sourceUrl: string;
      /** The licence statement on that page, e.g. "Public domain in the United States". */
      licence: string;
    };

export interface CatalogRecord {
  /** URL-safe, unique, stable: `daft-punk-discovery`. */
  id: string;
  title: string;
  artist: string;
  year: number;
  genre: Genre;
  format: RecordFormat;
  /** Absent for black vinyl, and for shellac. */
  pressing?: Pressing;
  source: RecordSource;
  /** Side A, then side B. */
  sides: CatalogSide[];
  cover: {
    /** Cover Art Archive image, about 500 px. Absent for 78s, which have paper sleeves. */
    url?: string;
    /** Dominant, secondary and accent colour as CSS hex. Used for the label and as fallback. */
    palette: [string, string, string];
  };
}

export interface Catalog {
  /** ISO date the script ran. */
  generated: string;
  records: CatalogRecord[];
}

/** One side of a house 78 as found by the recordings task. */
export interface HouseSide {
  title: string;
  performer: string;
  year: number;
  /** Original label and catalogue number, text only. */
  label: string;
  /** File name under `public/audio/78/`. */
  file: string;
  /** Seconds. */
  duration: number;
  sourceUrl: string;
  licence: string;
}

/** A house 78: two sides. */
export interface HouseRecord {
  id: string;
  /** Title for the sleeve, usually the A side's. */
  title: string;
  artist: string;
  year: number;
  sides: [HouseSide, HouseSide];
}
