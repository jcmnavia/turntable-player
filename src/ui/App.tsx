import {useApp} from '../state/store';
import {ContextActions} from './ContextActions';
import {ControlsPanel} from './ControlsPanel';
import {EntryScreen} from './EntryScreen';
import {HelpPanel} from './HelpPanel';
import {HintLine} from './HintLine';
import {LibraryPanel} from './LibraryPanel';
import {NowPlayingCard} from './NowPlayingCard';
import {SettingsPanel} from './SettingsPanel';
import {SpotifyDock} from './SpotifyDock';
import {StationSwitcher} from './StationSwitcher';
import {Toasts} from './Toasts';
import {TopBar} from './TopBar';
import {Unsupported} from './Unsupported';
import {useShortcuts} from './useShortcuts';

export function App() {
  useShortcuts();
  const phase = useApp((s) => s.phase);
  const panel = useApp((s) => s.panel);
  const reducedMotion = useApp((s) => s.reducedMotion);

  return (
    <div className="tt" data-panel={panel !== 'none'} data-reduced-motion={reducedMotion}>
      {(phase === 'loading' || phase === 'ready') && <EntryScreen />}
      {phase === 'unsupported' && <Unsupported />}
      {phase === 'entered' && (
        <>
          <TopBar />
          {panel === 'library' && <LibraryPanel />}
          {panel === 'controls' && <ControlsPanel />}
          {panel === 'settings' && <SettingsPanel />}
          {panel === 'help' && <HelpPanel />}
          <div className="tt-center" data-clear="">
            <HintLine />
            <ContextActions />
          </div>
          <div className="tt-left">
            <NowPlayingCard />
            <SpotifyDock />
          </div>
          <StationSwitcher />
          <Toasts />
        </>
      )}
    </div>
  );
}
