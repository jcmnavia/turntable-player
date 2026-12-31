import {type Object3D} from 'three/webgpu';
import type {BuildContext, ViewerParts} from '../types';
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
  if (pane) ctx.setLevel(pane as Parameters<BuildContext['setLevel']>[0], 0.35);
  return room.root;
}

let roomRoot: Object3D | null = null;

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
};
