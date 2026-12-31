import type {RecordArt} from '../../types';
import type {Ctx2D} from './index';
import {strokeCircle} from './shapes';
import {
  CONDENSED,
  INK,
  SERIF,
  TYPEWRITER,
  drawFitted,
  ellipsise,
  fitText,
  hash,
  prng,
  shade,
} from './text';

const KRAFT = '#c9a66b';
const PRINT = '#5a4427';
const FLECKS = 900;
/** Height of a capital as a fraction of the font size. */
const CAP = 0.71;

/** The printed face of a 78's paper sleeve, `size` pixels square: kraft paper, period type. */
export function drawPaperSleeve(ctx: Ctx2D, size: number, art: RecordArt): void {
  const {record} = art;
  const random = prng(hash(record.id));
  const centre = size / 2;

  ctx.save();
  ctx.fillStyle = KRAFT;
  ctx.fillRect(0, 0, size, size);

  const fibres = [shade(KRAFT, 0.2), shade(KRAFT, -0.2)];
  for (let i = 0; i < FLECKS; i++) {
    ctx.fillStyle = fibres[random() < 0.5 ? 0 : 1]!;
    const x = random() * (size - 3);
    const y = random() * (size - 3);
    ctx.fillRect(x, y, 1 + random() * 2, 1 + random() * 2);
  }

  // The ring round the cut-out: the sleeve's model makes the hole.
  ctx.strokeStyle = PRINT;
  ctx.lineWidth = size * 0.005;
  for (const radius of [0.33, 0.345]) strokeCircle(ctx, centre, centre, size * radius);

  ctx.fillStyle = PRINT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${size * 0.038}px ${SERIF}`;
  ctx.fillText('SHELLAC · 78 RPM', centre, size * 0.052);
  ctx.font = `${size * 0.026}px ${SERIF}`;
  ctx.fillText('HANDLE WITH CARE · PLAY WITH A 78 STYLUS', centre, size * 0.944);

  const width = size * 0.42;
  const height = size * 0.108;
  ctx.translate(size * 0.235, size * 0.14);
  ctx.rotate(((random() * 6 - 3) * Math.PI) / 180);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-width / 2, -height / 2, width, height, size * 0.012);
  ctx.fill();

  const typed = (px: number) => `bold ${px}px ${TYPEWRITER}`;
  ctx.fillStyle = INK;
  [record.artist, record.title].forEach((line, i) => {
    const y = (i - 0.5) * height * 0.4;
    drawFitted(ctx, line, 0, y, width * 0.93, size * 0.036, size * 0.018, typed);
  });
  ctx.restore();
}

/** The tab of a crate divider with the genre's name, `width` by `height` pixels. */
export function drawDivider(ctx: Ctx2D, width: number, height: number, label: string): void {
  const font = (px: number) => `bold ${px}px ${CONDENSED}`;
  const name = label.toUpperCase();

  ctx.save();
  ctx.fillStyle = KRAFT;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = shade(KRAFT, -0.3);
  ctx.fillRect(0, 0, width, 2);

  ctx.fillStyle = '#3a2c18';
  ctx.textAlign = 'center';
  // Centred on the capitals: the `middle` baseline centres the em box and sits them high.
  ctx.textBaseline = 'alphabetic';
  const room = width * 0.86;
  const size = fitText(ctx, name, room, height * 0.62, Math.round(height * 0.2), font);
  ctx.fillText(ellipsise(ctx, name, room), width / 2, (height + size * CAP) / 2);
  ctx.restore();
}
