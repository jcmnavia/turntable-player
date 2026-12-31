import {
  BoxGeometry,
  Group,
  Matrix4,
  Object3D,
  Path,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Mesh,
} from 'three/webgpu';
import {cone, cylinder, disc, extrude, lathe, roundedBox, slab, tube} from '../geo';
import {LAYOUT, type BuildContext, type RoomModel} from '../types';

/**
 * The listening room, built from code: a mid-century sideboard against a painted wall, a window,
 * a picture ledge, a lamp and a plant. Everything is in world coordinates (see `LAYOUT`).
 */

const {sideboard, floorY, wallZ, ledge, lamp, plant} = LAYOUT;
/** The wall and floor run well past what a wide screen shows, so a tall phone screen is filled too. */
const WALL_TOP = 7.5;
const ROOM_WIDTH = 14;
const FLOOR_DEPTH = 16;

/** Draws a rectangle centred on the origin, with rounded corners if `radius` is given. */
function rectPath<T extends Path>(path: T, width: number, height: number, radius = 0): T {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(Math.max(radius, 0), w, h);
  const quarter = Math.PI / 2;
  const corner = (x: number, y: number, from: number): void => {
    if (r > 0) path.absarc(x, y, r, from, from + quarter, false);
  };
  path.moveTo(-w + r, -h);
  path.lineTo(w - r, -h);
  corner(w - r, -h + r, -quarter);
  path.lineTo(w, h - r);
  corner(w - r, h - r, 0);
  path.lineTo(-w + r, h);
  corner(-w + r, h - r, quarter);
  path.lineTo(-w, -h + r);
  corner(-w + r, -h + r, Math.PI);
  return path;
}

/** Bevel on the edges of a `panel` and of its holes, unless said otherwise. */
const BEVEL = 0.001;

/** A rectangular opening in a `panel`, as large at its narrowest as asked. */
export function rectHole(width: number, height: number, bevel = BEVEL): Path {
  return rectPath(new Path(), width + 2 * bevel, height + 2 * bevel);
}

/** A round opening in a `panel`. */
export function roundHole(x: number, y: number, radius: number): Path {
  return new Path().absarc(x, y, radius + BEVEL, 0, Math.PI * 2, false);
}

/** A board lying in XY, centred on the origin, with bevelled edges and `holes` cut through it. */
export function panel(
  width: number,
  height: number,
  thickness: number,
  holes: Path[],
  corner = 0,
  bevel = BEVEL,
): BufferGeometry {
  const outline = rectPath(new Shape(), width - 2 * bevel, height - 2 * bevel, corner - bevel);
  outline.holes.push(...holes);
  const depth = thickness - 2 * bevel;
  return extrude(outline, depth, bevel).translate(0, 0, -depth / 2);
}

function at<T extends Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

function named<T extends Object3D>(object: T, name: string): T {
  object.name = name;
  return object;
}

/** The sideboard's boards. The top overhangs the body on the front and sides. */
const BOARD = {top: 0.03, overhang: 0.015, side: 0.018, door: 0.018};
/** How far the doors sit behind the front of the body, and the shadow gap around them. */
const DOORS = {setIn: 0.004, gap: 0.006};
const LEG_HEIGHT = 0.16;
/** The sideboard's body, between its top and its legs. */
const BODY = {
  width: sideboard.width - 2 * BOARD.overhang,
  front: sideboard.depth / 2 - BOARD.overhang,
  back: -sideboard.depth / 2,
  under: -BOARD.top,
  bottom: -sideboard.height + LEG_HEIGHT,
};

/** The round brass cup of a finger pull, dished into its door, facing +Z. */
function fingerPull(): BufferGeometry {
  return lathe(
    [
      [0.0132, -0.001],
      [0.0127, 0.0007],
      [0.0113, 0.0007],
      [0.0098, -0.0012],
      [0.0072, -0.0055],
      [0, -0.007],
    ],
    32,
  ).rotateX(Math.PI / 2);
}

