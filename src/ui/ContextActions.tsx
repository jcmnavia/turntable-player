import {useApp} from '../state/store';
import {otherSide, SIDE_NAMES} from './sides';

export function ContextActions() {
  const inHand = useApp((s) => s.inHand !== null);
  const side = useApp((s) => s.onPlatter?.side ?? null);
  const busy = useApp((s) => s.busy);
  const unreachable = useApp((s) => s.spotify === 'unavailable');
  const actions = useApp((s) => s.actions);

  let offered: [string, () => void][];
  if (inHand) {
    offered = [
      ['Play side A', () => actions.playSide(0)],
      ['Play side B', () => actions.playSide(1)],
      ['Turn over', () => actions.turnJacket()],
      ['Put back', () => actions.putBack()],
    ];
  } else if (side !== null) {
    offered = [
      [`Flip to side ${SIDE_NAMES[otherSide(side)]}`, () => actions.playSide(otherSide(side))],
      ['Brush', () => actions.brush()],
      ['Put away', () => actions.putAway()],
    ];
  } else {
    return null;
  }

  return (
    <div className="tt-context" role="group" aria-label="Record actions">
      {/* Not the hands' business: it can be asked for at any time. */}
      {unreachable && !inHand && (
        <button type="button" className="tt-glass tt-label" onClick={actions.retrySpotify}>
          Retry Spotify
        </button>
      )}
      {offered.map(([label, run]) => (
        <button
          key={label}
          type="button"
          className="tt-glass tt-label"
          disabled={busy}
          onClick={run}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
