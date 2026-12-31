import {ImageLoader, SRGBColorSpace, type Texture} from 'three/webgpu';
import {canvasTexture} from './canvas';

/** One hop of the archive's chain of redirects fails now and then; a moment later it answers. */
const RETRY_AFTER = 4000;
/** Pixels along each side of a cover on the graphics card, the same as a generated sleeve. */
const COVER_PIXELS = 512;

/**
 * A cover as a texture of one fixed size, drawn from the middle square of the image. Through
 * a canvas, because an image element's size is not always its number of pixels: a JPEG that
 * states a low print resolution reports itself larger, and a texture made straight from it
 * comes out black.
 */
export function coverTexture(image: HTMLImageElement): Texture {
  const {naturalWidth: width, naturalHeight: height} = image;
  const side = Math.min(width, height);
  return canvasTexture(COVER_PIXELS, COVER_PIXELS, (c) =>
    c.drawImage(
      image,
      (width - side) / 2,
      (height - side) / 2,
      side,
      side,
      0,
      0,
      COVER_PIXELS,
      COVER_PIXELS,
    ),
  );
}

interface Job {
  url: string;
  priority: number;
  done: (texture: Texture) => void;
  retried: boolean;
}

interface Options {
  load?: (url: string) => Promise<Texture>;
  setTimeout?: (fn: () => void, ms: number) => unknown;
}

/**
 * Loads real cover art, a few at a time, the most wanted first. A cover that fails to load is
 * asked for once more, `RETRY_AFTER` later, giving up its place while it waits. If it fails again
 * it is never delivered: the generated sleeve stays.
 */
export class CoverLoader {
  private readonly load: NonNullable<Options['load']>;
  private readonly later: NonNullable<Options['setTimeout']>;
  private readonly waiting: Job[] = [];
  /** Failed once, sitting out `RETRY_AFTER` before going back to `waiting`. */
  private readonly resting = new Map<string, Job>();
  private readonly asked = new Set<string>();
  private active = 0;

  constructor(
    private readonly parallel = 3,
    options: Options = {},
  ) {
    const images = new ImageLoader().setCrossOrigin('anonymous');
    this.load = options.load ?? (async (url) => coverTexture(await images.loadAsync(url)));
    const timer = options.setTimeout ?? setTimeout;
    // Through an arrow: a browser refuses its own setTimeout called as anything's method.
    this.later = (fn, ms) => timer(fn, ms);
  }

  /** Asks for `url`; `done` gets the texture when it arrives. Higher `priority` goes first. */
  request(url: string, priority: number, done: (texture: Texture) => void): void {
    if (this.asked.has(url)) return;
    this.asked.add(url);
    this.waiting.push({url, priority, done, retried: false});
    this.pump();
  }

  /** Moves a cover that has not started, or is waiting to be retried, up the queue. */
  hurry(url: string, priority: number): void {
    const job = this.waiting.find((waiting) => waiting.url === url) ?? this.resting.get(url);
    if (job && priority > job.priority) job.priority = priority;
  }

  private pump(): void {
    while (this.active < this.parallel && this.waiting.length > 0) {
      this.waiting.sort((a, b) => b.priority - a.priority);
      const job = this.waiting.shift();
      if (!job) return;
      this.active++;
      this.load(job.url)
        .then(
          (texture) => {
            texture.colorSpace = SRGBColorSpace;
            texture.anisotropy = 8;
            job.done(texture);
          },
          () => this.retry(job),
        )
        .catch(() => {
          // `done` threw: the cover did load, so it is not asked for again.
        })
        .finally(() => {
          this.active--;
          this.pump();
        });
    }
  }

  /** Puts a failed cover by, to be queued again later. Only the first time. */
  private retry(job: Job): void {
    if (job.retried) return;
    job.retried = true;
    this.resting.set(job.url, job);
    this.later(() => {
      this.resting.delete(job.url);
      this.waiting.push(job);
      this.pump();
    }, RETRY_AFTER);
  }
}