function buildSideboard(ctx: BuildContext): Group {
  const group = named(new Group(), 'sideboard');
  const {width, front, back, under, bottom} = BODY;
  const {side: wall, door: doorThickness} = BOARD;
  const {setIn, gap} = DOORS;
  const depth = front - back;
  const middle = (front + back) / 2;
  const height = under - bottom;
  const centre = (under + bottom) / 2;

  const top = ctx.part(roundedBox(sideboard.width, BOARD.top, sideboard.depth, 0.006), 'wood');
  group.add(named(at(top, 0, -BOARD.top / 2, 0), 'top'));

  // The carcass: two sides standing on end, a rail below the doors and one above them.
  for (const side of [-1, 1]) {
    const board = ctx.part(roundedBox(height, wall, depth, 0.004), 'wood');
    board.rotation.z = Math.PI / 2;
    group.add(named(at(board, (side * (width - wall)) / 2, centre, middle), 'side'));
  }
  const opening = {width: width - 2 * wall, height: height - 2 * wall};
  for (const y of [under - wall / 2, bottom + wall / 2]) {
    const rail = ctx.part(roundedBox(opening.width, wall, depth, 0.003), 'wood');
    group.add(at(rail, 0, y, middle));
  }

  // Behind the doors, what shows in the gaps between them.
  const doorBack = front - setIn - doorThickness;
  const core = ctx.part(new BoxGeometry(opening.width, opening.height, doorBack - back), 'black');
  group.add(at(core, 0, centre, (doorBack + back) / 2));

  const doorWidth = (opening.width - 5 * gap) / 4;
  const doorHeight = opening.height - 2 * gap;
  for (let i = 0; i < 4; i++) {
    const x = -opening.width / 2 + gap + doorWidth / 2 + i * (doorWidth + gap);
    // The doors open in pairs: the pulls sit on the edges that meet.
    const pullX = (i % 2 === 0 ? 1 : -1) * (doorWidth / 2 - 0.045);
    const z = front - setIn - doorThickness / 2;
    const door = ctx.part(
      panel(doorWidth, doorHeight, doorThickness, [roundHole(pullX, 0, 0.012)]),
      'woodDark',
    );
    group.add(named(at(door, x, centre, z), 'door'));
    const pull = ctx.part(fingerPull(), 'brass');
    group.add(named(at(pull, x + pullX, centre, z + doorThickness / 2), 'pull'));
  }

  // Tapered legs, built lying along X for the grain, then stood up and splayed.
  const lean = (6 * Math.PI) / 180;
  const length = LEG_HEIGHT / Math.cos(lean);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const geometry = cone(0.012, 0.022, length, 24)
        .translate(0, -length / 2, 0)
        .rotateZ(-Math.PI / 2);
      const leg = ctx.part(geometry, 'woodDark');
      const tilt = Math.sin(lean) / Math.SQRT2;
      const up = new Vector3(-sx * tilt, Math.cos(lean), -sz * tilt).normalize();
      leg.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), up);
      const x = sx * (width / 2 - 0.1);
      const z = sz > 0 ? front - 0.1 : back + 0.1;
      leg.position.set(x, bottom, z).addScaledVector(up, -length / 2);
      group.add(named(leg, 'leg'));
    }
  }

  return group;
}

function buildShell(ctx: BuildContext): Object3D[] {
  const floor = ctx.part(new PlaneGeometry(ROOM_WIDTH, FLOOR_DEPTH).rotateX(-Math.PI / 2), 'floor');
  floor.castShadow = false;

  const rugHeight = 0.012;
  const rug = ctx.part(slab(2.6, 1.7, rugHeight, 0.03), 'rug');

  const wall = ctx.part(new PlaneGeometry(ROOM_WIDTH, WALL_TOP - floorY), 'wall');
  wall.castShadow = false;

  const skirting = ctx.part(roundedBox(ROOM_WIDTH, 0.09, 0.014, 0.004), 'white');

  return [
    named(at(floor, 0, floorY, wallZ + FLOOR_DEPTH / 2), 'floor'),
    named(at(rug, 0, floorY + rugHeight, 1), 'rug'),
    named(at(wall, 0, (WALL_TOP + floorY) / 2, wallZ), 'wall'),
    named(at(skirting, 0, floorY + 0.045, wallZ + 0.007), 'skirting'),
  ];
}

