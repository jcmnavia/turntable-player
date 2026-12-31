import {describe, expect, it} from 'vitest';
import {fillCircle, strokeCircle} from './shapes';
import {fakeCtx} from './testing/fakeCtx';

describe('circles', () => {
  it.each([
    [fillCircle, 'fill'],
    [strokeCircle, 'stroke'],
  ])('draws a whole circle as its own path (%#)', (draw, paint) => {
    const {ctx, calls} = fakeCtx();
    draw(ctx, 10, 20, 5);
    expect(calls.map(({name, args}) => [name, args])).toEqual([
      ['beginPath', []],
      ['arc', [10, 20, 5, 0, Math.PI * 2]],
      [paint, []],
    ]);
  });
});
