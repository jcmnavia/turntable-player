/**
 * A stand-in for `AudioContext` that makes no sound and records what was asked of it, so that
 * audio code can be tested where there is no Web Audio. Cast it where a context is expected.
 */

export type AutomationMethod =
  | 'setValueAtTime'
  | 'linearRampToValueAtTime'
  | 'exponentialRampToValueAtTime'
  | 'setTargetAtTime'
  | 'cancelScheduledValues';

export interface AutomationEvent {
  method: AutomationMethod;
  args: number[];
}

/** Records automation; `value` only changes when it is assigned. */
export type FakeParam = {value: number; events: AutomationEvent[]} & Record<
  AutomationMethod,
  (...args: number[]) => FakeParam
>;

export interface FakeDestination {
  kind: 'destination';
}

export type FakeTarget = FakeNode | FakeParam | FakeDestination;

export interface FakeBuffer {
  numberOfChannels: number;
  length: number;
  sampleRate: number;
  getChannelData(channel: number): Float32Array;
}

interface FakeNodeBase {
  connections: FakeTarget[];
  connect<T extends FakeTarget>(target: T): T;
}

interface FakeSourceBase extends FakeNodeBase {
  /** Context time it was started at, or null if it never was. */
  started: number | null;
  stopped: number | null;
  /** Where in its buffer it was started, in seconds. */
  offset: number;
  start(when?: number, offset?: number): void;
  stop(when?: number): void;
}

export interface FakeGain extends FakeNodeBase {
  kind: 'gain';
  gain: FakeParam;
}

export interface FakeOscillator extends FakeSourceBase {
  kind: 'oscillator';
  type: OscillatorType;
  frequency: FakeParam;
  detune: FakeParam;
}

export interface FakeBiquad extends FakeNodeBase {
  kind: 'biquad';
  type: BiquadFilterType;
  frequency: FakeParam;
  Q: FakeParam;
  gain: FakeParam;
  detune: FakeParam;
}

export interface FakeBufferSource extends FakeSourceBase {
  kind: 'bufferSource';
  buffer: FakeBuffer | null;
  loop: boolean;
  playbackRate: FakeParam;
  detune: FakeParam;
}

export type FakeNode = FakeGain | FakeOscillator | FakeBiquad | FakeBufferSource;

function createParam(value: number): FakeParam {
  const events: AutomationEvent[] = [];
  const record =
    (method: AutomationMethod) =>
    (...args: number[]) => {
      events.push({method, args});
      return param;
    };
  const param: FakeParam = {
    value,
    events,
    setValueAtTime: record('setValueAtTime'),
    linearRampToValueAtTime: record('linearRampToValueAtTime'),
    exponentialRampToValueAtTime: record('exponentialRampToValueAtTime'),
    setTargetAtTime: record('setTargetAtTime'),
    cancelScheduledValues: record('cancelScheduledValues'),
  };
  return param;
}

export function createFakeAudioContext() {
  const nodes: FakeNode[] = [];
  const destination: FakeDestination = {kind: 'destination'};

  function base(): FakeNodeBase {
    const connections: FakeTarget[] = [];
    return {
      connections,
      connect(target) {
        connections.push(target);
        return target;
      },
    };
  }

  function source(): FakeSourceBase {
    return {
      ...base(),
      started: null,
      stopped: null,
      offset: 0,
      start(when = context.currentTime, offset = 0) {
        this.started = when;
        this.offset = offset;
      },
      stop(when = context.currentTime) {
        this.stopped = when;
      },
    };
  }

  function add<T extends FakeNode>(node: T): T {
    nodes.push(node);
    return node;
  }

  const context = {
    currentTime: 0,
    sampleRate: 48000,
    destination,
    /** Every node created, in order. */
    nodes,
    createGain: () => add<FakeGain>({...base(), kind: 'gain', gain: createParam(1)}),
    createOscillator: () =>
      add<FakeOscillator>({
        ...source(),
        kind: 'oscillator',
        type: 'sine',
        frequency: createParam(440),
        detune: createParam(0),
      }),
    createBiquadFilter: () =>
      add<FakeBiquad>({
        ...base(),
        kind: 'biquad',
        type: 'lowpass',
        frequency: createParam(350),
        Q: createParam(1),
        gain: createParam(0),
        detune: createParam(0),
      }),
    createBufferSource: () =>
      add<FakeBufferSource>({
        ...source(),
        kind: 'bufferSource',
        buffer: null,
        loop: false,
        playbackRate: createParam(1),
        detune: createParam(0),
      }),
    createBuffer(numberOfChannels: number, length: number, sampleRate: number): FakeBuffer {
      const channels = Array.from({length: numberOfChannels}, () => new Float32Array(length));
      return {
        numberOfChannels,
        length,
        sampleRate,
        getChannelData: (channel) => channels[channel]!,
      };
    },
  };
  return context;
}

export type FakeAudioContext = ReturnType<typeof createFakeAudioContext>;
