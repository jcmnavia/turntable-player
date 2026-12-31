import type {Mesh, Object3D} from 'three/webgpu';
import type {AmpModel, BuildContext, ViewerParts} from '../types';
import {buildAmp} from './amp';
import {buildRoom} from './room';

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

let roomRoot: Object3D | null = null;
let amp: AmpModel | null = null;

/** The amplifier switched on: meters and lamps lit. */
function litAmp(ctx: BuildContext): AmpModel {
  const model = buildAmp(ctx);
  const {meterLights, powerLamp, inputLamps} = model;
  for (const glow of [...meterLights, powerLamp, inputLamps.phono, inputLamps.stream]) {
    ctx.setLevel(glow, 1);
  }
  return model;
}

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
};
