import {DECK, omegaOf, SPEEDS, STYLUS_ORDER, surfaceY} from '../../sim/constants';
import {radiusAtYaw} from '../../sim/tonearm';
import {damp, stepSpring} from '../../sim/springs';
import type {ClickPart, DeckState, Speed, Spring} from '../../sim/types';
import type {BuildContext} from '../types';
import {
  COVER_OPEN,
  CUE_DOWN,
  CUE_UP,
  KEY_TRAVEL,
  LIFTER_Y,
  pitchToX,
  REST_TIP_Y,
  TARGET_RISE,
  TIP_DROP,
  type DeckModel,
} from './model';

const {arm, platter} = DECK;

/** Poses every part of the deck model from the simulation state, once a frame. */
export class DeckView {
  /** Slow turn of the strobe marks as seen under the strobe: speed error, integrated. */
  private drift = 0;
  private readonly presses: Record<string, Spring> = {};
  private readonly cue: Spring = {x: CUE_UP, v: 0};
  private readonly give: Spring = {x: 0, v: 0};
  private readonly weight: Spring = {x: 0, v: 0};
  private weightTarget = 0;
  private clip = 0;
  private warp = 0;
  private readonly nudge: Spring = {x: 0, v: 0};
  /** While a tip is being changed by hand, the cartridge shows none. */
  hideStylus = false;

  constructor(
    readonly model: DeckModel,
    private readonly ctx: BuildContext,
  ) {}

  /** A key was pressed: it dips and springs back. */
  press(part: ClickPart, speed?: Speed): void {
    const key = part === 'speed' && speed ? `speed:${speed}` : part;
    const spring = (this.presses[key] ??= {x: 0, v: 0});
    spring.x = 1;
    spring.v = 0;
  }

  /** The cover landed, or a record was dropped on the platter: the deck dips on its feet. */
  bump(strength = 1): void {
    this.give.v -= 0.03 * strength;
  }

  /** A hand tried to turn a record that will not give: it shudders and stays. */
  wobble(): void {
    this.nudge.v += 1.4;
  }

  /** The tip was changed: the counterweight is turned to rebalance. */
  rebalance(): void {
    this.weightTarget += Math.PI * 0.75;
  }

  /** Height of the surface under the stylus at the arm's current yaw. */
  private surfaceUnder(state: DeckState): number {
    const radius = radiusAtYaw(state.arm.yaw);
    if (radius > platter.radius) return surfaceY(null) - 0.004;
    return surfaceY(state.record ? state.record.format : null);
  }

  update(state: DeckState, dt: number): void {
    const m = this.model;

    // Platter and strobe marks.
    stepSpring(this.nudge, 0, 420, 0.35, dt);
    m.platter.rotation.y = -state.platter.angle - this.nudge.x * 0.6;
    const lit = state.glow > 0.4;
    if (lit) {
      this.drift += (state.platter.omega - omegaOf(state.speed)) * dt;
      m.ticks.rotation.y = state.platter.angle - this.drift;
    } else {
      this.drift = 0;
      m.ticks.rotation.y = 0;
    }

    // Tonearm.
    m.armYaw.rotation.y = -state.arm.yaw;
    let tipY: number;
    if (state.arm.onRest) {
      tipY = REST_TIP_Y;
    } else {
      const floor = this.surfaceUnder(state);
      tipY = floor + state.arm.lift * arm.liftHeight;
      // A record is never quite flat: the stylus rides a gentle wave once per turn.
      if (state.needle.where !== 'up' && state.needle.where !== 'mat' && state.record) {
        this.warp = Math.sin(state.platter.angle) * 0.00035;
        tipY += this.warp;
      }
    }
    const pitch = (tipY - arm.pivotY - TIP_DROP) / arm.length;
    m.armPitch.rotation.x = -pitch;

    // Cue lever and lifter follow the lever's position; the lifter pad follows the arm up.
    stepSpring(this.cue, state.arm.cueUp ? CUE_UP : CUE_DOWN, 320, 0.62, dt);
    m.cueLever.rotation.x = this.cue.x;
    const raised = (this.cue.x - CUE_DOWN) / (CUE_UP - CUE_DOWN);
    m.lifter.position.y =
      LIFTER_Y.down + (LIFTER_Y.up - LIFTER_Y.down) * Math.min(1, Math.max(0, raised));

    // The rest's latch closes over the tube when the arm is home.
    this.clip = damp(this.clip, state.arm.onRest ? 1 : 0, 9, dt);
    m.restClip.rotation.z = -1.45 * (1 - this.clip);

    // Cover.
    m.cover.rotation.x = -state.cover.x * COVER_OPEN;

    // Keys.
    const dip = (key: string): number => {
      const spring = this.presses[key];
      if (!spring) return 0;
      stepSpring(spring, 0, 900, 0.5, dt);
      return Math.max(-0.2, spring.x) * KEY_TRAVEL;
    };
    m.keys.power.position.y = 0.001 - dip('power');
    m.keys.start.position.y = 0.001 - dip('start');
    for (const speed of SPEEDS) m.keys.speed[speed].position.y = 0.001 - dip(`speed:${speed}`);

    // Lights.
    const glow = state.glow;
    this.ctx.setLevel(m.leds.power, 0.12 + 0.88 * glow);
    this.ctx.setLevel(m.leds.start, glow * (state.motor ? 1 : 0.1));
    for (const speed of SPEEDS) {
      this.ctx.setLevel(m.leds.speed[speed], glow * (state.speed === speed ? 1 : 0.04));
    }
    this.ctx.setLevel(m.leds.pitchZero, glow * (Math.abs(state.pitch) < 0.0005 ? 1 : 0));
    this.ctx.setLevel(m.leds.strobe, glow);
    this.ctx.setLevel(m.leds.target, glow * state.targetLight.x);

    // Pitch fader.
    m.pitchKnob.position.x = pitchToX(state.pitch);

    // Target light rises out of the plinth.
    m.targetLight.position.y = -0.019 + state.targetLight.x * TARGET_RISE;

    // The fitted stylus.
    for (const id of STYLUS_ORDER) m.styli[id].visible = !this.hideStylus && id === state.stylus;

    // Counterweight creeps round after a tip change.
    stepSpring(this.weight, this.weightTarget, 60, 1, dt);
    m.counterweight.rotation.z = this.weight.x;
    m.antiskate.rotation.y = this.weight.x * 0.5;

    // The deck dips on its feet.
    stepSpring(this.give, 0, 520, 0.32, dt);
    m.body.position.y = Math.max(-0.0016, Math.min(0.0008, this.give.x));
  }
}
