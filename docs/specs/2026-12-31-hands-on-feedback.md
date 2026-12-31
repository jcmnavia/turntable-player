# Hands-on feedback, round two: spec

Plan: [`docs/plans/2026-12-31-hands-on-feedback.md`](../plans/2026-12-31-hands-on-feedback.md). The first spec, which this one builds on: [`2026-12-31-turntable-player.md`](2026-12-31-turntable-player.md).

## What we are building and why

The user played with the working version and came back with six things, in their words:

> everything is looking good so far, a few feedbacks:
>
> - the navigating trhough the room is not that intuitive, I'd like the pinch zoom in/out to be more powerful, right now i have to click the buttons "room" "crate" etc
> - the transition/animation of the record being take out of the art pack and put into the recordbox is not that good, i miss almost everything because it focus on the deck
> - exploring the crates is painful, figure out a better way to do it one by one
> - i can't play with the speed on spotify
> - i would love when playing a record see some sleeve protecting the art being take out
> - i want not only black-vynil records, but more modern records too like Dune [a shop page: Dune Pt. One on clear vinyl with a blue splash, Dune Pt. 2 on gold and green marbled vinyl, Dune Pt. 3 on brown marbled vinyl] or the lumineers orange neon 10th anniversary cleopatra

What is behind each one today:

| Feedback | How it works today |
| --- | --- |
| Getting around | Pinch and scroll change the distance of the current view by 0.62 to 1.35 times and nothing else. Every change of place is a chip. |
| The record leaving its jacket | The camera goes to the deck first. The jacket is tipped back at a spot left of the deck that this view does not show, so the sleeve and the record come out off screen; only the landing is seen. |
| Exploring the crates | Sleeves stand 11 mm apart and lean; the one that shows is seen at a slant, half hidden, and is found by sliding a pointer over edges. |
| Speed on Spotify | Not possible: Spotify's embedded player has no control for speed or rate (its whole list: load, play, pause, resume, toggle, seek, destroy, size). The deck's speed and pitch are locked for those records and the page says so. |
| A sleeve protecting the record | An LP has a paper inner sleeve, a blank sheet that the record lies in front of, and it is out of the picture when it moves. |
| Coloured pressings | Every LP is black. A record has no say over what it is pressed in. |

## Decisions

**Built now, because they follow from the feedback as it stands:**

- The hand-over is a shot of its own: the view holds the jacket and the platter together while the inner sleeve comes out of the jacket, the record out of the sleeve, turns to the light and is laid on the platter. Putting a record away is shown the same way, backwards.
- A record can say what it is pressed in: a colour, how much shows through it, and a marble, a splash or a splatter of a second colour.
- Four records: Dune (clear with a blue splash), Dune: Part Two (gold and green marble), Dune: Part Three (brown marble) in a new Soundtracks section, and The Lumineers' Cleopatra (neon orange) under Indie. All four play through Spotify.

**Waiting for the user** (asked on 2026-12-31, each with the pick that was proposed):

| Decision | Pick | The other way |
| --- | --- | --- |
| Speed, which Spotify cannot give | The user's own files, dropped on the room, become a white-label record in a "Yours" crate that the deck plays itself, with speed, pitch and scratching | Also a crate of free-licensed modern music; or leave it |
| Crates | One at a time in the crate: arrow keys, wheel, swipe and two buttons step through it, the sleeve that is up lifts out so its whole cover shows, "7 of 24", a tab jumps to its genre. Real cover thumbnails in the Records list | A row of seven covers above the crates |
| Getting around | Zoom goes where you point: pinch or scroll from the room into the thing under the fingers and back out; a double tap jumps there; the chips stay as shortcuts | A free camera |
| Sleeves | The paper inner sleeve only | Also a clear outer sleeve that comes off the jacket first |

Nothing of those four is built until the user answers.

**Decided for the user here (change any of these):**

- The Soundtracks section stands in the right crate between Oldies and the 78s. With it that crate holds 25 sleeves and five dividers, the left one 25 and four.
- One disc an album, as before: Dune: Part Two, which the shop sells as a gold and a green record, is one record marbled in both.
- The Records list says what a coloured record is pressed in, after artist and year.
- A press on the picture, or Esc, hurries a hand-over to its end. The hint line says so while it runs.
- A record that is more than half clear casts only the shadow of its label and its rim.
- In the Toon look a marble is two flat colours with a hard edge, and what is see-through carries no ink line on its faces (the ink would show through them); the rim keeps its line.
- No picture of a pressing is stored or loaded: the colours are worked out in the shader from the record's two colours.

## Coloured pressings

A record may carry a `pressing`: a name as a shop gives it, the vinyl's colour, a pattern (`plain`, `marble`, `splash`, `splatter`), the second colour of that pattern, and how clear it is from 0 (solid) to 1 (clear as glass). Without one an LP is black. A 78 is shellac and never has one.

- **Plain**: one colour.
- **Marble**: the second colour runs through the first in soft, smoky veins.
- **Splash**: the second colour spreads from the label over the inner three fifths of the playing surface and ends in a ragged edge.
- **Splatter**: drops of the second colour, large and small, all over.
- **Clear**: what lies behind shows through, tinted: the mat on the platter, the room when the record is held up. Where a groove is cut and where the second colour lies, less shows through. Seen at a flat angle a clear record mirrors more than it shows. Labels are paper.

The pattern belongs to the record: it turns with it, is the same every time the page loads, and the far face shows it mirrored, as a pattern that goes through the vinyl does. Two pressings in different colours never share a pattern. The bands of the tracks, the gaps between them, the shine that runs round a turning record, dust and the brush work on a coloured record as on a black one.

