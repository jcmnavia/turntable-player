import {
  CircleGeometry,
  ClampToEdgeWrapping,
  DataTexture,
  Group,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  UnsignedByteType,
  type Mesh,
  type Texture,
} from 'three/webgpu';
import type {Pressing} from '../../data/types';
import {FORMATS} from '../../sim/constants';
import type {RecordFormat} from '../../sim/types';
import {lathe, polarRing} from '../geo';
import {seeThrough} from '../look/pressing';
import type {BuildContext} from '../types';

/** Radius of the spindle hole. */
const HOLE = 0.0037;

export interface DiscModel {
  /** Origin at the centre of the underside: put it on the mat and it lies flat. */
  root: Group;
  /**
   * Playing surfaces, the upper one first. Their material carries the groove profile. Both lie in
   * the record's own frame: the lower one is turned over in its geometry, not as a mesh.
   */
  surfaces: [Mesh, Mesh];
  /** Labels, the upper one first. */
  labels: [Mesh, Mesh];
  format: RecordFormat;
}

/** A groove profile (see `grooveProfile`) as a texture one texel wide. */
export function grooveTexture(profile: Uint8Array): DataTexture {
  const map = new DataTexture(profile, 1, profile.length, RedFormat, UnsignedByteType);
  map.minFilter = LinearFilter;
  map.magFilter = LinearFilter;
  map.wrapS = RepeatWrapping;
  map.wrapT = ClampToEdgeWrapping;
  map.needsUpdate = true;
  return map;
}

/**
 * A record: the body, a playing surface and a label on each face. `sides` gives each face its
 * groove texture and label art, upper face first. An LP is black unless `pressing` says otherwise;
 * a 78 is shellac whatever it says. A see-through LP has only its rim for a body, and casts the
 * shadow of its labels, and of its playing surfaces too when it is at most half clear.
 */
export function buildDisc(
  ctx: BuildContext,
  format: RecordFormat,
  sides: [{grooves?: Texture; label?: Texture}, {grooves?: Texture; label?: Texture}],
  labelColor: string,
  pressing?: Pressing,
): DiscModel {
  const spec = FORMATS[format];
  const slot = format === 'shellac10' ? 'shellac' : 'vinyl';
  const vinyl = slot === 'vinyl' ? pressing : undefined;
  const pressed = vinyl ? {pressing: vinyl} : {};
  const through = vinyl !== undefined && seeThrough(vinyl);
  const t = spec.thickness;
  const root = new Group();
  root.name = 'disc';

  const edge = 0.0005;
  const rim: [number, number][] = [
    [spec.outerRadius - edge, 0],
    [spec.outerRadius, t / 2],
    [spec.outerRadius - edge, t],
  ];
  // Through a see-through record, faces under the playing surfaces would show as a second layer,
  // and what lies under the labels is never seen: the rim is all there is of its body.
  const body = ctx.part(
    lathe(through ? rim : [[HOLE, 0], ...rim, [HOLE, t], [HOLE, 0]], 96),
    slot,
    pressed,
  );
  root.add(body);

  const makeSurface = (side: number): Mesh => {
    const ring = polarRing(spec.labelRadius, spec.outerRadius - edge, 192, 10);
    // Turned over here and not as a mesh, so that a pattern lies the same on both faces.
    if (side === 1) ring.rotateX(Math.PI);
    const surface = ctx.part(ring, slot, {grooves: sides[side].grooves, ...pressed});
    // A solid record's shadow is its body's. One that is mostly clear throws none but its labels'.
    surface.castShadow = through && (vinyl.clear ?? 0) <= 0.5;
    surface.position.y = side === 0 ? t + 0.00003 : -0.00003;
    surface.name = `surface:${side}`;
    return surface;
  };

  const makeLabel = (side: number): Mesh => {
    const art = sides[side].label;
    // Flat, with the art mapped straight across it.
    // Paper stuck on the record: it has no outline of its own, which would show through clear vinyl.
    const label = ctx.part(
      new CircleGeometry(spec.labelRadius, 64).rotateX(-Math.PI / 2),
      'paper',
      art ? {map: art, inkless: true} : {color: labelColor, inkless: true},
    );
    label.castShadow = through;
    // Through clear vinyl one label would throw its shadow on the other.
    label.receiveShadow = !through;
    if (side === 0) {
      label.position.y = t + 0.00006;
    } else {
      // Turned about Z, not X: side B then reads the right way up when the sleeve is turned over.
      label.rotation.z = Math.PI;
      label.position.y = -0.00006;
    }
    label.name = `label:${side}`;
    return label;
  };

  const surfaces: [Mesh, Mesh] = [makeSurface(0), makeSurface(1)];
  const labels: [Mesh, Mesh] = [makeLabel(0), makeLabel(1)];
  root.add(...surfaces, ...labels);
  return {root, surfaces, labels, format};
}
