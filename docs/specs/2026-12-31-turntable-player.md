# Turntable player: spec

2026-12-31

## What we are building and why

A full-screen 3D listening corner in the browser. A modern turntable sits on a sideboard next to an amplifier, two speakers, crates of records in their sleeves, a tray of interchangeable stylus tips and a record brush. Everything is operated by hand: you pull a record out of its sleeve, put it on the platter, clean it, choose a tip, start the motor, lower the needle. Every part moves.

It is for anyone who opens the link, with no account and nothing to install. The reference for how immersive it should feel is Shopify's BFCM 2026 "skate" page (three.js r187 on WebGPU, full-screen world, almost no interface on top).

## Decisions

The user set a goal to build straight through to a working version without stopping for questions. So the decisions that would normally be theirs were taken here, each one reversible. They are listed again in the plan under **Where we are** so they can be changed.

| Decision | What was chosen | Why |
| --- | --- | --- |
| Music for famous records | Spotify's embedded player, driven through its iFrame API (the user's idea) | Spotify's API no longer gives preview files to new apps (Nov 2024). The embed is the only route left without a registered business, and it is the use Spotify intends: "highlight your favorite album" on a site you control. |
| Music the deck plays itself | A crate of public-domain 78 rpm records (US: published 1925 or earlier), files kept in the repo | Spotify's sound is sealed: the page cannot hear it, bend its pitch or mix anything over it (Widget Terms IV: no altering, no overlapping). Without audio of our own, the tips, the brush, pitch and scratching would be silent decoration. It also answers "old music" literally. |
| Apple's 30-second previews | Not used | They can technically be decoded (tested: open CORS), but Apple allows them "only to promote store content and not for entertainment purposes". |
| 3D models | Everything built from scratch in code | The user's steer. Every part needs its own pivot to animate; downloaded models are mostly branded replicas with merged meshes. The deck is an original design, not a replica of a real product. |
| Engine | three.js r188 `WebGPURenderer` with TSL, automatic WebGL2 fallback; no React Three Fiber | Same engine as the reference. The scene is one procedural machine driven by a simulation, which is simpler and more testable as plain modules; it also avoids the React-version ceiling of R3F 9 and the breaking v10. React renders only the interface on top. |
| Look | A switchable "look" layer (materials, lights, post-processing). Default "Studio" (soft, physically based); "Toon" (ink outlines, like the reference) and "Night" (neon) can be switched live | The art direction was the user's to choose from pictures. A live switch lets them choose in the real thing. |
| World size | One room, camera moves between fixed stations | Polish per part over square metres. A walk-around shop is several times the work for the same deck. |
| Cover art | Loaded at run time from the Cover Art Archive (MusicBrainz), with a generated sleeve as fallback. No cover images in the repo | Cover images belong to the labels wherever they come from. Spotify's own artwork may not be distorted or animated, so it stays inside the Spotify card. |
| One disc per album | Two sides, tracks split in half by running time | Double LPs would need a second disc and gatefold handling for no gain in the experience. |
| Animation | Own spring and sequence code, no GSAP | Everything must be interruptible and follow the simulation; springs are a few lines and testable. One dependency fewer. |
| Hosting, repo on GitHub, PR | Not done yet | Outward-facing. Waiting for the user. |

## The deck

An original modern direct-drive deck. Deck units are metres; its origin is the centre of the plinth's top surface, +X right, +Z towards the listener, +Y up. The platter turns clockwise seen from above.

| Part | Behaviour |
| --- | --- |
| Power button | Toggles power. On: LEDs and the strobe lamp fade in. Off: motor coasts down, LEDs fade, arm stays where it is. |
| Start/Stop | Only with power. Starts the motor (to speed in about 0.7 s) or brakes it (about 0.5 s). LED ring shows the state. |
| Speed 33 / 45 / 78 | Three keys with LEDs. A record sets its own speed when it lands on the platter. |
| Pitch fader | Drag, plus or minus 8 %. Centre has a detent and a green LED. Double-click recentres. |
| Platter and mat | Inertia: spins up, brakes, coasts. Strobe marks on the rim appear to stand still at exact speed and drift when the pitch is off. Dragging the record by hand turns the platter (scratch). |
| Tonearm | Swings on its pivot and lifts. Drag the headshell to move it; it rests on a clip. Tracks the groove inwards while playing, with a slight wobble from record warp. |
| Cue lever | Raises and lowers the arm with damped motion. |
| Counterweight, anti-skate dial | Decorative; they turn when the tip is changed. |
| Tips | Four styluses in a tray: Conical, Elliptical, MicroLine (all microgroove) and a 3-mil tip for 78s. Clicking one swaps it: the arm returns to its rest, the old tip slides off into the tray, the new one slides on. The choice is remembered. |
| Brush | A carbon-fibre brush on a stand. Clicking it starts the platter if needed, lowers the brush onto the record for two turns, sweeps the dust off and returns. Dust is visible as specks and is remembered per record. |
| Dust cover | Hinged, click to open or close, settles with a small bounce. Opens by itself before any action that needs access. |
| Target light | Pops up and lights the stylus when the arm is over the record. |
| Feet | Four damped feet; the deck gives slightly when the cover lands. |

