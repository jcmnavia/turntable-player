import {Group, SphereGeometry} from 'three/webgpu';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {disc, lathe, ring, roundedBox} from '../geo';
import type {BuildContext, SpeakerModel} from '../types';
import {panel, rectHole, roundHole} from './room';

/**
 * A two-way bookshelf speaker on its stand, built from code. Its origin is the centre of the
 * footprint on the floor; the baffle faces +Z.
 */

const CABINET = {width: 0.24, height: 0.42, depth: 0.3, wall: 0.01, bottom: 0.52};
const CABINET_Y = CABINET.bottom + CABINET.height / 2;
/** The opening in the cabinet's front, which the baffle fills. */
const BAFFLE = {width: 0.22, height: 0.4};
/** Z of the baffle's face, set in from the cabinet's front. */
const FACE = CABINET.depth / 2 - 0.012;
const BAFFLE_THICKNESS = 0.006;

const WOOFER_Y = CABINET.bottom + 0.13;
const TWEETER_Y = CABINET.bottom + 0.32;
const PORT = {x: -0.083, y: CABINET.bottom + 0.036, radius: 0.024, depth: 0.03};

/** A profile turned around the axis that points out of the baffle. */
function facing(profile: readonly (readonly [number, number])[], segments = 48) {
  return lathe(profile, segments).rotateX(Math.PI / 2);
}

function buildStand(ctx: BuildContext, root: Group): void {
  const base = ctx.part(roundedBox(0.26, 0.02, 0.3, 0.005), 'black');
  base.position.y = 0.01;
  const column = ctx.part(roundedBox(0.06, 0.481, 0.06, 0.008), 'black');
  column.position.y = 0.2595;
  const top = ctx.part(roundedBox(0.2, 0.01, 0.24, 0.003), 'black');
  top.position.y = 0.505;
  root.add(base, column, top);

  // The cabinet rests on four rubber pads.
  for (const x of [-0.08, 0.08]) {
    for (const z of [-0.095, 0.095]) {
      const pad = ctx.part(disc(0.012, CABINET.bottom - 0.51, 0.002, 24), 'rubber');
      pad.position.set(x, 0.51, z);
      root.add(pad);
    }
  }
}

function buildCabinet(ctx: BuildContext, root: Group): void {
  const {width, height, depth, wall} = CABINET;
  const bevel = 0.003;
  // The walls in one piece, lying along X for the grain and then stood up.
  const walls = panel(
    height,
    width,
    depth,
    [rectHole(height - 2 * wall, width - 2 * wall, bevel)],
    0.01,
    bevel,
  );
  const shell = ctx.part(toCreasedNormals(walls, 0.7), 'wood');
  shell.rotation.z = Math.PI / 2;
  shell.position.y = CABINET_Y;
  shell.name = 'cabinet';

  const back = ctx.part(roundedBox(height - wall, width - wall, 0.006, 0.002), 'wood');
  back.rotation.z = Math.PI / 2;
  back.position.set(0, CABINET_Y, -depth / 2 + 0.006);

  const baffle = ctx.part(
    panel(BAFFLE.width + 0.002, BAFFLE.height + 0.002, BAFFLE_THICKNESS, [
      roundHole(0, WOOFER_Y - CABINET_Y, 0.084),
      roundHole(PORT.x, PORT.y - CABINET_Y, PORT.radius),
    ]),
    'black',
  );
  baffle.position.set(0, CABINET_Y, FACE - BAFFLE_THICKNESS / 2);
  baffle.name = 'baffle';

  // The port: a blind tube going back from its hole in the baffle.
  const port = ctx.part(
    facing(
      [
        [PORT.radius + 0.001, 0],
        [PORT.radius + 0.001, -PORT.depth],
        [0, -PORT.depth],
      ],
      32,
    ),
    'black',
  );
  port.position.set(PORT.x, PORT.y, FACE);
  port.name = 'port';
  const lip = ctx.part(
    ring(PORT.radius + 0.0025, PORT.radius, 0.0025, 0.001, 32).rotateX(Math.PI / 2),
    'darkMetal',
  );
  lip.position.set(PORT.x, PORT.y, FACE);

  root.add(shell, back, baffle, port, lip);
}

function buildWoofer(ctx: BuildContext, root: Group): Group {
  const woofer = new Group();
  woofer.position.set(0, WOOFER_Y, FACE);

  // A shallow concave paper cone, a millimetre and a half thick.
  const cone = ctx.part(
    facing([
      [0, -0.0315],
      [0.024, -0.0315],
      [0.047, -0.0205],
      [0.064, -0.0115],
      [0.078, -0.0015],
      [0.078, 0],
      [0.062, -0.01],
      [0.045, -0.019],
      [0.022, -0.03],
      [0, -0.03],
    ]),
    'cone',
  );
  cone.name = 'cone';
  const cap = ctx.part(
    facing(
      [
        [0.026, -0.029],
        [0.023, -0.023],
        [0.015, -0.0188],
        [0, -0.0172],
      ],
      32,
    ),
    'black',
  );
  cap.name = 'dustCap';
  woofer.add(cone, cap);

  // Fixed to the baffle: a half-round surround and a trim ring.
  const surround = ctx.part(
    facing(
      Array.from({length: 9}, (_, i) => {
        const a = (i / 8) * Math.PI;
        return [0.085 + 0.007 * Math.cos(a), 0.007 * Math.sin(a)] as const;
      }),
    ),
    'rubber',
  );
  surround.name = 'surround';
  const trim = ctx.part(ring(0.1, 0.092, 0.005, 0.0018, 48).rotateX(Math.PI / 2), 'metal');
  trim.name = 'trim';
  for (const fixed of [surround, trim]) fixed.position.copy(woofer.position);

  root.add(woofer, surround, trim);
  return woofer;
}

export function buildSpeaker(ctx: BuildContext): SpeakerModel {
  const root = new Group();
  root.name = 'speaker';

  buildStand(ctx, root);
  buildCabinet(ctx, root);
  const woofer = buildWoofer(ctx, root);

  const faceplate = ctx.part(ring(0.04, 0.017, 0.004, 0.0018, 48).rotateX(Math.PI / 2), 'metal');
  faceplate.position.set(0, TWEETER_Y, FACE);
  const tweeter = ctx.part(
    new SphereGeometry(0.016, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 0.65),
    'fabric',
  );
  tweeter.position.set(0, TWEETER_Y, FACE);
  root.add(faceplate, tweeter);

  return {root, woofer, tweeter};
}
