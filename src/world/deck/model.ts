import {
  BoxGeometry,
  Group,
  Object3D,
  SphereGeometry,
  type BufferGeometry,
  type Mesh,
} from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {DECK, PITCH_RANGE, SPEEDS, STYLI, STYLUS_ORDER, surfaceY} from '../../sim/constants';
import type {Speed, StylusId} from '../../sim/types';
import {cone, cylinder, disc, lathe, ring, roundedBox, slab, tube} from '../geo';
import type {BuildContext} from '../types';
import {legend} from './legend';

/**
 * The turntable, built from code. An original design: a pale lacquered plinth with a control
 * strip along its front, a dark machined platter, a straight carbon arm with an offset
 * headshell, a clear cover. Everything is in deck coordinates (see `DECK`).
 */

const {plinth, spindle, platter, arm} = DECK;

/** Z of the control strip that runs along the front of the plinth. */
const STRIP_Z = 0.183;
/** The Start key, and how far either side of its middle it answers a fingertip. */
const START_KEY = {x: -0.146, reach: 0.03};
/** The speed keys: the first one's place across the deck, and the step to the next. */
const SPEED_KEYS = {first: -0.093, apart: 0.0235};
/**
 * A key's stretch of the strip that answers a fingertip: front to back the strip and a little
 * over, and no higher than the keys themselves.
 */
const KEY_REACH = {depth: 0.036, height: 0.003};
/** Ends of the pitch fader's travel on the strip: -8 % at `min`, +8 % at `max`. */
export const PITCH_TRACK = {min: 0.04, max: 0.17, z: STRIP_Z};
/** How far the cover swings open, radians. */
export const COVER_OPEN = 1.12;
/** Angle of the headshell to the line from pivot to stylus, so the cartridge sits along the groove. */
const OFFSET_ANGLE = -0.37;
/** Height of the stylus tip relative to the pivot axis when the arm lies level on an LP. */
export const TIP_DROP = surfaceY('lp12') - arm.pivotY;
/** Height of the stylus tip above the plinth while the arm sits in its rest. */
export const REST_TIP_Y = surfaceY('lp12') + 0.012;
/** How far a key travels when pressed, metres. */
export const KEY_TRAVEL = 0.0014;

export interface DeckModel {
  /** The deck's origin: centre of the plinth top. */
  root: Group;
  /** Everything that rests on the feet; it dips a little when the cover lands. */
  body: Group;
  /** Turns about Y: `rotation.y = -angle`. */
  platter: Group;
  /** The strobe marks on the platter's rim, a child of the platter. */
  ticks: Object3D;
  /** Where a record lies: origin on the mat's top, a child of the platter. */
  seat: Object3D;
  /** Swings about Y: `rotation.y = -yaw`. */
  armYaw: Group;
  /** Tilts about X: negative lifts the stylus. */
  armPitch: Group;
  /** At the stylus tip, turned by the offset angle. Holds the cartridge and the styluses. */
  headshell: Group;
  /** The four stylus assemblies on the cartridge; one is visible. */
  styli: Record<StylusId, Group>;
  counterweight: Object3D;
  antiskate: Object3D;
  /** Tilts about X between `CUE_DOWN` and `CUE_UP`. */
  cueLever: Object3D;
  /** The pad under the arm tube; moves along Y. */
  lifter: Object3D;
  /** The latch of the arm rest; swings about Z. */
  restClip: Object3D;
  /** Swings about X: `rotation.x = -angle`. */
  cover: Group;
  keys: {power: Object3D; start: Object3D; speed: Record<Speed, Object3D>};
  leds: {
    power: Mesh;
    start: Mesh;
    speed: Record<Speed, Mesh>;
    pitchZero: Mesh;
    strobe: Mesh;
    target: Mesh;
  };
  /** Slides along X between `PITCH_TRACK.min` and `.max`. */
  pitchKnob: Object3D;
  /** Rises along Y by up to `TARGET_RISE`. */
  targetLight: Object3D;
  /** Bigger, invisible click targets for the small parts, each a child of its part. */
  targets: {
    headshell: Mesh;
    cueLever: Mesh;
    pitch: Mesh;
    platter: Mesh;
    cover: Mesh;
    tips: Mesh;
  };
}

