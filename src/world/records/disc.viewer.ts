import {Group} from 'three/webgpu';
import {catalog} from '../../data/catalog';
import type {Pressing} from '../../data/types';
import {FORMATS} from '../../sim/constants';
import {layoutSide} from '../../sim/groove';
import {disc} from '../geo';
import {seeThrough} from '../look/pressing';
import type {ViewerParts} from '../types';
import {buildDisc, grooveTexture} from './disc';
import {grooveProfile} from './textures';

/** What the records of the catalogue are pressed in, each kind once. */
const IN_THE_CRATES = catalog.records.flatMap(({pressing}) => (pressing ? [pressing] : []));
/** No record has one yet, so the pattern would not be seen anywhere else. */
const SPLATTER: Pressing = {
  name: 'White vinyl with red splatter',
  color: '#e6e0d2',
  pattern: 'splatter',
  second: '#c8202a',
};

/** Black, then every pressing: rows of three, left to right. */
const PRESSED: (Pressing | undefined)[] = [undefined, ...IN_THE_CRATES, SPLATTER];
/** The see-through ones again, standing up behind, to look through. */
const UPRIGHT = IN_THE_CRATES.filter(seeThrough);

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
        const x = (index - (UPRIGHT.length - 1) / 2) * 0.36;
        root.position.set(x, 0.02 + FORMATS.lp12.outerRadius, -0.44);
        group.add(root);
      });
      return group;
    },
  },
};
