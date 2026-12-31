import type {StylusTone} from '../sim/types';
import {createCrackle, type Crackle} from './crackle';
import workletUrl from './platter.worklet.ts?worker&url';
import {createSfx} from './sfx';
import {createHouseSource} from './sources/house';
import type {AudioEngine, Levels} from './types';

const SILENT: Levels = {left: 0, right: 0, bass: 0};
/** Below this the arm, the motor and the warp of a record live; a matched tip cuts only that. */
const RUMBLE_HZ = 30;
/** A tip that does not fit the groove loses the low end and some level. */
const MISMATCH_HIGHPASS_HZ = 500;
const MISMATCH_GAIN = 0.6;
/** Time for a meter to fall 63 % of the way, in seconds. */
const RELEASE_SECONDS = 0.3;

interface Graph {
  context: AudioContext;
  platter: AudioWorkletNode;
  highpass: BiquadFilterNode;
  lowpass: BiquadFilterNode;
  presence: BiquadFilterNode;
  music: GainNode;
  master: GainNode;
  crackle: Crackle;
  meters: Record<keyof Levels, AnalyserNode>;
}

function filter(context: AudioContext, type: BiquadFilterType, hz: number): BiquadFilterNode {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = hz;
  return node;
}

function analyser(context: AudioContext): AnalyserNode {
  const node = context.createAnalyser();
  node.fftSize = 1024;
  return node;
}

/** platter -> tip (highpass, lowpass, presence) -> music -> master -> speakers and meters. */
function buildGraph(context: AudioContext): Graph {
  const platter = new AudioWorkletNode(context, 'platter', {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  const highpass = filter(context, 'highpass', RUMBLE_HZ);
  const lowpass = filter(context, 'lowpass', context.sampleRate / 2);
  const presence = filter(context, 'highshelf', 4000);
  const music = context.createGain();
  const master = context.createGain();
  platter.connect(highpass).connect(lowpass).connect(presence).connect(music).connect(master);

  const crackle = createCrackle(context);
  crackle.output.connect(master);

  const meters = {left: analyser(context), right: analyser(context), bass: analyser(context)};
  master.connect(context.destination);
  const splitter = context.createChannelSplitter(2);
  master.connect(splitter);
  splitter.connect(meters.left, 0);
  splitter.connect(meters.right, 1);
  master.connect(filter(context, 'lowpass', 150)).connect(meters.bass);

  return {context, platter, highpass, lowpass, presence, music, master, crackle, meters};
}

/** The one audio engine of the page. Nothing touches Web Audio until `unlock` is called. */
export function createAudioEngine(): AudioEngine {
  let context: AudioContext | null = null;
  let graph: Graph | null = null;
  let unlocking: Promise<void> | null = null;
  let disposed = false;
  let volume = 1;
  let muted = false;
  let tip: {tone: StylusTone; mismatch: boolean} | null = null;
  let levels = SILENT;
  let measuredAt = 0;
  const samples = new Float32Array(1024);
  const sfx = createSfx();
  const house = createHouseSource({
    getContext: () => (graph ? context : null),
    getNode: () => graph?.platter ?? null,
  });

  const loudness = () => (muted ? 0 : volume * volume);

  function applyVolume(): void {
    graph?.master.gain.setTargetAtTime(loudness(), graph.context.currentTime, 0.02);
  }

  function applyTip(): void {
    if (!graph || !tip) return;
    const {tone, mismatch} = tip;
    graph.lowpass.frequency.value = tone.lowpassHz;
    graph.presence.gain.value = tone.presenceDb;
    graph.highpass.frequency.value = mismatch ? MISMATCH_HIGHPASS_HZ : RUMBLE_HZ;
    graph.music.gain.value = mismatch ? MISMATCH_GAIN : 1;
  }

  async function start(audio: AudioContext): Promise<void> {
    await audio.audioWorklet.addModule(workletUrl);
    if (disposed) return;
    graph = buildGraph(audio);
    graph.master.gain.value = loudness();
    applyTip();
    sfx.attach(audio, graph.master);
  }

  /** The block's peak (or, for bass, three times its RMS), 0..1. */
  function measure(meter: AnalyserNode, how: 'peak' | 'bass'): number {
    meter.getFloatTimeDomainData(samples);
    let peak = 0;
    let squares = 0;
    for (const sample of samples) {
      peak = Math.max(peak, Math.abs(sample));
      squares += sample * sample;
    }
    return Math.min(1, how === 'peak' ? peak : 3 * Math.sqrt(squares / samples.length));
  }

  return {
    get context() {
      return context;
    },

    unlock() {
      context ??= new AudioContext({latencyHint: 'interactive'});
      // Asked for here, not after an await, so that it still counts as part of the user's click.
      if (context.state === 'suspended') void context.resume();
      unlocking ??= start(context).catch((error: unknown) => {
        unlocking = null;
        throw error;
      });
      return unlocking;
    },

    house,
    sfx,

    setVolume(next) {
      volume = Math.max(0, Math.min(1, next));
      applyVolume();
    },

    setMuted(next) {
      muted = next;
      applyVolume();
    },

    setTone(tone, mismatch) {
      tip = {tone, mismatch};
      applyTip();
    },

    setSurface(surface) {
      graph?.crackle.set(surface);
    },

    levels() {
      if (!graph) return {...SILENT};
      const now = graph.context.currentTime;
      // Instant attack; a release that depends on the time passed, not on how often we are asked.
      const kept = Math.exp(-(now - measuredAt) / RELEASE_SECONDS);
      const smooth = (value: number, before: number) =>
        Math.max(value, value + (before - value) * kept);
      measuredAt = now;
      levels = {
        left: smooth(measure(graph.meters.left, 'peak'), levels.left),
        right: smooth(measure(graph.meters.right, 'peak'), levels.right),
        bass: smooth(measure(graph.meters.bass, 'bass'), levels.bass),
      };
      return levels;
    },

    dispose() {
      disposed = true;
      house.dispose();
      graph?.crackle.dispose();
      graph = null;
      void context?.close();
    },
  };
}
