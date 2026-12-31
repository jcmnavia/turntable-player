import {Box3, BoxGeometry, Group, Vector3, type Mesh} from 'three/webgpu';
import {STYLI, STYLUS_ORDER} from '../../sim/constants';
import type {StylusId} from '../../sim/types';
import {disc, roundedBox} from '../geo';
import type {BuildContext} from '../types';
import {legend} from './legend';
import {buildStylus} from './model';

export interface TipTrayModel {
  /** Origin at the centre of the tray's underside. */
  root: Group;
  /** The stylus standing in each place of the tray; hidden while it is fitted to the arm. */
  tips: Record<StylusId, Group>;
  /** Where each stylus stands, in the tray's own space. */
  places: Record<StylusId, [number, number, number]>;
  /** Invisible click targets, one over each place. */
  targets: Record<StylusId, Mesh>;
}

const SHORT: Record<StylusId, string> = {
  conical: 'CONICAL',
  elliptical: 'ELLIPTICAL',
  microline: 'MICROLINE',
  sp78: '78',
};

/** A little block with four pads: the three microgroove tips and the wide one for 78s. */
export function buildTipTray(ctx: BuildContext): TipTrayModel {
  const root = new Group();
  root.name = 'tipTray';
  const width = 0.136;
  const depth = 0.05;
  const height = 0.026;
  const block = ctx.part(roundedBox(width, height, depth, 0.004, 3), 'woodDark');
  block.position.y = height / 2;
  root.add(block);

  const tips = {} as Record<StylusId, Group>;
  const places = {} as Record<StylusId, [number, number, number]>;
  const targets = {} as Record<StylusId, Mesh>;

  STYLUS_ORDER.forEach((id, index) => {
    const x = (index - 1.5) * 0.031;
    const z = -0.006;
    const pad = ctx.part(disc(0.0115, 0.0016, 0.0004, 28), 'plate');
    pad.position.set(x, height, z);
    const ringColor = ctx.part(disc(0.0128, 0.0008, 0.0002, 28), 'key', {color: STYLI[id].color});
    ringColor.position.set(x, height, z);
    root.add(ringColor, pad);

    const tip = buildStylus(ctx, id);
    const place: [number, number, number] = [x, height + 0.0017, z];
    tip.position.set(...place);
    tip.rotation.y = Math.PI;
    root.add(tip);
    tips[id] = tip;
    places[id] = place;

    const text = legend(ctx, SHORT[id], 0.0034, '#e9e2d2');
    text.position.set(x, height + 0.0003, 0.016);
    root.add(text);

    // What answers a finger: this tip's stretch of the tray, flat, and the tip itself with
    // a little air round it. Nothing taller: it would hide the next tip from a view at a slant.
    const invisible = (geometry: BoxGeometry): Mesh => {
      const part = ctx.part(geometry, 'black');
      part.visible = false;
      part.castShadow = false;
      part.userData.target = true;
      return part;
    };
    const target = invisible(new BoxGeometry(0.029, 0.002, depth));
    target.position.set(x, height + 0.001, 0);
    const shape = new Box3().setFromObject(tip);
    const size = shape.getSize(new Vector3()).addScalar(0.002);
    const round = invisible(new BoxGeometry(size.x, size.y, size.z));
    round.position.copy(shape.getCenter(new Vector3())).sub(target.position);
    target.add(round);
    root.add(target);
    targets[id] = target;
  });

  return {root, tips, places, targets};
}