The four records:

| Record | Pressing | Colour | Second | Clear |
| --- | --- | --- | --- | --- |
| Hans Zimmer, Dune (2021) | Clear vinyl with a blue splash | `#e9f1f2` | `#2f8fd8` | 0.85 |
| Hans Zimmer, Dune: Part Two (2024) | Gold and green marbled vinyl | `#a9862c` | `#4f7a1f` | 0 |
| Hans Zimmer, Dune: Part Three (2026) | Brown marbled vinyl | `#7a3b14` | `#1c0d07` | 0 |
| The Lumineers, Cleopatra (2016) | Neon orange vinyl | `#ff5412` | none | 0.25 |

## The hand-over

Pressing "Play side A" (or B) with a jacket in the hand:

1. The view goes to the hand-over: the space from the left edge of a jacket held beside the deck to the right edge of the plinth, from the platter up to the jacket's top. Like every view it is kept in the part of the screen the interface leaves free, on any screen shape.
2. The arm goes home and the dust cover opens, as before.
3. The jacket is stood up beside the deck, turned a little towards the platter.
4. The inner sleeve slides out of the jacket's opening until its window, with the record's label in it, is clear of the jacket. It is two sheets of paper with the record between them.
5. The record slides out of the sleeve, all the way.
6. The sleeve slides back into the jacket while the record is turned to the light.
7. The record turns flat and is laid on the platter. The view settles on the deck, the jacket goes to its ledge, and the record plays, as before.

A 78 has no inner sleeve: it slides straight out of its paper sleeve (step 4 is left out).

Putting a record away runs the same shot backwards: the view goes to the hand-over, the platter stops, the jacket comes down from the ledge, the sleeve comes out, the record goes from the platter into it, the sleeve goes back in, and the view follows the jacket to its crate.

The whole hand-over takes about 1.3 seconds longer than before. A press anywhere on the picture, or Esc, runs the rest of it six times as fast; what waits for the deck itself (the arm coming home, the platter stopping) takes the time it takes.

## Every case

| Case | What happens |
| --- | --- |
| A record without a pressing | Black vinyl, exactly as before. |
| A pressing on a 78, or one without a name, with a colour that is not `#rrggbb`, with a pattern but no second colour, with a second colour but a plain pattern, or with `clear` outside 0..1 | `pnpm catalog` refuses to write the catalogue and names the record and the fault. |
| The cover of a new record cannot be loaded | The generated cover in the record's colours, as for every record. |
| A coloured record in the Toon and Night looks | Its colours in each look's manner; changing the look with it on the platter restyles it at once. |
| A clear record on the platter | The mat shows through it; the stylus, the arm and the dust cover in front of it are drawn as before. |
| A second press during a hand-over | It hurries. Further presses change nothing. |
| A press on the picture when no hand-over runs | What it did before. |
| Esc when no hand-over runs | What it did before: closes the panel, or goes back to the room. With a panel open during a hand-over it closes the panel. |
| "Play side B" on a record whose side B is empty | Refused with "That side is empty." before the view moves. |
| Another record is on the platter | It is put away first (its own shot), then the new one comes out. |
| Reduced motion | The view cuts to the hand-over and to the deck instead of flying; the hands move as always. |
| A phone, upright or on its side | The same shot from further back; nothing of it under the buttons. |
| A change of look or quality during a hand-over | The hands go on; the picture follows when its shaders are ready, as everywhere. |

## Data

- `src/data/types.ts`: `Pressing` and `PressingPattern`; `pressing?` on `CuratedAlbum` and `CatalogRecord`; the genre `soundtrack` ("Soundtracks").
- `src/world/types.ts`: `MaterialOptions.pressing`, for the `vinyl` slot.
- `src/state/types.ts`: the station `handover` (no chip, like `jacket`); `AppState.handingOver`; `AppActions.skip()`.
- `src/data/curated.ts` and `src/data/spotify/modern-pressings.json`: the four albums, with their Spotify ids and MusicBrainz release groups.
- `src/data/catalog.json`: rebuilt by `pnpm catalog`; only the four new records and the date change.
- Nothing is stored for the user and no server is involved.

## What must keep working

- Everything in the first spec's "What must keep working", in particular: Spotify's sound is sealed, none of our sounds plays while it sounds, and its card is never covered.
- Black records and 78s look and behave as they did.
- The 771 unit and 40 browser tests of round one.
- Every view keeps its subject clear of what the interface covers.
- A phone at 390 x 844 still draws at the frame rates measured in round one (60 at Medium, 42 at High).

## How we will see that it works

- Unit tests: the catalogue rules for pressings; the disc asks for its pressing and keeps one frame for both faces; each look gives a pressed record its own material and a clear one a see-through one; the hand-over view holds every point of the shot inside the free part of four screen shapes; the inner sleeve's parts; hurrying.
- Browser tests (`pnpm e2e`): a record comes out of its sleeve in view at three screen sizes and ends up playing; a press hurries it; putting away is shown and ends in the crate; Cleopatra's record is the pressing its data says.
- By eye, in the real app at 1440 x 900, 820 x 1180 and 390 x 844: frames of the hand-over from "Play side A" to the needle in the groove, for a black LP, a 78, Cleopatra and Dune; each of the four pressings on the platter and held up, in the three looks; `viewer.html?part=pressings` for the patterns alone. The frames from before are in `/tmp/tt-pitch/` (`before-*.png`).
- Not checkable here, as in round one: Safari on an iPhone and signed-in Spotify.
