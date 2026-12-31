// `/viewer.html?part=textures`: every generated artwork, for a made-up LP and a made-up 78.
import type {CatalogRecord} from '../../../data/types';
import {FORMATS} from '../../../sim/constants';
import type {SideLayout} from '../../../sim/types';
import type {RecordArt, ViewerParts} from '../../types';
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

const tracks = (titles: string[]) => titles.map((title, i) => ({title, duration: 200 + i * 31}));

/** A made-up LP for tests and the viewer: a long title and nine tracks, five and four. */
export const sampleLp: CatalogRecord = {
  id: 'the-paper-lanterns-night-ferry',
  title: 'Night Ferry to the Northern Lighthouses',
  artist: 'The Paper Lanterns',
  year: 1974,
  genre: 'jazz',
  format: 'lp12',
  source: {kind: 'spotify', albumId: 'x'},
  sides: [
    {
      tracks: tracks([
        'Harbour Lights',
        'The Long Crossing',
        'Salt and Static',
        'Foghorn Waltz',
        'Keeper of the Lamp at the End of the World',
      ]),
    },
    {tracks: tracks(['Undertow', 'Signal Fires', 'Low Tide Letters', 'Morning on the Quay'])},
  ],
  cover: {palette: ['#1d3557', '#e63946', '#f1faee']},
};

/** A made-up house 78 with one track per side. */
export const sample78: CatalogRecord = {
  id: 'ada-merriweather-riverboat-blues',
  title: 'Riverboat Blues',
  artist: "Ada Merriweather's Creole Orchestra",
  year: 1923,
  genre: 'shellac',
  format: 'shellac10',
  source: {
    kind: 'house',
    credit: "Ada Merriweather's Creole Orchestra, a made-up side, 1923",
    sourceUrl: 'https://example.org/riverboat-blues',
    licence: 'Public domain in the United States',
  },
  sides: [{tracks: tracks(['Riverboat Blues'])}, {tracks: tracks(['Canal Street Stomp'])}],
  cover: {palette: ['#6b1d1d', '#d8b25a', '#f1ece2']},
};

export const artOf = (record: CatalogRecord, side = 0): RecordArt => ({
  record,
  side,
  speed: record.format === 'lp12' ? 33 : 78,
});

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
