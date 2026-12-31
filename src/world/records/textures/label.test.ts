import {describe, expect, it} from 'vitest';
import type {CatalogRecord} from '../../../data/types';
import type {RecordArt} from '../../types';
import {drawLabel} from './index';
import {artOf, sample78, sampleLp} from './textures.viewer';
import {fakeCtx, fontPx, type Call} from './testing/fakeCtx';

const SIZE = 512;
const C = SIZE / 2;

function draw(art: RecordArt) {
  const fake = fakeCtx();
  drawLabel(fake.ctx, SIZE, art);
  return fake;
}

const textOf = (call: Call) => call.args[0] as string;
/** The radii of the arcs of full circles, with what they were painted in. */
function circles(calls: Call[]) {
  return calls.flatMap((call, i) => {
    if (call.name !== 'arc' || call.args[0] !== C || call.args[1] !== C) return [];
    const paint = calls.slice(i).find((c) => c.name === 'fill' || c.name === 'stroke')!;
    return [
      {
        radius: call.args[2] as number,
        how: paint.name,
        color: paint.name === 'fill' ? paint.fillStyle : paint.strokeStyle,
      },
    ];
  });
}

const nine: CatalogRecord = {
  ...sampleLp,
  sides: [
    {tracks: Array.from({length: 9}, (_, i) => ({title: `Song ${i + 1}`, duration: 100}))},
    sampleLp.sides[1]!,
  ],
};

