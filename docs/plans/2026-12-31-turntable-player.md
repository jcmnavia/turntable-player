# Turntable player: plan

Spec: [`docs/specs/2026-12-31-turntable-player.md`](../specs/2026-12-31-turntable-player.md)

## Where we are

- **Folder and branch:** `/Users/juan/Documents/repos/jcmn.dev/turntable-player`, branch `feat/turntable-player`. `main` holds one empty root commit. There is no remote yet.
- **Done:** every task. The app runs end to end: crates with 46 records (42 through Spotify, 4 shellac 78s of our own), jackets, the deck with all its parts, tips, brush, three looks, the interface, saved settings.
- **Proved:** 771 unit and component tests; 40 browser tests (`pnpm e2e`): a Spotify record against the fake player (also unreachable, then Retry), the deck, the 78s with real sound analysis, the crates with a mouse and with a finger, a change of quality that neither holds the deck up nor wipes the picture, and six screen sizes on which no part of the deck may be under the interface. By hand against the real Spotify embed, signed out, muted, in headless Chrome at 60 frames a second on WebGPU. Pictures of seventeen states at seven screen sizes, all looked at.
- **Desk dry run, first round** (three testers on a frozen build, at desktop, tablet and phone sizes): everything they found is fixed or answered below.
- **Review:** pass 1 done and fixed (commit `7c7be3c`). Pass 2 found eight things (`b067185`), pass 3 ten (`2530ab6`), pass 4 ten, most of them once more in how the crates are named and kept open. So that part was made simpler instead of patched again: the record that shows is named in a line of its own, read from the crate and not from the pointer, and a crate stays open by what touched it, not by what kind of pointer it was. All answered below. Pass 5, the last, is still to run, then the judge.
- **Desk dry run, second round** (three testers on a fresh build): the first round's fixes hold on every screen (all 46 records can be pulled, nothing lies over the deck, Retry, the dust cover, Space, the looks). They found five new things, all fixed and listed below.
- **After that:** round two, from the user's hands-on feedback: [`2026-12-31-hands-on-feedback.md`](2026-12-31-hands-on-feedback.md). Review pass 5 and the judge run at the end of that round, on the whole branch. Then the repository and the PRs, which wait for the user.
- **How to start it:** `pnpm install`, then `pnpm dev` (Vite, port 5321, fails if the port is taken; set `PORT` for another). `pnpm test` runs the unit tests, `pnpm e2e` the browser tests (they start the server themselves), `pnpm check` types and lint.
- **Pictures:** not in the repository (screenshots stay out of git). The last set is in `/tmp/tt-fix/shots/` (contact sheets in `sheets/`), made by `/tmp/tt-fix/main/gallery.mjs` against the dev server.

### What the testers found, and what became of it

| Found | Now |
| --- | --- |
| Phone: a tap on a stylus tip hit "Put away"; buttons and cards over the deck at 320 px, on its side, and with a 78's card | The camera measures what the interface covers and frames each view in what is left (`src/world/freeArea.ts`). A hint has a slot of fixed size. New layout for a phone on its side; Spotify's compact card there. Tested on six screen sizes. |
| Desktop: most records could not be pulled from the crates with a mouse; no 78 at all | The pointer picks the sleeve it is really on. The cardboard dividers were taller than the sleeves and hid the records behind them: they are clear frames with a tab now. The hint line names the record that shows, and that is the one a click pulls. |
| Desktop: Retry did not bring the music back | Fixed in review pass 1 (`resume` on `unblocked`); now has a browser test. |
| Desktop: a 78 did not go back into its sleeve | Fixed with the tablet findings; seen again in pictures. |
| Desktop: Space did nothing after a click on a button | Space is Start/Stop after a click or a tap on any control; only a control the keyboard moved to keeps it. |
| Desktop: the open dust cover could not be shut in the Deck and Top views | A click on its pane shuts it, where no other part is behind the pointer. |
| Desktop: the picture froze for seconds after a change of look or quality | Real: the driver builds every shader anew, about 16 s the first time in headless Chrome. Now built in the background (about 9 s cold, under a second after): the deck and the music go on and a note says so. It cannot be made instant: the time is the driver's. |
| Phone: the deck's keys are tiny | Each key answers on its whole stretch of the strip. On a phone they stay small: the Deck controls panel has them at full size, and Help says so. |
| Phone: the back of a sleeve was hard to read; a long title was cut | The jacket is held closer on a narrow screen; a long title takes a second line on the back and a third on the label. |
| Phone: swiping a crate never named the record; a hint hid the names of parts | The name under the pointer shows above a standing hint; the hint line names the open record. |
| Phone: Help listed keyboard shortcuts only | "Moving around" says what fingers do; the key table is hidden where there is no keyboard. |
| Phone: no records visible in the Records panel at 320 px and on its side | The genres take one row that scrolls there. |
| Retry was 36 px high, "Source" 12 px | 44 px targets on touch screens. |
| A cover failed with a CORS error now and then | It is asked for once more four seconds later. |
| Tablet: the wordmark was faint in the Toon look | A dark halo. |
| Phone: the upright Room view leaves out the speakers | Kept: with them the sideboard would be a third smaller on a phone. Drag to look round. |
| Desktop, seen once: a track change left Spotify paused with "Tap play on the Spotify card" | Not reproduced. It is the designed answer when the browser refuses a start; the hint tells what to do. |

