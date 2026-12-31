import {describe, expect, it} from 'vitest';
import type {CuratedAlbum, HouseRecord} from '../../src/data/types';
import {cleanTitle, houseRecord, spotifyRecord, type SpotifyAlbum} from './records';

const CURATED_ALBUM: CuratedAlbum = {
  artist: 'Simon & Garfunkel',
  title: "What's Next",
  year: 1970,
  genre: 'oldies',
};

/** An album with one track of each of these lengths, in milliseconds. */
function album(...durations: number[]): SpotifyAlbum {
  return {
    artist: CURATED_ALBUM.artist,
    title: CURATED_ALBUM.title,
    albumId: '1weenld61qoidwYuZ1GESA',
    releaseGroup: '8e8a594f-2175-38c7-a871-abb68ec363e7',
    tracks: durations.map((durationMs, i) => ({
      uri: `spotify:track:${i + 1}`,
      title: `Track ${i + 1}`,
      durationMs,
    })),
  };
}

function track(number: number, duration: number) {
  return {title: `Track ${number}`, duration, spotifyUri: `spotify:track:${number}`};
}

describe('spotifyRecord', () => {
  const colours: [string, string, string] = ['#111111', '#222222', '#333333'];

  it('makes an LP of the album, its sides split by running time', () => {
    // Half the tracks would be two a side: by running time it is three and one.
    const record = spotifyRecord(CURATED_ALBUM, album(100_040, 100_060, 99_960, 300_000), colours);
    expect(record).toStrictEqual({
      id: 'simon-and-garfunkel-whats-next',
      title: "What's Next",
      artist: 'Simon & Garfunkel',
      year: 1970,
      genre: 'oldies',
      format: 'lp12',
      source: {kind: 'spotify', albumId: '1weenld61qoidwYuZ1GESA'},
      sides: [{tracks: [track(1, 100), track(2, 100.1), track(3, 100)]}, {tracks: [track(4, 300)]}],
      cover: {
        url: 'https://coverartarchive.org/release-group/8e8a594f-2175-38c7-a871-abb68ec363e7/front-500',
        palette: colours,
      },
    });
  });

  it('says what the album is pressed in, when the list says so', () => {
    const pressing = {
      name: 'Neon orange vinyl',
      color: '#ff5412',
      pattern: 'plain',
      clear: 0.25,
    } as const;
    const record = spotifyRecord({...CURATED_ALBUM, pressing}, album(100_000, 100_000), colours);
    expect(record.pressing).toStrictEqual(pressing);
    expect(Object.keys(record)).toEqual(
      expect.arrayContaining(['id', 'format', 'pressing', 'source']),
    );
  });

  it('puts the only track of an album on side A and leaves side B empty', () => {
    const {sides} = spotifyRecord(CURATED_ALBUM, album(180_000), colours);
    expect(sides).toStrictEqual([{tracks: [track(1, 180)]}, {tracks: []}]);
  });
});

const HOUSE: HouseRecord = {
  id: 'a',
  title: 'Dippermouth Blues',
  artist: "King Oliver's Creole Jazz Band",
  year: 1923,
  sides: [
    {
      title: 'Dippermouth Blues',
      performer: "King Oliver's Jazz Band",
      year: 1922,
      label: 'Gennett 5132',
      file: 'dippermouth-blues.m4a',
      duration: 157.3,
      sourceUrl: 'https://example.org/dippermouth',
      licence: 'Public domain in the United States',
    },
    {
      title: 'Weather Bird Rag',
      performer: 'Somebody Else',
      year: 1924,
      label: 'Okeh 4918',
      file: 'weather-bird-rag.m4a',
      duration: 162,
      sourceUrl: 'https://example.org/weather-bird',
      licence: 'Public domain',
    },
  ],
};

describe('houseRecord', () => {
  it('makes a 78 with one track a side, each with its own source and licence', () => {
    expect(houseRecord(HOUSE)).toStrictEqual({
      id: 'a',
      title: 'Dippermouth Blues',
      artist: "King Oliver's Creole Jazz Band",
      year: 1923,
      genre: 'shellac',
      format: 'shellac10',
      source: {
        kind: 'house',
        credit: "King Oliver's Jazz Band, Gennett 5132, 1922",
        sourceUrl: 'https://example.org/dippermouth',
        licence: 'Public domain in the United States',
      },
      sides: [
        {
          tracks: [
            {
              title: 'Dippermouth Blues',
              duration: 157.3,
              url: '/audio/78/dippermouth-blues.m4a',
              credit: "King Oliver's Jazz Band, Gennett 5132, 1922",
              sourceUrl: 'https://example.org/dippermouth',
              licence: 'Public domain in the United States',
            },
          ],
        },
        {
          tracks: [
            {
              title: 'Weather Bird Rag',
              duration: 162,
              url: '/audio/78/weather-bird-rag.m4a',
              credit: 'Somebody Else, Okeh 4918, 1924',
              sourceUrl: 'https://example.org/weather-bird',
              licence: 'Public domain',
            },
          ],
        },
      ],
      // hash('a') % 6 is 4: the fifth sleeve. A 78 has no cover image.
      cover: {palette: ['#4a2f1a', '#d8b25a', '#f1ece2']},
    });
  });

  it('picks the sleeve colours by the id alone', () => {
    // hash('') % 6 is 1.
    const other = houseRecord({...HOUSE, id: ''});
    expect(other.cover.palette).toEqual(['#14274a', '#d8b25a', '#f1ece2']);
    expect(houseRecord({...HOUSE, title: 'Renamed'}).cover).toEqual(houseRecord(HOUSE).cover);
  });
});

describe('cleanTitle', () => {
  it('drops the guest credits Spotify appends, and keeps real subtitles', () => {
    expect(cleanTitle('So What (feat. John Coltrane, Cannonball Adderley & Bill Evans)')).toBe(
      'So What',
    );
    expect(cleanTitle('The Girl Is Mine (with Paul McCartney)')).toBe('The Girl Is Mine');
    expect(cleanTitle('Breathe (In the Air)')).toBe('Breathe (In the Air)');
    expect(cleanTitle('P.Y.T. (Pretty Young Thing)')).toBe('P.Y.T. (Pretty Young Thing)');
    expect(cleanTitle('Money - 2011 Remastered Version')).toBe('Money');
    expect(cleanTitle('Changes - 2015 Remaster')).toBe('Changes');
    expect(
      cleanTitle('Folsom Prison Blues - Live at Folsom State Prison, Folsom, CA - January 1968'),
    ).toBe('Folsom Prison Blues');
    expect(cleanTitle('Think - Instrumental')).toBe('Think');
    expect(cleanTitle('Hang On to Your Love - Long Version')).toBe('Hang On to Your Love');
    expect(cleanTitle('Blue Moon - Take 9/M')).toBe('Blue Moon');
    expect(cleanTitle('The End of a Love Affair - Mono Take 4 with Vocal Overdub Take 8')).toBe(
      'The End of a Love Affair',
    );
    expect(cleanTitle('Song 2 - 2012 Remaster')).toBe('Song 2');
    expect(cleanTitle('Wish You Were Here - Pt. 1')).toBe('Wish You Were Here - Pt. 1');
  });

  it("drops the name of the film a soundtrack's single was taken from", () => {
    expect(cleanTitle('Desert Chant - from "Dune: Part Three"')).toBe('Desert Chant');
    expect(cleanTitle('Desert Chant - From “Dune: Part Three”')).toBe('Desert Chant');
    expect(cleanTitle('A Letter - from Home')).toBe('A Letter - from Home');
  });
});
