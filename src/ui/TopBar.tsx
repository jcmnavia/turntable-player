import type {MouseEvent} from 'react';
import {useApp} from '../state/store';
import {ControlsIcon, HelpIcon, MutedIcon, RecordsIcon, SettingsIcon, SoundIcon} from './icons';
import {PANEL_TITLES} from './panelTitles';
import {useMute} from './useMute';

const BUTTONS = [
  {panel: 'library', Icon: RecordsIcon},
  {panel: 'controls', Icon: ControlsIcon},
  {panel: 'settings', Icon: SettingsIcon},
  {panel: 'help', Icon: HelpIcon},
] as const;

export function TopBar() {
  const open = useApp((s) => s.panel);
  const setPanel = useApp((s) => s.actions.setPanel);
  const mute = useMute();

  return (
    <header className="tt-top">
      <span className="tt-wordmark tt-brand text-[13px]">Turntable</span>
      <div className="flex gap-1.5" data-clear="">
        {BUTTONS.map(({panel, Icon}) => (
          <button
            key={panel}
            type="button"
            className="tt-glass tt-icon"
            aria-label={PANEL_TITLES[panel]}
            title={PANEL_TITLES[panel]}
            aria-expanded={open === panel}
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              // Safari does not focus a clicked button; the panel returns the focus here.
              event.currentTarget.focus();
              setPanel(open === panel ? 'none' : panel);
            }}
          >
            <Icon />
          </button>
        ))}
        <button
          type="button"
          className="tt-glass tt-icon"
          aria-label={mute.label}
          title={mute.label}
          aria-pressed={mute.muted}
          onClick={mute.toggle}
        >
          {mute.muted ? <MutedIcon /> : <SoundIcon />}
        </button>
      </div>
    </header>
  );
}
