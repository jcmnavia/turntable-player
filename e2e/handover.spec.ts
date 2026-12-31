import {expect, test, type Page} from '@playwright/test';
import {enter, fakeSpotify, hands, peek, pickRecord} from './app';

const KIND_OF_BLUE = 'miles-davis-kind-of-blue';
const TIME_OUT = 'the-dave-brubeck-quartet-time-out';
const WHISPERING = 'paul-whiteman-whispering';

/** Lets the hands move at their own speed, for a test that has to catch a moment of it. */
const fullSpeed = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (window as unknown as {__tt: {tweens: {speed: number}}}).__tt.tweens.speed = 1;
  });

const rush = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as {__tt: {tweens: {rush: number}}}).__tt.tweens.rush);

const view = (page: Page): Promise<{station: string; handingOver: boolean}> =>
  page.evaluate(() => {
    const {station, handingOver} = (
      window as unknown as {
        __tt: {store: {getState(): {station: string; handingOver: boolean}}};
      }
    ).__tt.store.getState();
    return {station, handingOver};
  });

const play = (page: Page): Promise<void> => page.getByRole('button', {name: 'Play side A'}).click();

/** Notes every station the view goes to from now on. */
const followStations = (page: Page): Promise<void> =>
  page.evaluate(() => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const w = window as any;
    const {store} = w.__tt;
    let last = store.getState().station;
    w.__stations = [];
    store.subscribe(({station}: any) => {
      if (station !== last) w.__stations.push((last = station));
    });
    /* eslint-enable @typescript-eslint/no-explicit-any */
  });

const stations = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as {__stations: string[]}).__stations);

/** Whether the crate slot of a record stands without its jacket. */
const slotEmpty = (page: Page, recordId: string): Promise<boolean> =>
  page.evaluate((id) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const {stage} = (window as any).__tt;
    return stage.crates.slots.find((slot: any) => slot.recordId === id).empty;
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }, recordId);

async function playing(page: Page): Promise<void> {
  await hands(page);
  await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');
}

/**
 * Waits for the record to be out of its sleeve, and says where the parts of the shot are on the
 * screen in that same frame: what of them is off it or under the interface.
 */
async function outOfSight(page: Page, recordId: string): Promise<string[]> {
  const found = await page.waitForFunction((id) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const {stage, world} = (window as any).__tt;
    const jacket = stage.crates.jackets.get(id);
    const {root, size} = jacket;
    const disc = jacket.disc;
    if (disc?.root.parent !== world.scene) return false;

    const vector = () => root.position.clone();
    root.updateWorldMatrix(true, false);
    world.camera.updateMatrixWorld();
    const points: [string, any][] = [
      ...[-1, 1].flatMap((x) =>
        [-1, 1].map((y): [string, any] => [
          `jacket corner ${x},${y}`,
          root.localToWorld(vector().set((x * size) / 2, (y * size) / 2, 0)),
        ]),
      ),
      ['record', disc.root.getWorldPosition(vector())],
      ['spindle', stage.deck.seat.getWorldPosition(vector())],
    ];
    const covered = [...document.querySelectorAll('[data-clear]')]
      .map((element) => element.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height > 0);
    const wrong: string[] = [];
    for (const [name, point] of points) {
      const at = point.project(world.camera);
      const x = Math.round(((at.x + 1) / 2) * innerWidth);
      const y = Math.round(((1 - at.y) / 2) * innerHeight);
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) {
        wrong.push(`${name} is off the screen (${x}, ${y})`);
      } else if (
        covered.some((box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)
      ) {
        wrong.push(`${name} at (${x}, ${y}) is under the interface`);
      }
    }
    return {wrong};
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }, recordId);
  return ((await found.jsonValue()) as {wrong: string[]}).wrong;
}

for (const [width, height] of [
  [1440, 900],
  [820, 1180],
  [390, 844],
] as const) {
  test(`the record comes out of its sleeve in view at ${width} x ${height}`, async ({page}) => {
    await page.setViewportSize({width, height});
    await fakeSpotify(page);
    await enter(page);
    await fullSpeed(page);
    await pickRecord(page, 'Kind of Blue');

    await play(page);
    await expect.poll(() => view(page)).toEqual({station: 'handover', handingOver: true});
    expect(await outOfSight(page, KIND_OF_BLUE)).toEqual([]);

    await hands(page);
    expect(await view(page)).toEqual({station: 'deck', handingOver: false});
    expect((await peek(page)).onPlatter).toEqual({recordId: KIND_OF_BLUE, side: 0});
    await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');
  });
}

