import {PerspectiveCamera, Scene, Timer, WebGPURenderer} from 'three/webgpu';
import type {Quality} from '../state/types';
import {createBuildContext, rematerial} from './build';
import {CameraRig} from './camera';
import {Interaction} from './interaction';
import {getLook} from './look';
import type {FullLook, LookRuntime} from './look/types';
import type {BuildContext, LookId} from './types';

/** Device pixel ratio allowed at each quality step. */
const PIXEL_RATIO: Record<Quality, number> = {high: 2, medium: 1.5, low: 1};

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  look: LookId;
  quality: Quality;
  reducedMotion: boolean;
}

/**
 * The renderer, the scene, the camera and the loop. Models are added to `scene` by whoever
 * builds them (with `ctx`); the world draws them in the current look, every frame.
 */
export class World {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(34, 16 / 9, 0.03, 60);
  readonly rig: CameraRig;
  readonly pointer: Interaction;
  readonly ctx: BuildContext;

  private look: FullLook;
  private runtime: LookRuntime;
  private quality: Quality;
  private readonly timer = new Timer();
  private readonly frames = new Set<(dt: number, time: number) => void>();
  private readonly practicals = new Map<string, number>();
  private running = false;
  private hiddenTimer = 0;
  /** Seconds the world has run, drawn or not. */
  private elapsed = 0;
  /** Frame times of the last couple of seconds, for stepping quality down. */
  private slow = 0;
  private counted = 0;
  onSlow: () => void = () => {};

  private constructor(
    readonly renderer: WebGPURenderer,
    private readonly canvas: HTMLCanvasElement,
    options: WorldOptions,
  ) {
    this.look = getLook(options.look);
    this.quality = options.quality;
    this.ctx = createBuildContext(() => this.look);
    this.rig = new CameraRig(this.camera);
    this.rig.reducedMotion = options.reducedMotion;
    this.pointer = new Interaction(canvas, this.camera);
    this.pointer.hoverMaterial = (material) => this.look.hover(material);
    this.pointer.onBackgroundDrag = (dx, dy) => this.rig.orbitBy(dx, dy);
    this.pointer.onZoom = (factor) => this.rig.zoomBy(factor);
    this.pointer.onMove = (x, y) => this.rig.pointer(x, y);
    this.runtime = this.look.install({renderer, scene: this.scene, camera: this.camera});
    this.runtime.setQuality(this.quality);
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  /** Resolves once the GPU is ready. Rejects when the browser has neither WebGPU nor WebGL 2. */
  static async create(options: WorldOptions): Promise<World> {
    const renderer = new WebGPURenderer({canvas: options.canvas, antialias: true});
    await renderer.init();
    return new World(renderer, options.canvas, options);
  }

  /** True when three.js had to fall back from WebGPU to WebGL 2. */
  get fallback(): boolean {
    const backend = (this.renderer as unknown as {backend?: {isWebGLBackend?: boolean}}).backend;
    return backend?.isWebGLBackend === true;
  }

  /** Calls `callback` every frame with the seconds since the last one. Returns the remover. */
  onFrame(callback: (dt: number, time: number) => void): () => void {
    this.frames.add(callback);
    return () => this.frames.delete(callback);
  }

  setLook(id: LookId): void {
    const next = getLook(id);
    if (next === this.look) return;
    this.pointer.clearHover();
    this.runtime.dispose();
    this.look = next;
    rematerial(this.scene, next);
    this.runtime = next.install({renderer: this.renderer, scene: this.scene, camera: this.camera});
    this.runtime.setQuality(this.quality);
    for (const [name, level] of this.practicals) this.runtime.setPractical(name as never, level);
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    this.runtime.setQuality(quality);
    this.resize();
  }

  /** Brightness 0..1 of a light the app controls. */
  setPractical(name: 'lamp' | 'strobe' | 'target' | 'meters', level: number): void {
    if (this.practicals.get(name) === level) return;
    this.practicals.set(name, level);
    this.runtime.setPractical(name, level);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer.reset();
    void this.renderer.setAnimationLoop(this.tick);
  }

  stop(): void {
    this.running = false;
    void this.renderer.setAnimationLoop(null);
    window.clearInterval(this.hiddenTimer);
  }

  /**
   * A hidden tab gets no frames. The world then stops drawing and keeps time with a timer
   * instead, so whatever listens to `onFrame` (the deck, the music's sequencing) carries on.
   */
  setHidden(hidden: boolean): void {
    window.clearInterval(this.hiddenTimer);
    if (!this.running) return;
    if (!hidden) {
      this.timer.reset();
      void this.renderer.setAnimationLoop(this.tick);
      return;
    }
    void this.renderer.setAnimationLoop(null);
    let last = performance.now();
    this.hiddenTimer = window.setInterval(() => {
      const now = performance.now();
      // Browsers slow a hidden tab's timers to about one a second.
      const dt = Math.min((now - last) / 1000, 1.5);
      last = now;
      this.elapsed += dt;
      for (const frame of this.frames) frame(dt, this.elapsed);
    }, 250);
  }

  dispose(): void {
    this.stop();
    window.removeEventListener('resize', this.resize);
    this.pointer.dispose();
    this.runtime.dispose();
    this.renderer.dispose();
  }

  private readonly resize = (): void => {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_RATIO[this.quality]));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.rig.setAspect(width / height);
  };

  private readonly tick = (): void => {
    this.timer.update();
    // A tab coming back from the background would otherwise simulate one huge step.
    const dt = Math.min(this.timer.getDelta(), 0.25);
    this.elapsed += dt;
    for (const frame of this.frames) frame(dt, this.elapsed);
    this.rig.update(dt);
    this.pointer.update();
    this.runtime.setFocus(this.rig.distance);
    this.runtime.render();
    this.measure(dt);
  };

  /** Tells the app when two seconds in a row ran below about 40 frames a second. */
  private measure(dt: number): void {
    // A browser that draws a background tab once a second is not a slow machine.
    if (dt > 0.2) {
      this.counted = 0;
      this.slow = 0;
      return;
    }
    this.counted += dt;
    if (dt > 0.025) this.slow += dt;
    if (this.counted < 2) return;
    if (this.slow / this.counted > 0.6) this.onSlow();
    this.counted = 0;
    this.slow = 0;
  }
}
