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
    .replace(/\s+-\s+(?:\d{4}\s+)?(?:digital\s+)?remaster(?:ed)?(?:\s+(?:version|\d{4}))*$/i, '')
    .trim();
}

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
    source: {kind: 'spotify', albumId: album.albumId},
    sides: [{tracks: tracks.slice(0, onSideA)}, {tracks: tracks.slice(onSideA)}],
    cover: {url: coverUrl(album.releaseGroup, 500), palette},
  };
}

function houseSide({title, duration, file, sourceUrl, licence}: HouseSide): CatalogSide {
  return {tracks: [{title, duration, url: `/audio/78/${file}`, sourceUrl, licence}]};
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
      credit: `${a.performer}, ${a.label}, ${a.year}`,
      sourceUrl: a.sourceUrl,
      licence: a.licence,
    },
    sides: [houseSide(a), houseSide(b)],
    cover: {palette: SLEEVES[hash(id) % SLEEVES.length]},
  };
}
