# Hands-on feedback, round two: plan

Spec: [`docs/specs/2026-12-31-hands-on-feedback.md`](../specs/2026-12-31-hands-on-feedback.md). The first plan: [`2026-12-31-turntable-player.md`](2026-12-31-turntable-player.md).

## Where we are

- **Folder and branch:** `/Users/juan/Documents/repos/jcmn.dev/turntable-player`, branch `feat/turntable-player`, on top of round one (`2655275`). `main` holds one empty root commit. There is no remote yet.
- **Done:** the spec, this plan, T0 (the shared shapes, the hand-over's poses and its view, which holds the shot on five screens in `camera.test.ts`) and A1 (the four records are in the catalogue, 50 records now; the Soundtracks section stands in the right crate; 787 unit and 40 browser tests pass).
- **In flight:** B1 (built, branch `feat/turntable-player-b1`), C1 (built, `feat/turntable-player-c1`) and B2 (three commits on `feat/turntable-player-b2`, browser tests and pictures still to run), each in its own worktree under `.claude/worktrees/wf_f09c2ebb-5f7-*`, being reviewed against their briefs.
- **Next:** bring the three in one at a time, then V1, the desk dry run and the review.
- **Waiting for the user:** the four decisions in the spec (speed through the user's own files, crates one at a time, zoom to what you point at, an outer sleeve). Tasks O1 to O4 below are not started and not split until they answer.
- **Carried over from round one:** review pass 5 and the judge, which run on the whole branch at the end of this round; the repository and the PRs, which wait for the user.
- **How to start it:** `pnpm install`, then `pnpm dev` (Vite, port 5321, fails if the port is taken; `PORT=5322 pnpm dev` for a second worktree). `pnpm test`, `pnpm e2e`, `pnpm check`. Patterns alone: `http://localhost:5321/viewer.html?part=pressings&look=studio`.
- **Pictures:** outside the repository. Before: `/tmp/tt-pitch/before-*.png` (the hand-over as it was) and the three mock-ups shown to the user (`mock-*.png`). After: `/tmp/tt-round2/shots/`.

### What the user decided

The six pieces of feedback, quoted in the spec. Nothing else yet.

### What was decided for the user (change any of these)

The list in the spec under "Decided for the user here". The measures behind it:

- The jacket is shown at `SHOWN` (0.46 m left of the deck's middle, 0.38 m up, 0.32 m forward, turned 0.3 rad to the platter): there it clears the sleeves that lean out of an open right-hand crate (their tops reach z = 0.28).
- The inner sleeve comes out 0.24 m, so its window clears the jacket's edge; the record another 0.31 m, so it is clear of the paper before it turns.
- Hurrying is six times the speed.

## Pull requests

Two more on the stack of round one, each safe on its own:

7. Coloured pressings and the four records (T0's data and world contracts, A1, C1, V1)
8. The hand-over shot and the inner sleeve (T0's state contract and poses, B1, B2)

What the user's four decisions bring comes after, one PR each.

## Tasks

Shared shapes are written in T0 and are the source of truth: a task never changes a contract file (`src/*/types.ts`, `src/sim/constants.ts`), it asks. Two tasks that run together never touch the same file.

### T0. Contracts, plumbing and the hand-over view (lead, first, alone)

- [x] `src/data/types.ts`: `PressingPattern = 'plain' | 'marble' | 'splash' | 'splatter'`; `Pressing {name; color; pattern; second?; clear?}`; `pressing?: Pressing` on `CuratedAlbum` and `CatalogRecord`; `'soundtrack'` in `Genre` and `GENRES` ("Soundtracks"), between `oldies` and `shellac`.
- [x] `src/world/types.ts`: `MaterialOptions.pressing?: Pressing`.
- [x] `src/state/types.ts`: `'handover'` in `StationId` (not in `STATIONS`); `AppState.handingOver: boolean`; `AppActions.skip(): void`. `src/state/store.ts`: their defaults.
- [x] `src/world/records/disc.ts`: `buildDisc(ctx, format, sides, labelColor, pressing?)` hands the pressing to the body and both playing surfaces of an LP (never to a 78, never to a label). `src/world/records/jacket.ts`: `prepare()` passes `record.pressing`. The looks ignore it until C1.
- [x] `src/world/records/handover.ts`: `SHOWN` (the jacket's pose in the shot), `OUT = {sleeve: 0.24, record: 0.31, bare: 0.3}` (metres along the jacket's opening), and `shotPoints()`: the world points the shot has to hold (the jacket's corners at `SHOWN`, the rim of an LP fully out of its sleeve, the rim of the platter).
- [x] `src/world/camera.ts`: the `handover` view (1.06 m wide, 0.62 m high, aimed 0.245 m left of the deck's middle). Test (`camera.test.ts`): on 1440 x 900, 820 x 1180, 390 x 844 and 844 x 390, each with the interface's usual bars as obstacles, every one of `shotPoints()` lands inside the free part of the screen.
- [x] `src/app/controller.ts`: `skip` as a stub that does nothing yet (B2 fills it).
- Files: those named. Waits for: nothing.

### A1. The four records and the Soundtracks section (lead, while the builders work)

- [x] `src/data/spotify/modern-pressings.json`: Dune, Dune: Part Two, Dune: Part Three, Cleopatra, with album id, release group and every track (ids and lengths from Spotify, gathered on 2026-12-31).
- [x] `src/data/curated.ts`: the four albums with their pressings (the table in the spec).
- [x] `scripts/lib/records.ts`: `spotifyRecord` copies the pressing; a track title loses a trailing ` - from "<film>"`. Tests in `records.test.ts`.
- [x] `scripts/lib/validate.ts`: the faults listed in the spec's "Every case" for a pressing, one line each. Tests in `validate.test.ts`.
- [x] `scripts/lib/order.test.ts`: soundtracks come after the oldies and before the 78s.
- [x] `src/world/records/crates.ts`: `soundtrack` in the right crate, between `oldies` and `shellac`. Test in `crates.test.ts`: its divider and records stand there, and with 30 items the sleeves still stand at least 10 mm apart.
- [x] `src/ui/LibraryPanel.tsx`: a record with a pressing reads "Artist · Year · Neon orange vinyl". Test in `LibraryPanel.test.tsx`; one sample record in `src/ui/sampleCatalog.ts` gets a pressing.
- [x] `pnpm catalog`; the diff of `src/data/catalog.json` is the four records and the date.
- Files: those named. Waits for: T0.

### B1. The inner sleeve (builder)

- [ ] An LP's inner sleeve is two sheets of paper, each with a round window over the label, with the record standing between them; it is hidden inside the jacket until it is slid out. A 78 has none.
- Test (`src/world/records/jacket.test.ts`, new): for an LP after `prepare()`: `inner` holds exactly two `paper` sheets and the disc; the sheets stand on either side of the disc, further from the middle than half the record's thickness and nearer than half the jacket's; a ray through the middle of a sheet meets nothing (the window), one 80 mm from the middle meets the sheet; `inner.visible` is false. For a 78: `inner` is null.
- Files: `src/world/records/jacket.ts` (only the block that builds `inner`), `src/world/records/jacket.test.ts`.
- Waits for: T0.

### B2. The hand-over shot, both ways, and hurrying it (builder)

- [ ] `Records.unsleeve` and `Records.putAway` follow the spec's "The hand-over" with `SHOWN` and `OUT` in place of the old staging pose; `Records.shot` is true from the moment the view goes to `handover` until it leaves it, and the store's `handingOver` follows it.
- [ ] `Tweens.rush` (1 by default) multiplies the time of every running and later motion, not of `until`. `Records.hurry()` sets it to 6 while `shot` is true; it is 1 again when the shot ends, however it ends.
- [ ] `Interaction.onPress`, called for every press of the main button on the picture. The controller wires it, `actions.skip` and the hint "Click anywhere to skip." ("Tap" on touch screens), which shows while a shot runs unless Spotify has a warning.
- [ ] Esc: closes an open panel; otherwise skips a running hand-over; otherwise goes back to the room. The help table's line says so.
- Tests: `tween.test.ts` (rush), `interaction.test.ts` (onPress: main button only, also on a part), `useShortcuts.test.tsx` and `HelpPanel.test.tsx` (Esc), `e2e/handover.spec.ts` (new): at 1440 x 900, 820 x 1180 and 390 x 844, after "Play side A" the station is `handover`, and at the moment the record is out of its sleeve the jacket's corners, the record and the spindle are on screen and under no `[data-clear]` element, then the station is `deck` and the needle is in the groove; a press on the picture during the shot sets `rush` above 1 and it is 1 again when the hands are done; "Put away" goes through `handover` and ends with the jacket in its crate and the station `crate`; a 78 goes through the same shot.
- Files: `src/app/records.ts`, `src/app/controller.ts`, `src/world/choreo/tween.ts` (+ test), `src/world/interaction.ts` (+ test), `src/ui/shortcuts.ts`, `src/ui/useShortcuts.test.tsx`, `src/ui/HelpPanel.test.tsx`, `e2e/handover.spec.ts`.
- Waits for: T0. Uses `jacket.inner` only as a group that slides along its X, so it does not wait for B1.

### C1. Pressed records in the three looks (builder)

- [ ] `src/world/look/pressing.ts` (new): from a `Pressing`, the share of the second colour at each point of the record (in the record's own frame, seeded from its colours), its colour and its opacity, as shader nodes whose colours, seed and clearness are uniforms; plus the plain helpers `seeThrough`, `seedOf`, `opacityOf`.
- [ ] Studio and Night: a `vinyl` material with a pressing takes its colour, keeps the groove shading, and is see-through when the pressing is clear. Toon: two flat colours; a clear record's playing surfaces are see-through without ink, its rim inked.
- [ ] `cacheKey` tells pressings apart.
- [ ] `src/world/records/disc.ts`: side B's surface is turned in its geometry, not as a mesh, so both faces and the body share the record's frame; a see-through record's body is its rim only, its labels cast a shadow, its surfaces only when it is at most half clear.
- [ ] `src/world/records/disc.viewer.ts` (new): the viewer part `pressings`: one LP for black and for each pattern, solid and clear, lying side by side.
- Tests: `pressing.test.ts` (helpers), `looks.test.ts` (per look: same pressing same material, another pressing another, clear is transparent and solid is not, black untouched), `disc.test.ts` (new: what each part asks for, the shared frame, the rim-only body, the shadow rules).
- Files: `src/world/look/pressing.ts` (+ test), `src/world/look/studio.ts`, `src/world/look/toon.ts`, `src/world/look/looks.test.ts`, `src/world/records/disc.ts`, `src/world/records/disc.test.ts`, `src/world/records/disc.viewer.ts`.
- Waits for: T0.

### V1. Seen, tuned and timed (lead)

- [ ] Each pattern in `viewer.html?part=pressings` and each of the four records on the platter and held up, in the three looks: the numbers of `pressing.ts` and the colours in `curated.ts` tuned by eye against the shop picture.
- [ ] The longest frame when a pressing first shows, measured; if it is over 100 ms on this machine, the record's shaders are made ready while its jacket is in the hand.
- [ ] `e2e/pressings.spec.ts`: Cleopatra on the platter carries the pressing its data says, see-through in Studio, and still plays.
- [ ] The hand-over's poses and times tuned by eye; `CLAUDE.md` says how to add a pressing and where the patterns can be seen alone.
- Waits for: A1, B1, B2, C1.

### After that

- [ ] Desk dry run at 1440 x 900, 820 x 1180 and 390 x 844, with testers; every picture looked at; one page of pictures.
- [ ] Review until clean (this round's changes, then pass 5 of round one on the whole branch), then the judge.

### Waiting for the user

- O1. The user's own files as records the deck plays itself.
- O2. The crates one record at a time, and cover thumbnails in the Records list.
- O3. Zoom that goes to what is pointed at.
- O4. A clear outer sleeve, if wanted.
