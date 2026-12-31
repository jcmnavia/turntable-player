import {expect, test, type Page} from '@playwright/test';
import {enter, fakeSpotify, hands, peek, pickRecord, SPOTIFY_API} from './app';

const blur = (page: Page): Promise<void> =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

/** Kind of Blue on the platter, side A playing. */
async function playKindOfBlue(page: Page): Promise<void> {
  await pickRecord(page, 'Kind of Blue');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');
  await expect.poll(async () => (await peek(page)).transport?.playing).toBe(true);
}

test.beforeEach(async ({page}) => {
  await fakeSpotify(page);
  await enter(page);
});

test('a Spotify record goes from its crate to sound, and the arm follows the music', async ({
  page,
}) => {
  await pickRecord(page, 'Kind of Blue');
  expect((await peek(page)).inHand).toBe('miles-davis-kind-of-blue');

  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');
  await expect.poll(async () => (await peek(page)).transport?.playing).toBe(true);

  const state = await peek(page);
  expect(state.onPlatter).toEqual({recordId: 'miles-davis-kind-of-blue', side: 0});
  expect(state.power).toBe(true);
  expect(state.coverOpen).toBe(true);
  expect(state.speed).toBe(33);
  const before = state.needle.fraction ?? 0;
  await expect
    .poll(async () => (await peek(page)).needle.fraction ?? 0)
    .toBeGreaterThan(before + 0.15);
});

test('stopping the platter pauses Spotify, starting it resumes', async ({page}) => {
  await playKindOfBlue(page);
  await blur(page);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await peek(page)).transport?.playing).toBe(false);
  expect((await peek(page)).needle.where).toBe('groove');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await peek(page)).transport?.playing).toBe(true);
});

test('speed and pitch stay locked on a Spotify record, and the page says why', async ({page}) => {
  await playKindOfBlue(page);
  await blur(page);
  await page.keyboard.press('2');
  await expect(
    page.getByText('Spotify records play at their own speed.', {exact: false}),
  ).toBeVisible();
  expect((await peek(page)).speed).toBe(33);

  await page.getByRole('button', {name: 'Deck controls'}).click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByText('Locked for Spotify records.')).toBeVisible();
  await expect(panel.getByRole('slider', {name: /pitch/i})).toBeDisabled();
});

test('it plays through the gaps to the end of the side, then the arm goes home', async ({page}) => {
  await playKindOfBlue(page);
  const bands: number[] = [];
  await expect
    .poll(
      async () => {
        const {needle} = await peek(page);
        if (
          needle.where === 'groove' &&
          needle.band !== undefined &&
          !bands.includes(needle.band)
        ) {
          bands.push(needle.band);
        }
        return needle.where;
      },
      {timeout: 90_000, intervals: [200]},
    )
    .toBe('runOut');
  expect(bands).toEqual([0, 1, 2]);
  await expect.poll(async () => (await peek(page)).onRest, {timeout: 30_000}).toBe(true);
  await expect.poll(async () => (await peek(page)).motor).toBe(false);
  await expect(page.getByText('End of the side.', {exact: false})).toBeHidden();
});

test('the next and previous keys move the needle between tracks', async ({page}) => {
  await playKindOfBlue(page);
  await blur(page);
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await peek(page)).needle.band, {timeout: 30_000}).toBe(1);
  await expect.poll(async () => (await peek(page)).transport?.track).toBe(1);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await peek(page)).needle.band, {timeout: 30_000}).toBe(0);
});

test('Retry brings the music back once Spotify can be reached again', async ({page}) => {
  // Spotify's script fails to load: the record still goes on and the needle still comes down.
  await page.unroute(SPOTIFY_API);
  await page.route(SPOTIFY_API, (route) => route.abort());
  await pickRecord(page, 'Kind of Blue');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await expect.poll(async () => (await peek(page)).spotify, {timeout: 30_000}).toBe('unavailable');
  await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');
  expect((await peek(page)).transport?.playing).toBe(false);

  await page.unroute(SPOTIFY_API);
  await fakeSpotify(page);
  await expect(page.getByText("Spotify can't be reached. The deck still works.")).toBeVisible();
  await page.getByRole('button', {name: 'Retry Spotify'}).click();
  // Nobody has to lift the needle and lower it again.
  await expect
    .poll(async () => (await peek(page)).transport?.playing, {timeout: 30_000})
    .toBe(true);
  expect((await peek(page)).spotify).toBe('ready');
  const before = (await peek(page)).needle.fraction ?? 0;
  await expect
    .poll(async () => (await peek(page)).needle.fraction ?? 0, {timeout: 20_000})
    .toBeGreaterThan(before + 0.1);
});

test('the Spotify card stays visible and nothing lies over it', async ({page}) => {
  await playKindOfBlue(page);
  const covered = async (): Promise<boolean> =>
    page.evaluate(() => {
      const frame = document.querySelector('iframe');
      if (!frame) return true;
      const box = frame.getBoundingClientRect();
      if (box.width < 100 || box.height < 60) return true;
      for (const [fx, fy] of [
        [0.1, 0.1],
        [0.5, 0.5],
        [0.9, 0.9],
        [0.9, 0.1],
        [0.1, 0.9],
      ]) {
        const hit = document.elementFromPoint(box.left + box.width * fx, box.top + box.height * fy);
        if (hit !== frame) return true;
      }
      return false;
    });
  expect(await covered()).toBe(false);
  for (const panel of ['Records', 'Deck controls', 'Settings', 'Help']) {
    await page.getByRole('button', {name: panel, exact: true}).click();
    expect(await covered(), `with the ${panel} panel open`).toBe(false);
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({width: 390, height: 844});
  await page.waitForTimeout(300);
  expect(await covered(), 'on a phone').toBe(false);
});