export const CUE_UP = -0.5;
export const CUE_DOWN = 0.3;
export const TARGET_RISE = 0.02;
/** Height of the lifter pad's top when down and when up. */
export const LIFTER_Y = {down: 0.0405, up: 0.0452};

function at<T extends Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

/** An invisible box that still catches the pointer. */
function target(geometry: BufferGeometry, ctx: BuildContext): Mesh {
  const mesh = ctx.part(geometry, 'black');
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.target = true;
  return mesh;
}

function buildBody(ctx: BuildContext, body: Group): void {
  const h = plinth.height;
  const shell = ctx.part(
    slab(plinth.width, plinth.depth, h, plinth.cornerRadius, 0.0035),
    'plinth',
  );
  shell.name = 'plinth';
  body.add(shell);

  // A dark base set in from the edges, so the plinth seems to float.
  const base = ctx.part(
    roundedBox(plinth.width - 0.03, 0.008, plinth.depth - 0.03, 0.003),
    'darkMetal',
  );
  base.position.y = -h - 0.004;
  body.add(base);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const foot = new Group();
      const cup = ctx.part(disc(0.027, 0.006, 0.001, 40), 'metal');
      cup.position.y = -0.006;
      const pad = ctx.part(disc(0.023, 0.01, 0.002, 40), 'rubber');
      pad.position.y = -0.016;
      foot.add(cup, pad);
      body.add(at(foot, sx * (plinth.width / 2 - 0.045), -h, sz * (plinth.depth / 2 - 0.045)));
    }
  }

  // The well the platter turns in: a dark ring so the gap under the platter reads as depth.
  const well = ctx.part(
    ring(platter.radius + 0.004, platter.radius - 0.02, 0.0008, 0.0002, 96),
    'black',
  );
  body.add(at(well, spindle.x, 0.0001, spindle.z));
}

function buildPlatter(ctx: BuildContext): {
  group: Group;
  ticks: Object3D;
  seat: Object3D;
  hit: Mesh;
} {
  const group = new Group();
  group.name = 'platter';
  const R = platter.radius;
  const H = platter.height;

  const body = ctx.part(
    lathe(
      [
        [0, 0.0012],
        [R - 0.0006, 0.0012],
        [R, 0.0018],
        [R, H - 0.0056],
        [R - 0.0032, H - 0.0022],
        [R - 0.0052, H],
        [0, H],
      ],
      128,
    ),
    'platter',
  );
  group.add(body);

  // Strobe marks: 180 fine bars standing on the rim.
  const bars: BufferGeometry[] = [];
  const count = 180;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const bar = new BoxGeometry(0.0013, 0.0078, 0.0007);
    bar.rotateY(-a + Math.PI / 2);
    bar.translate(Math.cos(a) * (R + 0.0001), 0.0088, Math.sin(a) * (R + 0.0001));
    bars.push(bar);
  }
  const ticks = ctx.part(mergeGeometries(bars), 'metal');
  ticks.castShadow = false;
  ticks.name = 'ticks';
  group.add(ticks);

  const mat = ctx.part(disc(0.1475, platter.matThickness, 0.0008, 96), 'mat');
  mat.position.y = H;
  mat.castShadow = false;
  group.add(mat);

  const pin = ctx.part(
    lathe(
      [
        [0, 0],
        [0.0036, 0],
        [0.0036, 0.0125],
        [0.003, 0.0148],
        [0.0016, 0.0159],
        [0, 0.0162],
      ],
      24,
    ),
    'chrome',
  );
  pin.position.y = H + platter.matThickness - 0.0005;
  group.add(pin);

  const seat = new Object3D();
  seat.position.y = H + platter.matThickness;
  seat.name = 'seat';
  group.add(seat);

  const hit = target(cylinder(R, 0.012, 32), ctx);
  hit.position.y = H + platter.matThickness - 0.004;
  group.add(hit);

  return {group, ticks, seat, hit};
}