/** Kind of Blue picked and on its way to the platter, at full speed. */
async function handingOver(page: Page): Promise<void> {
  await fakeSpotify(page);
  await enter(page);
  await fullSpeed(page);
  await pickRecord(page, 'Kind of Blue');
  await play(page);
  await expect.poll(async () => (await view(page)).station).toBe('handover');
  expect(await rush(page)).toBe(1);
}

test('a press on the picture hurries the hand-over', async ({page}) => {
  await handingOver(page);
  const hint = page.getByText('Click anywhere to skip.');
  await expect(hint).toBeVisible();
  const {width, height} = page.viewportSize()!;
  const spot = [width / 2, height / 3] as const;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, spot)).toBe(
    'CANVAS',
  );

  await page.mouse.click(...spot);
  expect(await rush(page)).toBe(6);
  await hands(page);
  expect(await rush(page)).toBe(1);
  await expect(hint).toBeHidden();
  expect((await peek(page)).onPlatter).toEqual({recordId: KIND_OF_BLUE, side: 0});

  await page.mouse.click(...spot);
  expect(await rush(page)).toBe(1);
});

test('Esc hurries it too', async ({page}) => {
  await handingOver(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  await page.keyboard.press('Escape');
  expect(await rush(page)).toBe(6);
  await hands(page);
  expect(await rush(page)).toBe(1);
  expect((await view(page)).station).toBe('deck');
  expect((await peek(page)).onPlatter).toEqual({recordId: KIND_OF_BLUE, side: 0});
});

/**
 * Makes one step of the hands fail, hurried first, so that there is a shot and a pace to reset.
 * `steps` counts the times it ran.
 */
const breakStep = (page: Page, step: 'land' | 'lift'): Promise<void> =>
  page.evaluate((name) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const w = window as any;
    const {hand, tweens} = w.__tt;
    w.__steps = [];
    hand[name] = async () => {
      hand.hurry();
      w.__steps.push(tweens.rush);
      throw new Error('a step of the hand-over failed');
    };
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }, step);

const steps = (page: Page): Promise<number[]> =>
  page.evaluate(() => (window as unknown as {__steps: number[]}).__steps);

test('a hand-over that fails leaves no shot and no hurry behind', async ({page}) => {
  await fakeSpotify(page);
  await enter(page);
  await pickRecord(page, 'Kind of Blue');

  await breakStep(page, 'land');
  await play(page);
  await hands(page);
  expect(await steps(page)).toEqual([6]);
  expect(await rush(page)).toBe(1);
  expect(await view(page)).toEqual({station: 'deck', handingOver: false});
});

test('nor does one that fails while the record is put away', async ({page}) => {
  await fakeSpotify(page);
  await enter(page);
  await pickRecord(page, 'Kind of Blue');
  await play(page);
  await playing(page);

  await breakStep(page, 'lift');
  await page.getByRole('button', {name: 'Put away'}).click();
  await hands(page);
  expect(await steps(page)).toEqual([6]);
  expect(await rush(page)).toBe(1);
  expect(await view(page)).toEqual({station: 'crate', handingOver: false});
});

test('putting a record away is shown the same way', async ({page}) => {
  await fakeSpotify(page);
  await enter(page);
  await pickRecord(page, 'Kind of Blue');
  await play(page);
  await playing(page);

  await followStations(page);
  await page.getByRole('button', {name: 'Put away'}).click();
  await hands(page);
  expect(await stations(page)).toEqual(['handover', 'crate']);
  expect(await view(page)).toEqual({station: 'crate', handingOver: false});
  expect((await peek(page)).onPlatter).toBeNull();
  expect(await slotEmpty(page, KIND_OF_BLUE)).toBe(false);
});

test('a 78 comes out of its paper sleeve in the same shot', async ({page}) => {
  await fakeSpotify(page);
  await enter(page);
  await pickRecord(page, 'Whispering');

  await followStations(page);
  await play(page);
  await playing(page);
  expect(await stations(page)).toEqual(['handover', 'deck']);
  expect((await peek(page)).onPlatter).toEqual({recordId: WHISPERING, side: 0});
});

test('playing another record puts the first away without the shot', async ({page}) => {
  await fakeSpotify(page);
  await enter(page);
  await pickRecord(page, 'Kind of Blue');
  await play(page);
  await playing(page);
  await pickRecord(page, 'Time Out');

  await followStations(page);
  await play(page);
  await playing(page);
  expect(await stations(page)).toEqual(['deck', 'handover', 'deck']);
  expect((await peek(page)).onPlatter).toEqual({recordId: TIME_OUT, side: 0});
  expect(await slotEmpty(page, KIND_OF_BLUE)).toBe(false);
});
