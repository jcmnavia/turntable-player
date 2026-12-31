import {Group, SphereGeometry} from 'three/webgpu';
import {roundedBox} from '../geo';
import type {MaterialSlot, ViewerParts} from '../types';

const SLOTS: MaterialSlot[] = [
  'plinth',
  'plate',
  'platter',
  'mat',
  'rubber',
  'metal',
  'darkMetal',
  'chrome',
  'carbon',
  'accent',
  'key',
  'acrylic',
  'ink',
  'vinyl',
  'shellac',
  'paper',
  'card',
  'kraft',
  'wood',
  'woodDark',
  'wall',
  'floor',
  'rug',
  'fabric',
  'cone',
  'ceramic',
  'leaf',
  'brass',
  'bristle',
  'white',
  'black',
];

/** Every material slot as a ball and a block: the palette of a look at a glance. */
export const parts: ViewerParts = {
  swatches: {
    kind: 'model',
    distance: 1.5,
    target: [0, 0.08, 0],
    build(ctx) {
      const group = new Group();
      const columns = 8;
      SLOTS.forEach((slot, index) => {
        const x = ((index % columns) - (columns - 1) / 2) * 0.13;
        const z = (Math.floor(index / columns) - 1.5) * 0.16;
        const ball = ctx.part(new SphereGeometry(0.04, 48, 32), slot);
        ball.position.set(x, 0.09, z);
        const block = ctx.part(roundedBox(0.09, 0.03, 0.09, 0.006), slot);
        block.position.set(x, 0.015, z);
        group.add(ball, block);
      });
      const lamp = ctx.glow(new SphereGeometry(0.02, 24, 16), '#ffb347');
      lamp.position.set(0, 0.2, 0.3);
      ctx.setLevel(lamp, 1);
      group.add(lamp);
      return group;
    },
  },
};
