/** The audio thread's platter: holds the decoded tracks of a side and reads them at its speed. */

import {createVoice, renderVoice, type Voice} from './platterDsp';

export type PlatterCommand =
  | {type: 'load'; track: number; channels: Float32Array[]; sampleRate: number}
  | {type: 'clear'}
  /** `seq` numbers each time the needle goes down; reports echo it. */
  | {type: 'engage'; track: number; fraction: number; seq: number}
  | {type: 'disengage'};

export type PlatterReport =
  | {type: 'position'; track: number; frame: number; frames: number; seq: number}
  | {type: 'ended'; track: number; seq: number};

const REPORTS_PER_SECOND = 30;

class PlatterProcessor extends AudioWorkletProcessor {
  static parameterDescriptors = [
    {name: 'rate', defaultValue: 0, minValue: -8, maxValue: 8, automationRate: 'a-rate'},
  ];

  private readonly voices = new Map<number, Voice>();
  /** The track under the needle, until the needle goes down somewhere else. */
  private current: {track: number; voice: Voice; seq: number} | null = null;
  /** What the needle has left, heard until it has faded out. */
  private fading: Voice[] = [];
  private spare = [new Float32Array(128), new Float32Array(128)];
  private unreported = 0;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<PlatterCommand>) => this.receive(event.data);
  }

  private receive(command: PlatterCommand): void {
    switch (command.type) {
      case 'load':
        this.voices.set(command.track, createVoice(command.channels, command.sampleRate));
        break;
      case 'clear':
        this.leave();
        this.voices.clear();
        break;
      case 'engage': {
        const voice = this.voices.get(command.track);
        if (!voice) return;
        this.leave();
        voice.position = command.fraction * (voice.channels[0].length - 1);
        voice.engaged = true;
        this.current = {track: command.track, voice, seq: command.seq};
        this.unreported = 0;
        break;
      }
      case 'disengage':
        if (this.current) this.current.voice.engaged = false;
        break;
    }
  }

  /**
   * Takes the needle off the current track. A copy fades out from where it was, so the track's
   * own voice is free to start again elsewhere without a click.
   */
  private leave(): void {
    if (!this.current) return;
    const {voice} = this.current;
    this.fading.push({...voice, engaged: false});
    voice.engaged = false;
    voice.gain = 0;
    this.current = null;
  }

  process(
    _inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean {
    const [left, right] = outputs[0];
    const rate = parameters.rate.length === 1 ? parameters.rate[0] : parameters.rate;
    let ended = false;

    if (this.current) {
      ended = renderVoice(this.current.voice, left, right, rate, sampleRate);
    } else {
      left.fill(0);
      right.fill(0);
    }
    if (this.fading.length > 0) this.mixFading(left, right, rate);
    if (this.current) this.report(left.length, ended);
    return true;
  }

  private mixFading(left: Float32Array, right: Float32Array, rate: number | Float32Array): void {
    if (this.spare[0].length !== left.length) {
      this.spare = [new Float32Array(left.length), new Float32Array(left.length)];
    }
    const [spareL, spareR] = this.spare;
    for (const voice of this.fading) {
      renderVoice(voice, spareL, spareR, rate, sampleRate);
      for (let n = 0; n < left.length; n++) {
        left[n] += spareL[n];
        right[n] += spareR[n];
      }
    }
    this.fading = this.fading.filter((voice) => voice.gain > 0);
  }

  private report(frames: number, ended: boolean): void {
    const {track, voice, seq} = this.current!;
    // A lifted or finished needle has nothing new to say.
    if (!voice.engaged && !ended) return;
    this.unreported += frames;
    const interval = sampleRate / REPORTS_PER_SECOND;
    if (this.unreported >= interval) {
      this.unreported -= interval;
      this.send({
        type: 'position',
        track,
        frame: voice.position,
        frames: voice.channels[0].length,
        seq,
      });
    }
    if (ended) this.send({type: 'ended', track, seq});
  }

  private send(report: PlatterReport): void {
    this.port.postMessage(report);
  }
}

registerProcessor('platter', PlatterProcessor);