/** One stylus assembly, its tip at the origin pointing down. The same model sits on the cartridge and in the tray. */
export function buildStylus(ctx: BuildContext, id: StylusId): Group {
  const spec = STYLI[id];
  const wide = spec.groove === 'coarse';
  const group = new Group();
  group.name = `stylus:${id}`;

  // The coloured grip that slides onto the cartridge body.
  const grip = ctx.part(roundedBox(wide ? 0.0148 : 0.013, 0.0052, 0.0112, 0.0012, 2), 'key', {
    color: spec.color,
  });
  grip.position.set(0, 0.0048, -0.0012);
  group.add(grip);

  // A sloped nose that guards the cantilever.
  const nose = ctx.part(roundedBox(wide ? 0.0105 : 0.009, 0.0026, 0.006, 0.0008, 2), 'key', {
    color: spec.color,
  });
  nose.position.set(0, 0.0034, 0.0056);
  nose.rotation.x = 0.45;
  group.add(nose);

  const cantilever = ctx.part(
    tube(
      [
        [0, 0.0034, -0.0036],
        [0, 0.0009, 0.0002],
      ],
      wide ? 0.00042 : 0.0003,
      8,
      1,
    ),
    'chrome',
  );
  group.add(cantilever);

  const tip = ctx.part(cone(0.00002, wide ? 0.00055 : 0.00038, 0.0011, 10), 'chrome');
  tip.position.y = 0;
  group.add(tip);

  return group;
}

