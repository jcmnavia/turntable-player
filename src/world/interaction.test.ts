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
  const fire = (type: string, x: number, y: number, pointerType = 'mouse'): void => {
    const event = new MouseEvent(type, {clientX: x, clientY: y, bubbles: true});
    canvas.dispatchEvent(Object.assign(event, {pointerType}));
  };
  return {pointer, fire, box, canvas};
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

  it('tells a click which mesh of the part it met', () => {
    const {fire, box} = setup({click});
    fire('pointerdown', 100, 100);
    fire('pointerup', 100, 100);
    expect(click.mock.calls[0][0].object).toBe(box);
  });

  it('lets a drag ask what the pointer is over now on the dragged part', () => {
    const picks: (Hit | null)[] = [];
    const {fire, box} = setup({drag: (d) => picks.push(d.pick())});
    fire('pointerdown', 100, 100);
    fire('pointermove', 110, 100);
    // Far off the box: the drag goes on, over nothing of the part.
    fire('pointermove', 5, 5);
    expect(picks[0]?.object).toBe(box);
    expect(picks[0]?.point.z).toBeCloseTo(0.5, 5);
    expect(picks[1]).toBeNull();
  });

  it('a part that yields answers only where no other part is under the pointer', () => {
    const {pointer, fire} = setup({click});
    // A pane in front of the box, and wider than it.
    const pane = new Mesh(new BoxGeometry(1.8, 1.8, 0.02), new MeshBasicMaterial());
    pane.position.z = 1;
    pane.updateMatrixWorld();
    const onPane = vi.fn<(hit: Hit) => void>();
    pointer.add(pane, {name: 'pane', yields: true, click: onPane});

    fire('pointerdown', 100, 100);
    fire('pointerup', 100, 100);
    expect(click).toHaveBeenCalledOnce();
    expect(onPane).not.toHaveBeenCalled();

    // Beside the box, still on the pane.
    fire('pointerdown', 100, 40);
    fire('pointerup', 100, 40);
    expect(click).toHaveBeenCalledOnce();
    expect(onPane).toHaveBeenCalledOnce();
  });

  it('leaves the hover where it was while a press is still to become a click or a drag', () => {
    const hoverMove = vi.fn<(hit: Hit) => void>();
    const {pointer, fire} = setup({click, drag, hoverMove});
    // A finger comes down on the part: frames go by before it lifts.
    fire('pointerdown', 100, 100, 'touch');
    pointer.update();
    pointer.update();
    expect(hoverMove).not.toHaveBeenCalled();
    fire('pointerup', 100, 100, 'touch');
    expect(click).toHaveBeenCalledOnce();
    // A mouse that stays on the part afterwards hovers as before.
    fire('pointermove', 101, 100, 'mouse');
    pointer.update();
    expect(hoverMove).toHaveBeenCalled();
  });

  it('knows whether the last pointer was a finger or a pen, which lift off the screen', () => {
    const {pointer, fire} = setup({click});
    fire('pointermove', 100, 100);
    expect(pointer.touch).toBe(false);
    fire('pointerdown', 100, 100, 'touch');
    expect(pointer.touch).toBe(true);
    fire('pointerup', 100, 100, 'touch');
    fire('pointermove', 100, 100, 'mouse');
    expect(pointer.touch).toBe(false);
    fire('pointerdown', 100, 100, 'pen');
    expect(pointer.touch).toBe(true);
  });

  it('gives a press up when a menu opens over it, as with Ctrl and a click on a Mac', () => {
    const {pointer, fire, canvas} = setup({click, dragStart, drag, dragEnd});
    const background = vi.fn();
    pointer.onBackgroundDrag = background;
    fire('pointerdown', 100, 100);
    canvas.dispatchEvent(new MouseEvent('contextmenu', {clientX: 100, clientY: 100}));
    // The menu has the release. The mouse moves on with no button down.
    fire('pointermove', 140, 100);
    fire('pointermove', 180, 100);
    expect(dragStart).not.toHaveBeenCalled();
    expect(drag).not.toHaveBeenCalled();
    expect(background).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it('tells of a press on empty space', () => {
    const {pointer, fire} = setup({click});
    const onPress = vi.fn();
    pointer.onPress = onPress;
    fire('pointerdown', 5, 5);
    expect(onPress).toHaveBeenCalledOnce();
    fire('pointerup', 5, 5);
    expect(onPress).toHaveBeenCalledOnce();
    expect(click).not.toHaveBeenCalled();
  });

  it('tells of a press on a part, which still gets its click', () => {
    const {pointer, fire} = setup({click});
    const onPress = vi.fn();
    pointer.onPress = onPress;
    fire('pointerdown', 100, 100);
    expect(onPress).toHaveBeenCalledOnce();
    fire('pointerup', 100, 100);
    expect(click).toHaveBeenCalledOnce();
  });

  it('tells of no press of another button', () => {
    const {pointer, canvas, fire} = setup({click});
    const onPress = vi.fn();
    pointer.onPress = onPress;
    const event = new MouseEvent('pointerdown', {clientX: 100, clientY: 100, button: 2});
    canvas.dispatchEvent(Object.assign(event, {pointerType: 'mouse'}));
    expect(onPress).not.toHaveBeenCalled();
    fire('pointerdown', 100, 100);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('takes a press of the main button only: a menu would swallow the release of another', () => {
    const {pointer, fire, canvas} = setup({click, dragStart, drag});
    const background = vi.fn();
    pointer.onBackgroundDrag = background;
    const event = new MouseEvent('pointerdown', {clientX: 100, clientY: 100, button: 2});
    canvas.dispatchEvent(Object.assign(event, {pointerType: 'mouse'}));
    // No release follows. The mouse moves on with no button down.
    fire('pointermove', 140, 100);
    fire('pointermove', 180, 100);
    expect(drag).not.toHaveBeenCalled();
    expect(background).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });
});
