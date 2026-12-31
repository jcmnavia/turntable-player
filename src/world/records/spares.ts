import {Group} from 'three/webgpu';
import type {CatalogRecord} from '../../data/types';
import {seeThrough} from '../look/pressing';
import {LAYOUT, type BuildContext} from '../types';
import {canvasTexture} from './canvas';
import {buildDisc, grooveTexture} from './disc';
import {DustSpecks} from './dust';

/** What two records have to share to be drawn by the same shaders. */
function kindOf({format, pressing}: CatalogRecord): string {
  if (format !== 'lp12' || !pressing) return format;
  return [format, pressing.pattern, seeThrough(pressing) ? 'clear' : 'solid'].join();
}

/**
 * One stand-in for every kind of record in the catalogue, with dust on one of them. A record is
 * only built when its jacket leaves the crate, and the first of each kind would have to wait for
 * its shaders in the middle of the hand-over. Give these to `World.keepReady`: they are drawn
 * behind the wall while a look is made ready, and never seen.
 */
export function buildSpares(ctx: BuildContext, records: readonly CatalogRecord[]): Group {
  const group = new Group();
  group.name = 'spares';
  const kinds = new Map<string, CatalogRecord>();
  for (const record of records) {
    if (!kinds.has(kindOf(record))) kinds.set(kindOf(record), record);
  }

  const face = {
    grooves: grooveTexture(new Uint8Array([255, 0])),
    label: canvasTexture(2, 2, () => {}),
  };
  let place = 0;
  for (const {format, pressing} of kinds.values()) {
    const disc = buildDisc(ctx, format, [face, face], '#000000', pressing);
    disc.root.position.x = (place++ - (kinds.size - 1) / 2) * 0.34;
    group.add(disc.root);
  }
  const dust = new DustSpecks(ctx, 'spare', 0, 'lp12');
  dust.setLevel(1);
  group.add(dust.mesh);

  group.position.set(0, 0.4, LAYOUT.wallZ - 0.6);
  return group;
}