### Rules that follow from the music source

A record is either a **Spotify record** (sealed sound) or a **house record** (our own audio).

| | House record | Spotify record |
| --- | --- | --- |
| Needle down | Sound starts where the stylus lands, exactly | We ask the Spotify card to play the track under the stylus, from the matching time |
| Start, stop, coast | Pitch rises and falls with the platter | Sound pauses when the platter drops below speed and resumes at speed |
| Speed keys and pitch fader | Really change the pitch | Locked at the record's speed. The key blinks, the fader springs back, and a hint says why |
| Scratching by hand | Audible, forwards and backwards | The record does not give: it wobbles and springs back |
| Tips | Each has its own tone; the wrong groove type sounds thin and noisy | A microgroove tip plays normally. The 78 tip will not lower onto an LP, with a hint |
| Dust | Crackle grows with dust; brushing removes it | Visible only |
| Amplifier | VU needles and speaker cones follow the real signal; volume knob works | Input lamp shows "Stream"; needles rest; volume is the device's |
| Our own sound effects | Always | Silent while Spotify is sounding (no overlapping) |

The Spotify card stays visible and unaltered in a corner whenever a Spotify record is on the deck (Widget Terms: displayed "in the form made available by Spotify, without alteration", never obscured). It works in both directions: pressing play or pause in the card makes the deck follow.

Without a Spotify sign-in in that browser the card plays clips of about 15 seconds per track (measured); signed in, it can play whole songs. The stylus position inside a track's band is the fraction of what is being played, so both cases look right.

## Records and sleeves

- A record lives in its **jacket**: front cover art, a generated back cover with the track list, a spine, and a paper inner sleeve. Shellac 78s live in plain paper sleeves with a cut-out that shows the label, as they really did.
- Picking a jacket from a crate pulls it out and holds it up to the camera. From there: play side A, play side B, turn the jacket over, or put it back.
- Playing: the inner sleeve slides out of the jacket, the record out of the sleeve, it turns flat and lands on the spindle. The jacket goes to a stand beside the deck while its record is on the platter.
- A record on the platter can be flipped to the other side or put away. Both first return the arm and stop the platter if needed.
- The label is generated (artist, title, side, speed), in the record's colours. The grooves show each track as a band.
- Crates are sorted by genre with dividers: Jazz, Rock, Indie, Pop, Electronic, Soul, Oldies and Shellac 78s. Flipping through them tilts the sleeves like a real crate.
- A divider is a clear frame the size of a sleeve with the genre on a tab that stands above the sleeves: it hides no cover, and its tab opens the genre at its first record (the way in to the 78s, whose sleeves are shorter than the LPs in front of them).
- The sleeve the pointer is on shows its cover, and the hint line names it. A click or a tap on the cover that shows pulls it out; on another sleeve it opens the crate there. A finger sliding over a crate flips one record for every bit it slides. A crate stays open while the pointer is anywhere within it (a tab or a sleeve moves away from under a still pointer when the crate opens there), while a jacket is in the hand or the hands are moving a record, and, when a finger opened it, while the view is still on the crates. Otherwise it falls shut: a moment after the mouse has left it, when the view changes, or when the hands come free. A sleeve that is still falling does not take the pointer, but a click on the cover that shows always pulls it.
- The same library is available as a plain list for keyboard and screen-reader users.

## The room and the camera

Sideboard, wall, wooden floor and rug, a window with a sky, a lamp that can be switched on and off, a plant, an amplifier with two VU meters and a volume knob, two speakers whose cones move. Dust floats in the light.

Camera stations: overview, deck, top view for placing the needle, stylus close-up, crate, jacket in hand. The camera flies between them with damped motion, drifts very slightly when idle and follows the pointer a little. With "reduce motion" set in the system it cuts instead of flying and the idle drift stops.

## Every case