function buildArm(ctx: BuildContext): {
  yaw: Group;
  pitch: Group;
  headshell: Group;
  styli: Record<StylusId, Group>;
  counterweight: Object3D;
  hit: Mesh;
  tipsHit: Mesh;
} {
  const yaw = new Group();
  yaw.name = 'armYaw';
  yaw.position.set(arm.pivot.x, arm.pivotY, arm.pivot.z);

  // The yoke turns with the arm; the bearing block between its cheeks tilts with it.
  for (const side of [-1, 1]) {
    const cheek = ctx.part(roundedBox(0.005, 0.026, 0.026, 0.0016, 2), 'darkMetal');
    cheek.position.set(side * 0.0145, -0.002, 0);
    const cap = ctx.part(disc(0.0052, 0.0016, 0.0004, 24), 'chrome');
    cap.rotation.z = -side * (Math.PI / 2);
    cap.position.set(side * 0.017, 0, 0);
    yaw.add(cheek, cap);
  }
  const bridge = ctx.part(roundedBox(0.034, 0.005, 0.026, 0.0016, 2), 'darkMetal');
  bridge.position.set(0, -0.0145, 0);
  yaw.add(bridge);

  const pitch = new Group();
  pitch.name = 'armPitch';
  yaw.add(pitch);

  const block = ctx.part(roundedBox(0.02, 0.017, 0.021, 0.003, 3), 'metal');
  pitch.add(block);

  // Where the stylus tip is, and where the tube has to end to meet the angled headshell.
  const tip = {x: 0, y: TIP_DROP, z: arm.length};
  const collarBack = 0.04;
  const collar = {
    x: tip.x - collarBack * Math.sin(OFFSET_ANGLE),
    y: tip.y + 0.0192,
    z: tip.z - collarBack * Math.cos(OFFSET_ANGLE),
  };
  const reach = Math.hypot(collar.x, collar.y, collar.z);
  const dir = {x: collar.x / reach, y: collar.y / reach, z: collar.z / reach};

  const wand = ctx.part(
    tube(
      [
        [-dir.x * 0.012, -dir.y * 0.012, -dir.z * 0.012],
        [collar.x, collar.y, collar.z],
      ],
      0.0046,
      20,
      1,
    ),
    'carbon',
  );
  pitch.add(wand);

  const stub = ctx.part(
    tube(
      [
        [-dir.x * 0.078, -dir.y * 0.078, -dir.z * 0.078],
        [-dir.x * 0.008, -dir.y * 0.008, -dir.z * 0.008],
      ],
      0.0036,
      16,
      1,
    ),
    'metal',
  );
  pitch.add(stub);

  // Counterweight: a turned weight with a black dial ring, sliding on the stub.
  const counterweight = new Group();
  counterweight.name = 'counterweight';
  const weight = ctx.part(
    lathe(
      [
        [0.0036, -0.016],
        [0.0148, -0.016],
        [0.0162, -0.0145],
        [0.0162, 0.0145],
        [0.0148, 0.016],
        [0.0036, 0.016],
      ],
      48,
    ).rotateX(Math.PI / 2),
    'metal',
  );
  const dial = ctx.part(ring(0.0166, 0.0036, 0.005, 0.0006, 48).rotateX(Math.PI / 2), 'black');
  dial.position.z = 0.021;
  const dialMark = ctx.part(new BoxGeometry(0.0012, 0.0008, 0.004), 'white');
  dialMark.position.set(0, 0.0166, 0.0185);
  counterweight.add(weight, dial, dialMark);
  counterweight.position.set(-dir.x * 0.05, -dir.y * 0.05, -dir.z * 0.05);
  counterweight.rotation.set(Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0, 'YXZ');
  pitch.add(counterweight);

  // Headshell: at the stylus tip, turned to lie along the groove.
  const headshell = new Group();
  headshell.name = 'headshell';
  headshell.position.set(tip.x, tip.y, tip.z);
  headshell.rotation.y = OFFSET_ANGLE;
  pitch.add(headshell);

  const plate = ctx.part(roundedBox(0.0205, 0.0024, 0.046, 0.0011, 2), 'accent');
  plate.position.set(0, 0.0186, -0.0145);
  headshell.add(plate);

  const neck = ctx.part(disc(0.0062, 0.009, 0.0008, 24).rotateX(Math.PI / 2), 'metal');
  neck.position.set(0, 0.0192, -collarBack + 0.002);
  headshell.add(neck);

  const lift = ctx.part(
    tube(
      [
        [0.009, 0.0186, 0.002],
        [0.02, 0.0188, 0.005],
        [0.029, 0.0235, 0.0065],
        [0.034, 0.0262, 0.007],
      ],
      0.0011,
      8,
      16,
    ),
    'metal',
  );
  headshell.add(lift);

  const cartridge = ctx.part(roundedBox(0.0165, 0.0102, 0.021, 0.0014, 2), 'black');
  cartridge.position.set(0, 0.0123, -0.0062);
  headshell.add(cartridge);
  for (const side of [-1, 1]) {
    const screw = ctx.part(disc(0.0017, 0.0009, 0.0002, 12), 'chrome');
    screw.position.set(side * 0.0055, 0.0198, -0.008);
    headshell.add(screw);
  }

  const styli = {} as Record<StylusId, Group>;
  for (const id of STYLUS_ORDER) {
    const stylus = buildStylus(ctx, id);
    stylus.visible = false;
    styli[id] = stylus;
    headshell.add(stylus);
  }

  const hit = target(new BoxGeometry(0.06, 0.04, 0.07), ctx);
  hit.position.set(0.008, 0.014, -0.012);
  headshell.add(hit);

  const tipsHit = target(new BoxGeometry(0.02, 0.012, 0.018), ctx);
  tipsHit.position.set(0, 0.004, 0);
  headshell.add(tipsHit);

  return {yaw, pitch, headshell, styli, counterweight, hit, tipsHit};
}

function buildArmBase(ctx: BuildContext, body: Group): {antiskate: Object3D} {
  const base = new Group();
  base.position.set(arm.pivot.x, 0, arm.pivot.z);
  const foot = ctx.part(disc(0.035, 0.005, 0.0012, 64), 'darkMetal');
  const collar = ctx.part(
    lathe(
      [
        [0, 0.005],
        [0.0215, 0.005],
        [0.0215, 0.013],
        [0.0195, 0.015],
        [0, 0.015],
      ],
      48,
    ),
    'metal',
  );
  const tower = ctx.part(cylinder(0.0135, 0.022, 40), 'darkMetal');
  tower.position.y = 0.015;
  base.add(foot, collar, tower);

  const antiskate = new Group();
  const knob = ctx.part(disc(0.0085, 0.007, 0.001, 32), 'darkMetal');
  const mark = ctx.part(new BoxGeometry(0.001, 0.0006, 0.006), 'white');
  mark.position.set(0, 0.0071, 0.0035);
  antiskate.add(knob, mark);
  antiskate.position.set(0.024, 0.005, -0.019);
  antiskate.name = 'antiskate';
  base.add(antiskate);
  body.add(base);
  return {antiskate};
}

