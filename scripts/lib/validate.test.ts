import {describe, expect, it} from 'vitest';
import type {Catalog, CatalogRecord} from '../../src/data/types';
import {validate} from './validate';

const SPOTIFY: CatalogRecord = {
  id: 'an-album',
  title: 'An Album',
  artist: 'A Band',
  year: 1970,
  genre: 'rock',
  format: 'lp12',
  source: {kind: 'spotify', albumId: '1weenld61qoidwYuZ1GESA'},
  sides: [{tracks: [{title: 'One', duration: 20.1, spotifyUri: 'spotify:track:1'}]}, {tracks: []}],
  cover: {palette: ['#000000', '#ABCDEF', '#123456']},
};

const HOUSE: CatalogRecord = {
  id: 'a-78',
  title: 'A 78',
  artist: 'A Band',
  year: 1923,
  genre: 'shellac',
  format: 'shellac10',
  source: {
    kind: 'house',
    credit: 'c',
    sourceUrl: 'u',
    licence: 'This sound recording is in the public domain in the United States.',
  },
  sides: [
    {tracks: [{title: 'Side A', duration: 160, url: '/audio/78/a.m4a'}]},
    {tracks: [{title: 'Side B', duration: 170, url: '/audio/78/b.m4a'}]},
  ],
  cover: {palette: ['#000000', '#abcdef', '#123456']},
};

/** The problems of a catalogue of the two good records after `spoil` has damaged them. */
function problems(spoil: (spotify: CatalogRecord, house: CatalogRecord) => void): string[] {
  const spotify = structuredClone(SPOTIFY);
  const house = structuredClone(HOUSE);
  spoil(spotify, house);
  const catalog: Catalog = {generated: '2026-12-31', records: [spotify, house]};
  return validate(catalog);
}

describe('validate', () => {
  it('finds nothing wrong with good records', () => {
    expect(problems(() => {})).toEqual([]);
  });

  it('finds two records with one id', () => {
    expect(problems((_, house) => (house.id = 'an-album'))).toEqual(['an-album: duplicate id']);
  });

  it('finds a record with one side, or with three', () => {
    expect(problems((spotify) => spotify.sides.pop())).toEqual([
      'an-album: number of sides is 1, not 2',
    ]);
    expect(problems((_, house) => house.sides.push({tracks: []}))).toEqual([
      'a-78: number of sides is 3, not 2',
    ]);
  });

  it('finds a Spotify record with nothing on side A', () => {
    expect(problems((spotify) => (spotify.sides[0].tracks = []))).toEqual([
      'an-album: no track on side A',
    ]);
  });

  it('finds a Spotify track without its URI, on either side', () => {
    expect(
      problems((spotify) => spotify.sides[1].tracks.push({title: 'Two', duration: 100})),
    ).toEqual(['an-album: "Two" has no spotifyUri']);
  });

  it('finds a house recording whose licence is not public domain in the United States', () => {
    const relicensed = (_: CatalogRecord, house: CatalogRecord): void => {
      house.source = {kind: 'house', credit: 'c', sourceUrl: 'u', licence: 'CC BY 4.0'};
    };
    expect(problems(relicensed)).toEqual([
      'a-78: its licence does not say "public domain in the United States"',
    ]);
    expect(
      problems((_, house) => (house.sides[1].tracks[0].licence = 'Public domain in France')),
    ).toEqual(['a-78: the licence of "Side B" does not say "public domain in the United States"']);
  });

  it('finds a house track without its file', () => {
    expect(problems((_, house) => delete house.sides[1].tracks[0].url)).toEqual([
      'a-78: "Side B" has no url',
    ]);
  });

  it.each([
    ['two colours', ['#000000', '#111111']],
    ['a short colour', ['#000000', '#111111', '#fff']],
    ['a colour that is not hex', ['#000000', '#111111', '#gggggg']],
    ['a colour with more after it', ['#000000', '#111111', '#1234567']],
  ])('finds a palette with %s', (_, colours) => {
    expect(
      problems((spotify) => (spotify.cover.palette = colours as [string, string, string])),
    ).toEqual(['an-album: palette is not three #rrggbb colours']);
  });

  it('finds a track of 20 seconds or less', () => {
    expect(problems((_, house) => (house.sides[0].tracks[0].duration = 20))).toEqual([
      'a-78: "Side A" lasts 20 s or less',
    ]);
  });
});
