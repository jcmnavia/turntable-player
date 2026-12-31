import type {ClickKind, Sfx} from './types';

/** Where an exponential decay ends: it cannot ramp to 0. */
const SILENCE = 0.0001;
const NOISE_SECONDS = 1;

/** What `attach` builds, and every sound is built from. */
interface Deck {
  context: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

function createGain(context: AudioContext, value: number): GainNode {
  const node = context.createGain();
  node.gain.value = value;
  return node;
}

function createFilter(
  context: AudioContext,
  type: BiquadFilterType,
  frequency: number,
  q?: number,
): BiquadFilterNode {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  if (q !== undefined) filter.Q.value = q;
  return filter;
}

function createNoise(context: AudioContext): AudioBuffer {
  const length = context.sampleRate * NOISE_SECONDS;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** A gain into the master that starts at `peak` and dies away over `length` seconds. */
function decay({context, master}: Deck, at: number, length: number, peak: number): GainNode {
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(peak, at);
  envelope.gain.exponentialRampToValueAtTime(SILENCE, at + length);
  envelope.connect(master);
  return envelope;
}

/** `length` seconds of the shared noise, from a random place in it. */
function playNoise(
  {context, noise}: Deck,
  at: number,
  length: number,
  filter: BiquadFilterNode,
  envelope: GainNode,
): void {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.connect(filter).connect(envelope);
  source.start(at, Math.random() * (NOISE_SECONDS - length));
  source.stop(at + length);
}

/** A decaying burst of filtered noise. */
function burst(
  deck: Deck,
  at: number,
  length: number,
  peak: number,
  type: BiquadFilterType,
  frequency: number,
  q?: number,
): void {
  const filter = createFilter(deck.context, type, frequency, q);
  playNoise(deck, at, length, filter, decay(deck, at, length, peak));
}

/** A decaying sine, falling to `glide.to` hertz over `glide.over` seconds if asked. */
function tone(
  deck: Deck,
  at: number,
  length: number,
  peak: number,
  frequency: number,
  glide?: {to: number; over: number},
): void {
  const oscillator = deck.context.createOscillator();
  oscillator.type = 'sine';
  if (glide) {
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(glide.to, at + glide.over);
  } else {
    oscillator.frequency.value = frequency;
  }
  oscillator.connect(decay(deck, at, length, peak));
  oscillator.start(at);
  oscillator.stop(at + length);
}

const CLICKS: Record<ClickKind, (deck: Deck, now: number) => void> = {
  button: (deck, now) => {
    burst(deck, now, 0.012, 0.25, 'bandpass', 2200, 1.2);
    tone(deck, now, 0.025, 0.15, 180);
  },
  key: (deck, now) => burst(deck, now, 0.008, 0.18, 'bandpass', 3500, 1.5),
  lever: (deck, now) => {
    for (const at of [now, now + 0.06]) burst(deck, at, 0.01, 0.2, 'bandpass', 1400, 1);
  },
  detent: (deck, now) => burst(deck, now, 0.005, 0.1, 'highpass', 4000),
  switch: (deck, now) => {
    burst(deck, now, 0.015, 0.3, 'bandpass', 1800, 1);
    tone(deck, now, 0.03, 0.2, 120);
  },
};

/**
 * Synthesised mechanical sounds, routed into `destination`. `context` may be null before the
 * engine is unlocked: every call is then a no-op, and `attach` supplies the context later.
 */
export function createSfx(): Sfx & {
  attach(context: AudioContext, destination: AudioNode): void;
} {
  let deck: Deck | null = null;

  /** Builds a one-shot, unless there is nothing to build it on. */
  function play(sound: (deck: Deck, now: number) => void): void {
    if (deck) sound(deck, deck.context.currentTime);
  }

  return {
    attach(context, destination) {
      const master = createGain(context, 1);
      master.connect(destination);
      deck = {context, master, noise: createNoise(context)};
    },

    click(kind) {
      play(CLICKS[kind]);
    },

    thump(strength = 0.6) {
      const loudness = clamp(strength);
      play((deck, now) => {
        tone(deck, now, 0.18, 0.5 * loudness, 110, {to: 45, over: 0.12});
        burst(deck, now, 0.02, 0.2 * loudness, 'lowpass', 800);
      });
    },

    motor() {},

    runOutTick() {
      play((deck, now) => {
        burst(deck, now, 0.006, 0.25, 'bandpass', 900, 1);
        tone(deck, now, 0.04, 0.2, 70);
      });
    },

    sleeve() {
      play((deck, now) => {
        const filter = createFilter(deck.context, 'bandpass', 1200, 0.8);
        filter.frequency.setValueAtTime(1200, now);
        filter.frequency.linearRampToValueAtTime(3000, now + 0.35);
        const envelope = createGain(deck.context, 0);
        envelope.gain.setValueAtTime(0, now);
        envelope.gain.linearRampToValueAtTime(0.12, now + 0.08);
        envelope.gain.linearRampToValueAtTime(0, now + 0.35);
        envelope.connect(deck.master);
        playNoise(deck, now, 0.35, filter, envelope);
      });
    },

    coverThud(strength = 0.5) {
      const loudness = clamp(strength);
      play((deck, now) => {
        tone(deck, now, 0.15, 0.5 * loudness, 85, {to: 50, over: 0.15});
        burst(deck, now, 0.06, 0.25 * loudness, 'lowpass', 500);
      });
    },

    brush() {},

    tipSnap() {
      play((deck, now) => {
        burst(deck, now, 0.004, 0.3, 'highpass', 5000);
        burst(deck, now + 0.035, 0.006, 0.2, 'bandpass', 2800, 1.2);
      });
    },

    setDucked() {},
  };
}
