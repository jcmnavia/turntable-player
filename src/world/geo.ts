import {
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three/webgpu';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';

/** Faces meeting at more than this angle keep a hard edge. */
const CREASE = 0.7;

/** A box with rounded edges, centred on the origin. */
export function roundedBox(
  width: number,
  height: number,
  depth: number,
  radius: number,
  segments = 3,
): BufferGeometry {
  const r = Math.min(radius, width / 2, height / 2, depth / 2);
  return new RoundedBoxGeometry(width, height, depth, segments, r);
}

/**
 * Turns a profile around the Y axis. Points are [radius, y], listed from the bottom of the axis
 * up and around. Corners stay hard, curves stay smooth.
 */
export function lathe(
  profile: readonly (readonly [number, number])[],
  segments = 64,
): BufferGeometry {
  const points = profile.map(([r, y]) => new Vector2(Math.max(r, 0), y));
  return toCreasedNormals(new LatheGeometry(points, segments), CREASE);
}

/** A solid disc standing on y = 0, with a small bevel on its rims. */
export function disc(
  radius: number,
  height: number,
  bevel = 0.0006,
  segments = 64,
): BufferGeometry {
  const b = Math.min(bevel, height / 2, radius / 2);
  return lathe(
    [
      [0, 0],
      [radius - b, 0],
      [radius, b],
      [radius, height - b],
      [radius - b, height],
      [0, height],
    ],
    segments,
  );
}

/** A ring (washer) standing on y = 0. */
export function ring(
  outer: number,
  inner: number,
  height: number,
  bevel = 0.0005,
  segments = 64,
): BufferGeometry {
  const b = Math.min(bevel, height / 2, (outer - inner) / 2);
  return lathe(
    [
      [inner, 0],
      [outer - b, 0],
      [outer, b],
      [outer, height - b],
      [outer - b, height],
      [inner + b, height],
      [inner, height - b],
      [inner, 0],
    ],
    segments,
  );
}

/** A plain cylinder standing on y = 0. */
export function cylinder(radius: number, height: number, segments = 32): BufferGeometry {
  return new CylinderGeometry(radius, radius, height, segments).translate(0, height / 2, 0);
}

/** A cone frustum standing on y = 0. */
export function cone(
  bottom: number,
  top: number,
  height: number,
  segments = 32,
  open = false,
): BufferGeometry {
  return new CylinderGeometry(top, bottom, height, segments, 1, open).translate(0, height / 2, 0);
}

/** A round tube through the given points. */
export function tube(
  points: readonly (readonly [number, number, number])[],
  radius: number,
  radial = 12,
  tubular = 24,
): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  return new TubeGeometry(curve, tubular, radius, radial, false);
}

/** A flat shape given thickness along +Z, with an optional bevel. */
export function extrude(shape: Shape, depth: number, bevel = 0): BufferGeometry {
  return new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 24,
  });
}

/**
 * A flat ring facing +Y at y = 0 with polar UVs: U runs around (0..1), V from the inner edge
 * (0) to the outer edge (1). That is what a groove texture and tangential anisotropy need.
 */
export function polarRing(inner: number, outer: number, around = 128, across = 6): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const tangents: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= across; j++) {
    const v = j / across;
    const r = inner + (outer - inner) * v;
    for (let i = 0; i <= around; i++) {
      const u = i / around;
      const a = u * Math.PI * 2;
      positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      normals.push(0, 1, 0);
      // Along the grooves. Given per vertex: derived per triangle it would facet the shine.
      tangents.push(-Math.sin(a), 0, Math.cos(a), 1);
      uvs.push(u, v);
    }
  }
  const row = around + 1;
  for (let j = 0; j < across; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('tangent', new Float32BufferAttribute(tangents, 4));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * A slab with rounded vertical corners and a small rounded edge top and bottom, as a moulded
 * or lacquered body has. Its top face is at y = 0 and it hangs down by `height`.
 */
export function slab(
  width: number,
  depth: number,
  height: number,
  corner: number,
  edge = 0.003,
): BufferGeometry {
  const w = width / 2 - edge;
  const d = depth / 2 - edge;
  const r = Math.max(corner - edge, 0.0005);
  const half = Math.PI / 2;
  const outline = new Shape();
  outline.moveTo(-w + r, -d);
  outline.lineTo(w - r, -d);
  outline.absarc(w - r, -d + r, r, -half, 0, false);
  outline.lineTo(w, d - r);
  outline.absarc(w - r, d - r, r, 0, half, false);
  outline.lineTo(-w + r, d);
  outline.absarc(-w + r, d - r, r, half, Math.PI, false);
  outline.lineTo(-w, -d + r);
  outline.absarc(-w + r, -d + r, r, Math.PI, Math.PI + half, false);
  const geometry = new ExtrudeGeometry(outline, {
    depth: height - 2 * edge,
    bevelEnabled: true,
    bevelSize: edge,
    bevelThickness: edge,
    bevelSegments: 4,
    curveSegments: 14,
  });
  geometry.rotateX(-half);
  geometry.translate(0, -(height - edge), 0);
  return toCreasedNormals(geometry, CREASE);
}
