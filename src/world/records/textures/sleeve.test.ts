import {describe, expect, it} from 'vitest';
import type {CatalogRecord} from '../../../data/types';
import {drawDivider, drawPaperSleeve} from './index';
import {artOf, sample78} from './textures.viewer';
import {fakeCtx, fontPx, type Call} from './testing/fakeCtx';

const SIZE = 512;
const KRAFT = '#c9a66b';

const textOf = (call: Call) => call.args[0] as string;
const at = (call: Call, i: number) => call.args[i] as number;

describe('drawPaperSleeve', () => {
  const draw = (record: CatalogRecord = sample78) => {
    const fake = fakeCtx();
    drawPaperSleeve(fake.ctx, SIZE, artOf(record));
    return fake;
  };
  const flecks = (record: CatalogRecord = sample78) =>
    draw(record)
      .named('fillRect')
      .filter((call) => at(call, 2) <= 3 && at(call, 3) <= 3);
  const written = (text: string) =>
    draw()
      .named('fillText')
      .find((call) => textOf(call) === text)!;

  it('is kraft paper', () => {
    expect(draw().named('fillRect')[0]).toMatchObject({
      args: [0, 0, SIZE, SIZE],
      fillStyle: KRAFT,
    });
  });

  it('has exactly 900 fibre flecks of 1 to 3 px, some lighter and some darker', () => {
    const all = flecks();
    expect(all).toHaveLength(900);
    for (const fleck of all) {
      expect(Math.min(at(fleck, 2), at(fleck, 3))).toBeGreaterThanOrEqual(1);
    }
    const colors = [...new Set(all.map((fleck) => fleck.fillStyle))].sort();
    expect(colors).toHaveLength(2);
    expect(colors[0]! < KRAFT && colors[1]! > KRAFT).toBe(true);
  });

  it('scatters them the same way for the same record and another way for another', () => {
    const places = (record: CatalogRecord) => flecks(record).map((fleck) => fleck.args);
    expect(places(sample78)).toEqual(places(sample78));
    expect(places({...sample78, id: 'another'})).not.toEqual(places(sample78));
  });

  it('frames the cut-out with a double ring, without drawing a hole', () => {
    const {named} = draw();
    const arcs = named('arc');
    expect(arcs.map((arc) => arc.args.slice(0, 3))).toEqual([
      [SIZE / 2, SIZE / 2, SIZE * 0.33],
      [SIZE / 2, SIZE / 2, SIZE * 0.345],
    ]);
    expect(named('stroke').map((call) => call.strokeStyle)).toEqual(['#5a4427', '#5a4427']);
    expect(named('fill').some((call) => call.fillStyle === '#000000')).toBe(false);
  });

  it('prints the speed in serif capitals at the top, centred', () => {
    const head = written('SHELLAC · 78 RPM');
    expect(head.textAlign).toBe('center');
    expect(head.font).toContain('Georgia');
    expect(head.args[1]).toBe(SIZE / 2);
    expect(at(head, 2)).toBeLessThan(SIZE * 0.1);
  });

  it('prints the warning small at the bottom', () => {
    const warning = written('HANDLE WITH CARE · PLAY WITH A 78 STYLUS');
    expect(at(warning, 2)).toBeGreaterThan(SIZE * 0.9);
    expect(fontPx(warning.font)).toBeLessThan(fontPx(written('SHELLAC · 78 RPM').font));
  });

  it('sticks a white label at the top left with artist and title typed on two lines', () => {
    const {named, calls} = draw();
    const [sticker] = named('roundRect');
    const after = calls.slice(calls.indexOf(sticker!));
    expect(after.find((call) => call.name === 'fill')!.fillStyle).toBe('#ffffff');

    const [x, y] = named('translate')[0]!.args as number[];
    expect(x!).toBeLessThan(SIZE * 0.3);
    expect(y!).toBeLessThan(SIZE * 0.2);

    const typed = named('fillText').filter((call) => call.font.includes('Courier'));
    expect(typed.map(textOf)).toEqual([sample78.artist, sample78.title]);
    expect(at(typed[1]!, 2)).toBeGreaterThan(at(typed[0]!, 2));
    for (const line of typed) {
      expect(textOf(line).length * fontPx(line.font) * 0.55).toBeLessThanOrEqual(at(sticker!, 2));
    }
  });

  it('sticks it on askew, by at most 3 degrees, differently from record to record', () => {
    const angles = Array.from({length: 40}, (_, n) => {
      const [turn] = draw({...sample78, id: `record-${n}`}).named('rotate');
      return ((turn!.args[0] as number) * 180) / Math.PI;
    });
    for (const angle of angles) expect(Math.abs(angle)).toBeLessThanOrEqual(3);
    expect(Math.min(...angles)).toBeLessThan(-1);
    expect(Math.max(...angles)).toBeGreaterThan(1);
  });

  it('prints the longest performer in the crates whole', () => {
    const artist = 'Paul Whiteman and His Ambassador Orchestra';
    const {named} = draw({...sample78, artist});
    const [line] = named('fillText').filter((call) => call.font.includes('Courier'));
    expect(textOf(line!)).toBe(artist);
  });

  it('cuts a name too long for the sticker', () => {
    const artist = 'The Extraordinarily Long Winded Travelling Brass and Reed Society of Utrecht';
    const {named} = draw({...sample78, artist});
    const [line] = named('fillText').filter((call) => call.font.includes('Courier'));
    expect(textOf(line!)).toMatch(/…$/);
    expect(textOf(line!).length * fontPx(line!.font) * 0.55).toBeLessThanOrEqual(
      at(named('roundRect')[0]!, 2),
    );
  });
});

describe('drawDivider', () => {
  const draw = (label: string) => {
    const fake = fakeCtx();
    drawDivider(fake.ctx, 256, 64, label);
    return fake;
  };

  it('is kraft board with a darker 2 px edge at the top', () => {
    const [board, edge] = draw('Jazz').named('fillRect');
    expect(board).toMatchObject({args: [0, 0, 256, 64], fillStyle: KRAFT});
    expect(edge!.args).toEqual([0, 0, 256, 2]);
    expect(edge!.fillStyle < KRAFT).toBe(true);
  });

  it('writes the genre in bold condensed capitals in the middle', () => {
    const [name] = draw('Jazz').named('fillText');
    expect(name).toMatchObject({fillStyle: '#3a2c18'});
    expect(name!.args.slice(0, 2)).toEqual(['JAZZ', 128]);
    // Capitals are about 0.71 of the size high: the baseline sits half of that below the middle.
    expect(name!.textBaseline).toBe('alphabetic');
    expect(at(name!, 2) - (fontPx(name!.font) * 0.71) / 2).toBeCloseTo(32);
    expect(name!.textAlign).toBe('center');
    expect(name!.font).toMatch(/^bold .*Condensed/);
  });

  it('is 62 % of the height for a short name and fits 86 % of the width for a long one', () => {
    const size = (label: string) => fontPx(draw(label).named('fillText')[0]!.font);
    expect(size('Jazz')).toBe(Math.floor(64 * 0.62));
    const long = 'Electronic and Experimental';
    expect(long.length * size(long) * 0.55).toBeLessThanOrEqual(256 * 0.86);
    expect(long.length * (size(long) + 1) * 0.55).toBeGreaterThan(256 * 0.86);
  });
});
