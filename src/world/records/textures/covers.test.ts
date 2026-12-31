import {describe, expect, it} from 'vitest';
import type {CatalogRecord} from '../../../data/types';
import {drawBackCover, drawFrontCover, drawSpine} from './index';
import {hash} from './text';
import {artOf, sample78, sampleLp} from './textures.viewer';
import {fakeCtx, fontPx, type Call} from './testing/fakeCtx';

const SIZE = 512;
const MARGIN = SIZE * 0.07;
const [DOMINANT, SECONDARY, ACCENT] = sampleLp.cover.palette;

const textOf = (call: Call) => call.args[0] as string;
const at = (call: Call, i: number) => call.args[i] as number;

describe('drawFrontCover', () => {
  const draw = (record: CatalogRecord = sampleLp) => {
    const fake = fakeCtx();
    drawFrontCover(fake.ctx, SIZE, artOf(record));
    return fake;
  };
  /** The first id that picks shape `kind`. */
  const idFor = (kind: number) =>
    Array.from({length: 100}, (_, n) => `record-${n}`).find((id) => hash(id) % 5 === kind)!;
  const withId = (id: string) => draw({...sampleLp, id});

  /** The path calls made while painting in `color`. */
  const painted = (calls: Call[], color: string) =>
    calls.filter(
      (call) =>
        ['arc', 'moveTo', 'lineTo', 'fillRect', 'fill', 'stroke'].includes(call.name) &&
        (call.fillStyle === color || call.strokeStyle === color),
    );
  const count = (calls: Call[], name: string) => calls.filter((call) => call.name === name).length;

  it('fills the square with the dominant colour', () => {
    const [first] = draw().named('fillRect');
    expect(first).toMatchObject({args: [0, 0, SIZE, SIZE], fillStyle: DOMINANT});
  });

  it('spaces the artist out in capitals at the top left, 5.5 % of the size', () => {
    const {named} = draw();
    const letters = named('fillText').filter((call) => textOf(call).length === 1);
    expect(letters.map(textOf).join('')).toBe('THE PAPER LANTERNS');
    expect(fontPx(letters[0]!.font)).toBe(Math.floor(SIZE * 0.055));
    expect(at(letters[0]!, 1)).toBeCloseTo(MARGIN + (fontPx(letters[0]!.font) * 0.55) / 2);
    expect(at(letters[0]!, 2)).toBeLessThan(SIZE * 0.15);
    // Wider apart than the letters are wide.
    expect(at(letters[1]!, 1) - at(letters[0]!, 1)).toBeGreaterThan(
      fontPx(letters[0]!.font) * 0.55 * 1.3,
    );
  });

  it('sets the title large at the bottom left, on three lines at most within 84 %', () => {
    const lines = draw()
      .named('fillText')
      .filter((call) => call.font.startsWith('bold'));
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.map(textOf).join(' ')).toBe(sampleLp.title);
    for (const line of lines) {
      expect(at(line, 1)).toBeCloseTo(MARGIN);
      expect(at(line, 2)).toBeGreaterThan(SIZE / 2);
      expect(fontPx(line.font)).toBeGreaterThan(SIZE * 0.08);
      expect(textOf(line).length * fontPx(line.font) * 0.55).toBeLessThanOrEqual(SIZE * 0.84);
    }
  });

  it('writes the year small at the bottom right, inside the margin', () => {
    const year = draw()
      .named('fillText')
      .find((call) => textOf(call) === '1974')!;
    expect(year.textAlign).toBe('right');
    expect(at(year, 1)).toBeCloseTo(SIZE - MARGIN);
    expect(at(year, 2)).toBeCloseTo(SIZE - MARGIN);
    expect(fontPx(year.font)).toBeLessThan(SIZE * 0.04);
  });

  it.each([
    ['#1d3557', '#f7f3ea'],
    ['#f3ecdd', '#111111'],
  ])('writes on %s in %s', (background, ink) => {
    const {named} = draw({...sampleLp, cover: {palette: [background, SECONDARY, ACCENT]}});
    expect(new Set(named('fillText').map((call) => call.fillStyle))).toEqual(new Set([ink]));
  });

  it('draws a circle off centre for one hash', () => {
    const shape = painted(withId(idFor(0)).calls, SECONDARY);
    expect(count(shape, 'arc')).toBe(1);
    const arc = shape.find((call) => call.name === 'arc')!;
    expect(at(arc, 0)).not.toBeCloseTo(SIZE / 2);
    expect(at(arc, 4) - at(arc, 3)).toBeCloseTo(Math.PI * 2);
  });

  it('draws a half disc rising for another', () => {
    const shape = painted(withId(idFor(1)).calls, SECONDARY);
    expect(count(shape, 'arc')).toBe(1);
    const arc = shape.find((call) => call.name === 'arc')!;
    expect([at(arc, 3), at(arc, 4)]).toEqual([Math.PI, Math.PI * 2]);
  });

  it('draws seven diagonal stripes for another', () => {
    const shape = painted(withId(idFor(2)).calls, SECONDARY);
    expect(count(shape, 'fill')).toBe(7);
    expect(count(shape, 'lineTo')).toBe(21);
    expect(count(shape, 'arc')).toBe(0);
    const [start, , slant] = shape;
    expect(at(slant!, 0)).not.toBe(at(start!, 0));
  });

  it('draws six concentric rings for another', () => {
    const shape = painted(withId(idFor(3)).calls, SECONDARY);
    const arcs = shape.filter((call) => call.name === 'arc');
    expect(arcs).toHaveLength(6);
    expect(count(shape, 'stroke')).toBe(6);
    expect(new Set(arcs.map((arc) => `${at(arc, 0)},${at(arc, 1)}`)).size).toBe(1);
    expect(new Set(arcs.map((arc) => at(arc, 2))).size).toBe(6);
  });

  it('draws a six by six grid of dots for the last', () => {
    const arcs = painted(withId(idFor(4)).calls, SECONDARY).filter((call) => call.name === 'arc');
    expect(arcs).toHaveLength(36);
    expect(new Set(arcs.map((arc) => at(arc, 0))).size).toBe(6);
    expect(new Set(arcs.map((arc) => at(arc, 1))).size).toBe(6);
  });

  it('keeps the large shape and the accent off the type, whatever the id', () => {
    const accents = new Set<string>();
    for (let n = 0; n < 200; n++) {
      const {calls, named} = withId(`record-${n}`);
      const text = named('fillText');
      const artistBaseline = at(
        text.find((call) => textOf(call) === 'T')!,
        2,
      );
      const title = text.filter((call) => call.font.startsWith('bold'));
      const titleTop = at(title[0]!, 2) - fontPx(title[0]!.font) * 0.75;

      const spans = [...painted(calls, SECONDARY), ...painted(calls, ACCENT)].flatMap((call) => {
        if (call.name === 'arc') {
          const [, y, r, , end] = call.args as number[];
          const half = end === Math.PI * 2 && call.args[3] === Math.PI;
          return [[y! - r!, half ? y! : y! + r!]];
        }
        if (call.name === 'fillRect') return [[at(call, 1), at(call, 1) + at(call, 3)]];
        if (call.name === 'moveTo' || call.name === 'lineTo') return [[at(call, 1), at(call, 1)]];
        return [];
      });
      expect(spans.length).toBeGreaterThan(1);
      for (const [top, bottom] of spans) {
        expect(top).toBeGreaterThan(artistBaseline);
        expect(bottom).toBeLessThan(titleTop);
      }
      const accent = painted(calls, ACCENT).find((call) => call.name !== 'fill')!;
      accents.add(`${accent.name} ${at(accent, 0).toFixed()} ${at(accent, 1).toFixed()}`);
    }
    // A dot or a bar, in many places.
    expect(accents.size).toBeGreaterThan(150);
    expect([...accents].some((each) => each.startsWith('arc'))).toBe(true);
    expect([...accents].some((each) => each.startsWith('fillRect'))).toBe(true);
  });

  it('draws the same record the same way every time', () => {
    expect(draw().calls).toEqual(draw().calls);
  });
});