describe('drawLabel on an LP', () => {
  it('clears the square and paints nothing but the disc, so the corners stay transparent', () => {
    const {calls, named} = draw(artOf(sampleLp));
    expect(calls.find((call) => call.name !== 'save')).toMatchObject({
      name: 'clearRect',
      args: [0, 0, SIZE, SIZE],
    });
    expect(named('fillRect')).toEqual([]);
    expect(circles(calls)[0]).toEqual({radius: C, how: 'fill', color: '#1d3557'});
  });

  it('rings the disc in the accent colour and punches the spindle hole', () => {
    const [, ring, hole] = circles(draw(artOf(sampleLp)).calls);
    expect(ring).toEqual({radius: C * 0.92, how: 'stroke', color: '#f1faee'});
    expect(hole!.radius).toBeCloseTo(C * 0.072);
    expect(hole!.how).toBe('fill');
  });

  it('writes every letter of the artist along the top arc, centred on 12 o’clock', () => {
    const {named, texts} = draw(artOf(sampleLp));
    const letters = named('fillText').filter((call) => textOf(call).length === 1);
    expect(texts().join('')).toContain('THE PAPER LANTERNS');

    const angles = named('rotate').map((call) => call.args[0] as number);
    expect(angles).toHaveLength('THE PAPER LANTERNS'.length);
    expect(letters.length).toBeGreaterThanOrEqual(angles.length);
    expect([...angles].sort((a, b) => a - b)).toEqual(angles);
    expect(angles[0]).toBeCloseTo(-angles.at(-1)!, 1);

    // Each letter sits at its angle on the circle of 78 % of the radius.
    const places = named('translate').map((call) => call.args as number[]);
    places.forEach(([x, y], i) => {
      expect(x).toBeCloseTo(C + C * 0.78 * Math.sin(angles[i]!));
      expect(y).toBeCloseTo(C - C * 0.78 * Math.cos(angles[i]!));
    });
  });

  it('keeps a very long artist on the upper part of the disc', () => {
    const artist = 'The Extraordinarily Long Winded Travelling Brass and Reed Society of Utrecht';
    const {named} = draw(artOf({...sampleLp, artist}));
    for (const call of named('rotate')) {
      expect(Math.abs(call.args[0] as number)).toBeLessThanOrEqual((75 * Math.PI) / 180);
    }
  });

  it('writes the title above the hole on at most two lines, within 60 % of the disc', () => {
    const {named} = draw(artOf(sampleLp));
    const lines = named('fillText').filter((call) =>
      /Night|Ferry|Northern|Lighthouses/.test(textOf(call)),
    );
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.map(textOf).join(' ')).toBe(sampleLp.title);
    for (const line of lines) {
      expect(line.args[2] as number).toBeLessThan(C - C * 0.072);
      expect(textOf(line).length * fontPx(line.font) * 0.55).toBeLessThanOrEqual(SIZE * 0.6);
    }
  });

  /** The title's lines: the bold type longer than the side letter. */
  const titleLines = (title: string) =>
    draw(artOf({...sampleLp, title}))
      .named('fillText')
      .filter((call) => call.font.startsWith('bold') && textOf(call).length > 1);
  const LAST_LINE = C - C * 0.21;

  it.each([
    ['Kind of Blue', 37, ['Kind of Blue']],
    // Two lines, and only at a size well under the largest.
    [sampleLp.title, 27, ['Night Ferry to the', 'Northern Lighthouses']],
  ])('sets "%s" at %s px, the last line just above the hole', (title, px, expected) => {
    const lines = titleLines(title);
    expect(lines.map(textOf)).toEqual(expected);
    lines.forEach((line, i) => {
      expect(fontPx(line.font)).toBe(px);
      expect(line.args[1]).toBe(C);
      expect(line.args[2] as number).toBeCloseTo(LAST_LINE - (lines.length - 1 - i) * px * 1.1);
    });
  });

  it.each([
    ['The Rise and Fall of Ziggy Stardust and the Spiders from Mars'],
    // Whole only under the smallest size two lines may have.
    ['The Rise and Fall of Ziggy Stardust and the Spiders from Mars, with the Outtakes'],
  ])('sets "%s" whole in three lines, above the hole and under the artist', (title) => {
    const lines = titleLines(title);
    expect(lines).toHaveLength(3);
    expect(lines.map(textOf).join(' ')).toBe(title);
    expect(lines.map(textOf).join('')).not.toContain('…');
    for (const line of lines) {
      expect(fontPx(line.font)).toBeGreaterThanOrEqual(Math.round(SIZE * 0.034));
      expect(textOf(line).length * fontPx(line.font) * 0.55).toBeLessThanOrEqual(SIZE * 0.6);
    }
    expect(lines[0]!.args[2] as number).toBeGreaterThanOrEqual(C - C * 0.62);
    expect(lines.at(-1)!.args[2] as number).toBeCloseTo(LAST_LINE);
  });

  it('sets three lines smaller where they would run into the artist at the sides', () => {
    const title = 'Transcendental Metamorphosis Considerations';
    const lines = titleLines(title);
    expect(lines.map(textOf)).toEqual(title.split(' '));
    // The artist's letters reach half a capital inside the circle they stand on.
    const artist = C * 0.78 - SIZE * 0.058 * 0.36;
    for (const line of lines) {
      const px = fontPx(line.font);
      const half = (textOf(line).length * px * 0.55) / 2;
      const up = C - (line.args[2] as number) + px * 0.36;
      expect(Math.hypot(half, up)).toBeLessThan(artist);
      // No smaller than it has to be.
      expect(px).toBeGreaterThan(Math.round(SIZE * 0.042));
    }
  });

  /** A word of `length` letters. */
  const word = (length: number) => 'w'.repeat(length);
  const SMALLEST = Math.round(SIZE * 0.034);

  it('goes down to the smallest size for three lines, and not past what is needed', () => {
    // Three words of 32 letters: a line holds 32 at 17 px and only 31 at 18 px.
    const lines = titleLines([word(32), word(32), word(32)].join(' '));
    expect(lines.map(textOf)).toEqual([word(32), word(32), word(32)]);
    for (const line of lines) expect(fontPx(line.font)).toBe(SMALLEST);
    expect(SMALLEST).toBe(17);
  });

  it('cuts a title that three lines cannot hold, at the smallest size and no smaller', () => {
    // 35 letters would fit a line at 15 px: the type stops at 17 px and the words are cut.
    const lines = titleLines([word(35), word(35), word(35)].join(' '));
    expect(lines).toHaveLength(3);
    for (const line of lines) {
      expect(fontPx(line.font)).toBe(SMALLEST);
      expect(textOf(line).endsWith('…')).toBe(true);
    }
  });

  it.each([
    [0, 'A'],
    [1, 'B'],
  ])('marks side %s with "SIDE" over %s, left of the hole', (side, letter) => {
    const {named} = draw(artOf(sampleLp, side));
    const [word, big] = ['SIDE', letter].map((text) =>
      named('fillText')
        .filter((call) => call.args[0] === text && (call.args[1] as number) < C)
        .at(-1),
    );
    expect(fontPx(big!.font)).toBeGreaterThan(fontPx(word!.font) * 2);
    expect(word!.args[2] as number).toBeLessThan(big!.args[2] as number);
  });

  it.each([
    [33, '33⅓ RPM'],
    [45, '45 RPM'],
    [78, '78 RPM'],
  ] as const)('writes the speed %s right of the hole', (speed, written) => {
    const {named} = draw({...artOf(sampleLp), speed});
    const call = named('fillText').find((each) => each.args[0] === written);
    expect(call!.args[1] as number).toBeGreaterThan(C);
  });

  it('lists the tracks of its side, numbered, below the hole', () => {
    const {named} = draw(artOf(sampleLp, 1));
    const rows = named('fillText').filter((call) => /^\d+\. /.test(textOf(call)));
    expect(rows.map(textOf)).toEqual([
      '1. Undertow',
      '2. Signal Fires',
      '3. Low Tide Letters',
      '4. Morning on the Quay',
    ]);
    for (const row of rows) expect(row.args[2] as number).toBeGreaterThan(C + C * 0.072);
  });

  it('ends a long track list with how many more there are, six lines in all', () => {
    const {texts} = draw(artOf(nine));
    const rows = texts().filter((text) => /^\d+\. |^\+ \d+ more$/.test(text));
    expect(rows).toHaveLength(6);
    expect(rows.at(-1)).toBe('+ 4 more');
  });

  it('shows all six tracks of a six track side', () => {
    const six = {...nine, sides: [{tracks: nine.sides[0]!.tracks.slice(0, 6)}, nine.sides[1]!]};
    const rows = draw(artOf(six))
      .texts()
      .filter((text) => /^\d+\. /.test(text));
    expect(rows).toHaveLength(6);
  });

  it('writes the year lowest of all', () => {
    const {named} = draw(artOf(sampleLp));
    const year = named('fillText').find((call) => call.args[0] === '1974')!;
    const others = named('fillText').filter((call) => call !== year && textOf(call).length > 1);
    for (const other of others) {
      expect(year.args[2] as number).toBeGreaterThan(other.args[2] as number);
    }
  });

  it('picks the ink that reads on the dominant colour', () => {
    const inks = (palette: [string, string, string]) =>
      new Set(
        draw(artOf({...sampleLp, cover: {palette}}))
          .named('fillText')
          .map((call) => call.fillStyle),
      );
    expect(inks(['#1d3557', '#e63946', '#f1faee'])).toEqual(new Set(['#f7f3ea']));
    expect(inks(['#f3ecdd', '#e63946', '#1d3557'])).toEqual(new Set(['#111111']));
  });
});