### What review pass 2 found

- On a touch screen the first tap on a sleeve pulled it out at once, because the hover moved while the finger was still down. A press now belongs to the click or drag it becomes; tested with a finger.
- A change of quality wiped the picture on a screen with two pixels to the point: the canvas changed size and nothing was drawn until the shaders were ready. The size now changes with the first frame that can be drawn; tested at that density.
- The genres' single scrolling row also applied to narrow windows on a desk, where a mouse cannot scroll it. Now only where a finger scrolls.
- With a jacket in the hand nothing named the sleeve under the pointer. It is named beside the (silent) hint line again.
- A key's stretch of the strip reached out past the front of the shut dust cover. Under a shut cover the keys no longer answer; the cover has every click.
- Space still pressed a control again when the keyboard had been on it before the click.
- Spotify's status notes sat above its card and made its place taller and shorter, which moved the buttons and the camera. They are in the hint line now, and Retry is one of the action buttons.
- A crate could fall shut while a sleeve was sliding back into it.
- Found while testing those: pointing at the 78s' tab flipped the tab away from under the pointer, and the crate shut again 1.4 s later. A crate now stays open while the pointer is anywhere within it, and a sleeve that is still falling does not take the pointer.
- From the review of the layout: the rows of chips and actions were measured with a font only Apple has. A narrow face is now named for Android too, and the tight row applies up to 374 px.

### What review pass 3 found

- Spotify's warnings (needs a tap, cannot be reached) were hidden whenever a crate was open or a jacket in the hand, which on a touch screen is most of the time. They come first in the hint line now, wherever the user is.
- "Retry Spotify" among the action buttons disappeared with a panel open on a phone and changed the shape of the row. Retry is a button inside the hint itself now: always in sight, and the row of actions never changes with Spotify's state.
- A click on the cover that shows was dropped while that sleeve was still coming to rest. The guard against falling sleeves is for the hover only.
- A crate could shut under a still pointer when the hands finished a task, and (older) while a sleeve slid back in after the mouse had left. One rule now decides: a crate stays open while the pointer is within it, a jacket is in the hand, the hands are at work, or a finger opened it and the view is still on the crates.
- A right click left the pointer stuck pressed on macOS (the menu swallows the release): only the main button presses. A pen was taken for a mouse: it lifts like a finger.
- The invisible room round a crate showed a hand cursor and took clicks: it has neither now.
- "The cover is shut", a record's name and Spotify's hint texts were each written more than once: one definition each.

### What review pass 4 found

- With Spotify's warning up, no record was named in the crates; on a touch screen with a jacket in the hand, neither. The name is its own line now (the upper one of the hint line), read from the crate that is open.
- A crate opened by a pen that only hovered never shut. What keeps a crate open is having been touched, whatever the pointer.
- Ctrl and a click on a Mac still left the pointer pressed. The press is given up when the menu opens.
- A click on another sleeve was dropped while that sleeve was moving. Only a passing pointer skips falling sleeves.
- "Tap play on the Spotify card" stayed up after the needle had been lifted. It shows only while the needle is down.
- After Retry the keyboard's focus went back to the top of the page. It stays in the hint line.
- The Retry button reached a little above the hint's slot on a phone. The pill closes round it; tested on three phone sizes with Spotify blocked.
- Not changed: `Hint.retry` went into a contract file together with other files (pass 3's commit). When the branch is cut into PRs, contract changes get commits of their own.

### What the testers' second round found

| Found | Now |
| --- | --- |
| In the Stylus view a tap on a tip fitted the tip next to it; at some angles the 33 key gave 45 | The invisible touch targets stood taller than what is drawn and hid their neighbours from a view at a slant. They lie flat or hug the part now; a test aims at every key and tip from each view's angles. |
| The cover of Time Out was a black square | The image states a print resolution, so the browser reports it three times its size and the texture made from it was empty. Every cover is drawn through a canvas at one size now. |
| Front covers in the crates broke into white stripes from across the room | The printed face stood a tenth of a millimetre off its card and the depth buffer could not tell them apart. More distance between them, and a near plane further out. |
| A tip asked for while a record was being flipped was not fitted | The arm had been sent to a track a moment before and the hands did not know yet. They wait until the deck has heard. |
| On a phone on its side the deck and the crates sat off to one edge | The camera takes a part of the screen that holds its middle if that costs under a fifth of the size, and the roomier of two parts that show the subject alike. |
| Each new slide of a finger over a crate started again from the sleeve under it | Fixed by review pass 2 (a press no longer hovers); a browser test slides three times and goes on each time. |
| Deck controls opened from the crates left the deck out of sight | Opening them from the Crates view goes to the Deck view. |
| The performer on a 78's sticker was cut | Smaller type for a long name. |
| Kept: the 78s are fiddly to point at with a mouse (strips of 3 to 7 px); a sleeve held up at 320 px with a card showing is small; at 900 x 600 the crates are smaller with a record playing | The crates are being redone after the user's own feedback (see the next plan). |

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

- [x] **T6. Spotify data for the record list.** Waits for T0.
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
