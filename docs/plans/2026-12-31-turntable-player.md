# Turntable player: plan

Spec: [`docs/specs/2026-12-31-turntable-player.md`](../specs/2026-12-31-turntable-player.md)

## Where we are

- **Folder and branch:** `/Users/juan/Documents/repos/jcmn.dev/turntable-player`, branch `feat/turntable-player`. `main` holds one empty root commit. There is no remote yet.
- **Done:** every task except T6, which is partly done (see below). The app runs end to end: crates, jackets, the deck with all its parts, tips, brush, Spotify records through the real embedded player, 78s through our own audio engine, three looks, the interface, saved settings.
- **Proved so far:** 634 unit and component tests; 17 browser tests (`pnpm e2e`) covering a Spotify record against the fake player, the deck, and the 78s with real sound analysis; by hand against the real Spotify embed, signed out, muted, in headless Chrome at 60 frames a second on WebGPU.
- **In flight:** three testers on a frozen build (`/tmp/tt-proof/dist`, served on port 5341), at desktop, tablet and phone sizes; one builder still gathering the electronic, soul and oldies albums (T6).
- **Next:** fix what the testers find; fill the crates (T6); review (`review-in-loop`); then the repository and the PRs, which wait for the user.
- **T6, the open part:** the Spotify connector refuses albums of some labels (so far: Abbey Road, Nevermind, A Love Supreme, Waltz for Debby, Currents, After Hours). 19 albums are in. The rest of `src/data/curated.ts` either needs another album in its place or its track ids supplied another way (a Spotify developer app of the user's, or by hand). `src/data/spotify/lead.json` holds Discovery, entered by hand from connector results; drop it if the electronic batch brings its own.
- **How to start it:** `pnpm install`, then `pnpm dev` (Vite, port 5321, fails if the port is taken; set `PORT` for another). `pnpm test` runs the unit tests, `pnpm e2e` the browser tests, `pnpm check` types and lint.
- **Pictures:** not in the repository (screenshots stay out of git). `pnpm e2e` proves the flows; for pictures, drive the app in headless Chrome as the tests do and screenshot.

### What the user decided

- Build everything from scratch in 3D; found models are reference only.
- "Maybe let's use Spotify previews/embedded to play the music."
- Goal, verbatim: "build the turntable 3D page with all the basic actions, model a modern turntable, changeable tips, brush for the vynils, the records itself in their art folder. Do not stop until having a working version".

### What was decided for the user (change any of these)

See the table in the spec. In short: Spotify embed for famous records; a public-domain 78s crate played by our own audio engine; no Apple previews; three.js r188 on WebGPU without React Three Fiber; a live look switch (Studio default, Toon, Night); one room with camera stations; cover art from the Cover Art Archive at run time; one disc per album; no GSAP.

### Still the user's to decide

- Creating the GitHub repository (name, private or public) and opening the PRs.
- Where it is hosted.
- The record list (`src/data/curated.ts`).
- Signed-in Spotify playback and Safari on an iPhone have to be checked with the user.

### Facts worth keeping (measured on 2026-12-31)

- Spotify iFrame API, signed out, Chromium: `play()` from the host page works; `playback_update` arrives about once a second with `{isPaused, isBuffering, duration, position, playingURI}` in milliseconds; a signed-out clip lasts about 15.6 s; `seek` past the end jumps on. Safari may refuse `play()` without a tap inside the card (Spotify's own note).
- Spotify Widget Terms IV: widget shown "without alteration", never obscured; no altering content; no synchronising with "visual media ... video, or similar content"; no game functionality; not for commercial purposes.
- three 0.188.0: `three/tsl` re-exports all nodes; `toonOutlinePass(scene, camera, color, thickness)`, `bloom(node, strength, radius, threshold)`, `dof(node, viewZ, focus, focal, bokeh)`, `RenderPipeline`; `PCFSoftShadowMap` is gone on WebGPU (use `PCFShadowMap`); no `ShaderMaterial`, no `EffectComposer`.
- Latest versions: vite 8.4.6, react 19.3.1, typescript 7.1.2, vitest 5.1.2, @playwright/test 1.66.1, tailwindcss 4.3.5, zustand 5.1.1.
- US public domain for sound recordings today: published 1925 or earlier. 1926 enters on 2027-01-01.

## Pull requests

Far more than one reviewable PR. Once a repository exists the branch is cut into a stack, each one safe on its own:

1. Scaffold, contracts, simulation (T0, T1, T2)
2. Audio and music sources (T3, T4, T5)
3. World, looks, deck model (T9, T10, T18)
4. Records, sleeves, crates, catalogue, house recordings (T6, T7, T8, T11, T12)
5. Room, tips, brush (T13, T14, T15)
6. Interface, wiring, end-to-end tests, docs (T16, T17, T19, T20)

## Tasks

Shapes shared between tasks live in code, written in T0: `src/sim/types.ts`, `src/audio/types.ts`, `src/data/types.ts`, `src/world/types.ts`, `src/state/types.ts`. They are the source of truth; a task never changes them, it asks.

Rules for every task: TypeScript strict; named imports only (no `import * as`, lint enforces it); test first; touch only the files listed; no new dependency.

- [x] **T0. Scaffold and shared contracts.** Waits for none.
  Vite + React + TypeScript + Tailwind project with Vitest, Playwright, ESLint and Prettier; the five contract files; a model viewer page (`/viewer.html?part=<name>&look=<id>`) that shows one model alone on a neutral floor so model tasks can be screenshotted; `CLAUDE.md` with how to run and test. Proof: `pnpm check`, `pnpm test` and `pnpm build` pass; the viewer shows a test cube.
  Files: root config, `index.html`, `viewer.html`, `src/main.tsx`, `src/viewer.ts`, contract files, `CLAUDE.md`.

- [x] **T1. Simulation maths.** Waits for T0.
  Pure functions, no DOM and no three.js, as declared in `src/sim/types.ts`: springs (`stepSpring`, `damp`, stable at any `dt` up to 0.1 s), platter (`stepPlatter`: reaches 33⅓ rpm within 0.6 to 0.8 s under motor drive, brakes to rest within 0.4 to 0.6 s, coasts to rest in 5 to 9 s, follows a hand), tonearm (`stylusPosition`, `radiusAtYaw`, `yawForRadius`, inverse of each other within 0.1 mm over the playable range), groove (`layoutSide`, `locate`, `radiusOf`: bands proportional to durations, never overlapping, `locate(radiusOf(b, f))` returns `b, f`), dust (`accumulate`, `brushTurns`, `crackleLevel`, all clamped to 0..1 and monotonic).
  Files: `src/sim/springs.ts`, `platter.ts`, `tonearm.ts`, `groove.ts`, `dust.ts` and a `.test.ts` beside each.

- [x] **T2. Deck state machine.** Waits for T1.
  `createDeck()`, `command(deck, cmd)`, `stepDeck(deck, dt, feed)` as declared in `src/sim/types.ts`, returning the events of that step. Covers every row of the spec's deck table and "Every case" that does not need a browser: power, start/stop, speed and pitch (and their lock for sealed records), cue, hand-moved arm, auto-cue to a band, tracking from the source's position, gaps between bands, end of side with auto-return, needle on mat, wrong tip, record placed and removed, cover.
  Files: `src/sim/deck.ts`, `src/sim/deck.test.ts`.

- [x] **T3. House audio engine.** Waits for T0.
  `createAudioEngine()` and the `house` `MusicSource` from `src/audio/types.ts`. A worklet plays one decoded track at a signed, fractional rate with cubic interpolation and a 5 ms fade on engage and disengage; reports its position 30 times a second; emits `ended`. Graph: worklet, tip tone filter, crackle (level from dust and groove mismatch, silent when the stylus is up or the platter is still), master gain, analyser. `levels()` gives left, right and bass from 0 to 1. The DSP core is a pure function tested in Node: rate 1 reproduces the input, rate 0.5 gives half the pitch (zero-crossing count), rate -1 plays backwards, the ends clamp without clicks.
  Files: `src/audio/engine.ts`, `platterDsp.ts`, `platter.worklet.ts`, `crackle.ts`, `sources/house.ts`, tests beside them.

- [x] **T4. Sound effects.** Waits for T0.
  `createSfx()` (with `attach(context, destination)`) from `src/audio/sfx.ts`: every effect synthesised with Web Audio nodes, no files. `click(kind)`, `thump()`, `motor(level)`, `runOutTick()`, `sleeve()`, `coverThud()`, `brush(level)`, `tipSnap()`, and `setDucked(true)` which silences all of it within 30 ms (used while Spotify sounds). Proof: unit tests against a recording fake of `AudioContext` assert which nodes are created, their envelopes, and that nothing is scheduled while ducked.
  Files: `src/audio/sfx.ts`, `src/audio/sfx.test.ts`, `src/audio/testing/fakeAudioContext.ts`.

- [x] **T5. Spotify source.** Waits for T0.
  The `spotify` `MusicSource`: loads `https://open.spotify.com/embed/iframe-api/v1` once, creates the controller in a host element, and implements `engage`, `disengage`, `setRate` and the events of `src/audio/types.ts` exactly as the spec's Spotify column says (sealed: plays only at speed; per-track `loadEntity`; first engage of a track seeks to the fraction once the real duration is known; `ended`, `external`, `blocked: gesture` after 2.5 s without playback, `blocked: unavailable` when the script fails within 8 s). Proof: unit tests against `src/audio/testing/fakeSpotifyApi.ts`, a fake that replays the event shapes recorded from the real one (see "Facts worth keeping").
  Files: `src/audio/sources/spotify.ts`, its test, `src/audio/testing/fakeSpotifyApi.ts`.

- [ ] **T6. Spotify data for the record list.** Waits for T0.
  For each album in `src/data/curated.ts`, the Spotify album id and, per track, its URI, title and duration, written to files in `src/data/spotify/`. Looked up through the Spotify connector, read only. Proof: every curated album has an entry; every track has a `spotify:track:` URI and a duration above 20 s.
  Files: `src/data/spotify.json`.

- [x] **T7. Catalogue script.** Waits for T6 and T8.
  `pnpm catalog` merges `curated.ts`, the files in `src/data/spotify/` and `house.json` into `src/data/catalog.json` in the shape of `src/data/types.ts`: sides split in half by running time, MusicBrainz release-group id and Cover Art Archive `front-500` URL per album, three fallback colours taken from the cover. One request a second to MusicBrainz with a generic User-Agent. Proof: unit tests for the side split and the colour picker; the script's output validates against the types; every record has two sides or, for 78s, one track per side.
  Files: `scripts/build-catalog.ts`, `scripts/lib/*.ts` with tests, `src/data/catalog.json`.

- [x] **T8. House recordings.** Waits for T0.
  Eight public-domain sides (US: first published 1925 or earlier, the recording itself and the composition), early jazz and blues, as four double-sided 78s. Each downloaded from Wikimedia Commons or the Library of Congress, transcoded to mono AAC `.m4a` at 96 kbps and 44.1 kHz with ffmpeg, peak-normalised to -1 dBFS, silence trimmed. `src/data/house.json` records per side: title, performer, year, original label and catalogue number, source page URL, the licence statement shown there, duration. Proof: each file plays, lasts between 2 and 4.5 minutes, and its source page states public domain.
  Files: `public/audio/78/*.m4a`, `src/data/house.json`.

- [x] **T9. World core and looks.** Waits for T0.
  Renderer (WebGPU, WebGL2 fallback), loop, resize, quality steps, camera rig with the six stations and damped flights, pointer interaction (hover, click, drag on registered parts), the look layer with the Studio look (materials for every slot, lights, environment, post-processing) and live switching. Proof: the viewer shows the test parts in the Studio look at 60 fps on this Mac; hover and click reach a registered part; switching the look re-materials the scene.
  Files: `src/world/World.ts`, `camera.ts`, `interaction.ts`, `quality.ts`, `look/*.ts`, `build.ts`.

- [x] **T10. Deck model.** Waits for T9.
  The turntable of the spec's deck table as code-built parts with correct pivots, and `DeckView.update(state, dt)` that poses every part from the simulation state. Proof: viewer screenshots of the deck in each pose (cover open and closed, arm at rest, over the lead-in, at the run-out, lifted and lowered, each tip, power on and off).
  Files: `src/world/deck/*.ts`.

- [x] **T11. Record and sleeve textures.** Waits for T0.
  Canvas generators from `src/world/types.ts`: record label, groove map for a side layout (bands and gaps), generated front cover, back cover with the track list, spine, paper sleeve for 78s. Deterministic for the same input. Proof: unit tests for the layout maths (text fitting, band radii to pixels); viewer page `?part=textures` shows all six for one LP and one 78.
  Files: `src/world/records/textures/*.ts` with tests.

- [x] **T12. Records, jackets and crates.** Waits for T9 and T11.
  Vinyl and shellac discs, jackets with inner sleeves, crates with genre dividers and the riffle motion, the jacket stand, the cover loader with fallback, and the hand choreography: pull out, hold up, turn over, put back, record out of sleeve to platter, flip, put away. Proof: viewer screenshots of each step; unit tests for the riffle maths.
  Files: `src/world/records/*.ts`, `src/world/choreo/*.ts`.

- [x] **T13. Room.** Waits for T9.
  Sideboard, wall, floor, rug, window with sky, lamp (switchable), plant, amplifier (two VU needles, volume knob, power and input lamps), two speakers with moving cones, dust motes. Each returns a typed handle as declared in `src/world/types.ts`. Proof: viewer screenshots per model and of the whole room.
  Files: `src/world/room/*.ts`.

- [x] **T14. Tips.** Waits for T10.
  The tray with four styluses and the swap choreography; tone and groove type per tip come from `src/sim/types.ts`. Proof: viewer screenshots of the swap; state machine tests already cover the rules.
  Files: `src/world/deck/tips.ts`.

- [x] **T15. Brush and dust.** Waits for T10 and T12.
  The brush on its stand, the sweep choreography, dust specks on the record that thin out under the brush. Proof: viewer screenshots before, during and after.
  Files: `src/world/deck/brush.ts`, `src/world/records/dust.ts`.

- [x] **T16. Interface.** Waits for T0.
  React components over the canvas, reading `src/state/types.ts` and calling its actions: entry screen, hint line, contextual actions, station switcher, Spotify card dock, house "now playing" card with credits, library list (search, genres), deck controls for keyboard users, settings (look, quality, sound), help, toasts, the no-WebGL page. Keyboard shortcuts from the spec. Proof: component tests (render, click, the right action is called; focus order; reduced motion).
  Files: `src/ui/*.tsx`, `src/ui/*.test.tsx`, `src/styles.css`.

- [x] **T17. Wiring.** Waits for T2, T3, T4, T5, T7, T9 to T16.
  The controller that connects simulation, world, audio, sources, interface and storage; deep links; tab visibility; the hand queue (one manipulation at a time). Proof: unit tests for the hand queue and persistence; everything in "Every case" reachable in the running app.
  Files: `src/app/*.ts`.

- [x] **T18. Toon and Night looks.** Waits for T9.
  Toon: cel shading and ink outlines. Night: dark room, emissive accents, bloom. Proof: viewer screenshots of the deck in each.
  Files: `src/world/look/toon.ts`, `src/world/look/night.ts`.

- [x] **T19. End-to-end tests and frame rate.** Waits for T17.
  Playwright: the two paths of the spec (house record, Spotify record against the fake API), driven through the keyboard controls and checked through `window.__tt` (test builds only). Frame rate per quality step written into this plan.
  Files: `e2e/*.spec.ts`, `playwright.config.ts`.

- [x] **T20. Docs.** Waits for T17.
  `README.md` (what it is, how to run, credits and licences of the recordings, the rules for Spotify), `CLAUDE.md` kept current.
  Files: `README.md`, `CLAUDE.md`.