describe('drawBackCover', () => {
  const draw = (record: CatalogRecord = sampleLp) => {
    const fake = fakeCtx();
    drawBackCover(fake.ctx, SIZE, artOf(record));
    return fake;
  };
  const find = (calls: Call[], text: string) => calls.find((call) => textOf(call) === text)!;
  const longSide: CatalogRecord = {
    ...sampleLp,
    sides: [
      {tracks: Array.from({length: 30}, (_, i) => ({title: `Song ${i + 1}`, duration: 100}))},
      sampleLp.sides[1]!,
    ],
  };
  const bars = (record: CatalogRecord) =>
    draw(record)
      .named('fillRect')
      .filter((call) => call.fillStyle === '#1c1a18')
      .map((call) => call.args as number[]);

  it('is paper with a thin frame in the dominant colour', () => {
    const {named} = draw();
    expect(named('fillRect')[0]).toMatchObject({args: [0, 0, SIZE, SIZE], fillStyle: '#f1ece2'});
    const [frame] = named('strokeRect');
    expect(frame!.strokeStyle).toBe(DOMINANT);
    expect(frame!.lineWidth).toBeCloseTo(SIZE * 0.012);
  });

  it('heads it with the artist in capitals and the title below', () => {
    const {named} = draw();
    const artist = find(named('fillText'), 'THE PAPER LANTERNS');
    const title = find(named('fillText'), sampleLp.title);
    expect(at(title, 2)).toBeGreaterThan(at(artist, 2));
    expect(title.font).toContain('bold');
  });

  const RULE_HEIGHT = SIZE * 0.004;
  const ruleOf = (fake: ReturnType<typeof fakeCtx>) =>
    at(
      fake.named('fillRect').find((call) => call.args[3] === RULE_HEIGHT)!,
      1,
    );

  it.each([
    ['Blue', 32],
    // Too long for one line at the largest size, so shrunk: still one line.
    [sampleLp.title, 20],
  ])('sets "%s" on one line at %s px, with the rule and the rows under it', (title, px) => {
    const fake = draw({...sampleLp, title});
    const written = fake.named('fillText');
    const heading = find(written, title);
    expect(fontPx(heading.font)).toBe(px);
    expect(at(heading, 1)).toBeCloseTo(SIZE * 0.075);
    expect(at(heading, 2)).toBeCloseTo(SIZE * (0.075 + 0.035 + 0.07));
    expect(ruleOf(fake)).toBeCloseTo(SIZE * (0.075 + 0.135));
    expect(at(find(written, 'SIDE A'), 2)).toBeCloseTo(SIZE * (0.075 + 0.195));
    expect(at(find(written, 'A1'), 2)).toBeCloseTo(SIZE * (0.075 + 0.23) + 13);
  });

  const ZIGGY = 'The Rise and Fall of Ziggy Stardust and the Spiders from Mars';
  const ziggy = {title: ZIGGY, artist: 'David Bowie'};
  const titleLines = (fake: ReturnType<typeof fakeCtx>) =>
    fake.named('fillText').filter((call) => call.font.startsWith('bold'));

  it('wraps a title one line would cut onto two, whole', () => {
    const lines = titleLines(draw({...sampleLp, ...ziggy}));
    expect(lines).toHaveLength(2);
    expect(lines.map(textOf).join(' ')).toBe(ZIGGY);
    expect(lines.map(textOf).join('')).not.toContain('…');
    const [first, second] = lines;
    expect(at(first!, 2)).toBeCloseTo(SIZE * (0.075 + 0.035 + 0.07));
    expect(at(second!, 2) - at(first!, 2)).toBeCloseTo(fontPx(first!.font) * 1.1);
    for (const line of lines) {
      expect(at(line, 1)).toBeCloseTo(SIZE * 0.075);
      expect(textOf(line).length * fontPx(line.font) * 0.55).toBeLessThanOrEqual(SIZE * 0.85);
    }
  });

  it('moves the rule, the headings and the first rows down by the second line', () => {
    const short = draw({...sampleLp, title: 'Blue'});
    const long = draw({...sampleLp, ...ziggy});
    const [first, second] = titleLines(long);
    const drop = at(second!, 2) - at(first!, 2);
    expect(drop).toBeGreaterThan(0);
    expect(ruleOf(long) - ruleOf(short)).toBeCloseTo(drop);
    for (const text of ['SIDE A', 'SIDE B', 'A1', 'B1']) {
      const moved = at(find(long.named('fillText'), text), 2);
      expect(moved - at(find(short.named('fillText'), text), 2)).toBeCloseTo(drop);
    }
  });

  it('shares what room is left among the rows, which end where they did', () => {
    /** The foot of the thirtieth row, from the first two. */
    const rows = (title: string) => {
      const written = draw({...longSide, title}).named('fillText');
      const first = find(written, 'A1');
      const step = at(find(written, 'A2'), 2) - at(first, 2);
      return {step, foot: at(first, 2) - fontPx(first.font) + 30 * step};
    };
    expect(rows(ZIGGY).step).toBeLessThan(rows('Blue').step);
    expect(rows(ZIGGY).foot).toBeCloseTo(rows('Blue').foot);
  });

  it('wraps at the largest size at which nothing is cut', () => {
    // At 23 px a line holds 34 letters, and the second line has 34; at 24 px it would be cut.
    const lines = titleLines(draw({...sampleLp, ...ziggy}));
    expect(lines.map(textOf)).toEqual([
      'The Rise and Fall of Ziggy',
      'Stardust and the Spiders from Mars',
    ]);
    for (const line of lines) expect(fontPx(line.font)).toBe(23);
  });

  it('cuts a title that two lines cannot hold, at the smallest size, and still makes way', () => {
    const endless = Array.from({length: 24}, () => 'word').join(' ');
    const fake = draw({...sampleLp, title: endless});
    const lines = titleLines(fake);
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(fontPx(line.font)).toBe(Math.round(SIZE * 0.036));
    expect(textOf(lines[1]!).endsWith('…')).toBe(true);
    expect(textOf(lines[0]!)).not.toContain('…');
    const short = draw({...sampleLp, title: 'Blue'});
    expect(ruleOf(fake) - ruleOf(short)).toBeCloseTo(Math.round(SIZE * 0.036) * 1.1);
  });

  it('lists every track of both sides with its number and running time', () => {
    const {named} = draw();
    const written = named('fillText');
    expect(find(written, 'SIDE A')).toBeDefined();
    expect(at(find(written, 'SIDE B'), 1)).toBeGreaterThan(SIZE / 2);
    sampleLp.sides.forEach((side, s) => {
      side.tracks.forEach((track, i) => {
        const number = find(written, `${'AB'[s]}${i + 1}`);
        const row = written.filter((call) => at(call, 2) === at(number, 2));
        const column = row.slice(row.indexOf(number), row.indexOf(number) + 3);
        expect(textOf(column[1]!).replace('…', '').length).toBeGreaterThan(5);
        expect(track.title.startsWith(textOf(column[1]!).replace('…', ''))).toBe(true);
        const minutes = Math.floor(track.duration / 60);
        const seconds = String(track.duration % 60).padStart(2, '0');
        expect(column[2]).toMatchObject({textAlign: 'right'});
        expect(textOf(column[2]!)).toBe(`${minutes}:${seconds}`);
      });
    });
  });

  it('shrinks the type so that the longer side fits above the footer', () => {
    const short = find(draw().named('fillText'), 'A1');
    const {named} = draw(longSide);
    const long = find(named('fillText'), 'A1');
    expect(fontPx(long.font)).toBeLessThan(fontPx(short.font));
    const last = find(named('fillText'), 'A30');
    expect(at(last, 2)).toBeLessThan(at(find(named('fillText'), '℗ 1974'), 2) - SIZE * 0.03);
  });

  it('keeps a title of everyday length whole when the side is short', () => {
    const texts = draw().texts();
    expect(texts).toContain('Morning on the Quay');
    expect(texts).toContain('The Long Crossing');
  });

  it('ends a title too long for its column in an ellipsis', () => {
    const title = 'A title that goes on and on well past the edge of any column you like';
    const record = {...sampleLp, sides: [{tracks: [{title, duration: 61}]}, sampleLp.sides[1]!]};
    const written = draw(record).named('fillText');
    const cut = written.find((call) => textOf(call).startsWith('A title'))!;
    expect(textOf(cut)).toMatch(/…$/);
    const time = find(written, '1:01');
    expect(at(cut, 1) + textOf(cut).length * fontPx(cut.font) * 0.55).toBeLessThan(
      at(time, 1) - textOf(time).length * fontPx(time.font) * 0.55,
    );
  });

  it('writes the year at the foot, on the left', () => {
    const year = find(draw().named('fillText'), '℗ 1974');
    expect(year.textAlign).toBe('left');
    expect(at(year, 1)).toBeLessThan(SIZE * 0.15);
    expect(at(year, 2)).toBeGreaterThan(SIZE * 0.85);
  });

  it('shows the credit and licence of a house record, and none for another', () => {
    const house = draw(sample78).texts();
    expect(house).toContain("Ada Merriweather's Creole Orchestra, a made-up side, 1923");
    expect(house).toContain('Public domain in the United States');
    expect(draw().texts().join(' ')).not.toContain('Public domain');
  });

  it('draws a barcode of forty bars at the bottom right, its widths from the record', () => {
    const drawn = bars(sampleLp);
    expect(drawn).toHaveLength(40);
    expect(new Set(drawn.map(([, , width]) => width!.toFixed(3))).size).toBeGreaterThan(1);
    drawn.forEach(([x, y, width], i) => {
      expect(x).toBeGreaterThan(SIZE * 0.6);
      expect(y).toBeGreaterThan(SIZE * 0.8);
      expect(x! + width!).toBeLessThanOrEqual(SIZE * 0.95);
      if (i > 0) expect(x).toBeGreaterThan(drawn[i - 1]![0]! + drawn[i - 1]![2]!);
    });
    expect(bars(sampleLp)).toEqual(drawn);
    expect(bars({...sampleLp, id: 'another'})).not.toEqual(drawn);
  });
});

