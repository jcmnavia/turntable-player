import {expect, type Page} from '@playwright/test';

/** What the tests read of the app's insides (`window.__tt`, present in development builds). */
export interface Peek {
  power: boolean;
  motor: boolean;
  speed: number;
  pitch: number;
  omega: number;
  cueUp: boolean;
  onRest: boolean;
  needle: {where: string; band?: number; fraction?: number};
  coverOpen: boolean;
  stylus: string;
  dust: number | null;
  busy: boolean;
  inHand: string | null;
  onPlatter: {recordId: string; side: number} | null;
  spotify: string;
  transport: {kind: string; playing: boolean; track: number; fraction: number} | null;
  levels: {left: number; right: number; bass: number};
}

/** The script the app loads Spotify's player from. */
export const SPOTIFY_API = 'https://open.spotify.com/embed/iframe-api/v1';

/**
 * Stands in for Spotify's player: the script the app would load from Spotify is answered with
 * our fake of its iFrame API, running `speed` times faster than real time.
 */
export async function fakeSpotify(page: Page, previewMs = 6000, speed = 2): Promise<void> {
  await page.route(SPOTIFY_API, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        import(location.origin + '/src/audio/testing/fakeSpotifyApi.ts').then(({createFakeSpotify}) => {
          const fake = createFakeSpotify({previewMs: ${previewMs}});
          window.__fakeSpotify = fake;
          setInterval(() => fake.advance(${50 * speed}), 50);
          window.onSpotifyIframeApiReady(fake.api);
        });
      `,
    }),
  );
}

/** Opens the app, waits for the room, and presses "Drop the needle". */
export async function enter(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  const start = page.getByRole('button', {name: 'Drop the needle'});
  await expect(start).toBeEnabled({timeout: 60_000});
  await start.click();
  await page.evaluate(() => {
    const tt = (
      window as unknown as {__tt: {world: {rig: {reducedMotion: boolean}}; tweens: {speed: number}}}
    ).__tt;
    // Cut the camera flights and quicken the hand animations: the tests check outcomes, not grace.
    tt.world.rig.reducedMotion = true;
    tt.tweens.speed = 0.3;
  });
}

export async function peek(page: Page): Promise<Peek> {
  return page.evaluate(() => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const tt = (window as any).__tt;
    const deck = tt.deck;
    const store = tt.store.getState();
    const record = store.onPlatter
      ? store.catalog.find((r: any) => r.id === store.onPlatter.recordId)
      : null;
    const source = record
      ? record.source.kind === 'spotify'
        ? tt.spotify
        : tt.engine.house
      : null;
    const transport = source ? source.getTransport() : null;
    return {
      power: deck.power,
      motor: deck.motor,
      speed: deck.speed,
      pitch: deck.pitch,
      omega: deck.platter.omega,
      cueUp: deck.arm.cueUp,
      onRest: deck.arm.onRest,
      needle: {...deck.needle},
      coverOpen: deck.cover.open,
      stylus: deck.stylus,
      dust: deck.record ? deck.record.dust : null,
      busy: store.busy,
      inHand: store.inHand ? store.inHand.recordId : null,
      onPlatter: store.onPlatter,
      spotify: store.spotify,
      transport: transport
        ? {
            kind: source.kind,
            playing: transport.playing,
            track: transport.track,
            fraction: transport.fraction,
          }
        : null,
      levels: tt.engine.levels(),
    };
    /* eslint-enable @typescript-eslint/no-explicit-any */
  });
}

/** Waits until the hands have finished what they were doing. */
export async function hands(page: Page): Promise<void> {
  await expect.poll(async () => (await peek(page)).busy, {timeout: 60_000}).toBe(false);
}

/** Picks a record through the Records panel, as a keyboard user would. */
export async function pickRecord(page: Page, title: string): Promise<void> {
  await page.getByRole('button', {name: 'Records'}).click();
  await page.getByPlaceholder('Search artist or title').fill(title);
  await page
    .getByRole('dialog')
    .getByRole('button', {name: new RegExp(title, 'i')})
    .first()
    .click();
  await hands(page);
}
