import {BoxGeometry, Group, type Mesh} from 'three/webgpu';
import {cylinder, roundedBox} from '../geo';
import type {BuildContext} from '../types';

/** Length of the bristles: how high the handle rides above what is being brushed. */
export const BRISTLE = 0.012;

export interface BrushModel {
  /** The stand. Origin at the centre of its underside. */
  root: Group;
  /** The brush: origin on the line of the bristle tips, long axis along X. */
  brush: Group;
  /** Where the brush lies on the stand, in the stand's space. */
  home: [number, number, number];
  target: Mesh;
}

/** A carbon-fibre record brush lying on a small stand. */
export function buildBrush(ctx: BuildContext): BrushModel {
  const root = new Group();
  root.name = 'brushStand';
  const base = ctx.part(roundedBox(0.132, 0.008, 0.044, 0.003, 2), 'woodDark');
  base.position.y = 0.004;
  root.add(base);
  for (const side of [-1, 1]) {
    const post = ctx.part(cylinder(0.0028, 0.016, 12), 'brass');
    post.position.set(side * 0.05, 0.008, 0);
    const cradle = ctx.part(roundedBox(0.008, 0.004, 0.032, 0.0015, 2), 'rubber');
    cradle.position.set(side * 0.05, 0.026, 0);
    root.add(post, cradle);
  }

  const brush = new Group();
  brush.name = 'brush';
  const handle = ctx.part(roundedBox(0.118, 0.013, 0.027, 0.0045, 3), 'darkMetal');
  handle.position.y = BRISTLE + 0.0065;
  const stripe = ctx.part(roundedBox(0.118, 0.0026, 0.0275, 0.001, 1), 'accent');
  stripe.position.y = BRISTLE + 0.0025;
  brush.add(handle, stripe);
  for (const row of [-1, 1]) {
    // Each row is many flat tufts, so the brush reads as hair and not as a slab.
    for (let i = 0; i < 27; i++) {
      const tuft = ctx.part(new BoxGeometry(0.0034, BRISTLE, 0.0022), 'bristle');
      tuft.position.set(-0.052 + i * 0.004, BRISTLE / 2, row * 0.0062);
      tuft.rotation.z = ((i * 7) % 5) * 0.012 - 0.024;
      tuft.castShadow = false;
      brush.add(tuft);
    }
  }
  const home: [number, number, number] = [0, 0.028, 0];
  brush.position.set(...home);
  root.add(brush);

  const target = ctx.part(new BoxGeometry(0.14, 0.06, 0.06), 'black');
  target.visible = false;
  target.castShadow = false;
  target.userData.target = true;
  target.position.y = 0.03;
  root.add(target);

  return {root, brush, home, target};
}
