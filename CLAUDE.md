# Turntable player

A full-screen 3D record player in the browser. Spec and plan live in `docs/specs/` and `docs/plans/`; the plan's **Where we are** says what is done and what is next.

## Run and test

- `pnpm install`
- `pnpm dev`: Vite on port 5321. It fails if the port is taken, so a second worktree cannot answer for this one; start that one with `PORT=5322 pnpm dev`.
- `pnpm test`: unit and component tests (Vitest). One file: `pnpm test src/sim/groove.test.ts`.
- `pnpm e2e`: browser tests (Playwright, uses the installed Google Chrome).
- `pnpm check`: types, lint and formatting. `pnpm format` fixes formatting.
- `pnpm catalog`: rebuilds `src/data/catalog.json` from `src/data/curated.ts`, the files in `src/data/spotify/` and `house.json`.
- `pnpm catalog` needs `ffmpeg` and network access: it downloads each cover to a cache under the system temp folder to read its colours.
- Model viewer: `http://localhost:5321/viewer.html?part=<name>&look=studio` shows one model alone. Add an entry by exporting `parts` from a `*.viewer.ts` file next to the model. `?part=` with no name lists them.

There is no sign-in and no server. Sound needs a click first (browser rule), so every check starts by pressing "Drop the needle".

## Seeing it work

- `pnpm e2e` drives the real app in headless Chrome on the GPU, muted. Spotify's player is replaced by `src/audio/testing/fakeSpotifyApi.ts`; the 78s play for real, and the tests read the signal level. `e2e/small-screens.spec.ts` checks six screen sizes: add a size or a part there when the layout changes.
- In development builds `window.__tt` exposes the deck state, the store, the world and the sound engine. `__tt.world.rig.reducedMotion = true` stops the camera's drift, and `__tt.tweens.speed = 0.3` shortens the hand animations.
- A browser tab in the background draws about one frame a second. The deck still keeps real time, but look at it in a visible tab or in headless Chrome.
- To check a Spotify record against the real player without sound, launch Chrome with `--mute-audio` (see `playwright.config.ts` for the flags that keep the GPU on).

## How the code is laid out

- `src/sim`: the simulation. Pure TypeScript, no DOM and no three.js, so it is tested in Node. Units are metres, seconds, radians.
- `src/audio`: our own audio engine (worklet, effects) and the two music sources (`house`, `spotify`).
- `src/world`: everything 3D, built from code with three.js (`three/webgpu`, TSL). Models ask for a material **slot**, never a colour, so a look can restyle the scene.
- `src/ui`: React components over the canvas. They read `src/state` and call its actions; they never touch the world.
- `src/app`: the controller that wires the four together.
- The contract files (`src/*/types.ts`, `src/sim/constants.ts`) are shared by all of the above. Change them deliberately and alone.

## Rules that are easy to break

- **Named imports only**, also for three.js: `import {Mesh} from 'three/webgpu'`. Lint enforces it.
- **Import three from `three/webgpu` and `three/tsl`**, never from `three`: mixing the two builds loads three.js twice.
- **Spotify's sound is sealed.** Never alter it, never play any sound of ours while it is sounding (`sfx.setDucked`), and never cover, restyle or hide its card. The reasons and the terms are in the spec.
- **House recordings must be public domain in the US** (today: published 1925 or earlier), with their source recorded in `src/data/house.json`.
- **`src/data/*.json` is generated or large**: change single lines by hand, or rerun the script; never reformat it.
- No cover-art images in the repository: they load at run time and have a generated fallback.
- **What the interface covers carries `data-clear`** (its buttons, cards, panels): the camera frames each view in the part of the screen those leave free (`src/app/clearance.ts`, `src/world/freeArea.ts`). So nothing marked may change size with what it says: the hint line has a slot of fixed height and grows upward out of it.
- **A change of look or quality is not drawn until its shaders are ready** (`World.settle`): the first time, the driver takes seconds over them, and drawing before that holds the whole page up.