| Case | What happens |
| --- | --- |
| First visit | A short entry screen ("Drop the needle"). The click also unlocks sound in the browser. |
| No record on the platter and the needle is lowered | The stylus lands on the mat with a dull thump (house sound), lifts again after a second, and a hint says to put a record on. |
| Needle lowered with the motor stopped | It rests on the record in silence. Starting the motor brings the sound in. |
| End of a side | The stylus runs into the run-out groove; after two turns the arm lifts, returns to its rest and the motor stops. |
| A second action while a hand animation is running | Queued if it makes sense after the first (for example "play side B" during a flip), otherwise ignored with a small shake of the part. Never two at once. |
| Record removed while playing | Arm lifts and returns, motor stops, then the record leaves. |
| Tip changed while playing | Arm returns first, then the swap. |
| Spotify cannot be reached, or its script is blocked | The deck still works mechanically. The hint line says Spotify is unreachable, with a Retry button in the hint itself; after a retry that works the music starts by itself. House records play normally. Nothing is ever written at the card's place: it would change size with the message. This warning and "Tap play on the Spotify card" come before every other hint, also with a crate open or a jacket in the hand. |
| The browser refuses to start Spotify without a tap on the card (Safari) | The needle stays down, and a hint points at the card: "Tap play on the Spotify card". As soon as it plays, the deck carries on. |
| The user presses play in the Spotify card with the arm at rest | The deck follows: motor starts, arm cues to that track and lowers. |
| Cover art does not load | It is asked for once more a few seconds later (the archive's redirects fail now and then). If that fails too, the generated sleeve stays. |
| No WebGPU | three.js falls back to WebGL2 by itself. With neither, a plain page lists the records with links to Spotify. |
| Tab hidden | Nothing is drawn, but time goes on: the deck and the sequencing of the music carry on, so the next track still starts. |
| Small or slow device | Quality steps down by itself (resolution, shadows, post-processing) until the frame rate holds. |
| A look or a level of quality used for the first time | The graphics driver has to build new shaders for everything in the room, which can take seconds. They are built in the background: the last picture stays, the deck and the music go on, a note says what is happening, and drawing starts again when they are ready. The same before the first frame. |
| Any screen, and above all a phone | The camera measures what the interface covers (buttons, cards, an open panel) and frames each view in the largest part of the screen that is left, so no part of the deck is under a button or the card. A hint has a slot of fixed size above the buttons and grows upward over the room: it never moves a button. |
| Phone on its side | The view chips go up beside the top buttons, the card (Spotify's compact size, 80 px) takes the bottom left and the actions the bottom right. |
| Upright phone | Top bar, room, hint, actions, view chips, card. Spotify's card keeps its full size (152 px). The card of a 78 is shortened ("Public domain (US)" for the licence sentence). On the narrowest phones (320 px) the chips and three actions still take one row each. |
| The small keys of the deck | Power, Start and the three speeds each answer on their whole stretch of the control strip, not only on the key. Every control is also in the Deck controls panel at full size. |
| Space after a click | A click or a tap leaves the focus on what it pressed; Space is then Start/Stop all the same. Only a control the keyboard moved to keeps Space for itself. |
| The dust cover is open and its lip out of view | A click on its pane shuts it, wherever no other part is behind the pointer. |
| Deep link `?record=<id>` | Opens with that jacket already in hand. It never starts sound without a click. |

## Data

No server and no database. The catalogue is a JSON file built by a script and committed: for each record its title, artist, year, genre, format, sides and tracks with durations, the Spotify album and track ids or the house audio files, the cover URL and three fallback colours. In the browser, `localStorage` keeps the chosen tip, dust per record, volume, look and quality.

House recordings carry their provenance (source URL, year of publication, performer) in `src/data/house.json` and are credited in the interface.

## What must keep working

- Every action on the deck has a keyboard path and a labelled control.
- Nothing plays before the first click.
- The Spotify card is never covered, resized below its minimum, hidden or styled.
- No sound of ours overlaps Spotify's.

## How we will see that it works

- Unit tests (Vitest) for the simulation (platter physics, arm geometry, groove layout, deck state machine, dust), the audio DSP core and both music sources (the Spotify one against a fake of its iFrame API that replays the events recorded from the real one).
- End-to-end tests (Playwright, real Chromium): enter, pick a house record, play it, change speed, brush, change tip, flip, put away; and the same path for a Spotify record against the fake API, with Spotify unreachable and Retry. On six screen sizes from a 320 px phone to an upright tablet: no part of the deck that takes a tap is off the screen or under the interface, also with a refusal of several lines showing.
- By hand in a real browser, with screenshots of each action: a house record end to end with sound, and a Spotify record against the real embed, signed out. Signed-in playback and Safari on an iPhone need the user.
- Frame rate on this Mac at each quality step.

Once it is live: the same hand check on the public URL, on a phone as well.
