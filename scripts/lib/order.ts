import {CURATED} from '../../src/data/curated';
import {GENRES, type CatalogRecord} from '../../src/data/types';
import {recordId} from './records';

const CRATES = GENRES.map((genre) => genre.id);
const WANTED = CURATED.map(recordId);

/**
 * Crate by crate in the order they stand in the room. Inside a crate, the order of the curated
 * list; the 78s, which are not on it, by year and then id.
 */
export function order(records: readonly CatalogRecord[]): CatalogRecord[] {
  return [...records].sort(
    (a, b) =>
      CRATES.indexOf(a.genre) - CRATES.indexOf(b.genre) ||
      (a.genre === 'shellac'
        ? a.year - b.year || a.id.localeCompare(b.id)
        : WANTED.indexOf(a.id) - WANTED.indexOf(b.id)),
  );
}
