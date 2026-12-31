import {
  Mesh,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type Camera,
  type Material,
  type Object3D,
} from 'three/webgpu';

export interface Hit {
  /** Where the pointer's ray met the part, in world coordinates. */
  point: Vector3;
  /** The mesh of the part that the ray met. */
  object: Object3D;
}

export interface Drag {
  /** Movement since the last event, in CSS pixels. */
  dx: number;
  dy: number;
  /** Where the pointer's ray crosses the horizontal plane at height `y`, or null if it never does. */
  onPlane(y: number): Vector3 | null;
  /** What the pointer is over now on the part being dragged, or null once it has left it. */
  pick(): Hit | null;
}

export interface Handlers {
  /** Shown while the pointer is over the part. */
  name: string | (() => string);
  cursor?: string;
  /** Big parts (a crate, a jacket) do not light up under the pointer. */
  plain?: boolean;
  /** When this returns false the part ignores the pointer. */
  enabled?: () => boolean;
  /** Answers only where no other part is under the pointer: a pane in front of the deck. */
  yields?: boolean;
  click?(hit: Hit): void;
  /** Called while the pointer moves over the part without a button down. */
  hoverMove?(hit: Hit): void;
  /** Called once when the pointer leaves the part. */
  hoverEnd?(): void;
  /** Called when a drag starts on the part. Without `drag` the part only clicks. */
  dragStart?(hit: Hit): void;
  drag?(drag: Drag): void;
  dragEnd?(): void;
}

interface Entry {
  object: Object3D;
  handlers: Handlers;
}

/** Pointer travel in pixels below which a press and release is a click. */
const CLICK_SLOP = 6;

/**
 * Finds the part under the pointer and tells it about hover, clicks and drags. Parts register
 * with `add`; everything else is background, which belongs to the camera.
 */
export class Interaction {
  /** Name of the part under the pointer, for the interface. */
  onHover: (name: string | null) => void = () => {};
  /** Every press of the main button on the picture, whatever it lands on. */
  onPress: () => void = () => {};
  /** Drag on empty space. */
  onBackgroundDrag: (dx: number, dy: number) => void = () => {};
  onZoom: (factor: number) => void = () => {};
  /** Pointer position in -1..1, for the camera's lean. */
  onMove: (x: number, y: number) => void = () => {};
  /** The material a hovered mesh shows instead of its own. */
  hoverMaterial: (material: Material) => Material = (m) => m;
  /** The last pointer to act was a finger or a pen, which is over nothing once it lifts. */
  touch = false;

