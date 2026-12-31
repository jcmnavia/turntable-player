import {Group, type Mesh, type Object3D} from 'three/webgpu';
import {
  LAYOUT,
  type AmpModel,
  type BuildContext,
  type SpeakerModel,
  type ViewerParts,
} from '../types';
import {buildAmp} from './amp';
import {buildRoom} from './room';
import {buildSpeaker} from './speaker';

/** The viewer's own floor is at sideboard height and would cut through the room. */
function hideViewerFloor(root: Object3D | null): void {
  let scene = root;
  while (scene?.parent) scene = scene.parent;
  const floor = scene?.getObjectByName('viewer-floor');
  if (floor) floor.visible = false;
}

/** The room with its lamp on and daylight in the window. */
function litRoom(ctx: BuildContext): Object3D {
  const room = buildRoom(ctx);
  ctx.setLevel(room.lampBulb, 1);
  const pane = room.root.getObjectByName('windowPane');
  if (pane) ctx.setLevel(pane as Mesh, 0.35);
  return room.root;
}

/** The amplifier switched on: meters and lamps lit. */
function litAmp(ctx: BuildContext): AmpModel {
  const model = buildAmp(ctx);
  const {meterLights, powerLamp, inputLamps} = model;
  for (const glow of [...meterLights, powerLamp, inputLamps.phono, inputLamps.stream]) {
    ctx.setLevel(glow, 1);
  }
  return model;
}

let roomRoot: Object3D | null = null;
let amp: AmpModel | null = null;
let speaker: {model: SpeakerModel; restZ: number} | null = null;
let everything: Group | null = null;

export const parts: ViewerParts = {
  room: {
    kind: 'model',
    distance: 4.2,
    target: [0, 0.2, 0],
    build(ctx) {
      roomRoot = litRoom(ctx);
      return roomRoot;
    },
    animate() {
      hideViewerFloor(roomRoot);
    },
  },
  amp: {
    kind: 'model',
    distance: 0.9,
    build(ctx) {
      amp = litAmp(ctx);
      return amp.root;
    },
    animate(time) {
      amp?.needles.forEach((needle, i) => {
        needle.rotation.z = 0.6 * Math.sin(time * 1.7 + i * 0.8);
      });
      if (amp) amp.volumeKnob.rotation.z = 2.4 * Math.sin(time * 0.5);
    },
  },
  speaker: {
    kind: 'model',
    distance: 1.9,
    target: [0, 0.5, 0],
    build(ctx) {
      const model = buildSpeaker(ctx);
      speaker = {model, restZ: model.woofer.position.z};
      return model.root;
    },
    animate(time) {
      if (speaker) speaker.model.woofer.position.z = speaker.restZ + 0.003 * Math.sin(time * 12);
    },
  },
  roomAll: {
    kind: 'model',
    distance: 4.6,
    target: [0, 0.15, 0],
    build(ctx) {
      everything = new Group();
      const onBoard = litAmp(ctx).root;
      onBoard.position.set(LAYOUT.amp.x, 0, LAYOUT.amp.z);
      everything.add(litRoom(ctx), onBoard);
      for (const spot of LAYOUT.speakers) {
        const {root} = buildSpeaker(ctx);
        root.position.set(spot.x, LAYOUT.floorY, spot.z);
        everything.add(root);
      }
      return everything;
    },
    animate() {
      hideViewerFloor(everything);
    },
  },
};
