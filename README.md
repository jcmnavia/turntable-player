# Turntable

A 3D record player for the browser that you operate by hand. Pull a record out of its sleeve, brush it, pick a stylus, start the platter and drop the needle. Every part of the deck moves.

## What is in it

- **A modern turntable modelled from scratch in code**: plinth, platter with strobe marks, straight tonearm with an offset headshell, cue lever, speed keys, pitch fader, target light, dust cover. No model files.
- **Changeable stylus tips**: three microgroove tips and a wide one for 78s, in a tray beside the deck.
- **A record brush**: it sweeps the dust off a spinning record. Dust is remembered per record.
- **Crates of records in their sleeves**, sorted by genre. Flip through them, pull one out, turn it over.
- **Three looks**, switchable live with `L` or in Settings: Studio, Toon and Night.

## Where the music comes from

| Records               | How they play                                                                                                 | What the deck can do to the sound                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Famous albums         | Through Spotify's own embedded player, shown in the corner. Without a Spotify sign-in it plays short previews | Start, stop, and move the needle. Speed, pitch and scratching are locked, and none of our own sounds play while Spotify does |
| The Shellac 78s crate | Played by the deck's own audio engine from files in `public/audio/78`                                         | Everything: speed, pitch, scratching by hand, a different tone per stylus, crackle that grows with dust                      |

The split follows Spotify's [Widget Terms](https://developer.spotify.com/documentation/embeds/terms): the widget is shown unaltered and never covered, and its content is never altered or overlapped with other audio. Spotify's API no longer gives preview files to new apps, so the embedded player is the route left.

The 78s are public domain in the United States (published before 1926). Each one's source page and licence statement are in [`src/data/house.json`](src/data/house.json) and shown in the app while it plays. They come from Wikimedia Commons.

Cover art is not in this repository. It loads at run time from the [Cover Art Archive](https://coverartarchive.org/), and every sleeve has a generated design that shows until the art arrives, or for good when it does not. The images belong to their labels.

## Run it

```sh
pnpm install
pnpm dev        # http://localhost:5321
```

| Command        | What it does                                                         |
| -------------- | -------------------------------------------------------------------- |
| `pnpm test`    | Unit and component tests                                             |
| `pnpm e2e`     | Browser tests in the installed Google Chrome, headless and muted     |
| `pnpm check`   | Types, lint, formatting                                              |
| `pnpm build`   | Production build in `dist/`                                          |
| `pnpm catalog` | Rebuilds `src/data/catalog.json` (needs `ffmpeg` and network access) |

It needs a browser with WebGPU or WebGL 2. Sound starts after the first click, as browsers require.

## Keys

| Key    | Action                             |
| ------ | ---------------------------------- |
| Space  | Start or stop the platter          |
| C      | Cue lever                          |
| ← →    | Previous or next track             |
| F      | Flip the record                    |
| B      | Brush                              |
| 1 2 3  | 33, 45, 78 rpm                     |
| L      | Next look                          |
| R or / | Records                            |
| K      | Deck controls                      |
| Esc    | Close a panel, or back to the room |

## Changing the records

Edit `src/data/curated.ts`, add each album's Spotify ids and tracks to a file in `src/data/spotify/`, and run `pnpm catalog`. A 78 goes in `src/data/house.json` with its audio in `public/audio/78/`, and only if its recording and its composition are public domain in the US.

## How it is built

three.js r188 on its WebGPU renderer (WebGL 2 as the fallback), with every model built from code. A simulation in plain TypeScript (`src/sim`) drives the scene, so it is tested without a browser. React draws only the interface on top. More in [`CLAUDE.md`](CLAUDE.md), the [spec](docs/specs/2026-12-31-turntable-player.md) and the [plan](docs/plans/2026-12-31-turntable-player.md).
