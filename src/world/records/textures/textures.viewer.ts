// `/viewer.html?part=textures`: every generated artwork, for a made-up LP and a made-up 78.
import type {CatalogRecord} from '../../../data/types';
import {FORMATS} from '../../../sim/constants';
import type {SideLayout} from '../../../sim/types';
import type {ViewerParts} from '../../types';
import {
  drawBackCover,
  drawDivider,
  drawFrontCover,
  drawLabel,
  drawPaperSleeve,
  drawSpine,
  grooveProfile,
  type Ctx2D,
} from './index';
import {artOf, sample78, sampleLp} from './testing/sampleArt';

// Side A of each sample, laid out by hand: the viewer shows the textures, not the layout maths.
const LP_SIDE: SideLayout = {
  format: 'lp12',
  bands: [
    {start: 0.1455, end: 0.1327},
    {start: 0.1315, end: 0.1166},
    {start: 0.1154, end: 0.0983},
    {start: 0.0971, end: 0.0809},
    {start: 0.0797, end: 0.062},
  ],
  durations: [200, 231, 262, 293, 324],
};
const SIDE_78: SideLayout = {
  format: 'shellac10',
  bands: [{start: FORMATS.shellac10.firstRadius, end: FORMATS.shellac10.lastRadius}],
  durations: [200],
};

function figure(
  container: HTMLElement,
  caption: string,
  width: number,
  height: number,
  draw: (ctx: Ctx2D) => void,
): void {
  const element = document.createElement('figure');
  element.style.margin = '0';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.display = 'block';
  const text = document.createElement('figcaption');
  text.textContent = caption;
  element.append(canvas, text);
  container.append(element);
  draw(canvas.getContext('2d')!);
}

/** The profile as a grey strip, the disc edge at the top and the label edge at the bottom. */
function strip(ctx: Ctx2D, width: number, layout: SideLayout): void {
  const {data} = grooveProfile(layout, ctx.canvas.height);
  data.forEach((value, i) => {
    ctx.fillStyle = `rgb(${value} ${value} ${value})`;
    ctx.fillRect(0, data.length - 1 - i, width, 1);
  });
}

function show(
  container: HTMLElement,
  name: string,
  record: CatalogRecord,
  side: SideLayout,
  genre: string,
): void {
  const art = artOf(record);
  figure(container, `${name}: label`, 512, 512, (ctx) => drawLabel(ctx, 512, art));
  figure(container, `${name}: front cover`, 512, 512, (ctx) => drawFrontCover(ctx, 512, art));
  figure(container, `${name}: back cover`, 512, 512, (ctx) => drawBackCover(ctx, 512, art));
  figure(container, `${name}: paper sleeve`, 512, 512, (ctx) => drawPaperSleeve(ctx, 512, art));
  figure(container, `${name}: spine`, 512, 24, (ctx) => drawSpine(ctx, 512, 24, art));
  figure(container, `${name}: divider`, 256, 64, (ctx) => drawDivider(ctx, 256, 64, genre));
  figure(container, `${name}: grooves`, 64, 512, (ctx) => strip(ctx, 64, side));
}

export const parts: ViewerParts = {
  textures: {
    kind: 'flat',
    draw(container) {
      show(container, 'LP', sampleLp, LP_SIDE, 'Jazz');
      show(container, '78', sample78, SIDE_78, 'Shellac 78s');
    },
  },
};
