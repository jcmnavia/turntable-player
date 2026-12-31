/** Our own records: decoded here, played by the platter worklet. */

import type {PlatterCommand, PlatterReport} from '../platter.worklet';
import {STOPPED_RATE} from '../platterDsp';
import type {MusicSource, SourceEvent, Transport} from '../types';

export interface HouseDeps {
  /** The running context, or null before the engine is unlocked. */
  getContext(): AudioContext | null;
  /** The platter worklet node, or null before unlock. */
  getNode(): AudioWorkletNode | null;
  /** Defaults to fetch(url).then(r => r.arrayBuffer()). */
  fetchAudio?: (url: string) => Promise<ArrayBuffer>;
}

const IDLE: Transport = {
  engaged: false,
  playing: false,
  buffering: false,
  track: 0,
  fraction: 0,
  time: 0,
  duration: 0,
};

/** Time constant of the glide to a new speed, short enough to follow a hand. */
const RATE_SMOOTHING_SECONDS = 0.008;

function send(
  node: AudioWorkletNode,
  command: PlatterCommand,
  transfer: Transferable[] = [],
): void {
  node.port.postMessage(command, transfer);
}

export function createHouseSource(deps: HouseDeps): MusicSource {
  const fetchAudio =
    deps.fetchAudio ?? ((url: string) => fetch(url).then((response) => response.arrayBuffer()));
  const listeners = new Set<(event: SourceEvent) => void>();
  /** Size of each loaded track; empty until a load has succeeded. */
  let tracks: {frames: number; sampleRate: number}[] = [];
  let transport = IDLE;
  let rate = 0;
  /** Counts loads, so that one that was overtaken can tell. */
  let latest = 0;
  /** Counts needle drops, so that a report from before the last one can be told apart. */
  let drop = 0;
  let port: MessagePort | null = null;

  const moving = () => Math.abs(rate) > STOPPED_RATE;
  const emit = (event: SourceEvent) => listeners.forEach((listener) => listener(event));

  function receive({data}: MessageEvent<PlatterReport>): void {
    if (!transport.engaged || data.track !== transport.track || data.seq !== drop) return;
    // The transport is changed before anyone hears of it: a listener may engage straight away.
    if (data.type === 'position') {
      const {sampleRate} = tracks[data.track];
      transport = {
        ...transport,
        fraction: data.frame / (data.frames - 1),
        time: data.frame / sampleRate,
        duration: data.frames / sampleRate,
      };
      emit({type: 'transport', transport});
    } else {
      transport = {...transport, engaged: false, playing: false};
      emit({type: 'ended', track: data.track});
    }
  }

  return {
    kind: 'house',
    sealed: false,

    async load(side) {
      const context = deps.getContext();
      const node = deps.getNode();
      if (!context || !node) throw new Error('audio is locked');
      const urls = side.map(({url}) => {
        if (!url) throw new Error('track has no url');
        return url;
      });

      const ticket = ++latest;
      tracks = [];
      transport = IDLE;
      if (!port) {
        port = node.port;
        port.addEventListener('message', receive);
        port.start();
      }
      send(node, {type: 'clear'});

      const buffers = await Promise.all(
        urls.map(async (url) => context.decodeAudioData(await fetchAudio(url))),
      );
      if (ticket !== latest) return;
      tracks = buffers.map((buffer, track) => {
        const channels = Array.from({length: buffer.numberOfChannels}, (_, channel) =>
          buffer.getChannelData(channel).slice(),
        );
        send(
          node,
          {type: 'load', track, channels, sampleRate: buffer.sampleRate},
          channels.map((samples) => samples.buffer),
        );
        return {frames: buffer.length, sampleRate: buffer.sampleRate};
      });
    },

    engage({track, fraction}) {
      const node = deps.getNode();
      const size = tracks[track];
      if (!node || !size) return;
      send(node, {type: 'engage', track, fraction, seq: ++drop});
      transport = {
        engaged: true,
        playing: moving(),
        buffering: false,
        track,
        fraction,
        time: (fraction * (size.frames - 1)) / size.sampleRate,
        duration: size.frames / size.sampleRate,
      };
    },

    disengage() {
      const node = deps.getNode();
      if (node) send(node, {type: 'disengage'});
      transport = {...transport, engaged: false, playing: false};
    },

    setRate(next) {
      rate = next;
      transport = {...transport, playing: transport.engaged && moving()};
      const context = deps.getContext();
      const param = deps.getNode()?.parameters.get('rate');
      if (context && param) {
        param.setTargetAtTime(rate, context.currentTime, RATE_SMOOTHING_SECONDS);
      }
    },

    getTransport: () => transport,

    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    dispose() {
      latest++;
      tracks = [];
      transport = IDLE;
      listeners.clear();
      port?.removeEventListener('message', receive);
      port = null;
      const node = deps.getNode();
      if (node) send(node, {type: 'clear'});
    },
  };
}