function buildWindow(ctx: BuildContext): Group {
  const {x, y, width, height} = LAYOUT.window;
  const group = named(at(new Group(), x, y, wallZ), 'window');
  const frame = 0.05;
  const deep = 0.04;
  const bar = (w: number, h: number, d: number, px: number, py: number): Mesh =>
    at(ctx.part(roundedBox(w, h, d, 0.004), 'white'), px, py, d / 2);

  for (const side of [-1, 1]) {
    group.add(bar(width + 2 * frame, frame, deep, 0, (side * (height + frame)) / 2));
    group.add(bar(frame, height, deep, (side * (width + frame)) / 2, 0));
  }
  // The two glazing bars cross: one is a hair shallower, so their faces do not fight.
  group.add(bar(0.03, height, 0.02, 0, 0));
  group.add(bar(width, 0.03, 0.019, 0, 0));

  const sill = 0.03;
  const ledgeOut = 0.06;
  group.add(bar(width + 2 * frame + 0.08, sill, ledgeOut, 0, -height / 2 - frame - sill / 2));

  const pane = ctx.glow(new PlaneGeometry(width, height), '#bcd9ff');
  group.add(named(at(pane, 0, 0, 0.004), 'windowPane'));
  return group;
}

function buildLedge(ctx: BuildContext): Group {
  const group = named(new Group(), 'ledge');
  const width = 0.44;
  const thickness = 0.018;
  const depth = 0.07;
  const board = ctx.part(roundedBox(width, thickness, depth, 0.003), 'wood');
  group.add(named(at(board, ledge.x, ledge.y - thickness / 2, wallZ + depth / 2), 'ledgeBoard'));
  const lip = ctx.part(roundedBox(width, 0.012, 0.006, 0.002), 'wood');
  group.add(at(lip, ledge.x, ledge.y + 0.006, wallZ + depth - 0.003));
  return group;
}

/** The bulb's height above the sideboard. */
const BULB_Y = 0.34;
const SHADE = {bottom: 0.27, height: 0.16, wide: 0.125, narrow: 0.085};

function buildLamp(ctx: BuildContext): {group: Group; bulb: Mesh; switch: Group} {
  const group = named(at(new Group(), lamp.x, 0, lamp.z), 'lamp');

  group.add(ctx.part(disc(0.07, 0.012, 0.003, 48), 'brass'));
  const stem = ctx.part(cylinder(0.007, 0.29, 24), 'brass');
  group.add(at(stem, 0, 0.01, 0));
  const socket = ctx.part(disc(0.013, 0.022, 0.002, 24), 'brass');
  group.add(at(socket, 0, 0.296, 0));

  // Three spokes carry the shade from the socket.
  const armY = 0.304;
  const taper = (SHADE.wide - SHADE.narrow) / SHADE.height;
  // Just short of the fabric, so their ends do not show through it.
  const reach = SHADE.wide - taper * (armY - SHADE.bottom) - 0.0025;
  for (let i = 0; i < 3; i++) {
    const spoke = ctx.part(cylinder(0.0022, reach, 8).rotateZ(-Math.PI / 2), 'brass');
    spoke.rotation.y = (i / 3) * Math.PI * 2 + Math.PI / 6;
    group.add(at(spoke, 0, armY, 0));
  }

  const shade = ctx.part(cone(SHADE.wide, SHADE.narrow, SHADE.height, 48, true), 'fabric', {
    doubleSided: true,
  });
  group.add(at(shade, 0, SHADE.bottom, 0));

  const bulb = ctx.glow(new SphereGeometry(0.026, 24, 16), '#ffd9a0');
  const anchor = named(new Object3D(), 'anchor:lamp');
  group.add(at(bulb, 0, BULB_Y, 0), at(anchor, 0, BULB_Y, 0));

  const height = SHADE.bottom + SHADE.height;
  const hit = ctx.part(new BoxGeometry(2 * SHADE.wide, height, 2 * SHADE.wide), 'black');
  hit.visible = false;
  hit.castShadow = false;
  hit.receiveShadow = false;
  hit.userData.target = true;
  const click = new Group();
  click.add(at(hit, 0, height / 2, 0));
  group.add(click);

  return {group, bulb, switch: click};
}

