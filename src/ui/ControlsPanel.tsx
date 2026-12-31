import {useId, useState} from 'react';
import {PITCH_DETENT, PITCH_RANGE, SPEEDS, STYLI, STYLUS_ORDER} from '../sim/constants';
import {useApp} from '../state/store';
import {Choices} from './Choices';
import {Panel} from './Panel';

const SPEED_CHOICES = SPEEDS.map((speed) => ({value: speed, label: String(speed)}));

const STYLUS_CHOICES = STYLUS_ORDER.map((id) => ({
  value: id,
  label: STYLI[id].name,
  blurb: STYLI[id].blurb,
  color: STYLI[id].color,
}));

/**
 * A fader moves faster than the deck reports back (about ten times a second), so it shows the
 * hand until the next report that differs.
 */
function useFader(reported: number) {
  const [state, setState] = useState({reported, shown: reported});
  if (state.reported !== reported) setState({reported, shown: reported});
  return [state.shown, (shown: number) => setState({reported, shown})] as const;
}

function Fader({
  label,
  min,
  max,
  step,
  reported,
  format,
  disabled,
  settle,
  onMove,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  reported: number;
  format: (value: number) => string;
  disabled?: boolean;
  /** Where the control comes to rest for a value the hand gave it (a detent, say). */
  settle?: (value: number) => number;
  onMove: (value: number) => void;
}) {
  const id = useId();
  const [value, show] = useFader(reported);

  return (
    <div className="tt-fader">
      <label htmlFor={id} className="tt-label">
        {label}
      </label>
      <span className="tt-num">{format(value)}</span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        disabled={disabled}
        onChange={(event) => {
          const next = Number(event.target.value);
          show(settle ? settle(next) : next);
          onMove(next);
        }}
      />
    </div>
  );
}

const signedPercent = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(1)} %`;

export function ControlsPanel() {
  const power = useApp((s) => s.deck.power);
  const motor = useApp((s) => s.deck.motor);
  const speed = useApp((s) => s.deck.speed);
  const pitch = useApp((s) => s.deck.pitch);
  const cueUp = useApp((s) => s.deck.cueUp);
  const coverOpen = useApp((s) => s.deck.coverOpen);
  const stylus = useApp((s) => s.deck.stylus);
  const sealed = useApp((s) => s.deck.sealed);
  const volume = useApp((s) => s.volume);
  const lampOn = useApp((s) => s.lampOn);
  const actions = useApp((s) => s.actions);
  const lockedNote = useId();
  const lockedBy = sealed ? lockedNote : undefined;

  return (
    <Panel panel="controls">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="tt-button" aria-pressed={power} onClick={actions.power}>
          <span className="tt-led" data-on={power} aria-hidden="true" />
          Power
        </button>
        <button type="button" className="tt-button" disabled={!power} onClick={actions.startStop}>
          <span className="tt-led" data-on={motor} aria-hidden="true" />
          Start/Stop
        </button>
      </div>

      <Choices
        legend="Speed"
        numeric
        value={speed}
        options={SPEED_CHOICES}
        onChoose={actions.setSpeed}
        disabled={sealed}
        describedBy={lockedBy}
      />
      <Fader
        label="Pitch"
        min={-PITCH_RANGE * 100}
        max={PITCH_RANGE * 100}
        step={0.1}
        reported={Math.round(pitch * 1000) / 10}
        format={signedPercent}
        disabled={sealed}
        // The deck's fader clicks into zero near the centre; the slider shows the same.
        settle={(percent) => (Math.abs(percent) < PITCH_DETENT * 100 ? 0 : percent)}
        // Tenths of a percent, free of the slider's rounding: 1.2 is exactly 0.012.
        onMove={(percent) => actions.setPitch(Math.round(percent * 10) / 1000)}
      />
      {sealed && (
        <p id={lockedNote} className="tt-soft">
          Locked for Spotify records.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="tt-button" aria-pressed={cueUp} onClick={actions.cue}>
          <span aria-hidden="true">{cueUp ? '▲' : '▼'}</span>
          Cue up/down
        </button>
        <button type="button" className="tt-button" onClick={actions.returnArm}>
          Return arm
        </button>
        <button type="button" className="tt-button" onClick={actions.previousBand}>
          Previous track
        </button>
        <button type="button" className="tt-button" onClick={actions.nextBand}>
          Next track
        </button>
        <button type="button" className="tt-button" onClick={actions.toggleCover}>
          {coverOpen ? 'Close cover' : 'Open cover'}
        </button>
        <button type="button" className="tt-button" onClick={actions.brush}>
          Brush
        </button>
      </div>

      <Choices
        legend="Stylus"
        variant="list"
        value={stylus}
        options={STYLUS_CHOICES}
        onChoose={actions.setStylus}
      />

      <Fader
        label="Volume"
        min={0}
        max={100}
        step={1}
        reported={Math.round(volume * 100)}
        format={(value) => `${value}`}
        onMove={(value) => actions.setVolume(value / 100)}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="tt-button" onClick={actions.toggleLamp}>
          {lampOn ? 'Lamp off' : 'Lamp on'}
        </button>
      </div>
    </Panel>
  );
}
