import {useEffect, useRef} from 'react';
import {useApp} from '../state/store';
import {ArrowDownIcon} from './icons';

/**
 * The place for Spotify's card. Their terms: it is never covered, hidden while it has a record,
 * styled or resized, so what we say about it goes above it.
 */
export function SpotifyDock() {
  const status = useApp((s) => s.spotify);
  const retry = useApp((s) => s.actions.retrySpotify);
  const host = useRef<HTMLDivElement>(null);
  const handedOver = useRef(false);

  useEffect(() => {
    // The ref outlives StrictMode's second run of this effect.
    if (handedOver.current || !host.current) return;
    handedOver.current = true;
    useApp.getState().actions.mountSpotify(host.current);
  }, []);

  const idle = status === 'idle';

  return (
    <div
      className="tt-dock"
      data-idle={idle}
      data-clear={idle ? undefined : ''}
      style={{visibility: idle ? 'hidden' : 'visible'}}
    >
      <div className="tt-dock-status" role="status">
        {status === 'loading' && <p className="tt-glass tt-note">Connecting to Spotify…</p>}
        {status === 'needsTap' && (
          <p className="tt-glass tt-note">
            Tap play on the Spotify card
            <ArrowDownIcon />
          </p>
        )}
        {status === 'unavailable' && (
          <p className="tt-glass tt-note">
            Spotify can't be reached.
            <button type="button" className="tt-button tt-primary" onClick={retry}>
              Retry
            </button>
          </p>
        )}
      </div>
      <div ref={host} className="tt-dock-host" />
    </div>
  );
}
