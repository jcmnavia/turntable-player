import type {CuratedAlbum} from './types';

/**
 * The albums in the crates. Edit this list, then run `pnpm catalog`.
 * Six per crate keeps every crate easy to flip through.
 */
export const CURATED: readonly CuratedAlbum[] = [
  // Jazz
  {artist: 'Miles Davis', title: 'Kind of Blue', year: 1959, genre: 'jazz'},
  {artist: 'John Coltrane', title: 'A Love Supreme', year: 1965, genre: 'jazz'},
  {artist: 'The Dave Brubeck Quartet', title: 'Time Out', year: 1959, genre: 'jazz'},
  {artist: 'Herbie Hancock', title: 'Head Hunters', year: 1973, genre: 'jazz'},
  {artist: 'Chet Baker', title: 'Chet Baker Sings', year: 1954, genre: 'jazz'},
  {artist: 'Bill Evans Trio', title: 'Waltz for Debby', year: 1962, genre: 'jazz'},

  // Rock
  {artist: 'Pink Floyd', title: 'The Dark Side of the Moon', year: 1973, genre: 'rock'},
  {artist: 'The Beatles', title: 'Abbey Road', year: 1969, genre: 'rock'},
  {artist: 'Fleetwood Mac', title: 'Rumours', year: 1977, genre: 'rock'},
  {artist: 'Led Zeppelin', title: 'Led Zeppelin IV', year: 1971, genre: 'rock'},
  {artist: 'Nirvana', title: 'Nevermind', year: 1991, genre: 'rock'},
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
  {artist: 'Tame Impala', title: 'Currents', year: 2015, genre: 'indie'},
  {artist: 'Arcade Fire', title: 'Funeral', year: 2004, genre: 'indie'},
  {artist: 'The xx', title: 'xx', year: 2009, genre: 'indie'},

  // Pop
  {artist: 'Michael Jackson', title: 'Thriller', year: 1982, genre: 'pop'},
  {artist: 'Prince', title: 'Purple Rain', year: 1984, genre: 'pop'},
  {artist: 'Madonna', title: 'Like a Prayer', year: 1989, genre: 'pop'},
  {artist: 'Dua Lipa', title: 'Future Nostalgia', year: 2020, genre: 'pop'},
  {artist: 'The Weeknd', title: 'After Hours', year: 2020, genre: 'pop'},
  {artist: 'Adele', title: '21', year: 2011, genre: 'pop'},

  // Electronic
  {artist: 'Daft Punk', title: 'Discovery', year: 2001, genre: 'electronic'},
  {artist: 'Daft Punk', title: 'Random Access Memories', year: 2013, genre: 'electronic'},
  {artist: 'Daft Punk', title: 'Homework', year: 1997, genre: 'electronic'},
  {artist: 'Justice', title: 'Cross', year: 2007, genre: 'electronic'},
  {artist: 'Kraftwerk', title: 'The Man-Machine', year: 1978, genre: 'electronic'},
  {artist: 'Air', title: 'Moon Safari', year: 1998, genre: 'electronic'},

  // Soul
  {artist: 'Marvin Gaye', title: "What's Going On", year: 1971, genre: 'soul'},
  {artist: 'Stevie Wonder', title: 'Innervisions', year: 1973, genre: 'soul'},
  {artist: 'Amy Winehouse', title: 'Back to Black', year: 2006, genre: 'soul'},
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
  {artist: 'Frank Sinatra', title: 'In the Wee Small Hours', year: 1955, genre: 'oldies'},
  {artist: 'The Beach Boys', title: 'Pet Sounds', year: 1966, genre: 'oldies'},
  {
    artist: 'Ella Fitzgerald & Louis Armstrong',
    title: 'Ella and Louis',
    year: 1956,
    genre: 'oldies',
  },
  {artist: 'Simon & Garfunkel', title: 'Bridge over Troubled Water', year: 1970, genre: 'oldies'},
  {
    artist: 'Buena Vista Social Club',
    title: 'Buena Vista Social Club',
    year: 1997,
    genre: 'oldies',
  },
];
