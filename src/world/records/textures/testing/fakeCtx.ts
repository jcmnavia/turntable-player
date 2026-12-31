import type {Ctx2D} from '../index';

/** One call on the fake context, with the state that was in force when it was made. */
export interface Call {
  name: string;
  args: unknown[];
  font: string;
  fillStyle: string;
  strokeStyle: string;
  textAlign: string;
  textBaseline: string;
  lineWidth: number;
}

const METHODS = [
  'arc',
  'beginPath',
  'clearRect',
  'closePath',
  'fill',
  'fillRect',
  'fillText',
  'lineTo',
  'moveTo',
  'rotate',
  'roundRect',
  'stroke',
  'strokeRect',
  'translate',
] as const;

const INITIAL = {
  font: '10px sans-serif',
  fillStyle: '#000000',
  strokeStyle: '#000000',
  textAlign: 'start',
  textBaseline: 'alphabetic',
  lineWidth: 1,
};

/**
 * A recording stand-in for a canvas context, for tests in Node. Every character is 0.55 of the
 * font size wide, so layout can be checked by arithmetic.
 */
export function fakeCtx() {
  const calls: Call[] = [];
  const saved: (typeof INITIAL)[] = [];
  const state: Record<string, unknown> = {...INITIAL};

  const record = (name: string, args: unknown[]) => {
    const {font, fillStyle, strokeStyle, textAlign, textBaseline, lineWidth} =
      state as typeof INITIAL;
    calls.push({name, args, font, fillStyle, strokeStyle, textAlign, textBaseline, lineWidth});
  };

  for (const name of METHODS) state[name] = (...args: unknown[]) => record(name, args);
  state.save = () => {
    record('save', []);
    const {font, fillStyle, strokeStyle, textAlign, textBaseline, lineWidth} =
      state as typeof INITIAL;
    saved.push({font, fillStyle, strokeStyle, textAlign, textBaseline, lineWidth});
  };
  state.restore = () => {
    record('restore', []);
    Object.assign(state, saved.pop());
  };
  state.measureText = (text: string) => {
    record('measureText', [text]);
    return {width: text.length * fontPx(state.font as string) * 0.55};
  };

  const named = (name: string) => calls.filter((call) => call.name === name);
  return {
    ctx: state as unknown as Ctx2D,
    calls,
    named,
    /** Every string written with `fillText`, in order. */
    texts: () => named('fillText').map((call) => call.args[0] as string),
  };
}

export function fontPx(font: string): number {
  return Number(/([\d.]+)px/.exec(font)?.[1]);
}
