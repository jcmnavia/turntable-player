import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  type Mesh,
} from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {disc, roundedBox} from '../geo';
import type {AmpModel, BuildContext} from '../types';
import {panel, rectHole} from './room';

/**
 * The integrated amplifier, built from code: a black case with a satin front, two VU meters, a
 * big volume knob. Its origin is the centre of its underside; the front faces +Z.
 */

const WIDTH = 0.4;
const HEIGHT = 0.115;
const DEPTH = 0.3;
const FOOT = 0.008;
const PLATE = 0.006;
/** Z of the front panel's face. */
const FRONT = DEPTH / 2;
/** How far the vents stand proud of the case. */
const VENT = 0.0004;
const CASE = {height: HEIGHT - FOOT - VENT, depth: DEPTH - PLATE};
const CASE_Y = FOOT + CASE.height / 2;

const METER = {width: 0.078, height: 0.046, y: 0.076, x: [-0.142, -0.05]};
const NEEDLE_LENGTH = 0.036;

/** A disc standing on the front panel, its axis along +Z. */
function boss(radius: number, height: number, bevel: number, segments = 32) {
  return disc(radius, height, bevel, segments).rotateX(Math.PI / 2);
}

function buildCase(ctx: BuildContext, root: Group): void {
  const shell = ctx.part(roundedBox(WIDTH, CASE.height, CASE.depth, 0.006), 'darkMetal');
  shell.position.set(0, CASE_Y, -PLATE / 2);
  const plate = ctx.part(roundedBox(WIDTH, CASE.height, PLATE, 0.0025), 'metal');
  plate.position.set(0, CASE_Y, FRONT - PLATE / 2);
  plate.name = 'panel';
  root.add(shell, plate);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // A millimetre of each foot is buried in the case.
      const foot = ctx.part(disc(0.016, FOOT + 0.001, 0.002, 24), 'rubber');
      foot.position.set(sx * 0.17, 0, sz * 0.115);
      root.add(foot);
    }
  }

  for (let i = 0; i < 12; i++) {
    const vent = ctx.part(new BoxGeometry(0.007, 2 * VENT, 0.13), 'black');
    vent.position.set(-0.11 + i * 0.02, FOOT + CASE.height, -0.04);
    vent.name = 'vent';
    root.add(vent);
  }
}

function buildMeter(ctx: BuildContext, root: Group, x: number): {light: Mesh; needle: Group} {
  const {width, height, y} = METER;
  const bezel = ctx.part(
    panel(width + 0.008, height + 0.008, 0.004, [rectHole(width, height)]),
    'black',
  );
  bezel.position.set(x, y, FRONT + 0.002);

  const faceZ = FRONT + 0.0005;
  const light = ctx.glow(new PlaneGeometry(width, height), '#ffb347');
  light.position.set(x, y, faceZ);
  root.add(bezel, light);

  const bottom = y - height / 2;
  for (const angle of [-0.6, -0.2, 0.2, 0.6]) {
    const tick = ctx.part(new BoxGeometry(0.0011, 0.005, 0.0002), 'black');
    const radius = NEEDLE_LENGTH + 0.002;
    tick.position.set(
      x + Math.sin(angle) * radius,
      bottom + Math.cos(angle) * radius,
      faceZ + 0.00015,
    );
    tick.rotation.z = -angle;
    root.add(tick);
  }

  // The holder is turned to face the panel, so that a rising `rotation.z` swings the needle
  // from left to right, as a meter does.
  const holder = new Group();
  holder.position.set(x, bottom, faceZ + 0.001);
  holder.rotation.y = Math.PI;
  const needle = new Group();
  needle.rotation.z = -0.6;
  const bar = new BoxGeometry(0.0013, NEEDLE_LENGTH, 0.0004).translate(0, NEEDLE_LENGTH / 2, 0);
  needle.add(ctx.part(bar, 'black'));
  holder.add(needle);
  root.add(holder);

  return {light, needle};
}

function buildVolume(ctx: BuildContext): Group {
  const knob = new Group();
  knob.position.set(0.135, 0.062, FRONT);
  knob.rotation.z = -2.4;

  const radius = 0.028;
  const body = ctx.part(boss(radius, 0.024, 0.0015, 48), 'metal');
  const ridges = Array.from({length: 36}, (_, i) =>
    new BoxGeometry(0.0022, 0.0018, 0.017)
      .translate(0, radius, 0.0105)
      .rotateZ((i / 36) * Math.PI * 2),
  );
  const knurl = ctx.part(mergeGeometries(ridges), 'metal');
  const pointer = ctx.part(new BoxGeometry(0.0022, 0.014, 0.0006), 'white');
  pointer.position.set(0, 0.0175, 0.0243);
  pointer.name = 'pointer';
  knob.add(body, knurl, pointer);
  return knob;
}

function buildSwitches(ctx: BuildContext, root: Group): void {
  const selector = ctx.part(boss(0.013, 0.016, 0.0015), 'metal');
  selector.position.set(0.06, 0.046, FRONT);
  root.add(selector);

  const stick = mergeGeometries([
    new CylinderGeometry(0.0016, 0.0016, 0.009, 12).translate(0, 0.0045, 0),
    new SphereGeometry(0.0025, 12, 8).translate(0, 0.009, 0),
  ]).rotateX(Math.PI / 2);
  for (const x of [-0.118, -0.096, -0.074]) {
    const base = ctx.part(boss(0.0065, 0.002, 0.0005, 24), 'black');
    base.position.set(x, 0.03, FRONT);
    const lever = ctx.part(stick.clone(), 'chrome');
    lever.position.set(x, 0.03, FRONT + 0.0015);
    lever.rotation.x = -0.7;
    root.add(base, lever);
  }
}

function lamp(ctx: BuildContext, color: string, x: number, y: number): Mesh {
  const glow = ctx.glow(boss(0.003, 0.0012, 0.0004, 16), color);
  glow.position.set(x, y, FRONT);
  return glow;
}

export function buildAmp(ctx: BuildContext): AmpModel {
  const root = new Group();
  root.name = 'amp';

  buildCase(ctx, root);
  const left = buildMeter(ctx, root, METER.x[0]);
  const right = buildMeter(ctx, root, METER.x[1]);
  const volumeKnob = buildVolume(ctx);
  buildSwitches(ctx, root);

  const powerLamp = lamp(ctx, '#ff5a1f', -0.178, 0.026);
  const inputLamps = {
    phono: lamp(ctx, '#ffb347', 0.045, 0.08),
    stream: lamp(ctx, '#ffb347', 0.075, 0.08),
  };

  const anchor = new Object3D();
  anchor.name = 'anchor:meters';
  anchor.position.set((METER.x[0] + METER.x[1]) / 2, METER.y, FRONT + 0.05);
  root.add(volumeKnob, powerLamp, inputLamps.phono, inputLamps.stream, anchor);

  return {
    root,
    needles: [left.needle, right.needle],
    meterLights: [left.light, right.light],
    volumeKnob,
    powerLamp,
    inputLamps,
  };
}
