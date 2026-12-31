import {expect, test, type Page} from '@playwright/test';
import {enter, fakeSpotify, hands, peek} from './app';

interface Point {
  x: number;
  y: number;
}

/**
 * Where a point of a sleeve standing in a crate is on the screen: `up` of the way from its foot
 * to its top edge.
 */
function onSleeve(page: Page, recordId: string, up: number): Promise<Point> {
  return page.evaluate(
    ([id, up]) => {
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const {stage, world} = (window as any).__tt;
      const slot = stage.crates.slots.find((s: any) => s.recordId === id);
      /* eslint-enable @typescript-eslint/no-explicit-any */
      const at = slot.pivot
        .localToWorld(slot.pivot.position.clone().set(0.1, slot.jacket.size * up, 0.003))
        .project(world.camera);
      return {x: ((at.x + 1) / 2) * innerWidth, y: ((1 - at.y) / 2) * innerHeight};
    },
    [recordId, up] as const,
  );
}

/** Where the tab of the divider in front of a genre's records is on the screen. */
function onTab(page: Page, genre: string): Promise<Point> {
  return page.evaluate((genre) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const {stage, world} = (window as any).__tt;
    const slots: any[] = stage.crates.slots;
    const first = slots.find((s) => s.jacket?.record.genre === genre);
    const divider = slots.find((s) => s.crate === first.crate && s.index === first.index - 1);
    /* eslint-enable @typescript-eslint/no-explicit-any */
    const tab = divider.pivot.children[1];
    const at = tab.getWorldPosition(tab.position.clone()).project(world.camera);
    return {x: ((at.x + 1) / 2) * innerWidth, y: ((1 - at.y) / 2) * innerHeight};
  }, genre);
}

/** The record whose cover is showing in either crate. */
const showing = (page: Page): Promise<(string | null)[]> =>
  page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const {riffle} = (window as any).__tt.stage;
    return [0, 1].map((crate) => riffle.focused(crate)?.recordId ?? null);
  });

async function crates(page: Page): Promise<void> {
  await page.getByRole('navigation', {name: 'Views'}).getByRole('button', {name: 'Crates'}).click();
  // The camera takes its place a moment after the view has changed.
  await page.waitForTimeout(700);
}

test.beforeEach(async ({page}) => {
  await fakeSpotify(page);
  await enter(page);
  await crates(page);
});

test('with a mouse, the sleeve under the pointer shows, is named, and is the one a click pulls', async ({
  page,
}) => {
  // A record in the middle of the left crate: along the top edges up to it, as a hand would go.
  for (const id of ['miles-davis-kind-of-blue', 'pink-floyd-the-dark-side-of-the-moon']) {
    const edge = await onSleeve(page, id, 0.997);
    await page.mouse.move(edge.x, edge.y, {steps: 8});
    await expect.poll(async () => (await showing(page))[0]).toBe(id);
  }
  await expect(page.getByText(/Pink Floyd · The Dark Side of the Moon\. Click it/)).toBeVisible();

  // Down onto the cover that shows: it stays, and a click pulls that record and no other.
  const cover = await onSleeve(page, 'pink-floyd-the-dark-side-of-the-moon', 0.8);
  await page.mouse.move(cover.x, cover.y, {steps: 8});
  await page.waitForTimeout(400);
  expect((await showing(page))[0]).toBe('pink-floyd-the-dark-side-of-the-moon');
  await page.mouse.click(cover.x, cover.y);
  await hands(page);
  expect((await peek(page)).inHand).toBe('pink-floyd-the-dark-side-of-the-moon');
});

test("the 78s, shorter than the LPs in front of them, open from their divider's tab", async ({
  page,
}) => {
  const tab = await onTab(page, 'shellac');
  await page.mouse.move(tab.x, tab.y, {steps: 8});
  await expect
    .poll(async () => (await showing(page))[1])
    .toBe('original-dixieland-jass-band-dixie-jass-band-one-step');
  // The tab has flipped away from under the pointer, which is still in the crate: it stays open.
  await page.waitForTimeout(2000);
  expect((await showing(page))[1]).toBe('original-dixieland-jass-band-dixie-jass-band-one-step');
  // The others stand behind it, their top edges now in sight.
  const edge = await onSleeve(page, 'bessie-smith-downhearted-blues', 0.997);
  await page.mouse.move(edge.x, edge.y, {steps: 8});
  await expect.poll(async () => (await showing(page))[1]).toBe('bessie-smith-downhearted-blues');
  // Once its cover shows, down onto it and click.
  await page.waitForTimeout(600);
  const cover = await onSleeve(page, 'bessie-smith-downhearted-blues', 0.85);
  await page.mouse.move(cover.x, cover.y, {steps: 6});
  await page.mouse.click(cover.x, cover.y);
  await hands(page);
  expect((await peek(page)).inHand).toBe('bessie-smith-downhearted-blues');
});

test('a crate falls shut a moment after the mouse has left it', async ({page}) => {
  const edge = await onSleeve(page, 'miles-davis-kind-of-blue', 0.997);
  await page.mouse.move(edge.x, edge.y, {steps: 8});
  await expect.poll(async () => (await showing(page))[0]).toBe('miles-davis-kind-of-blue');
  // Off the room onto the interface: well away from the crate.
  await page.getByRole('button', {name: 'Help'}).hover();
  await expect.poll(async () => (await showing(page))[0], {timeout: 5000}).toBeNull();
});

test('with a jacket in the hand, the sleeve under the pointer is still named', async ({page}) => {
  await page.evaluate(() =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__tt.store.getState().actions.pick('daft-punk-discovery'),
  );
  await hands(page);
  await page.waitForTimeout(700);
  // The front cover of the other crate, beside the jacket that is held up.
  const cover = await onSleeve(page, 'miles-davis-kind-of-blue', 0.8);
  await page.mouse.move(cover.x, cover.y, {steps: 8});
  await expect(page.getByText('Miles Davis · Kind of Blue', {exact: true})).toBeVisible();
});

test.describe('with a finger', () => {
  test.use({hasTouch: true, viewport: {width: 820, height: 1180}});

  test('a tap opens the crate at a sleeve, and a tap on the cover that shows pulls it out', async ({
    page,
  }) => {
    const id = 'fleetwood-mac-rumours';
    const edge = await onSleeve(page, id, 0.997);
    await page.touchscreen.tap(edge.x, edge.y);
    await expect.poll(async () => (await showing(page))[0]).toBe(id);
    await page.waitForTimeout(600);
    // The first tap only opened it: nothing is in the hand, and the hint says what a tap does.
    expect((await peek(page)).inHand).toBeNull();
    await expect(page.getByText(/Fleetwood Mac · Rumours\. Tap it to pull it out/)).toBeVisible();

    // The crate stays open with the finger away.
    await page.waitForTimeout(1800);
    expect((await showing(page))[0]).toBe(id);

    const cover = await onSleeve(page, id, 0.8);
    await page.touchscreen.tap(cover.x, cover.y);
    await hands(page);
    expect((await peek(page)).inHand).toBe(id);
  });
});
