import type {CatalogRecord, Genre, Pressing, RecordSource} from '../data/types';

/** A few records for the component tests and the development harness. */

function spotify(
  id: string,
  artist: string,
  title: string,
  year: number,
  genre: Genre,
  palette: CatalogRecord['cover']['palette'],
  pressing?: Pressing,
): CatalogRecord {
  const source: RecordSource = {kind: 'spotify', albumId: `album-${id}`};
  const side = {tracks: [{title: 'First track', duration: 200}]};
  return {
    id,
    artist,
    title,
    year,
    genre,
    format: 'lp12',
    ...(pressing && {pressing}),
    source,
    sides: [side, side],
    cover: {palette},
  };
}

export const HOUSE_78: CatalogRecord = {
  id: 'lantern-band-harbour-lights',
  title: 'Harbour Stomp',
  artist: 'The Lantern Jazz Band',
  year: 1923,
  genre: 'shellac',
  format: 'shellac10',
  source: {
    kind: 'house',
    credit: 'The Lantern Jazz Band, Gennett 5132, 1923',
    sourceUrl: 'https://example.org/harbour-stomp',
    licence: 'Public domain in the United States',
  },
  sides: [
    {tracks: [{title: 'Harbour Stomp', duration: 170, url: '/audio/78/harbour-stomp.m4a'}]},
    {
      tracks: [
        {
          title: 'Gaslight Blues',
          duration: 182,
          url: '/audio/78/gaslight-blues.m4a',
          credit: 'The Lantern Jazz Band, Gennett 5140, 1924',
          sourceUrl: 'https://example.org/gaslight-blues',
          licence: 'Public domain in the United States (1924)',
        },
      ],
    },
  ],
  cover: {palette: ['#7a3b2e', '#e7dcc6', '#1b1820']},
};

export const SAMPLE_CATALOG: CatalogRecord[] = [
  spotify('miles-quiet-hours', 'Ada Verne Quartet', 'Quiet Hours', 1959, 'jazz', [
    '#1f4e6b',
    '#e7dcc6',
    '#ff5a1f',
  ]),
  spotify('static-harbour', 'Static Harbour', 'Night Ferry', 1977, 'rock', [
    '#8c2f39',
    '#f3ecdd',
    '#1b1820',
  ]),
  spotify(
    'paper-kites',
    'The Paper Orchard',
    'Small Weather',
    2007,
    'indie',
    ['#5d7a4a', '#f3ecdd', '#1b1820'],
    {name: 'Moss green vinyl', color: '#5d7a4a', pattern: 'plain', clear: 0.3},
  ),
  spotify('beyonce-lemonade', 'Beyoncé', 'Lemonade', 2016, 'pop', [
    '#d9a520',
    '#1b1820',
    '#f3ecdd',
  ]),
  spotify('neon-circuit', 'Circuit Garden', 'Phase Gardens', 1997, 'electronic', [
    '#3b2f73',
    '#ff5a1f',
    '#f3ecdd',
  ]),
  spotify('velvet-hour', 'Marla Deane', 'Velvet Hour', 1971, 'soul', [
    '#a4471c',
    '#f3ecdd',
    '#1b1820',
  ]),
  spotify('jukebox-summer', 'The Daytones', 'Jukebox Summer', 1962, 'oldies', [
    '#2fa3a3',
    '#f3ecdd',
    '#d9480f',
  ]),
  spotify('cafe-tacvba', 'Café Tacuba', 'Re', 1994, 'rock', ['#c22e6a', '#f3ecdd', '#1b1820']),
  spotify(
    'low-tide-radio',
    'Low Tide Radio',
    'Signals from a Very Long Way Offshore',
    2019,
    'indie',
    ['#4a5568', '#f3ecdd', '#ff5a1f'],
  ),
  HOUSE_78,
];
