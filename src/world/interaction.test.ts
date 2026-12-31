// @vitest-environment jsdom
import {BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera} from 'three/webgpu';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {Interaction, type Drag, type Handlers, type Hit} from './interaction';

/** A canvas 200 pixels square with a camera looking straight at a box in its middle. */
function setup(handlers: Partial<Handlers>) {
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 200, 200);
  canvas.setPointerCapture = () => {};
  canvas.releasePointerCapture = () => {};
  canvas.hasPointerCapture = () => false;
  const camera = new PerspectiveCamera(50, 1, 0.1, 10);
  camera.position.set(0, 0, 3);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const box = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  box.updateMatrixWorld();
  const pointer = new Interaction(canvas, camera);
  pointer.add(box, {name: 'box', ...handlers});
  const fire = (type: string, x: number, y: number): void => {
    canvas.dispatchEvent(new MouseEvent(type, {clientX: x, clientY: y, bubbles: true}));
  };
  return {pointer, fire};
}

describe('pointer on a part', () => {
  let click = vi.fn<(hit: Hit) => void>();
  let dragStart = vi.fn<(hit: Hit) => void>();
  let drag = vi.fn<(drag: Drag) => void>();
  let dragEnd = vi.fn<() => void>();

  beforeEach(() => {
    click = vi.fn<(hit: Hit) => void>();
    dragStart = vi.fn<(hit: Hit) => void>();
    drag = vi.fn<(drag: Drag) => void>();
    dragEnd = vi.fn<() => void>();
  });

  it('a press and release in place is a click, and never a drag', () => {
    const {fire} = setup({click, dragStart, drag, dragEnd});
    fire('pointerdown', 100, 100);
    fire('pointermove', 102, 101);
    fire('pointerup', 102, 101);
    expect(click).toHaveBeenCalledOnce();
    expect(dragStart).not.toHaveBeenCalled();
    expect(drag).not.toHaveBeenCalled();
    expect(dragEnd).not.toHaveBeenCalled();
  });

  it('a press that travels is a drag from where it was pressed, and never a click', () => {
    const {fire} = setup({click, dragStart, drag, dragEnd});
    fire('pointerdown', 100, 100);
    fire('pointermove', 104, 100);
    expect(dragStart).not.toHaveBeenCalled();
    fire('pointermove', 120, 100);
    expect(dragStart).toHaveBeenCalledOnce();
    const {point} = dragStart.mock.calls[0][0];
    expect(point.x).toBeCloseTo(0, 1);
    expect(point.z).toBeCloseTo(0.5, 5);
    expect(drag).toHaveBeenCalled();
    fire('pointerup', 120, 100);
    expect(dragEnd).toHaveBeenCalledOnce();
    expect(click).not.toHaveBeenCalled();
  });

  it('a drag on a part that only clicks belongs to the background', () => {
    const {pointer, fire} = setup({click});
    const background = vi.fn();
    pointer.onBackgroundDrag = background;
    fire('pointerdown', 100, 100);
    fire('pointermove', 130, 100);
    fire('pointerup', 130, 100);
    expect(background).toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it('names the part under the pointer, and nothing beside it', () => {
    const {pointer, fire} = setup({click});
    const names: (string | null)[] = [];
    pointer.onHover = (name) => names.push(name);
    fire('pointermove', 100, 100);
    pointer.update();
    fire('pointermove', 5, 5);
    pointer.update();
    expect(names).toEqual(['box', null]);
  });

  it('ignores a part that says it is not enabled', () => {
    const {fire} = setup({click, enabled: () => false});
    fire('pointerdown', 100, 100);
    fire('pointerup', 100, 100);
    expect(click).not.toHaveBeenCalled();
  });
});
