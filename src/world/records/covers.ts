import {SRGBColorSpace, TextureLoader, type Texture} from 'three/webgpu';

interface Job {
  url: string;
  priority: number;
  done: (texture: Texture) => void;
}

/**
 * Loads real cover art, a few at a time, the most wanted first. A cover that fails to load is
 * simply never delivered: the generated sleeve stays.
 */
export class CoverLoader {
  private readonly loader = new TextureLoader().setCrossOrigin('anonymous');
  private readonly waiting: Job[] = [];
  private readonly asked = new Set<string>();
  private active = 0;

  constructor(private readonly parallel = 3) {}

  /** Asks for `url`; `done` gets the texture when it arrives. Higher `priority` goes first. */
  request(url: string, priority: number, done: (texture: Texture) => void): void {
    if (this.asked.has(url)) return;
    this.asked.add(url);
    this.waiting.push({url, priority, done});
    this.pump();
  }

  /** Moves a waiting cover up the queue. */
  hurry(url: string, priority: number): void {
    const job = this.waiting.find((waiting) => waiting.url === url);
    if (job && priority > job.priority) job.priority = priority;
  }

  private pump(): void {
    while (this.active < this.parallel && this.waiting.length > 0) {
      this.waiting.sort((a, b) => b.priority - a.priority);
      const job = this.waiting.shift();
      if (!job) return;
      this.active++;
      this.loader
        .loadAsync(job.url)
        .then((texture) => {
          texture.colorSpace = SRGBColorSpace;
          texture.anisotropy = 8;
          job.done(texture);
        })
        .catch(() => {
          // No cover: the generated one stays.
        })
        .finally(() => {
          this.active--;
          this.pump();
        });
    }
  }
}
