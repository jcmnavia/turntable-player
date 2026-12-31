import {useApp} from '../state/store';
import {ContextActions} from './ContextActions';
import {EntryScreen} from './EntryScreen';
import {HintLine} from './HintLine';
import {StationSwitcher} from './StationSwitcher';
import {TopBar} from './TopBar';
import {Unsupported} from './Unsupported';

export function App() {
  const phase = useApp((s) => s.phase);
  const panelOpen = useApp((s) => s.panel !== 'none');
  const reducedMotion = useApp((s) => s.reducedMotion);

  return (
    <div className="tt" data-panel={panelOpen} data-reduced-motion={reducedMotion}>
      {(phase === 'loading' || phase === 'ready') && <EntryScreen />}
      {phase === 'unsupported' && <Unsupported />}
      {phase === 'entered' && (
        <>
          <TopBar />
          <div className="tt-center">
            <ContextActions />
            <HintLine />
          </div>
          <StationSwitcher />
        </>
      )}
    </div>
  );
}