describe('drawLabel on a 78', () => {
  const GOLD = '#d8b25a';
  const call = (text: string, side = 0) =>
    draw(artOf(sample78, side))
      .named('fillText')
      .find((each) => each.args[0] === text)!;

  it('darkens the dominant colour, rings it twice in gold and makes a wider hole', () => {
    const [disc, outer, inner, hole] = circles(draw(artOf(sample78)).calls);
    expect(disc).toEqual({radius: C, how: 'fill', color: '#300d0d'});
    expect(outer).toEqual({radius: C * 0.96, how: 'stroke', color: GOLD});
    expect(inner).toEqual({radius: C * 0.9, how: 'stroke', color: GOLD});
    expect(hole!.radius).toBeCloseTo(C * 0.095);
  });

  it('sets all its type in gold and serif', () => {
    const calls = draw(artOf(sample78)).named('fillText');
    expect(calls.length).toBeGreaterThanOrEqual(5);
    for (const each of calls) {
      expect(each.fillStyle).toBe(GOLD);
      expect(each.font).toContain('Georgia');
    }
  });

  it('has the title above, the performer in italics below, and the year at the bottom', () => {
    const title = draw(artOf(sample78))
      .named('fillText')
      .filter((each) => each.font.startsWith('bold') && textOf(each).length > 1);
    expect(title.map(textOf).join(' ')).toBe(sample78.title);
    for (const line of title) expect(line.args[2] as number).toBeLessThan(C);
    const performer = draw(artOf(sample78))
      .named('fillText')
      .filter((each) => each.font.startsWith('italic'));
    expect(performer.map(textOf).join(' ')).toBe(sample78.artist);
    for (const line of performer) expect(line.args[2] as number).toBeGreaterThan(C);
    expect(call('1923').args[2] as number).toBeGreaterThan(performer.at(-1)!.args[2] as number);
  });

  const titleOf = (record: CatalogRecord, side: number) =>
    draw(artOf(record, side))
      .named('fillText')
      .filter((each) => each.font.startsWith('bold') && textOf(each).length > 1)
      .map(textOf)
      .join(' ');

  it('names the tune of the side that is up', () => {
    expect(titleOf(sample78, 0)).toBe('Riverboat Blues');
    expect(titleOf(sample78, 1)).toBe('Canal Street Stomp');
  });

  it('falls back to the record’s title on a side with no track', () => {
    const bare = {...sample78, sides: [sample78.sides[0]!, {tracks: []}]};
    expect(titleOf(bare, 1)).toBe(sample78.title);
  });

  it('has the speed left of the hole and the side letter right of it', () => {
    expect(call('78 RPM').args[1] as number).toBeLessThan(C);
    expect(call('A').args[1] as number).toBeGreaterThan(C);
    expect(call('B', 1).args[1] as number).toBeGreaterThan(C);
  });
});
