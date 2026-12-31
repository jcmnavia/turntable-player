import type {ScreenRect} from '../world/freeArea';

/**
 * What the interface covers on the screen: the box of every element it marks with `data-clear`
 * (its buttons, cards and panels), for the camera to keep its subject out of.
 */
export function measureClearance(root: ParentNode = document): ScreenRect[] {
  const covered: ScreenRect[] = [];
  for (const element of root.querySelectorAll('[data-clear]')) {
    const box = element.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) continue;
    covered.push({
      left: Math.round(box.left),
      top: Math.round(box.top),
      right: Math.round(box.right),
      bottom: Math.round(box.bottom),
    });
  }
  return covered;
}
