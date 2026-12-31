import {expect, test, type Page} from '@playwright/test';
import {enter, fakeSpotify, hands, peek, pickRecord} from './app';

/** What the record on the platter says it is pressed in, and what its upper face is drawn with. */
interface Pressed {
  said: {name: string; clear?: number} | null;
  asked: unknown;
  transparent: boolean;
  inked: boolean;
}

function pressed(page: Page): Promise<Pressed> {
  return page.evaluate(() => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const {record, disc} = (window as any).__tt.hand.playing;
    const [face] = disc.surfaces;
    return {
      said: record.pressing ?? null,
      asked: face.userData.part.options.pressing ?? null,
      transparent: face.material.transparent === true,
      inked: face.material.isMeshToonMaterial === true,
    };
    /* eslint-enable @typescript-eslint/no-explicit-any */
  });
}

async function play(page: Page, title: string): Promise<void> {
  await pickRecord(page, title);
  await page.getByRole('button', {name: 'Play side A'}).click();
  await hands(page);
  await expect.poll(async () => (await peek(page)).needle.where).toBe('groove');
}

async function look(page: Page, id: string): Promise<void> {
  await page.evaluate(
    (wanted) =>
      (
        window as unknown as {__tt: {world: {setLook(id: string): Promise<void>}}}
      ).__tt.world.setLook(wanted),
    id,
  );
}

/** How many shaders the graphics card has been asked to build since the page opened. */
const shadersBuilt = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as {__shaders: number}).__shaders);

test.beforeEach(async ({page}) => {
  // Every shader the page has built goes through here: counted, to see when one is built late.
  // Not the two of the ambient-occlusion pass: three.js builds those again, small as they are,
  // whenever a new material joins the scene.
  await page.addInitScript(() => {
    const counted = window as unknown as {__shaders: number};
    counted.__shaders = 0;
    const device = (globalThis as unknown as {GPUDevice?: {prototype: Record<string, unknown>}})
      .GPUDevice;
    if (!device) return;
    const build = device.prototype.createShaderModule as (...args: unknown[]) => unknown;
    device.prototype.createShaderModule = function (...args: unknown[]) {
      const {label = ''} = (args[0] ?? {}) as {label?: string};
      if (!label.includes('SSAO')) counted.__shaders++;
      return build.apply(this, args);
    };
  });
  await fakeSpotify(page);
  await enter(page);
});

test('no kind of record waits for its shaders when it first comes out of its sleeve', async ({
  page,
}) => {
  test.skip(
    !(await page.evaluate(() => 'gpu' in navigator)),
    'counts WebGPU shader modules: not on the WebGL fallback',
  );
  expect(await shadersBuilt(page)).toBeGreaterThan(0);
  // A black LP, see-through orange, a clear one with a splash, a marble, and a 78.
  for (const title of ['Kind of Blue', 'Cleopatra', 'Dune', 'Dune: Part Two', 'Whispering']) {
    const before = await shadersBuilt(page);
    await play(page, title);
    expect(await shadersBuilt(page), title).toBe(before);
  }
});

test('Cleopatra is pressed in see-through orange in every look, and plays', async ({page}) => {
  await play(page, 'Cleopatra');
  const studio = await pressed(page);
  expect(studio.said?.name).toBe('Neon orange vinyl');
  expect(studio.said?.clear).toBeGreaterThan(0);
  expect(studio.asked).toEqual(studio.said);
  expect(studio.transparent).toBe(true);
  await expect.poll(async () => (await peek(page)).transport?.playing).toBe(true);

  await look(page, 'night');
  expect((await pressed(page)).transparent).toBe(true);
  // In the Toon look ink would show through a clear face: it carries none.
  await look(page, 'toon');
  expect(await pressed(page)).toMatchObject({transparent: true, inked: false});
});

test('a marbled record is solid, and a black one is as it was', async ({page}) => {
  await play(page, 'Dune: Part Three');
  const marbled = await pressed(page);
  expect(marbled.said?.name).toBe('Brown marbled vinyl');
  expect(marbled.asked).toEqual(marbled.said);
  expect(marbled.transparent).toBe(false);

  await play(page, 'Kind of Blue');
  expect(await pressed(page)).toMatchObject({said: null, asked: null, transparent: false});
});

test('the Soundtracks are listed with what each is pressed in', async ({page}) => {
  await page.getByRole('button', {name: 'Records'}).click();
  const panel = page.getByRole('dialog');
  await panel.getByRole('radio', {name: 'Soundtracks'}).check({force: true});
  await expect(panel.getByRole('listitem')).toHaveText([
    /Dune.*Hans Zimmer · 2021 · Clear vinyl with a blue splash/,
    /Dune: Part Two.*Hans Zimmer · 2024 · Gold and green marbled vinyl/,
    /Dune: Part Three.*Hans Zimmer · 2026 · Brown marbled vinyl/,
  ]);
});
