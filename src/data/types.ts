import type {RecordFormat} from '../sim/types';

export type Genre =
  'jazz' | 'rock' | 'indie' | 'pop' | 'electronic' | 'soul' | 'oldies' | 'shellac';

/** Crates in the order they stand in the room. */
export const GENRES: readonly {id: Genre; label: string}[] = [
  {id: 'jazz', label: 'Jazz'},
  {id: 'rock', label: 'Rock'},
  {id: 'indie', label: 'Indie'},
  {id: 'pop', label: 'Pop'},
  {id: 'electronic', label: 'Electronic'},
  {id: 'soul', label: 'Soul'},
  {id: 'oldies', label: 'Oldies'},
  {id: 'shellac', label: 'Shellac 78s'},
];

/** One album the user wants in the crates. The hand-written input of the catalogue script. */
export interface CuratedAlbum {
  artist: string;
  title: string;
  year: number;
  genre: Exclude<Genre, 'shellac'>;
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
