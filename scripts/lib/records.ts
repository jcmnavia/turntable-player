import type {
  CatalogRecord,
  CatalogSide,
  CuratedAlbum,
  HouseRecord,
  HouseSide,
} from '../../src/data/types';
import {splitSides} from '../../src/sim/groove';
import {hash} from './hash';
import type {Palette} from './palette';
import {slug} from './slug';

/** What the catalogue needs of one album in `src/data/spotify/`. */
export interface SpotifyAlbum {
  artist: string;
  title: string;
  albumId: string;
  /** MusicBrainz release group, which is how the Cover Art Archive finds the cover. */
  releaseGroup: string;
  tracks: {uri: string; title: string; durationMs: number}[];
}

/** The sleeve colours of the 78s: a background, then gold and cream. */
const SLEEVES: readonly Palette[] = [
  ['#5a1414', '#d8b25a', '#f1ece2'],
  ['#14274a', '#d8b25a', '#f1ece2'],
  ['#1c1c1c', '#d8b25a', '#f1ece2'],
  ['#1f3d2b', '#d8b25a', '#f1ece2'],
  ['#4a2f1a', '#d8b25a', '#f1ece2'],
  ['#3b1f47', '#d8b25a', '#f1ece2'],
];

export function coverUrl(releaseGroup: string, size: 250 | 500): string {
  return `https://coverartarchive.org/release-group/${releaseGroup}/front-${size}`;
}

/**
 * A track title as it should read on a label: without the guest credits ("feat.", "with") and
 * the remaster notes Spotify appends. Real subtitles in brackets stay.
 */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[([](?:feat\.?|featuring|with)\s[^)\]]*[)\]]/gi, '')
    .replace(EDITION_NOTE, '')
    .replace(FROM_THE_FILM, '')
    .trim();
}

/** A trailing " - ..." that names an edition, not the song: a remaster, a take, a live date. */
const EDITION_NOTE =
  /\s+-\s+(?:(?:\d{4}\s+)?(?:digital\s+)?remaster|live\b|instrumental\b|(?:long|single|album|mono|stereo)\b|take\s+\d).*$/i;

/** A trailing ` - from "Dune: Part Three"`: the film a single was taken from, in quotes. */
const FROM_THE_FILM = /\s+-\s+from\s+["“][^"”]+["”]$/i;

export function recordId({artist, title}: CuratedAlbum): string {
  return slug(`${artist} ${title}`);
}

export function spotifyRecord(
  curated: CuratedAlbum,
  album: SpotifyAlbum,
  palette: Palette,
): CatalogRecord {
  const tracks = album.tracks.map(({uri, title, durationMs}) => ({
    title: cleanTitle(title),
    duration: Math.round(durationMs / 100) / 10,
    spotifyUri: uri,
  }));
  const onSideA = splitSides(tracks.map((track) => track.duration));
  return {
    id: recordId(curated),
    title: curated.title,
    artist: curated.artist,
    year: curated.year,
    genre: curated.genre,
    format: 'lp12',
    ...(curated.pressing && {pressing: curated.pressing}),
    source: {kind: 'spotify', albumId: album.albumId},
    sides: [{tracks: tracks.slice(0, onSideA)}, {tracks: tracks.slice(onSideA)}],
    cover: {url: coverUrl(album.releaseGroup, 500), palette},
  };
}

/** Who plays on a side and where it was issued: "Bessie Smith, Columbia A3844, 1923". */
function creditOf({performer, label, year}: HouseSide): string {
  return `${performer}, ${label}, ${year}`;
}

function houseSide(side: HouseSide): CatalogSide {
  const {title, duration, file, sourceUrl, licence} = side;
  return {
    tracks: [
      {title, duration, url: `/audio/78/${file}`, credit: creditOf(side), sourceUrl, licence},
    ],
  };
}

export function houseRecord({id, title, artist, year, sides}: HouseRecord): CatalogRecord {
  const [a, b] = sides;
  return {
    id,
    title,
    artist,
    year,
    genre: 'shellac',
    format: 'shellac10',
    source: {
      kind: 'house',
      credit: creditOf(a),
      sourceUrl: a.sourceUrl,
      licence: a.licence,
    },
    sides: [houseSide(a), houseSide(b)],
    cover: {palette: SLEEVES[hash(id) % SLEEVES.length]},
  };
}
