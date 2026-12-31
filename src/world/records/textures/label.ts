import type {Speed} from '../../../sim/types';
import type {RecordArt} from '../../types';
import type {Ctx2D} from './index';
import {
  CONDENSED,
  SANS,
  SERIF,
  contrastOn,
  ellipsise,
  fitLines,
  shade,
  spacedLetters,
} from './text';

const SPEED: Record<Speed, string> = {33: '33⅓ RPM', 45: '45 RPM', 78: '78 RPM'};
const GOLD = '#d8b25a';
const HOLE = '#14110f';
/** The widest the artist may reach round the top of the disc: 75° either side of 12 o'clock. */
const ARC = (150 * Math.PI) / 180;
const LINES = 6;

const sideLetter = (side: number) => (side === 0 ? 'A' : 'B');

function disc(ctx: Ctx2D, centre: number, radius: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(centre, centre, radius, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx: Ctx2D, centre: number, radius: number, width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(centre, centre, radius, 0, Math.PI * 2);
  ctx.stroke();
}

/** Lines of type centred on `x`, the block centred on `y`. */
function block(ctx: Ctx2D, lines: string[], x: number, y: number, leading: number): void {
  lines.forEach((line, i) => ctx.fillText(line, x, y + (i - (lines.length - 1) / 2) * leading));
}

/** One line of type centred on (`x`, `y`), cut with an ellipsis if wider than `maxWidth`. */
function line(
  ctx: Ctx2D,
  text: string,
  x: number,
  y: number,
  font: string,
  maxWidth: number,
): void {
  ctx.font = font;
  ctx.fillText(ellipsise(ctx, text, maxWidth), x, y);
}

/** The track list of a side, numbered; a long one ends by saying how many more there are. */
function trackRows(art: RecordArt): string[] {
  const titles = (art.record.sides[art.side]?.tracks ?? []).map((t, i) => `${i + 1}. ${t.title}`);
  if (titles.length <= LINES) return titles;
  return [...titles.slice(0, LINES - 1), `+ ${titles.length - LINES + 1} more`];
}

function drawLpLabel(ctx: Ctx2D, size: number, art: RecordArt): void {
  const {record} = art;
  const c = size / 2;
  const r = size / 2;
  const [dominant, , accent] = record.cover.palette;
  const ink = contrastOn(dominant);
  const condensed = (px: number) => `600 ${px}px ${CONDENSED}`;
  const bold = (px: number) => `bold ${px}px ${SANS}`;

  disc(ctx, c, r, dominant);
  ring(ctx, c, r * 0.92, size * 0.015, accent);
  ctx.fillStyle = ink;

  const artist = spacedLetters(
    ctx,
    record.artist.toUpperCase(),
    r * 0.78 * ARC,
    size * 0.058,
    Math.round(size * 0.032),
    0.24,
    condensed,
  );
  for (const {char, x} of artist.letters) {
    const angle = (x - artist.width / 2) / (r * 0.78);
    ctx.save();
    ctx.translate(c + r * 0.78 * Math.sin(angle), c - r * 0.78 * Math.cos(angle));
    ctx.rotate(angle);
    ctx.fillText(char, 0, 0);
    ctx.restore();
  }

  const title = fitLines(
    ctx,
    record.title,
    size * 0.6,
    2,
    size * 0.074,
    Math.round(size * 0.042),
    bold,
  );
  const leading = title.size * 1.1;
  // The last line stays just above the hole, however many there are.
  block(ctx, title.lines, c, c - r * 0.21 - ((title.lines.length - 1) * leading) / 2, leading);

  line(ctx, 'SIDE', c - r * 0.55, c - r * 0.05, condensed(size * 0.032), r * 0.4);
  line(ctx, sideLetter(art.side), c - r * 0.55, c + r * 0.11, bold(size * 0.11), r * 0.4);
  line(ctx, SPEED[art.speed], c + r * 0.55, c + r * 0.03, condensed(size * 0.04), r * 0.5);

  trackRows(art).forEach((row, i) => {
    line(ctx, row, c, c + r * (0.25 + i * 0.082), `${size * 0.033}px ${SANS}`, r * 1.02);
  });

  line(ctx, String(record.year), c, c + r * 0.8, condensed(size * 0.036), r * 0.6);
  disc(ctx, c, r * 0.072, HOLE);
}

function drawShellacLabel(ctx: Ctx2D, size: number, art: RecordArt): void {
  const {record} = art;
  const c = size / 2;
  const r = size / 2;
  const serif = (px: number) => `${px}px ${SERIF}`;
  const italic = (px: number) => `italic ${px}px ${SERIF}`;

  disc(ctx, c, r, shade(record.cover.palette[0], -0.55));
  ring(ctx, c, r * 0.96, size * 0.004, GOLD);
  ring(ctx, c, r * 0.9, size * 0.004, GOLD);
  ctx.fillStyle = GOLD;

  const title = fitLines(
    ctx,
    record.title,
    r * 1.2,
    2,
    size * 0.09,
    Math.round(size * 0.045),
    (px) => `bold ${serif(px)}`,
  );
  block(ctx, title.lines, c, c - r * 0.44, title.size * 1.15);

  line(ctx, '78 RPM', c - r * 0.55, c, serif(size * 0.038), r * 0.5);
  line(ctx, sideLetter(art.side), c + r * 0.55, c, `bold ${serif(size * 0.1)}`, r * 0.4);

  const performer = fitLines(
    ctx,
    record.artist,
    r * 1.25,
    2,
    size * 0.056,
    Math.round(size * 0.034),
    italic,
  );
  block(ctx, performer.lines, c, c + r * 0.38, performer.size * 1.2);

  line(ctx, String(record.year), c, c + r * 0.72, serif(size * 0.042), r * 0.6);
  disc(ctx, c, r * 0.095, HOLE);
}

/**
 * The centre label of a record, drawn to fill a square of `size` pixels (the label is the
 * circle inscribed in it). Artist, title, side letter, speed, the side's track list, in the
 * record's palette. Our own design: no real label's name, logo or layout.
 */
export function drawLabel(ctx: Ctx2D, size: number, art: RecordArt): void {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const draw = art.record.format === 'shellac10' ? drawShellacLabel : drawLpLabel;
  draw(ctx, size, art);
  ctx.restore();
}