/** Height of the soil above the floor. */
const SOIL_Y = 0.278;

/**
 * Nine leaves. `turn` is the direction round the pot (0 is +X, a quarter turn is towards the
 * viewer), `length` the stem's, `arch` how far from upright it ends, `roll` the blade's twist.
 * Those that lean back or towards the speaker arch little, to stay clear of both.
 */
const LEAVES = [
  {turn: 0.15, length: 0.86, arch: 1.35, roll: 0.45},
  {turn: 1.05, length: 0.62, arch: 1.5, roll: -0.35},
  {turn: 1.9, length: 0.94, arch: 0.85, roll: 0.9},
  {turn: 2.75, length: 0.74, arch: 0.95, roll: -0.6},
  {turn: 3.45, length: 1.1, arch: 0.6, roll: 0.8},
  {turn: 4.35, length: 0.8, arch: 0.3, roll: 1.25},
  {turn: 5.2, length: 1, arch: 0.3, roll: -1.1},
  {turn: 5.95, length: 0.5, arch: 1.45, roll: 0.3},
  {turn: 0.85, length: 1.05, arch: 0.35, roll: -0.85},
] as const;

function buildLeaf(ctx: BuildContext, spec: (typeof LEAVES)[number]): Group {
  const out = new Vector3(Math.cos(spec.turn), 0, Math.sin(spec.turn));
  const up = new Vector3(0, 1, 0);
  const heading = (angle: number): Vector3 =>
    out.clone().multiplyScalar(Math.sin(angle)).addScaledVector(up, Math.cos(angle));

  // The stem rises almost upright and bends over more towards its end.
  const steps = 8;
  const points = [new Vector3()];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const angle = 0.14 + (spec.arch - 0.14) * t * t;
    points.push(points[i].clone().addScaledVector(heading(angle), spec.length / steps));
  }

  const group = new Group();
  group.position.set(out.x * 0.055, SOIL_Y, out.z * 0.055);
  group.add(
    ctx.part(
      tube(
        points.map((p) => p.toArray()),
        0.004,
        8,
        24,
      ),
      'leaf',
    ),
  );

  const blade = ctx.part(new SphereGeometry(0.5, 24, 12).scale(0.2, 0.006, 0.09), 'leaf', {
    doubleSided: true,
  });
  const along = heading(spec.arch);
  const across = along.clone().cross(up).normalize();
  const face = across.clone().cross(along);
  blade.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(along, face, across));
  blade.rotateX(spec.roll);
  blade.position.copy(points[steps]).addScaledVector(along, 0.09);
  group.add(blade);
  return group;
}

function buildPlant(ctx: BuildContext): {group: Group; leaves: Group[]} {
  const group = named(at(new Group(), plant.x, floorY, plant.z), 'plant');

  const pot = ctx.part(
    lathe(
      [
        [0, 0],
        [0.124, 0],
        [0.13, 0.006],
        [0.167, 0.282],
        [0.17, 0.29],
        [0.168, 0.297],
        [0.163, 0.3],
        [0.157, 0.298],
        [0.153, 0.292],
        [0.151, 0.283],
        [0.12, 0.03],
        [0, 0.03],
      ],
      48,
    ),
    'ceramic',
  );
  const soil = ctx.part(disc(0.15, 0.012, 0.003, 48), 'woodDark');
  group.add(pot, named(at(soil, 0, SOIL_Y - 0.012, 0), 'soil'));

  const leaves = LEAVES.map((spec) => buildLeaf(ctx, spec));
  group.add(...leaves);
  return {group, leaves};
}

export function buildRoom(ctx: BuildContext): RoomModel {
  const root = named(new Group(), 'room');
  const light = buildLamp(ctx);
  const greenery = buildPlant(ctx);
  root.add(
    buildSideboard(ctx),
    ...buildShell(ctx),
    buildWindow(ctx),
    buildLedge(ctx),
    light.group,
    greenery.group,
  );
  return {
    root,
    lampBulb: light.bulb,
    lampSwitch: light.switch,
    leaves: greenery.leaves,
  };
}
