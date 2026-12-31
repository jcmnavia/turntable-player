import {expect, test, type Page} from '@playwright/test';
import {enter, fakeSpotify, hands, peek, pickRecord, SPOTIFY_API} from './app';

/** The parts of the deck that take a click or a tap, by view. */
const DECK_PARTS = ['power', 'start', '33', '45', '78', 'pitch', 'cue', 'arm', 'brush'];
const TIPS = ['tip conical', 'tip elliptical', 'tip microline', 'tip sp78'];

/**
 * What is wrong with where `parts` are on the screen: each has to be on it, with nothing of
 * the interface between it and a finger.
 */
async function inTheWay(page: Page, parts: string[]): Promise<string[]> {
  // The camera frames the view around the interface a moment after either has changed.
  await page.waitForTimeout(500);
  return page.evaluate((names) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const {stage, world} = (window as any).__tt;
    const {deck, tray, brush} = stage;
    const all: Record<string, any> = {
      power: deck.keys.power,
      start: deck.keys.start,
      33: deck.keys.speed[33],
      45: deck.keys.speed[45],
      78: deck.keys.speed[78],
      pitch: deck.pitchKnob,
      cue: deck.targets.cueLever,
      arm: deck.targets.headshell,
      brush: brush.target,
    };
    for (const [id, target] of Object.entries(tray.targets)) all[`tip ${id}`] = target;
    /* eslint-enable @typescript-eslint/no-explicit-any */
    const canvas = document.getElementById('world');
    const wrong: string[] = [];
    for (const name of names) {
      const at = all[name].getWorldPosition(world.camera.position.clone()).project(world.camera);
      const x = Math.round(((at.x + 1) / 2) * innerWidth);
      const y = Math.round(((1 - at.y) / 2) * innerHeight);
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) {
        wrong.push(`${name} is off the screen (${x}, ${y})`);
        continue;
      }
      const over = document.elementFromPoint(x, y);
      if (over !== canvas) {
        const what = over?.closest('[data-clear]')?.className ?? over?.tagName;
        wrong.push(`${name} at (${x}, ${y}) is under ${what}`);
      }
    }
    return wrong;
  }, parts);
}

const view = (page: Page, name: string): Promise<void> =>
  page.getByRole('navigation', {name: 'Views'}).getByRole('button', {name, exact: true}).click();

test.beforeEach(async ({page}) => {
  await fakeSpotify(page);
});

for (const [name, width, height] of [
  ['an upright phone', 390, 844],
  ['a small upright phone', 320, 568],
  ['a phone on its side', 844, 390],
  ['a small phone on its side', 667, 375],
  ['a short window', 900, 600],
  ['an upright tablet', 820, 1180],
] as const) {
  test(`on ${name}, no part of the deck is under a button or the card`, async ({page}) => {
    await page.setViewportSize({width, height});
    await enter(page);
    await pickRecord(page, 'Kind of Blue');
    await page.getByRole('button', {name: 'Play side A'}).click();
    await hands(page);
    await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');

    await view(page, 'Deck');
    expect(await inTheWay(page, [...DECK_PARTS, ...TIPS]), 'Deck view').toEqual([]);
    await view(page, 'Top');
    expect(await inTheWay(page, [...DECK_PARTS, ...TIPS]), 'Top view').toEqual([]);

    // A refusal of two or three lines on a phone moves nothing.
    await page.keyboard.press('2');
    await expect(page.getByText(/Spotify records play at their own speed/)).toBeVisible();
    expect(await inTheWay(page, [...DECK_PARTS, ...TIPS]), 'with a refusal showing').toEqual([]);
  });
}

test('on an upright phone, the taller card of a 78 leaves the deck clear as well', async ({
  page,
}) => {
  await page.setViewportSize({width: 390, height: 844});
  await enter(page);
  await pickRecord(page, 'Downhearted Blues');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await expect(page.getByRole('region', {name: 'Now playing'})).toBeVisible();

  await view(page, 'Deck');
  expect(await inTheWay(page, [...DECK_PARTS, ...TIPS]), 'Deck view').toEqual([]);
  await view(page, 'Top');
  expect(await inTheWay(page, [...DECK_PARTS, ...TIPS]), 'Top view').toEqual([]);
});

for (const [name, width, height] of [
  ['an upright phone', 390, 844],
  ['a small upright phone', 320, 568],
  ['a phone on its side', 844, 390],
] as const) {
  test(`on ${name}, the lasting hint that Spotify cannot be reached covers no part of the deck`, async ({
    page,
  }) => {
    await page.setViewportSize({width, height});
    await page.unroute(SPOTIFY_API);
    await page.route(SPOTIFY_API, (route) => route.abort());
    await enter(page);
    await pickRecord(page, 'Kind of Blue');
    await page.getByRole('button', {name: 'Play side A'}).click();
    await hands(page);
    await expect(page.getByRole('button', {name: 'Retry'})).toBeVisible({timeout: 30_000});

    await view(page, 'Deck');
    expect(await inTheWay(page, [...DECK_PARTS, ...TIPS]), 'Deck view').toEqual([]);
    await view(page, 'Top');
    expect(await inTheWay(page, [...DECK_PARTS, ...TIPS]), 'Top view').toEqual([]);
  });
}

test('on an upright phone, the tips are clear in the stylus view with the arm at rest', async ({
  page,
}) => {
  await page.setViewportSize({width: 390, height: 844});
  await enter(page);
  await view(page, 'Stylus');
  expect(await inTheWay(page, ['arm', ...TIPS])).toEqual([]);
});

test('Spotify gets its full card on a tall screen and its compact one on a short one', async ({
  page,
}) => {
  const cardHeight = () =>
    page.evaluate(() => document.querySelector('iframe')?.getBoundingClientRect().height ?? 0);
  await page.setViewportSize({width: 390, height: 844});
  await enter(page);
  await pickRecord(page, 'Kind of Blue');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  expect(await cardHeight()).toBe(152);
  await page.setViewportSize({width: 844, height: 390});
  await expect.poll(cardHeight).toBe(80);
});
