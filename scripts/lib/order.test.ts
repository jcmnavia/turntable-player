import {describe, expect, it} from 'vitest';
import {CURATED} from '../../src/data/curated';
import type {CatalogRecord, Genre} from '../../src/data/types';
import {order} from './order';
import {recordId} from './records';

/** Only what the order looks at. */
function record(id: string, genre: Genre, year = 1960): CatalogRecord {
  return {id, genre, year} as CatalogRecord;
}

// Taken from the list itself, so that editing the list does not break the test.
const [jazz1, jazz2, jazz3] = CURATED.filter((album) => album.genre === 'jazz').map((album) =>
  record(recordId(album), 'jazz', album.year),
);
const [rock] = CURATED.filter((album) => album.genre === 'rock').map((album) =>
  record(recordId(album), 'rock', album.year),
);

describe('order', () => {
  it('stands the crates in the order of the genres, each in the order of the curated list', () => {
    const shellac = record('a-78', 'shellac', 1900);
    expect(order([shellac, rock, jazz3, jazz2, jazz1])).toEqual([
      jazz1,
      jazz2,
      jazz3,
      rock,
      shellac,
    ]);
  });

  it('stands the soundtracks after the oldies and before the 78s', () => {
    const [oldie] = CURATED.filter((album) => album.genre === 'oldies').map((album) =>
      record(recordId(album), 'oldies', album.year),
    );
    const [soundtrack] = CURATED.filter((album) => album.genre === 'soundtrack').map((album) =>
      record(recordId(album), 'soundtrack', album.year),
    );
    const shellac = record('a-78', 'shellac', 1900);
    expect(order([shellac, soundtrack, oldie])).toEqual([oldie, soundtrack, shellac]);
  });

  it('sorts the 78s by year, then by id', () => {
    const late = record('a', 'shellac', 1925);
    const second = record('c', 'shellac', 1923);
    const first = record('b', 'shellac', 1923);
    expect(order([late, second, first])).toEqual([first, second, late]);
  });
});
