import type {CuratedAlbum} from './types';

/**
 * The albums in the crates. Edit this list, then run `pnpm catalog`.
 * About six a genre keeps every crate easy to flip through.
 *
 * An album is black vinyl unless it has a `pressing`: its colour, a pattern with a second colour
 * (`marble`, `splash`, `splatter`) or `plain`, and how `clear` it is from 0 to 1.
 * `viewer.html?part=pressings` shows the patterns alone.
 *
 * Twelve first choices are not here because the Spotify connector used to gather track ids
 * refuses their label's catalogue: A Love Supreme, Waltz for Debby, Abbey Road, Nevermind,
 * Currents, After Hours, What's Going On, Innervisions, Back to Black, In the Wee Small Hours,
 * Pet Sounds, Ella and Louis. Spotify's player itself plays them: to put one back, add its
 * album and track ids to a file in `src/data/spotify/` by hand.
 */
export const CURATED: readonly CuratedAlbum[] = [
  // Jazz
  {artist: 'Miles Davis', title: 'Kind of Blue', year: 1959, genre: 'jazz'},
  {artist: 'John Coltrane', title: 'Giant Steps', year: 1960, genre: 'jazz'},
  {artist: 'The Dave Brubeck Quartet', title: 'Time Out', year: 1959, genre: 'jazz'},
  {artist: 'Herbie Hancock', title: 'Head Hunters', year: 1973, genre: 'jazz'},
  {artist: 'Chet Baker', title: 'Chet Baker Sings', year: 1954, genre: 'jazz'},
  {artist: 'Charles Mingus', title: 'Mingus Ah Um', year: 1959, genre: 'jazz'},

  // Rock
  {artist: 'Pink Floyd', title: 'The Dark Side of the Moon', year: 1973, genre: 'rock'},
  {artist: 'AC/DC', title: 'Back in Black', year: 1980, genre: 'rock'},
  {artist: 'Fleetwood Mac', title: 'Rumours', year: 1977, genre: 'rock'},
  {artist: 'Led Zeppelin', title: 'Led Zeppelin IV', year: 1971, genre: 'rock'},
  {artist: 'Pearl Jam', title: 'Ten', year: 1991, genre: 'rock'},
  {
    artist: 'David Bowie',
    title: 'The Rise and Fall of Ziggy Stardust and the Spiders from Mars',
    year: 1972,
    genre: 'rock',
  },

  // Indie
  {artist: 'Radiohead', title: 'OK Computer', year: 1997, genre: 'indie'},
  {artist: 'The Strokes', title: 'Is This It', year: 2001, genre: 'indie'},
  {artist: 'Arctic Monkeys', title: 'AM', year: 2013, genre: 'indie'},
  {artist: 'MGMT', title: 'Oracular Spectacular', year: 2007, genre: 'indie'},
  {artist: 'Arcade Fire', title: 'Funeral', year: 2004, genre: 'indie'},
  {artist: 'The xx', title: 'xx', year: 2009, genre: 'indie'},
  {
    artist: 'The Lumineers',
    title: 'Cleopatra',
    year: 2016,
    genre: 'indie',
    pressing: {name: 'Neon orange vinyl', color: '#ff5500', pattern: 'plain', clear: 0.15},
  },

  // Pop
  {artist: 'Michael Jackson', title: 'Thriller', year: 1982, genre: 'pop'},
  {artist: 'Prince', title: 'Purple Rain', year: 1984, genre: 'pop'},
  {artist: 'Madonna', title: 'Like a Prayer', year: 1989, genre: 'pop'},
  {artist: 'Dua Lipa', title: 'Future Nostalgia', year: 2020, genre: 'pop'},
  {artist: 'Harry Styles', title: "Harry's House", year: 2022, genre: 'pop'},
  {artist: 'Adele', title: '21', year: 2011, genre: 'pop'},

  // Electronic
  {artist: 'Daft Punk', title: 'Discovery', year: 2001, genre: 'electronic'},
  {artist: 'Daft Punk', title: 'Random Access Memories', year: 2013, genre: 'electronic'},
  {artist: 'Daft Punk', title: 'Homework', year: 1997, genre: 'electronic'},
  {artist: 'Justice', title: 'Cross', year: 2007, genre: 'electronic'},
  {artist: 'Kraftwerk', title: 'The Man-Machine', year: 1978, genre: 'electronic'},
  {artist: 'Air', title: 'Moon Safari', year: 1998, genre: 'electronic'},

  // Soul
  {artist: 'Earth, Wind & Fire', title: "That's the Way of the World", year: 1975, genre: 'soul'},
  {artist: 'Curtis Mayfield', title: 'Superfly', year: 1972, genre: 'soul'},
  {artist: 'Sade', title: 'Diamond Life', year: 1984, genre: 'soul'},
  {
    artist: 'Aretha Franklin',
    title: 'I Never Loved a Man the Way I Love You',
    year: 1967,
    genre: 'soul',
  },
  {artist: 'Bill Withers', title: 'Just as I Am', year: 1971, genre: 'soul'},
  {artist: 'Lauryn Hill', title: 'The Miseducation of Lauryn Hill', year: 1998, genre: 'soul'},

  // Oldies
  {artist: 'Elvis Presley', title: 'Elvis Presley', year: 1956, genre: 'oldies'},
  {artist: 'Johnny Cash', title: 'At Folsom Prison', year: 1968, genre: 'oldies'},
  {artist: 'Bob Dylan', title: 'Highway 61 Revisited', year: 1965, genre: 'oldies'},
  {artist: 'Billie Holiday', title: 'Lady in Satin', year: 1958, genre: 'oldies'},
  {artist: 'Simon & Garfunkel', title: 'Bridge over Troubled Water', year: 1970, genre: 'oldies'},
  {
    artist: 'Buena Vista Social Club',
    title: 'Buena Vista Social Club',
    year: 1997,
    genre: 'oldies',
  },

  // Soundtracks
  {
    artist: 'Hans Zimmer',
    title: 'Dune',
    year: 2021,
    genre: 'soundtrack',
    pressing: {
      name: 'Clear vinyl with a blue splash',
      color: '#e9f1f2',
      pattern: 'splash',
      second: '#2f8fd8',
      clear: 0.85,
    },
  },
  {
    artist: 'Hans Zimmer',
    title: 'Dune: Part Two',
    year: 2024,
    genre: 'soundtrack',
    pressing: {
      name: 'Gold and green marbled vinyl',
      color: '#9a7826',
      pattern: 'marble',
      second: '#456f1c',
    },
  },
  {
    artist: 'Hans Zimmer',
    title: 'Dune: Part Three',
    year: 2026,
    genre: 'soundtrack',
    pressing: {
      name: 'Brown marbled vinyl',
      color: '#84421a',
      pattern: 'marble',
      second: '#1c0d07',
    },
  },
];
