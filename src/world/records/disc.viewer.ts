import {Group} from 'three/webgpu';
import type {Pressing} from '../../data/types';
import {FORMATS} from '../../sim/constants';
import {layoutSide} from '../../sim/groove';
import {disc} from '../geo';
import type {ViewerParts} from '../types';
import {buildDisc, grooveTexture} from './disc';
import {grooveProfile} from './textures';

const ORANGE: Pressing = {
  name: 'Neon orange vinyl',
  color: '#ff5412',
  pattern: 'plain',
  clear: 0.25,
};
const BLUE_SPLASH: Pressing = {
  name: 'Clear vinyl with a blue splash',
  color: '#e9f1f2',
  pattern: 'splash',
  second: '#2f8fd8',
  clear: 0.85,
};

/** One of each pattern, solid and clear, and black: two rows of three, left to right. */
const PRESSED: (Pressing | undefined)[] = [
  undefined,
  ORANGE,
  BLUE_SPLASH,
  {name: 'Gold and green marbled vinyl', color: '#a9862c', pattern: 'marble', second: '#4f7a1f'},
  {name: 'Brown marbled vinyl', color: '#7a3b14', pattern: 'marble', second: '#1c0d07'},
  {name: 'White vinyl with red splatter', color: '#f2efe8', pattern: 'splatter', second: '#c8202a'},
];
/** The two see-through ones again, standing up behind, to look through. */
const UPRIGHT = [BLUE_SPLASH, ORANGE];

const MAT = {radius: 0.16, height: 0.003};
const LABEL = '#e8e2d2';

export const parts: ViewerParts = {
  pressings: {
    kind: 'model',
    distance: 1.9,
    target: [0, 0.06, -0.12],
    build(ctx) {
      const group = new Group();
      const grooves = grooveTexture(
        grooveProfile(layoutSide('lp12', [200, 180, 240, 200, 220])).data,
      );
      const record = (pressing?: Pressing): Group =>
        buildDisc(ctx, 'lp12', [{grooves}, {grooves}], LABEL, pressing).root;

      PRESSED.forEach((pressing, index) => {
        const x = ((index % 3) - 1) * 0.34;
        const z = (Math.floor(index / 3) - 0.5) * 0.34;
        const mat = ctx.part(disc(MAT.radius, MAT.height), 'mat');
        mat.position.set(x, 0, z);
        const root = record(pressing);
        root.position.set(x, MAT.height, z);
        group.add(mat, root);
      });

      UPRIGHT.forEach((pressing, index) => {
        const root = record(pressing);
        // Side A to the front, the lowest point just off the floor.
        root.rotation.x = Math.PI / 2;
        root.position.set((index - 0.5) * 0.36, 0.02 + FORMATS.lp12.outerRadius, -0.44);
        group.add(root);
      });
      return group;
    },
  },
};