  private readonly entries: Entry[] = [];
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2(2, 2);
  private readonly lit = new Map<Mesh, Material | Material[]>();
  private hovered: Entry | null = null;
  private pressed: {
    entry: Entry | null;
    hit: Hit | null;
    moved: number;
    dragging: boolean;
  } | null = null;
  private last = {x: 0, y: 0};
  private dirty = false;
  private readonly pinch = new Map<number, {x: number; y: number}>();
  private pinchSpan = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
  ) {
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('pointerleave', this.leave);
    canvas.addEventListener('contextmenu', this.menu);
    canvas.addEventListener('wheel', this.wheel, {passive: false});
  }

  /** Makes `object` (and everything under it) answer the pointer. Returns the function that removes it. */
  add(object: Object3D, handlers: Handlers): () => void {
    const entry = {object, handlers};
    this.entries.push(entry);
    return () => {
      const index = this.entries.indexOf(entry);
      if (index >= 0) this.entries.splice(index, 1);
      if (this.hovered === entry) this.setHover(null);
    };
  }

  /** Call once a frame: hover follows parts that move under a still pointer. */
  update(): void {
    if (!this.dirty && !this.hovered) return;
    // A press belongs to the click or the drag it becomes: until then nothing hovers.
    if (this.pressed) return;
    this.dirty = false;
    const picked = this.pick();
    this.setHover(picked?.entry ?? null);
    if (picked) picked.entry.handlers.hoverMove?.(picked.hit);
  }

  /** Forgets the hover highlight (before the look changes the materials). */
  clearHover(): void {
    this.setHover(null);
  }

  dispose(): void {
    const {canvas} = this;
    canvas.removeEventListener('pointermove', this.move);
    canvas.removeEventListener('pointerdown', this.down);
    canvas.removeEventListener('pointerup', this.up);
    canvas.removeEventListener('pointercancel', this.up);
    canvas.removeEventListener('pointerleave', this.leave);
    canvas.removeEventListener('contextmenu', this.menu);
    canvas.removeEventListener('wheel', this.wheel);
    this.setHover(null);
  }

  private place(event: PointerEvent | WheelEvent): void {
    if ('pointerType' in event) this.touch = event.pointerType !== 'mouse';
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -(((event.clientY - rect.top) / rect.height) * 2 - 1),
    );
  }

  /** The nearest part under the pointer; one that yields only when there is no other. */
  private pick(): {entry: Entry; hit: Hit} | null {
    if (this.ndc.x > 1.5) return null;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    type Found = {entry: Entry; hit: Hit; distance: number};
    let best: Found | null = null;
    let behind: Found | null = null;
    for (const entry of this.entries) {
      if (entry.handlers.enabled && !entry.handlers.enabled()) continue;
      if (!isShown(entry.object)) continue;
      const met = this.raycaster.intersectObject(entry.object, true)[0];
      if (!met) continue;
      const found = {entry, hit: {point: met.point, object: met.object}, distance: met.distance};
      if (entry.handlers.yields) {
        if (!behind || found.distance < behind.distance) behind = found;
      } else if (!best || found.distance < best.distance) {
        best = found;
      }
    }
    return best ?? behind;
  }

  /** Where the pointer's ray meets `entry` itself, whatever else is in the way. */
  private hitOn(entry: Entry): Hit | null {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const met = this.raycaster.intersectObject(entry.object, true)[0];
    return met ? {point: met.point, object: met.object} : null;
  }

  private setHover(entry: Entry | null): void {
    if (entry === this.hovered) return;
    for (const [mesh, material] of this.lit) mesh.material = material;
    this.lit.clear();
    this.hovered?.handlers.hoverEnd?.();
    this.hovered = entry;
    if (entry && !entry.handlers.plain) {
      entry.object.traverse((child) => {
        if (!(child instanceof Mesh) || !child.visible || child.userData.target) return;
        if (Array.isArray(child.material)) return;
        this.lit.set(child, child.material);
        child.material = this.hoverMaterial(child.material);
      });
    }
    const name = entry ? entry.handlers.name : null;
    this.onHover(typeof name === 'function' ? name() : name);
    this.canvas.style.cursor = entry ? (entry.handlers.cursor ?? 'pointer') : '';
  }

  private drag(dx: number, dy: number, entry: Entry): Drag {
    return {
      dx,
      dy,
      onPlane: (y: number) => {
        this.raycaster.setFromCamera(this.ndc, this.camera);
        const point = new Vector3();
        const plane = new Plane(new Vector3(0, 1, 0), -y);
        return this.raycaster.ray.intersectPlane(plane, point);
      },
      pick: () => this.hitOn(entry),
    };
  }

  private readonly move = (event: PointerEvent): void => {
    this.place(event);
    this.onMove(this.ndc.x, this.ndc.y);
    const dx = event.clientX - this.last.x;
    const dy = event.clientY - this.last.y;
    this.last = {x: event.clientX, y: event.clientY};

    if (this.pinch.has(event.pointerId)) {
      this.pinch.set(event.pointerId, {x: event.clientX, y: event.clientY});
      if (this.pinch.size === 2) {
        const [a, b] = [...this.pinch.values()];
        const span = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinchSpan > 0 && span > 0) this.onZoom(this.pinchSpan / span);
        this.pinchSpan = span;
        return;
      }
    }

    const pressed = this.pressed;
    if (!pressed) {
      this.dirty = true;
      return;
    }
    pressed.moved += Math.hypot(dx, dy);
    const handlers = pressed.entry?.handlers;
    if (!pressed.dragging && pressed.moved > CLICK_SLOP) {
      pressed.dragging = true;
      // Only now is it a drag: a press that goes nowhere stays a click.
      if (handlers?.drag && pressed.hit) handlers.dragStart?.(pressed.hit);
      else if (!handlers?.drag) pressed.entry = null;
    }
    if (!pressed.dragging) return;
    const dragged = pressed.entry;
    if (dragged?.handlers.drag) dragged.handlers.drag(this.drag(dx, dy, dragged));
    else this.onBackgroundDrag(dx, dy);
  };

  private readonly down = (event: PointerEvent): void => {
    // The main button only: the menu another one opens would swallow its release.
    if (event.button !== 0) return;
    this.onPress();
    this.place(event);
    this.last = {x: event.clientX, y: event.clientY};
    this.pinch.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (this.pinch.size > 1) {
      // A second finger: this is a pinch, not a press.
      if (this.pressed?.dragging) this.pressed.entry?.handlers.dragEnd?.();
      this.pressed = null;
      this.pinchSpan = 0;
      return;
    }
    this.canvas.setPointerCapture(event.pointerId);
    const picked = this.pick();
    this.pressed = {
      entry: picked?.entry ?? null,
      hit: picked?.hit ?? null,
      moved: 0,
      dragging: false,
    };
    if (picked?.entry.handlers.drag) this.setHover(picked.entry);
  };

  private readonly up = (event: PointerEvent): void => {
    this.pinch.delete(event.pointerId);
    this.pinchSpan = 0;
    const pressed = this.pressed;
    this.pressed = null;
    if (!pressed) return;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    const {entry, hit} = pressed;
    if (pressed.dragging && entry?.handlers.drag) entry.handlers.dragEnd?.();
    if (!pressed.dragging && entry?.handlers.click && hit) {
      this.place(event);
      // Where it was let go, on the part that was pressed.
      entry.handlers.click(this.hitOn(entry) ?? hit);
    }
    this.dirty = true;
  };

  /** A menu opens over the press (a right click, or Ctrl and a click) and keeps its release. */
  private readonly menu = (): void => {
    const pressed = this.pressed;
    this.pressed = null;
    this.pinch.clear();
    this.pinchSpan = 0;
    if (pressed?.dragging && pressed.entry?.handlers.drag) pressed.entry.handlers.dragEnd?.();
  };

  private readonly leave = (): void => {
    if (this.pressed) return;
    this.ndc.set(2, 2);
    this.setHover(null);
  };

  private readonly wheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.onZoom(Math.exp(event.deltaY * 0.0012));
  };
}

function isShown(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (!node.visible && !node.userData.target) return false;
  }
  return true;
}