function buildRest(ctx: BuildContext, body: Group): {clip: Object3D} {
  // Where the tube crosses the rest, 0.144 m along the arm when it sits at `restYaw`.
  const rest = new Group();
  rest.position.set(0.1646, 0, 0.0492);
  const seatY = 0.0498;
  const foot = ctx.part(disc(0.009, 0.003, 0.0008, 32), 'darkMetal');
  const post = ctx.part(cylinder(0.0034, seatY - 0.005, 20), 'metal');
  post.position.y = 0.003;
  const cradle = new Group();
  cradle.position.y = seatY;
  const bed = ctx.part(roundedBox(0.016, 0.004, 0.009, 0.0012, 2), 'rubber');
  bed.position.y = -0.002;
  cradle.add(bed);
  for (const side of [-1, 1]) {
    const horn = ctx.part(roundedBox(0.003, 0.011, 0.009, 0.001, 2), 'rubber');
    horn.position.set(side * 0.0068, 0.0035, 0);
    cradle.add(horn);
  }
  const clip = new Group();
  clip.position.set(-0.0068, 0.0092, 0);
  const latch = ctx.part(roundedBox(0.0148, 0.0018, 0.005, 0.0006, 2), 'metal');
  latch.position.set(0.0068, 0, 0);
  clip.add(latch);
  clip.name = 'restClip';
  cradle.add(clip);
  rest.add(foot, post, cradle);
  body.add(rest);
  return {clip};
}

function buildCue(ctx: BuildContext, body: Group): {lever: Object3D; lifter: Object3D; hit: Mesh} {
  const mount = new Group();
  mount.position.set(0.207, 0, -0.04);
  const block = ctx.part(roundedBox(0.016, 0.011, 0.024, 0.002, 2), 'darkMetal');
  block.position.y = 0.0055;
  mount.add(block);

  const lever = new Group();
  lever.position.set(0, 0.0095, 0.002);
  const shaft = ctx.part(
    tube(
      [
        [0, 0, 0],
        [0, 0.004, 0.02],
        [0, 0.007, 0.033],
      ],
      0.0017,
      10,
      8,
    ),
    'metal',
  );
  const knob = ctx.part(new SphereGeometry(0.0052, 24, 16), 'key');
  knob.position.set(0, 0.0074, 0.0345);
  lever.add(shaft, knob);
  lever.rotation.x = CUE_UP;
  lever.name = 'cueLever';
  mount.add(lever);

  const hit = target(new BoxGeometry(0.03, 0.04, 0.06), ctx);
  hit.position.set(0, 0.016, 0.014);
  mount.add(hit);
  body.add(mount);

  // The lifter: a curved rubber rail under the tube, 5 cm from the pivot, on two posts.
  const lifter = new Group();
  lifter.name = 'lifter';
  const railRadius = 0.05;
  const points: [number, number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const yaw = -0.04 + (i / 14) * 1.04;
    points.push([
      arm.pivot.x - Math.sin(yaw) * railRadius,
      0,
      arm.pivot.z + Math.cos(yaw) * railRadius,
    ]);
  }
  const rail = ctx.part(tube(points, 0.0021, 10, 40), 'rubber');
  rail.position.y = -0.0021;
  lifter.add(rail);
  for (const index of [2, 12]) {
    const [x, , z] = points[index];
    const leg = ctx.part(cylinder(0.0016, 0.03, 10), 'metal');
    leg.position.set(x, -0.0321, z);
    lifter.add(leg);
  }
  lifter.position.y = LIFTER_Y.up;
  body.add(lifter);

  return {lever, lifter, hit};
}

