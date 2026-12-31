import {Group, PerspectiveCamera, Scene, Timer, WebGPURenderer, type Object3D} from 'three/webgpu';
import type {Quality} from '../state/types';
import {createBuildContext, rematerial} from './build';
import {CameraRig} from './camera';
import {Interaction} from './interaction';
import {getLook} from './look';
import type {FullLook, LookRuntime} from './look/types';
import type {BuildContext, LookId} from './types';

/** Device pixel ratio allowed at each quality step. */
const PIXEL_RATIO: Record<Quality, number> = {high: 2, medium: 1.5, low: 1};
/**
 * How many frames what is kept ready is drawn for, once a look is ready: enough for the shaders
 * that only a real frame asks for (shadows).
 */
const READY_FRAMES = 4;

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
  // Nothing comes nearer than a hand's breadth, and a near plane that far out keeps printed
  // faces a fraction of a millimetre off their backing apart when seen from across the room.
  readonly camera = new PerspectiveCamera(34, 16 / 9, 0.08, 60);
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
  private hidden = false;
  /** Looks and qualities still being made ready: nothing is drawn until they are. */
  private settling = 0;
  /** The canvas is to change size once drawing can go on: a canvas that changes size is wiped. */
  private resizeDue = false;
  /** What `keepReady` was given. In the scene but not drawn, except around `settle`. */
  private readonly ready = new Group();
  /** Frames for which `ready` is still to be drawn. */
  private readyFrames = 0;
  private stepTimer = 0;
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
    this.ready.name = 'ready';
    this.ready.visible = false;
    this.scene.add(this.ready);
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

  /**
   * Keeps the shaders of `object` ready, for something like it that will only show later (a
   * record out of its sleeve) and must not hold the picture up when it does. The object has to
   * stand where no view sees it: it is drawn while a look is made ready and for a few frames
   * after, and at no other time.
   */
  keepReady(object: Object3D): void {
    this.ready.add(object);
  }

  /** Resolves when the room is drawn in the new look. */
  setLook(id: LookId): Promise<void> {
    const next = getLook(id);
    if (next === this.look) return Promise.resolve();
    this.pointer.clearHover();
    this.runtime.dispose();
    this.look = next;
    rematerial(this.scene, next);
    this.runtime = next.install({renderer: this.renderer, scene: this.scene, camera: this.camera});
    this.runtime.setQuality(this.quality);
    for (const [name, level] of this.practicals) this.runtime.setPractical(name as never, level);
    return this.settle();
  }

  /** Resolves when the room is drawn at the new quality. */
  setQuality(quality: Quality): Promise<void> {
    if (quality === this.quality) return Promise.resolve();
    this.quality = quality;
    this.runtime.setQuality(quality);
    // The new resolution comes with the first frame that can be drawn at it.
    this.resizeDue = true;
    return this.settle();
  }

  /**
   * Has the graphics card make everything in the room ready for the look and quality set, in
   * the background: the first time, a driver can take seconds over the shaders. Meanwhile the
   * last picture stays up, time goes on (`onFrame`), and the page is not held up. Call it once
   * before `start` as well, so that the first frame does not have to wait either.
   */
  async settle(): Promise<void> {
    this.settling++;
    this.pace();
    this.ready.visible = true;
    this.readyFrames = READY_FRAMES;
    // Also what the camera does not see just now: the next view must not have to wait for it.
    const culled: Object3D[] = [];
    this.scene.traverse((object) => {
      if (!object.frustumCulled) return;
      object.frustumCulled = false;
      culled.push(object);
    });
    try {
      await this.runtime.compile();
    } catch {
      // What could not be made ready ahead of time is made ready by the frame that needs it.
    } finally {
      for (const object of culled) object.frustumCulled = true;
      this.settling--;
      if (this.settling === 0 && this.resizeDue) this.resize();
      this.pace();
    }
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
    this.pace();
  }

  stop(): void {
    this.running = false;
    this.pace();
  }

  /** A hidden tab gets no frames: see `pace`. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.pace();
  }

  /**
   * Draws every frame while there is something to show. While the tab is hidden, or a look is
   * being made ready, the world stops drawing and keeps time with a timer instead, so whatever
   * listens to `onFrame` (the deck, the music's sequencing) carries on.
   */
  private pace(): void {
    window.clearInterval(this.stepTimer);
    const drawing = this.running && !this.hidden && this.settling === 0;
    if (drawing) this.timer.reset();
    void this.renderer.setAnimationLoop(drawing ? this.tick : null);
    if (drawing || !this.running) return;
    let last = performance.now();
    this.stepTimer = window.setInterval(
      () => {
        const now = performance.now();
        const dt = Math.min((now - last) / 1000, 1.5);
        last = now;
        this.elapsed += dt;
        for (const frame of this.frames) frame(dt, this.elapsed);
      },
      // Browsers slow a hidden tab's timers to about one a second anyway.
      this.hidden ? 250 : 50,
    );
  }

  dispose(): void {
    this.stop();
    window.removeEventListener('resize', this.resize);
    this.pointer.dispose();
    this.runtime.dispose();
    this.renderer.dispose();
  }

  private readonly resize = (): void => {
    // Nothing is drawn while a look is made ready, so the last picture has to stay on the canvas.
    this.resizeDue = this.settling > 0;
    if (this.resizeDue) return;
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_RATIO[this.quality]));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.rig.setScreen(width, height);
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
    if (this.readyFrames > 0 && --this.readyFrames === 0) this.ready.visible = false;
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
