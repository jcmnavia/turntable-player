import {expect, test} from '@playwright/test';
import {enter, fakeSpotify, hands, peek, pickRecord} from './app';

test.beforeEach(async ({page}) => {
  await fakeSpotify(page);
  await enter(page);
});

test('nothing sounds or moves before the first click', async ({page}) => {
  await page.goto('/');
  await expect(page.getByRole('button', {name: 'Drop the needle'})).toBeEnabled({timeout: 60_000});
  const context = await page.evaluate(
    () =>
      (window as unknown as {__tt: {engine: {context: AudioContext | null}}}).__tt.engine.context,
  );
  expect(context).toBeNull();
});

test('the deck controls work without a record', async ({page}) => {
  await page.getByRole('button', {name: 'Deck controls'}).click();
  const panel = page.getByRole('dialog');
  await panel.getByRole('button', {name: 'Power'}).click();
  await panel.getByRole('button', {name: 'Start/Stop'}).click();
  await expect.poll(async () => (await peek(page)).omega).toBeGreaterThan(3.4);
  await panel.getByRole('radio', {name: '45'}).click({force: true});
  await expect.poll(async () => (await peek(page)).omega).toBeGreaterThan(4.6);
  await panel.getByRole('button', {name: 'Start/Stop'}).click();
  await expect.poll(async () => (await peek(page)).omega).toBe(0);
});

test('lowering the needle with no record lands on the mat, lifts again, and says so', async ({
  page,
}) => {
  await page.evaluate(() => {
    const tt = (window as unknown as {__tt: {send(c: unknown): void}}).__tt;
    tt.send({type: 'cover', open: true});
    tt.send({type: 'armGrab'});
    tt.send({type: 'armDrag', yaw: 0.6});
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const tt = (window as unknown as {__tt: {send(c: unknown): void}}).__tt;
    tt.send({type: 'cue', up: false});
    tt.send({type: 'armRelease'});
  });
  await expect.poll(async () => (await peek(page)).needle.where).toBe('mat');
  await expect(page.getByText('Put a record on first.')).toBeVisible();
  await expect.poll(async () => (await peek(page)).cueUp).toBe(true);
});

test('brushing cleans the record', async ({page}) => {
  await pickRecord(page, 'Rumours');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  const dusty = (await peek(page)).dust ?? 0;
  expect(dusty).toBeGreaterThan(0.2);
  await page.getByRole('button', {name: 'Brush', exact: true}).click();
  await hands(page);
  const clean = (await peek(page)).dust ?? 1;
  expect(clean).toBeLessThan(dusty * 0.2);
  // It stays clean after a reload: the browser remembers.
  await page.reload();
  await enter(page);
  await pickRecord(page, 'Rumours');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  expect((await peek(page)).dust ?? 1).toBeLessThan(dusty * 0.3);
});

test('tips change, and the 78 tip will not lower onto an LP', async ({page}) => {
  await pickRecord(page, 'Rumours');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await page.getByRole('button', {name: 'Deck controls'}).click();
  const panel = page.getByRole('dialog');
  await panel.getByRole('radio', {name: /MicroLine/}).click({force: true});
  await expect.poll(async () => (await peek(page)).stylus, {timeout: 40_000}).toBe('microline');
  await hands(page);

  await panel.getByRole('radio', {name: /78 SP/}).click({force: true});
  await expect.poll(async () => (await peek(page)).stylus, {timeout: 40_000}).toBe('sp78');
  await hands(page);
  await panel.getByRole('button', {name: 'Next track'}).click();
  await hands(page);
  await expect(page.getByText("That tip doesn't fit this groove.", {exact: false})).toBeVisible();
  expect((await peek(page)).needle.where).toBe('up');
});

test('a record can be flipped and put away', async ({page}) => {
  await pickRecord(page, 'Rumours');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await page.getByRole('button', {name: 'Flip to side B'}).click();
  await hands(page);
  expect((await peek(page)).onPlatter).toEqual({recordId: 'fleetwood-mac-rumours', side: 1});
  await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');

  await page.getByRole('button', {name: 'Put away'}).click();
  await hands(page);
  const state = await peek(page);
  expect(state.onPlatter).toBeNull();
  expect(state.onRest).toBe(true);
  await expect(page.getByRole('button', {name: 'Put away'})).toBeHidden();
});

test('a link to a record opens with its jacket in hand', async ({page}) => {
  await enter(page, '/?record=fleetwood-mac-rumours');
  await hands(page);
  expect((await peek(page)).inHand).toBe('fleetwood-mac-rumours');
  await expect(page.getByRole('button', {name: 'Play side A'})).toBeVisible();
});