function buildControls(
  ctx: BuildContext,
  body: Group,
): Pick<DeckModel, 'keys' | 'pitchKnob' | 'targetLight'> & {
  leds: DeckModel['leds'];
  pitchHit: Mesh;
} {
  const strip = ctx.part(roundedBox(plinth.width - 0.03, 0.0016, 0.03, 0.0006, 2), 'plate');
  strip.position.set(0, 0.0002, STRIP_Z);
  strip.castShadow = false;
  body.add(strip);
  const top = 0.001;

  const led = (color: string, x: number, z: number, r = 0.0016): Mesh => {
    const lamp = ctx.glow(disc(r, 0.0006, 0.0002, 16), color);
    lamp.position.set(x, top, z);
    lamp.castShadow = false;
    body.add(lamp);
    return lamp;
  };
  const text = (label: string, x: number, z: number, height = 0.0036): void => {
    const mesh = legend(ctx, label, height, '#d6d2c8');
    mesh.position.set(x, top + 0.0002, z);
    body.add(mesh);
  };

  // The keys are small for a fingertip: each also answers on its own stretch of the strip,
  // from `from` to `to` across the deck. The stretches meet and never overlap, and they lie
  // flat: anything that stood up would hide the next key from a view at a slant.
  const reach = (key: Group, from: number, to: number): void => {
    const hit = target(new BoxGeometry(to - from, KEY_REACH.height, KEY_REACH.depth), ctx);
    hit.position.set((from + to) / 2 - key.position.x, KEY_REACH.height / 2, 0);
    key.add(hit);
  };

  // Power: a round key.
  const power = new Group();
  power.position.set(-0.195, top, STRIP_Z);
  power.add(ctx.part(disc(0.0092, 0.0032, 0.0009, 32), 'key'));
  power.name = 'key:power';
  reach(power, -0.211, START_KEY.x - START_KEY.reach);
  body.add(power);
  const powerLed = led('#ff5a1f', -0.195, STRIP_Z - 0.0118);
  text('POWER', -0.195, STRIP_Z + 0.0118, 0.0032);

  // Start / Stop: the big key.
  const start = new Group();
  start.position.set(START_KEY.x, top, STRIP_Z);
  start.add(ctx.part(roundedBox(0.05, 0.0064, 0.0186, 0.0022, 3).translate(0, 0.0004, 0), 'key'));
  start.name = 'key:start';
  reach(start, START_KEY.x - START_KEY.reach, START_KEY.x + START_KEY.reach);
  body.add(start);
  const startLed = led('#ff5a1f', START_KEY.x, STRIP_Z - 0.0118);
  text('START · STOP', START_KEY.x, STRIP_Z + 0.0118, 0.0032);

  // Speeds.
  const speed = {} as Record<Speed, Object3D>;
  const speedLeds = {} as Record<Speed, Mesh>;
  SPEEDS.forEach((value, index) => {
    const x = SPEED_KEYS.first + index * SPEED_KEYS.apart;
    const key = new Group();
    key.position.set(x, top, STRIP_Z);
    key.add(ctx.part(disc(0.0078, 0.003, 0.0008, 28), 'key'));
    key.name = `key:speed:${value}`;
    // The first one takes the strip up to the Start key.
    const from = index === 0 ? START_KEY.x + START_KEY.reach : x - SPEED_KEYS.apart / 2;
    reach(key, from, x + SPEED_KEYS.apart / 2);
    body.add(key);
    speed[value] = key;
    speedLeds[value] = led('#ff5a1f', x, STRIP_Z - 0.0118, 0.0013);
    text(String(value), x, STRIP_Z + 0.0118, 0.0036);
  });

  // Pitch fader along the strip.
  const span = PITCH_TRACK.max - PITCH_TRACK.min;
  const middle = (PITCH_TRACK.min + PITCH_TRACK.max) / 2;
  const slot = ctx.part(roundedBox(span + 0.012, 0.0012, 0.0042, 0.0005, 2), 'black');
  slot.position.set(middle, top, STRIP_Z);
  slot.castShadow = false;
  body.add(slot);
  for (let i = -4; i <= 4; i++) {
    const tall = i === 0 || Math.abs(i) === 4;
    const mark = ctx.part(new BoxGeometry(0.0006, 0.0003, tall ? 0.0052 : 0.003), 'white');
    mark.position.set(middle + (i / 8) * span, top + 0.00005, STRIP_Z - 0.0072);
    mark.castShadow = false;
    body.add(mark);
  }
  const pitchKnob = new Group();
  pitchKnob.position.set(middle, top, STRIP_Z);
  const cap = ctx.part(roundedBox(0.0125, 0.0082, 0.0205, 0.002, 3).translate(0, 0.0038, 0), 'key');
  const stripe = ctx.part(new BoxGeometry(0.0012, 0.0004, 0.0205), 'accent');
  stripe.position.y = 0.0081;
  pitchKnob.add(cap, stripe);
  pitchKnob.name = 'pitchKnob';
  body.add(pitchKnob);
  const pitchZero = led('#2fd07a', middle, STRIP_Z - 0.0128, 0.0013);
  text('PITCH', PITCH_TRACK.min - 0.0165, STRIP_Z, 0.0028);
  text('−8', PITCH_TRACK.min, STRIP_Z + 0.0118, 0.0026);
  text('+8', PITCH_TRACK.max, STRIP_Z + 0.0118, 0.0026);

  // As high as the fader's cap and no higher, or it would hide what lies behind it at a slant.
  const pitchHit = target(new BoxGeometry(span + 0.03, 0.009, 0.03), ctx);
  pitchHit.position.set(middle, 0.0045, STRIP_Z);
  body.add(pitchHit);

  // Strobe: a small prism beside the rim, glowing towards the marks.
  const strobeAngle = 0.72;
  const strobeX = spindle.x - Math.sin(strobeAngle) * (platter.radius + 0.0125);
  const strobeZ = spindle.z + Math.cos(strobeAngle) * (platter.radius + 0.0125);
  const strobe = new Group();
  strobe.position.set(strobeX, 0, strobeZ);
  strobe.rotation.y = -strobeAngle;
  const housing = ctx.part(roundedBox(0.014, 0.012, 0.011, 0.002, 2), 'darkMetal');
  housing.position.y = 0.006;
  const windowGlow = ctx.glow(new BoxGeometry(0.009, 0.006, 0.0008), '#ff3a1c');
  windowGlow.position.set(0, 0.0078, -0.0056);
  const anchor = new Object3D();
  anchor.name = 'anchor:strobe';
  anchor.position.set(0, 0.008, -0.012);
  strobe.add(housing, windowGlow, anchor);
  body.add(strobe);

  // Target light: a small periscope that rises to light the stylus.
  const targetLight = new Group();
  targetLight.position.set(0.094, -0.019, 0.129);
  const barrel = ctx.part(cylinder(0.0062, 0.021, 24), 'darkMetal');
  const lens = ctx.glow(new BoxGeometry(0.0065, 0.0045, 0.0008), '#fff1d6');
  lens.position.set(-0.0038, 0.016, -0.0042);
  lens.rotation.y = 0.75;
  const lightAnchor = new Object3D();
  lightAnchor.name = 'anchor:target';
  lightAnchor.position.set(-0.012, 0.018, -0.012);
  targetLight.add(barrel, lens, lightAnchor);
  targetLight.name = 'targetLight';
  body.add(targetLight);
  const bezel = ctx.part(ring(0.0082, 0.0064, 0.0009, 0.0002, 24), 'metal');
  bezel.position.set(0.094, 0, 0.129);
  body.add(bezel);

  return {
    keys: {power, start, speed},
    leds: {
      power: powerLed,
      start: startLed,
      speed: speedLeds,
      pitchZero,
      strobe: windowGlow,
      target: lens,
    },
    pitchKnob,
    pitchHit,
    targetLight,
  };
}

