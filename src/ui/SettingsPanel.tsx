import {useApp} from '../state/store';
import type {Quality} from '../state/types';
import {LOOKS} from '../world/types';
import {Choices, type Choice} from './Choices';
import {Panel} from './Panel';
import {useMute} from './useMute';

const LOOK_CHOICES = LOOKS.map(({id, label}) => ({value: id, label}));

const QUALITY_CHOICES: readonly Choice<Quality | 'auto'>[] = [
  {value: 'auto', label: 'Auto'},
  {value: 'high', label: 'High'},
  {value: 'medium', label: 'Medium'},
  {value: 'low', label: 'Low'},
];

export function SettingsPanel() {
  const look = useApp((s) => s.look);
  const quality = useApp((s) => (s.autoQuality ? 'auto' : s.quality));
  const actions = useApp((s) => s.actions);
  const mute = useMute();

  return (
    <Panel panel="settings">
      <Choices legend="Look" value={look} options={LOOK_CHOICES} onChoose={actions.setLook} />
      <Choices
        legend="Quality"
        value={quality}
        options={QUALITY_CHOICES}
        onChoose={actions.setQuality}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="tt-button" aria-pressed={mute.muted} onClick={mute.toggle}>
          {mute.label}
        </button>
      </div>
    </Panel>
  );
}
