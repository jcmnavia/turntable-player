import type {CatalogRecord} from '../../../../data/types';
import type {RecordArt} from '../../../types';

const tracks = (titles: string[]) => titles.map((title, i) => ({title, duration: 200 + i * 31}));

/** A made-up LP for tests and the viewer: a long title and nine tracks, five and four. */
export const sampleLp: CatalogRecord = {
  id: 'the-paper-lanterns-night-ferry',
  title: 'Night Ferry to the Northern Lighthouses',
  artist: 'The Paper Lanterns',
  year: 1974,
  genre: 'jazz',
  format: 'lp12',
  source: {kind: 'spotify', albumId: 'x'},
  sides: [
    {
      tracks: tracks([
        'Harbour Lights',
        'The Long Crossing',
        'Salt and Static',
        'Foghorn Waltz',
        'Keeper of the Lamp at the End of the World',
      ]),
    },
    {tracks: tracks(['Undertow', 'Signal Fires', 'Low Tide Letters', 'Morning on the Quay'])},
  ],
  cover: {palette: ['#1d3557', '#e63946', '#f1faee']},
};

/** A made-up house 78 with one track per side. */
export const sample78: CatalogRecord = {
  id: 'ada-merriweather-riverboat-blues',
  title: 'Riverboat Blues',
  artist: "Ada Merriweather's Creole Orchestra",
  year: 1923,
  genre: 'shellac',
  format: 'shellac10',
  source: {
    kind: 'house',
    credit: "Ada Merriweather's Creole Orchestra, a made-up side, 1923",
    sourceUrl: 'https://example.org/riverboat-blues',
    licence: 'Public domain in the United States',
  },
  sides: [{tracks: tracks(['Riverboat Blues'])}, {tracks: tracks(['Canal Street Stomp'])}],
  cover: {palette: ['#6b1d1d', '#d8b25a', '#f1ece2']},
};

export const artOf = (record: CatalogRecord, side = 0): RecordArt => ({
  record,
  side,
  speed: record.format === 'lp12' ? 33 : 78,
});
