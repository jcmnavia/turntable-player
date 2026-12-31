import type {CatalogRecord} from '../../../data/types';
import type {RecordArt} from '../../types';
import type {Ctx2D} from './index';
import {
  CONDENSED,
  SANS,
  contrastOn,
  ellipsise,
  fitLines,
  fitText,
  formatDuration,
  hash,
  prng,
  shade,
  spacedLetters,
} from './text';

const PAPER = '#f1ece2';
const INK = '#1c1a18';
const BARS = 40;

const condensed = (px: number) => `600 ${px}px ${CONDENSED}`;
const bold = (px: number) => `bold ${px}px ${SANS}`;
const plain = (px: number) => `${px}px ${SANS}`;

/** One large shape between the heights `top` and `bottom`, one of five. */
function drawShape(ctx: Ctx2D, kind: number, size: number, top: number, bottom: number): void {
  const margin = size * 0.07;
  const height = bottom - top;
  const middle = (top + bottom) / 2;
  const radius = Math.min(height / 2, size * 0.27);
  const dot = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  if (kind === 0) {
    dot(size - margin - radius, middle, radius);
  } else if (kind === 1) {
    ctx.beginPath();
    ctx.arc(size / 2, bottom, Math.min(height, size * 0.43), Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 2) {
    // Seven stripes at 45°, together as wide as the space between the margins.
    const rise = Math.min(height, size * 0.4);
    const period = (size - margin * 2 - rise) / 6.55;
    const width = period * 0.55;
    const low = middle + rise / 2;
    for (let i = 0; i < 7; i++) {
      const x = margin + i * period;
      ctx.beginPath();
      ctx.moveTo(x, low);
      ctx.lineTo(x + width, low);
      ctx.lineTo(x + width + rise, low - rise);
      ctx.lineTo(x + rise, low - rise);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 3) {
    ctx.lineWidth = radius / 13;
    for (let ring = 1; ring <= 6; ring++) {
      ctx.beginPath();
      ctx.arc(
        size - margin - radius,
        middle,
        (radius * ring) / 6 - ctx.lineWidth / 2,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
  } else {
    const side = Math.min(height, size * 0.6);
    const cell = side / 6;
    for (let row = 0; row < 6; row++) {
      for (let column = 0; column < 6; column++) {
        dot(
          size - margin - side + (column + 0.5) * cell,
          middle - side / 2 + (row + 0.5) * cell,
          cell * 0.3,
        );
      }
    }
  }
}

/** A dot or a bar, somewhere between the heights `top` and `bottom`. */
function drawAccent(
  ctx: Ctx2D,
  random: () => number,
  size: number,
  top: number,
  bottom: number,
): void {
  const margin = size * 0.07;
  const bar = random() < 0.5;
  const width = size * (bar ? 0.16 : 0.06);
  const height = size * (bar ? 0.022 : 0.06);
  const x = margin + random() * (size - margin * 2 - width);
  const y = top + random() * (bottom - top - height);
  if (bar) {
    ctx.fillRect(x, y, width, height);
  } else {
    ctx.beginPath();
    ctx.arc(x + height / 2, y + height / 2, height / 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A generated front cover for a jacket, `size` pixels square, used until real art loads. */
export function drawFrontCover(ctx: Ctx2D, size: number, art: RecordArt): void {
  const {record} = art;
  const margin = size * 0.07;
  const [dominant, secondary, accent] = record.cover.palette;
  const ink = contrastOn(dominant);
  const seed = hash(record.id);

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = dominant;
  ctx.fillRect(0, 0, size, size);

  // The type is measured first: the shapes get the room it leaves, so nothing is under it.
  const artist = spacedLetters(
    ctx,
    record.artist.toUpperCase(),
    size - margin * 2,
    size * 0.055,
    Math.round(size * 0.03),
    0.3,
    condensed,
  );
  const artistFont = ctx.font;
  const artistBaseline = margin + artist.size * 0.75;
  const title = fitLines(
    ctx,
    record.title,
    size * 0.84,
    3,
    size * 0.125,
    Math.round(size * 0.05),
    bold,
  );
  const titleFont = ctx.font;
  const leading = title.size * 1.05;
  const firstBaseline = size - margin - size * 0.065 - (title.lines.length - 1) * leading;

  const top = artistBaseline + size * 0.05;
  const bottom = firstBaseline - title.size * 0.75 - size * 0.05;
  ctx.save();
  ctx.fillStyle = secondary;
  ctx.strokeStyle = secondary;
  drawShape(ctx, seed % 5, size, top, bottom);
  ctx.restore();
  ctx.fillStyle = accent;
  drawAccent(ctx, prng(seed), size, top, bottom);

  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = artistFont;
  for (const {char, x} of artist.letters) ctx.fillText(char, margin + x, artistBaseline);

  ctx.textAlign = 'left';
  ctx.font = titleFont;
  title.lines.forEach((line, i) => ctx.fillText(line, margin, firstBaseline + i * leading));

  ctx.textAlign = 'right';
  ctx.font = condensed(size * 0.034);
  ctx.fillText(String(record.year), size - margin, size - margin);
  ctx.restore();
}

/** One line of type, shrunk from `max` towards `min` and then cut to fit `width`. */
function fitted(
  ctx: Ctx2D,
  text: string,
  x: number,
  y: number,
  width: number,
  max: number,
  min: number,
  font: (px: number) => string,
): void {
  fitText(ctx, text, width, max, Math.round(min), font);
  ctx.fillText(ellipsise(ctx, text, width), x, y);
}

function drawTracks(ctx: Ctx2D, size: number, record: CatalogRecord): void {
  const margin = size * 0.075;
  const gutter = size * 0.06;
  const column = (size - margin * 2 - gutter) / 2;
  const rowsTop = margin + size * 0.23;
  const room = size - margin - size * 0.12 - rowsTop;
  const longest = Math.max(1, ...record.sides.map((side) => side.tracks.length));
  const type = Math.max(1, Math.floor(Math.min(size * 0.031, room / (longest * 1.6))));
  const step = Math.min(type * 2.1, room / longest);

  record.sides.forEach((side, s) => {
    const letter = 'AB'[s]!;
    const x = margin + s * (column + gutter);
    ctx.textAlign = 'left';
    ctx.font = condensed(size * 0.034);
    ctx.fillText(`SIDE ${letter}`, x, margin + size * 0.195);

    ctx.font = plain(type);
    side.tracks.forEach((track, i) => {
      const y = rowsTop + i * step + type;
      const duration = formatDuration(track.duration);
      const titleRoom = column - type * 2.8 - ctx.measureText(duration).width;
      ctx.textAlign = 'left';
      ctx.fillText(`${letter}${i + 1}`, x, y);
      ctx.fillText(ellipsise(ctx, track.title, titleRoom), x + type * 2.2, y);
      ctx.textAlign = 'right';
      ctx.fillText(duration, x + column, y);
    });
  });
}

function drawBarcode(
  ctx: Ctx2D,
  x: number,
  y: number,
  width: number,
  height: number,
  id: string,
): void {
  const random = prng(hash(id));
  const bars = Array.from({length: BARS}, () => 1 + Math.floor(random() * 3));
  // A gap of one unit between each two bars.
  const unit = width / (bars.reduce((sum, bar) => sum + bar, 0) + BARS - 1);
  let at = x;
  for (const bar of bars) {
    ctx.fillRect(at, y, bar * unit, height);
    at += (bar + 1) * unit;
  }
}

/** The back of the jacket: both sides' track lists with running times, credits, the year. */
export function drawBackCover(ctx: Ctx2D, size: number, art: RecordArt): void {
  const {record} = art;
  const margin = size * 0.075;
  const width = size - margin * 2;
  const bottom = size - margin;
  const [dominant] = record.cover.palette;

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = dominant;
  ctx.lineWidth = size * 0.012;
  ctx.strokeRect(size * 0.03, size * 0.03, size * 0.94, size * 0.94);

  ctx.fillStyle = INK;
  const artist = record.artist.toUpperCase();
  const top = margin + size * 0.035;
  fitted(ctx, artist, margin, top, width, size * 0.044, size * 0.028, condensed);
  fitted(ctx, record.title, margin, top + size * 0.07, width, size * 0.064, size * 0.036, bold);
  ctx.fillStyle = dominant;
  ctx.fillRect(margin, margin + size * 0.135, width, size * 0.004);

  ctx.fillStyle = INK;
  drawTracks(ctx, size, record);

  const barcode = size * 0.18;
  const house = record.source.kind === 'house' ? record.source : null;
  ctx.textAlign = 'left';
  ctx.font = plain(size * 0.028);
  ctx.fillText(`℗ ${record.year}`, margin, house ? bottom - size * 0.064 : bottom);
  if (house) {
    const room = width - barcode - size * 0.03;
    const small = [size * 0.022, size * 0.018] as const;
    fitted(ctx, house.credit, margin, bottom - size * 0.03, room, ...small, plain);
    fitted(ctx, house.licence, margin, bottom, room, ...small, plain);
  }
  drawBarcode(ctx, size - margin - barcode, bottom - size * 0.07, barcode, size * 0.07, record.id);
  ctx.restore();
}

/** The spine: artist and title along a strip `width` by `height` pixels (width is the long side). */
export function drawSpine(ctx: Ctx2D, width: number, height: number, art: RecordArt): void {
  const {record} = art;
  const background = shade(record.cover.palette[0], -0.15);
  const name = `${record.artist} · ${record.title}`.toUpperCase();

  ctx.save();
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = contrastOn(background);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  fitted(ctx, name, width * 0.04, height / 2, width * 0.88, height * 0.6, height * 0.36, condensed);
  ctx.textAlign = 'right';
  ctx.font = condensed(Math.floor(height * 0.46));
  ctx.fillText(String(record.year), width * 0.99, height / 2);
  ctx.restore();
}
