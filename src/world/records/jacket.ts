import {
  Group,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  type BufferGeometry,
  type Mesh,
} from 'three/webgpu';
import type {CatalogRecord} from '../../data/types';
import {FORMATS} from '../../sim/constants';
import {layoutSide} from '../../sim/groove';
import type {SideLayout} from '../../sim/types';
import {disc, extrude, roundedBox} from '../geo';
import type {BuildContext, RecordArt} from '../types';
import {canvasTexture} from './canvas';
import {buildDisc, grooveTexture, type DiscModel} from './disc';
import {
  drawBackCover,
  drawFrontCover,
  drawLabel,
  drawPaperSleeve,
  drawSpine,
  grooveProfile,
} from './textures';

/** Edge of an LP jacket, and of a 78's paper sleeve. */
export const JACKET_SIZE = {lp12: 0.315, shellac10: 0.262} as const;
/** A 78 is thicker than its paper sleeve looks: the sleeve bulges around it. */
const JACKET_THICKNESS = {lp12: 0.0036, shellac10: 0.0034} as const;
/** Radius of the window in a 78's sleeve, through which the label shows. */
const WINDOW = 0.042;
/**
 * How far a printed face stands off the card behind it. Less, and from across the room the
 * two fight for the same pixels and the card shows through in stripes.
 */
const PRINT_GAP = 0.0005;
/** Radius of the window in each sheet of an LP's inner sleeve, a little inside the label. */
const INNER_WINDOW = 0.043;
/** How far each sheet of that sleeve stands from the jacket's middle, just clear of the record. */
const INNER_GAP = FORMATS.lp12.thickness / 2 + 0.0004;
/** How thick a sheet is. It is a solid: a look that inks outlines needs an edge to ink. */
const INNER_SHEET = 0.0003;

export interface JacketModel {
  record: CatalogRecord;
  /** Origin at the jacket's centre; the front cover faces +Z, the opening is on +X. */
  root: Group;
  front: Mesh;
  size: number;
  /** The paper inner sleeve of an LP: slides out along +X. Hidden until `prepare`. */
  inner: Group | null;
  /** The record. Built by `prepare`; until then a 78 shows a stand-in label through its window. */
  disc: DiscModel | null;
  /** Each side's groove layout, A then B. */
  layouts: SideLayout[];
  /** Builds what only shows once the jacket is out of its crate: back, spine, the record itself. */
  prepare(): DiscModel;
}

function art(record: CatalogRecord, side: number): RecordArt {
  return {record, side, speed: FORMATS[record.format].speed};
}

/** A square with a round window in its middle, in the XY plane. */
function windowedShape(size: number, hole: number): Shape {
  const half = size / 2;
  const outline = new Shape();
  outline.moveTo(-half, -half);
  outline.lineTo(half, -half);
  outline.lineTo(half, half);
  outline.lineTo(-half, half);
  outline.closePath();
  const cut = new Shape();
  cut.absarc(0, 0, hole, 0, Math.PI * 2, true);
  outline.holes.push(cut);
  return outline;
}

/** A square with a round window, with UVs running 0..1 across it. */
function windowed(size: number, hole: number): BufferGeometry {
  const half = size / 2;
  const geometry = new ShapeGeometry(windowedShape(size, hole), 40);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) + half) / size, (position.getY(i) + half) / size);
  }
  return geometry;
}

export function buildJacket(ctx: BuildContext, record: CatalogRecord): JacketModel {
  const isLp = record.format === 'lp12';
  const size = JACKET_SIZE[record.format];
  const thickness = JACKET_THICKNESS[record.format];
  const root = new Group();
  root.name = `jacket:${record.id}`;
  const layouts = record.sides.map((side) =>
    layoutSide(
      record.format,
      side.tracks.map((track) => track.duration),
    ),
  );

  const face = isLp
    ? new PlaneGeometry(size - 0.0012, size - 0.0012)
    : windowed(size - 0.0006, WINDOW);
  const frontArt = canvasTexture(512, 512, (c) =>
    isLp ? drawFrontCover(c, 512, art(record, 0)) : drawPaperSleeve(c, 512, art(record, 0)),
  );
  const front = ctx.part(face, isLp ? 'card' : 'kraft', {map: frontArt});
  front.position.z = thickness / 2 + PRINT_GAP;
  front.castShadow = false;
  root.add(front);

  let back: Mesh | null = null;
  if (isLp) {
    const body = ctx.part(roundedBox(size, size, thickness, 0.0007, 2), 'card');
    root.add(body);
    back = ctx.part(face, 'paper');
    back.rotation.y = Math.PI;
    back.position.z = -thickness / 2 - PRINT_GAP;
    back.castShadow = false;
    root.add(back);
  } else {
    // Paper: the same printed face on the back, and the label showing through the window.
    back = ctx.part(face, 'kraft', {map: frontArt});
    back.rotation.y = Math.PI;
    back.position.z = -thickness / 2 - PRINT_GAP;
    root.add(back);
    const standIn = ctx.part(disc(WINDOW + 0.004, thickness * 0.5, 0.0001, 40), 'paper', {
      color: record.cover.palette[0],
    });
    standIn.rotation.x = Math.PI / 2;
    standIn.position.z = -thickness * 0.25;
    standIn.name = 'standIn';
    root.add(standIn);
  }

  let inner: Group | null = null;
  if (isLp) {
    inner = new Group();
    inner.name = 'inner';
    // Grown outwards from the gap, so both sheets stay clear of the record.
    const sheet = extrude(windowedShape(size - 0.012, INNER_WINDOW), INNER_SHEET);
    const sheetFront = ctx.part(sheet, 'paper');
    sheetFront.name = 'sheet:front';
    sheetFront.position.z = INNER_GAP;
    const sheetBack = ctx.part(sheet, 'paper');
    sheetBack.name = 'sheet:back';
    sheetBack.rotation.y = Math.PI;
    sheetBack.position.z = -INNER_GAP;
    inner.add(sheetFront, sheetBack);
    inner.visible = false;
    root.add(inner);
  }

  const model: JacketModel = {
    record,
    root,
    front,
    size,
    inner,
    disc: null,
    layouts,
    prepare() {
      if (model.disc) return model.disc;

      if (isLp && back) {
        ctx.setMap(
          back,
          canvasTexture(512, 512, (c) => drawBackCover(c, 512, art(record, 0))),
        );
        const spine = ctx.part(
          new PlaneGeometry(size - 0.002, thickness).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2),
          'card',
          {map: canvasTexture(1024, 48, (c) => drawSpine(c, 1024, 48, art(record, 0)))},
        );
        spine.position.x = -size / 2 - 0.00012;
        spine.castShadow = false;
        root.add(spine);
      }

      const sides = [0, 1].map((side) => ({
        grooves: grooveTexture(grooveProfile(layouts[side] ?? layoutSide(record.format, [])).data),
        label: canvasTexture(512, 512, (c) => drawLabel(c, 512, art(record, side))),
      })) as [
        {grooves: ReturnType<typeof grooveTexture>; label: ReturnType<typeof canvasTexture>},
        {grooves: ReturnType<typeof grooveTexture>; label: ReturnType<typeof canvasTexture>},
      ];
      const made = buildDisc(ctx, record.format, sides, record.cover.palette[0], record.pressing);
      // Upright inside the sleeve, side A towards the front cover.
      made.root.rotation.x = Math.PI / 2;
      made.root.position.z = -FORMATS[record.format].thickness / 2;
      (inner ?? root).add(made.root);
      root.getObjectByName('standIn')?.removeFromParent();
      model.disc = made;
      return made;
    },
  };
  return model;
}
