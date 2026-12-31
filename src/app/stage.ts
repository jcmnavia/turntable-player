import type {Mesh} from 'three/webgpu';
import type {CatalogRecord} from '../data/types';
import {buildBrush, type BrushModel} from '../world/deck/brush';
import {buildDeck, type DeckModel} from '../world/deck/model';
import {buildTipTray, type TipTrayModel} from '../world/deck/tips';
import {DeckView} from '../world/deck/view';
import {CoverLoader} from '../world/records/covers';
import {buildCrates, Riffle, type CratesModel} from '../world/records/crates';
import {buildSpares} from '../world/records/spares';
import {buildAmp} from '../world/room/amp';
import {buildRoom} from '../world/room/room';
import {buildSpeaker} from '../world/room/speaker';
import {
  LAYOUT,
  type AmpModel,
  type BuildContext,
  type RoomModel,
  type SpeakerModel,
} from '../world/types';
import type {World} from '../world/World';

/** Everything standing in the room, built and in its place. */
export interface Stage {
  ctx: BuildContext;
  deck: DeckModel;
  deckView: DeckView;
  tray: TipTrayModel;
  brush: BrushModel;
  crates: CratesModel;
  riffle: Riffle;
  room: RoomModel;
  windowPane: Mesh | null;
  amp: AmpModel;
  speakers: [SpeakerModel, SpeakerModel];
  /** Where a woofer sits at rest, along its own Z. */
  wooferRest: number;
  covers: CoverLoader;
}

export function buildStage(world: World, records: readonly CatalogRecord[]): Stage {
  const {ctx, scene} = world;

  const room = buildRoom(ctx);
  scene.add(room.root);

  const deck = buildDeck(ctx);
  deck.root.position.set(LAYOUT.deck.x, LAYOUT.deck.y, LAYOUT.deck.z);
  scene.add(deck.root);

  const tray = buildTipTray(ctx);
  tray.root.position.set(LAYOUT.tipTray.x, 0, LAYOUT.tipTray.z);
  scene.add(tray.root);

  const brush = buildBrush(ctx);
  brush.root.position.set(LAYOUT.brushStand.x, 0, LAYOUT.brushStand.z);
  brush.root.rotation.y = Math.PI / 2;
  scene.add(brush.root);

  const crates = buildCrates(ctx, records);
  scene.add(crates.root);
  // A record is built when its jacket is pulled: its shaders are made ready here, ahead of that.
  world.keepReady(buildSpares(ctx, records));

  const amp = buildAmp(ctx);
  amp.root.position.set(LAYOUT.amp.x, 0, LAYOUT.amp.z);
  scene.add(amp.root);

  const speakers = LAYOUT.speakers.map((place, index) => {
    const speaker = buildSpeaker(ctx);
    speaker.root.position.set(place.x, LAYOUT.floorY, place.z);
    // Toed in a little towards the listener.
    speaker.root.rotation.y = index === 0 ? 0.16 : -0.16;
    scene.add(speaker.root);
    return speaker;
  }) as [SpeakerModel, SpeakerModel];

  return {
    ctx,
    deck,
    deckView: new DeckView(deck, ctx),
    tray,
    brush,
    crates,
    riffle: new Riffle(crates),
    room,
    windowPane: (room.root.getObjectByName('windowPane') as Mesh | undefined) ?? null,
    amp,
    speakers,
    wooferRest: speakers[0].woofer.position.z,
    covers: new CoverLoader(),
  };
}
