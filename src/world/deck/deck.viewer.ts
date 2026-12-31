import {Group} from 'three/webgpu';
import {DECK, FORMATS, omegaOf} from '../../sim/constants';
import {layoutSide} from '../../sim/groove';
import {yawForRadius} from '../../sim/tonearm';
import type {DeckState, NeedleState, StylusId} from '../../sim/types';
import {buildDisc, grooveTexture} from '../records/disc';
import type {ViewerParts} from '../types';
import {buildDeck} from './model';
import {DeckView} from './view';

/** A deck state for posing the model in the viewer. */
function pose(overrides: Partial<DeckState> = {}): DeckState {
  return {
    time: 0,
    power: true,
    motor: false,
    speed: 33,
    pitch: 0,
    platter: {angle: 0, omega: 0},
    hand: {on: false, omega: 0},
    arm: {
      yaw: DECK.arm.restYaw,
      yawVel: 0,
      lift: 1,
      liftVel: 0,
      cueUp: true,
      held: false,
      heldYaw: DECK.arm.restYaw,
      target: null,
      lowerAtTarget: false,
      onRest: true,
    },
    stylus: 'elliptical',
    cover: {x: 1, v: 0, open: true},
    brushDown: false,
    record: null,
    needle: {where: 'up'},
    targetLight: {x: 0, v: 0},
    glow: 1,
    stopWhenRested: false,
    ...overrides,
  };
}

/** A stand-in groove profile until the artwork task lands: bands at 200, gaps at 40. */
function roughProfile(durations: number[]): Uint8Array {
  const layout = layoutSide('lp12', durations);
  const spec = FORMATS.lp12;
  const steps = 1024;
  const data = new Uint8Array(steps);
  for (let i = 0; i < steps; i++) {
    const r = spec.labelRadius + ((spec.outerRadius - spec.labelRadius) * i) / (steps - 1);
    const inBand = layout.bands.some((band) => r <= band.start && r >= band.end);
    data[i] = inBand ? 200 + Math.round(25 * Math.sin(i * 0.9)) : 40;
  }
  return data;
}

const params = new URLSearchParams(location.search);

export const parts: ViewerParts = {
  deck: {
    kind: 'model',
    distance: 0.95,
    target: [0, 0.03, 0],
    build(ctx) {
      const group = new Group();
      const model = buildDeck(ctx);
      const view = new DeckView(model, ctx);
      group.add(model.root);
      model.root.position.y = 0.074;

      const durations = [320, 213, 301, 226, 212, 104];
      const grooves = grooveTexture(roughProfile(durations));
      const record = buildDisc(ctx, 'lp12', [{grooves}, {grooves}], '#e4572e');
      const withRecord = params.get('record') !== '0';
      if (withRecord) model.seat.add(record.root);

      const state = pose({
        cover: {x: params.get('cover') === '0' ? 0 : 1, v: 0, open: true},
        stylus: (params.get('tip') as StylusId | null) ?? 'elliptical',
        glow: params.get('power') === '0' ? 0 : 1,
      });
      const where = params.get('arm') ?? 'rest';
      const layout = layoutSide('lp12', durations);
      if (where !== 'rest') {
        const radius =
          where === 'in' ? 0.07 : where === 'runout' ? FORMATS.lp12.runOutRadius : 0.142;
        const lifted = params.get('lift') === '1';
        const needle: NeedleState = lifted
          ? {where: 'up'}
          : {where: 'groove', band: 0, fraction: 0.1};
        state.arm = {
          ...state.arm,
          yaw: yawForRadius(radius),
          lift: lifted ? 1 : 0,
          cueUp: lifted,
          onRest: false,
        };
        state.needle = needle;
        state.targetLight.x = 1;
        if (withRecord) {
          state.record = {id: 'viewer', side: 0, format: 'lp12', layout, sealed: false, dust: 0.3};
        }
      }
      const spinning = params.get('spin') === '1';
      if (spinning) {
        state.motor = true;
        state.platter.omega = omegaOf(33);
      }

      // The viewer part's `animate` drives the view.
      (group.userData as {tick?: (dt: number) => void}).tick = (dt) => {
        if (spinning) state.platter.angle += state.platter.omega * dt;
        view.update(state, dt);
      };
      view.update(state, 0.016);
      deckGroup = group;
      return group;
    },
    animate(_time, dt) {
      (deckGroup?.userData as {tick?: (dt: number) => void} | undefined)?.tick?.(dt);
    },
  },
};

let deckGroup: Group | null = null;
