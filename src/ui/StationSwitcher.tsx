import {useApp} from '../state/store';
import {STATIONS} from '../state/types';

export function StationSwitcher() {
  const station = useApp((s) => s.station);
  const goTo = useApp((s) => s.actions.goTo);

  return (
    <nav className="tt-stations" aria-label="Views" data-clear="">
      {STATIONS.map(({id, label}) => (
        <button
          key={id}
          type="button"
          className="tt-glass tt-label"
          aria-current={id === station ? 'true' : undefined}
          onClick={() => goTo(id)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