function buildCover(ctx: BuildContext): {cover: Group; hit: Mesh} {
  const cover = new Group();
  cover.name = 'cover';
  cover.position.set(0, 0.0035, -plinth.depth / 2 + 0.002);
  const w = plinth.width - 0.006;
  const d = plinth.depth - 0.006;
  const h = 0.084;
  const t = 0.003;
  const panel = (sx: number, sy: number, sz: number, x: number, y: number, z: number): void => {
    const sheet = ctx.part(roundedBox(sx, sy, sz, 0.001, 2), 'acrylic');
    sheet.position.set(x, y, z);
    sheet.receiveShadow = false;
    cover.add(sheet);
  };
  panel(w, t, d, 0, h, d / 2);
  panel(w, h, t, 0, h / 2, d - t / 2);
  panel(w, h, t, 0, h / 2, t / 2);
  panel(t, h, d, -w / 2 + t / 2, h / 2, d / 2);
  panel(t, h, d, w / 2 - t / 2, h / 2, d / 2);

  const hit = target(new BoxGeometry(w, 0.012, 0.03), ctx);
  hit.position.set(0, h * 0.5, d);
  cover.add(hit);
  return {cover, hit};
}

function buildHinges(ctx: BuildContext, body: Group): void {
  for (const side of [-1, 1]) {
    const hinge = ctx.part(roundedBox(0.03, 0.012, 0.01, 0.002, 2), 'darkMetal');
    hinge.position.set(side * 0.15, 0.003, -plinth.depth / 2 + 0.001);
    const barrel = ctx.part(cylinder(0.004, 0.034, 16).rotateZ(Math.PI / 2), 'metal');
    barrel.position.set(side * 0.15 + 0.017, 0.0035, -plinth.depth / 2 + 0.002);
    body.add(hinge, barrel);
  }
}