describe('drawSpine', () => {
  const WIDTH = 512;
  const HEIGHT = 24;
  const draw = (record: CatalogRecord = sampleLp) => {
    const fake = fakeCtx();
    drawSpine(fake.ctx, WIDTH, HEIGHT, artOf(record));
    return fake;
  };

  it('fills the strip with the dominant colour, darkened', () => {
    expect(draw().named('fillRect')[0]).toMatchObject({
      args: [0, 0, WIDTH, HEIGHT],
      fillStyle: '#192d4a',
    });
  });

  it('writes artist and title from 4 % in, fitted to 88 % of the width', () => {
    const [name] = draw().named('fillText');
    expect(textOf(name!)).toBe('THE PAPER LANTERNS · NIGHT FERRY TO THE NORTHERN LIGHTHOUSES');
    expect(name!.textAlign).toBe('left');
    expect(at(name!, 1)).toBeCloseTo(WIDTH * 0.04);
    expect(at(name!, 2)).toBe(HEIGHT / 2);
    expect(textOf(name!).length * fontPx(name!.font) * 0.55).toBeLessThanOrEqual(WIDTH * 0.88);
    expect(name!.fillStyle).toBe('#f7f3ea');
  });

  it('cuts a name too long even at the smallest size', () => {
    const [name] = draw({...sampleLp, title: 'Very long '.repeat(20)}).named('fillText');
    expect(textOf(name!)).toMatch(/…$/);
    expect(textOf(name!).length * fontPx(name!.font) * 0.55).toBeLessThanOrEqual(WIDTH * 0.88);
  });

  it('writes the year at the right end, clear of the name', () => {
    const year = draw()
      .named('fillText')
      .find((call) => textOf(call) === '1974')!;
    expect(year.textAlign).toBe('right');
    expect(at(year, 1) - 4 * fontPx(year.font) * 0.55).toBeGreaterThan(WIDTH * 0.92);
    expect(at(year, 1)).toBeLessThanOrEqual(WIDTH);
  });
});
