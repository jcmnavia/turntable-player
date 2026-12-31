import {expect, test, type Page} from '@playwright/test';
import {enter, hands, peek, pickRecord} from './app';

/** A 78 on the platter, side A playing, with the 78 tip fitted. */
async function play78(page: Page): Promise<void> {
  await page.getByRole('button', {name: 'Deck controls'}).click();
  await page.getByRole('dialog').getByRole('radio', {name: /78 SP/}).click({force: true});
  await expect.poll(async () => (await peek(page)).stylus, {timeout: 40_000}).toBe('sp78');
  await hands(page);
  await page.keyboard.press('Escape');
  await pickRecord(page, 'Whispering');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');
  await expect.poll(async () => (await peek(page)).transport?.playing).toBe(true);
}

test.beforeEach(async ({page}) => {
  await enter(page);
});

test('a 78 plays through the deck itself: the amplifier shows a signal', async ({page}) => {
  await play78(page);
  const state = await peek(page);
  expect(state.speed).toBe(78);
  expect(state.transport?.kind).toBe('house');
  expect(state.onPlatter).toEqual({recordId: 'paul-whiteman-whispering', side: 0});
  await expect
    .poll(async () => Math.max((await peek(page)).levels.left, (await peek(page)).levels.right))
    .toBeGreaterThan(0.05);
  const before = state.needle.fraction ?? 0;
  await expect.poll(async () => (await peek(page)).needle.fraction ?? 0).toBeGreaterThan(before);
});

test('speed and pitch really change how a 78 plays', async ({page}) => {
  await play78(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // At 33 the groove passes under the needle at well under half its speed.
  const rate = async (): Promise<number> => {
    const a = await peek(page);
    await page.waitForTimeout(1500);
    const b = await peek(page);
    return ((b.needle.fraction ?? 0) - (a.needle.fraction ?? 0)) / 1.5;
  };
  const full = await rate();
  await page.keyboard.press('1');
  await expect.poll(async () => (await peek(page)).speed).toBe(33);
  await page.waitForTimeout(1200);
  const slow = await rate();
  expect(slow).toBeGreaterThan(0);
  expect(slow / full).toBeGreaterThan(0.32);
  expect(slow / full).toBeLessThan(0.55);
  await expect(
    page.getByText('Spotify records play at their own speed.', {exact: false}),
  ).toBeHidden();
});

test('a 78 can be turned by hand, backwards too', async ({page}) => {
  await play78(page);
  await page.waitForTimeout(1500);
  const start = (await peek(page)).needle.fraction ?? 0;
  await page.evaluate(() => {
    const tt = (window as unknown as {__tt: {send(c: unknown): void}}).__tt;
    tt.send({type: 'handOn'});
    tt.send({type: 'handMove', omega: -8});
  });
  // The controller lets a still hand come to rest, so keep it moving.
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => {
      const tt = (window as unknown as {__tt: {send(c: unknown): void}}).__tt;
      tt.send({type: 'handMove', omega: -8});
    });
    await page.waitForTimeout(60);
  }
  const back = (await peek(page)).needle.fraction ?? 0;
  expect(back).toBeLessThan(start);
  await page.evaluate(() => {
    const tt = (window as unknown as {__tt: {send(c: unknown): void}}).__tt;
    tt.send({type: 'handOff'});
  });
  await expect.poll(async () => (await peek(page)).omega).toBeGreaterThan(8);
});

test('the house card credits the recording and its licence', async ({page}) => {
  await play78(page);
  await expect(
    page.getByText('Paul Whiteman and His Ambassador Orchestra, Victor 18690, 1920'),
  ).toBeVisible();
  await expect(page.getByText('public domain in the United States', {exact: false})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Source'})).toHaveAttribute(
    'href',
    /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/,
  );
});
