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

test('a tip asked for while the record is being flipped is fitted once it has been', async ({
  page,
}) => {
  await pickRecord(page, 'Kind of Blue');
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await page.getByRole('button', {name: 'Deck controls'}).click();
  await page.getByRole('button', {name: 'Flip to side B'}).click();
  await page
    .getByRole('dialog')
    .getByRole('radio', {name: /MicroLine/})
    .click({force: true});
  await hands(page);
  const state = await peek(page);
  expect(state.onPlatter).toEqual({recordId: 'miles-davis-kind-of-blue', side: 1});
  expect(state.stylus).toBe('microline');
});

test('the deck controls bring the deck into sight from the crates', async ({page}) => {
  const station = () =>
    page.evaluate(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      () => (window as any).__tt.store.getState().station as string,
    );
  await page.getByRole('navigation', {name: 'Views'}).getByRole('button', {name: 'Crates'}).click();
  expect(await station()).toBe('crate');
  await page.getByRole('button', {name: 'Deck controls'}).click();
  expect(await station()).toBe('deck');
});

test('a link to a record opens with its jacket in hand', async ({page}) => {
  await enter(page, '/?record=fleetwood-mac-rumours');
  await hands(page);
  expect((await peek(page)).inHand).toBe('fleetwood-mac-rumours');
  await expect(page.getByRole('button', {name: 'Play side A'})).toBeVisible();
});

test.describe('on a screen with two pixels to the point', () => {
  test.use({deviceScaleFactor: 2});

  test('the picture keeps its size, and so stays up, until a new quality can be drawn', async ({
    page,
  }) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const canvasWidth = () =>
      page.evaluate(() => (document.getElementById('world') as HTMLCanvasElement).width);
    await page.evaluate(() => {
      const tt = (window as any).__tt;
      tt.world.runtime.compile = () =>
        new Promise<void>((resolve) => ((window as any).__shadersReady = resolve));
    });
    const before = await canvasWidth();
    expect(before).toBe(2560);
    await page.getByRole('button', {name: 'Settings'}).click();
    await page.getByRole('radio', {name: 'Low'}).click({force: true});
    await expect.poll(() => page.evaluate(() => (window as any).__tt.world.settling)).toBe(1);
    // A canvas that changes size is wiped, and nothing would be drawn on it for now.
    await page.waitForTimeout(400);
    expect(await canvasWidth()).toBe(before);
    // Nor does a window that changes size meanwhile wipe it.
    await page.setViewportSize({width: 1000, height: 700});
    await page.waitForTimeout(300);
    expect(await canvasWidth()).toBe(before);

    await page.evaluate(() => (window as any).__shadersReady());
    await expect.poll(canvasWidth).toBe(1000);
    /* eslint-enable @typescript-eslint/no-explicit-any */
  });
});

test('a change of quality does not hold the deck up while the graphics card gets ready', async ({
  page,
}) => {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const state = () =>
    page.evaluate(() => {
      const tt = (window as any).__tt;
      return {
        settling: tt.world.settling as number,
        drawn: tt.world.renderer.info.render.calls as number,
        time: tt.deck.time as number,
      };
    });
  // The graphics card takes as long as the test says over the new shaders.
  await page.evaluate(() => {
    const tt = (window as any).__tt;
    tt.world.runtime.compile = () =>
      new Promise<void>((resolve) => ((window as any).__shadersReady = resolve));
  });
  await page.getByRole('button', {name: 'Settings'}).click();
  await page.getByRole('radio', {name: 'Low'}).click({force: true});
  await expect.poll(async () => (await state()).settling).toBe(1);

  // Meanwhile nothing is drawn, the deck's time goes on, and the page says what it is doing.
  const before = await state();
  await page.waitForTimeout(700);
  const during = await state();
  expect(during.drawn).toBe(before.drawn);
  expect(during.time).toBeGreaterThan(before.time + 0.4);
  await expect(page.getByText('Getting the picture ready…')).toBeVisible();

  await page.evaluate(() => (window as any).__shadersReady());
  await expect.poll(async () => (await state()).settling).toBe(0);
  await expect.poll(async () => (await state()).drawn).toBeGreaterThan(during.drawn);
  await expect(page.getByText('Getting the picture ready…')).toBeHidden();
  /* eslint-enable @typescript-eslint/no-explicit-any */
});
