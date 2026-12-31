// @vitest-environment jsdom
import {afterEach, describe, expect, it} from 'vitest';
import {measureClearance} from './clearance';

function element(marked: boolean, box: [number, number, number, number]): HTMLElement {
  const [x, y, width, height] = box;
  const made = document.createElement('div');
  if (marked) made.setAttribute('data-clear', '');
  made.getBoundingClientRect = () => new DOMRect(x, y, width, height);
  document.body.append(made);
  return made;
}

afterEach(() => document.body.replaceChildren());

describe('what the interface covers', () => {
  it('is the box of every marked element, in whole pixels', () => {
    element(true, [16.4, 700.2, 358, 128.3]);
    element(true, [130, 16, 244, 44]);
    expect(measureClearance()).toEqual([
      {left: 16, top: 700, right: 374, bottom: 829},
      {left: 130, top: 16, right: 374, bottom: 60},
    ]);
  });

  it('leaves out what is not marked and what takes no room', () => {
    element(false, [0, 0, 300, 300]);
    // An element that is not displayed measures nothing.
    element(true, [0, 0, 0, 0]);
    element(true, [10, 10, 200, 0]);
    expect(measureClearance()).toEqual([]);
  });
});