export function buildDeck(ctx: BuildContext): DeckModel {
  const root = new Group();
  root.name = 'deck';
  const body = new Group();
  body.name = 'deckBody';
  root.add(body);

  buildBody(ctx, body);

  const turning = buildPlatter(ctx);
  turning.group.position.set(spindle.x, 0, spindle.z);
  body.add(turning.group);

  const {antiskate} = buildArmBase(ctx, body);
  const armParts = buildArm(ctx);
  body.add(armParts.yaw);
  const {clip} = buildRest(ctx, body);
  const cue = buildCue(ctx, body);
  const controls = buildControls(ctx, body);
  buildHinges(ctx, body);
  const lid = buildCover(ctx);
  body.add(lid.cover);

  return {
    root,
    body,
    platter: turning.group,
    ticks: turning.ticks,
    seat: turning.seat,
    armYaw: armParts.yaw,
    armPitch: armParts.pitch,
    headshell: armParts.headshell,
    styli: armParts.styli,
    counterweight: armParts.counterweight,
    antiskate,
    cueLever: cue.lever,
    lifter: cue.lifter,
    restClip: clip,
    cover: lid.cover,
    keys: controls.keys,
    leds: controls.leds,
    pitchKnob: controls.pitchKnob,
    targetLight: controls.targetLight,
    targets: {
      headshell: armParts.hit,
      cueLever: cue.hit,
      pitch: controls.pitchHit,
      platter: turning.hit,
      cover: lid.hit,
      tips: armParts.tipsHit,
    },
  };
}

/** X of the pitch knob for a pitch of -`PITCH_RANGE`..+`PITCH_RANGE`. */
export function pitchToX(pitch: number): number {
  const t = (pitch + PITCH_RANGE) / (2 * PITCH_RANGE);
  return PITCH_TRACK.min + Math.min(1, Math.max(0, t)) * (PITCH_TRACK.max - PITCH_TRACK.min);
}

/** The pitch a knob at `x` stands for. */
export function xToPitch(x: number): number {
  const t = (x - PITCH_TRACK.min) / (PITCH_TRACK.max - PITCH_TRACK.min);
  return (Math.min(1, Math.max(0, t)) * 2 - 1) * PITCH_RANGE;
}
