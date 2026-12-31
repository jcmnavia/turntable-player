/**
 * `pnpm catalog`: merges the curated list, the Spotify track data and the house recordings into
 * `src/data/catalog.json`. The colours of each album come from its cover, which is downloaded to a
 * cache under the system temp folder and never into the repository.
 */
import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {promisify} from 'node:util';
import {CURATED} from '../src/data/curated';
import type {Catalog, CatalogRecord, HouseRecord} from '../src/data/types';
import {order} from './lib/order';
import {fallbackPalette, palette, type Palette} from './lib/palette';
import {coverUrl, houseRecord, recordId, spotifyRecord, type SpotifyAlbum} from './lib/records';
import {validate} from './lib/validate';

const DATA = join(import.meta.dirname, '../src/data');
const CACHE = join(tmpdir(), 'turntable-player-covers');
const USER_AGENT = 'turntable-player/0.1 (hobby project)';
/** The side of the square a cover is shrunk to before its colours are counted. */
const PIXELS = 32;

const run = promisify(execFile);

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8')) as T;
}

/** The cover of a release group as a file in the cache, downloaded unless it is there. */
async function cover(releaseGroup: string): Promise<string> {
  const file = join(CACHE, `${releaseGroup}-250`);
  if (existsSync(file)) return file;
  try {
    const response = await fetch(coverUrl(releaseGroup, 250), {
      headers: {'User-Agent': USER_AGENT},
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await writeFile(file, Buffer.from(await response.arrayBuffer()));
    return file;
  } finally {
    // At most one request a second to coverartarchive.org, and to archive.org where it redirects.
    await sleep(1000);
  }
}

async function coverPalette(releaseGroup: string): Promise<Palette> {
  const file = await cover(releaseGroup);
  const {stdout} = await run(
    'ffmpeg',
    // prettier-ignore
    ['-v', 'error', '-i', file, '-vf', `scale=${PIXELS}:${PIXELS}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    {encoding: 'buffer'},
  );
  if (stdout.length !== PIXELS * PIXELS * 3) throw new Error(`ffmpeg gave ${stdout.length} bytes`);
  return palette(stdout);
}

function list(title: string, names: string[]): string {
  return [`${title}: ${names.length}`, ...names.map((name) => `  ${name}`)].join('\n');
}

const files = (await readdir(join(DATA, 'spotify')))
  .filter((name) => name.endsWith('.json'))
  .sort();
const albums = (
  await Promise.all(
    files.map((name) => readJson<{albums: SpotifyAlbum[]}>(join(DATA, 'spotify', name))),
  )
).flatMap((file) => file.albums);
const housePath = join(DATA, 'house.json');
const house = existsSync(housePath) ? await readJson<HouseRecord[]>(housePath) : [];

await mkdir(CACHE, {recursive: true});
const records: CatalogRecord[] = [];
const withoutData: string[] = [];
const withFallback: string[] = [];
for (const curated of CURATED) {
  const name = `${curated.artist} - ${curated.title}`;
  const album = albums.find(
    ({artist, title}) => artist === curated.artist && title === curated.title,
  );
  if (!album) {
    withoutData.push(name);
    continue;
  }
  let colours: Palette;
  try {
    colours = await coverPalette(album.releaseGroup);
  } catch (error) {
    colours = fallbackPalette(recordId(curated));
    withFallback.push(`${name} (${error instanceof Error ? error.message.trim() : error})`);
  }
  records.push(spotifyRecord(curated, album, colours));
}
const spotifyCount = records.length;
records.push(...house.map(houseRecord));

const catalog: Catalog = {
  generated: new Date().toISOString().slice(0, 10),
  records: order(records),
};
const problems = validate(catalog);
if (problems.length > 0) {
  console.error(list('The catalogue was not written. Problems', problems));
  process.exit(1);
}
await writeFile(join(DATA, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);

console.log(
  `Wrote src/data/catalog.json: ${spotifyCount} Spotify and ${house.length} house records`,
);
console.log(list('Curated albums with no Spotify data, left out', withoutData));
console.log(list('Albums with a fallback palette', withFallback));
