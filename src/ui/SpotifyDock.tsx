import {useEffect, useRef} from 'react';
import {useApp} from '../state/store';

/**
 * The place for Spotify's card. Their terms: it is never covered, hidden while it has a record,
 * styled or resized. It holds the card and nothing else: what Spotify is doing is said in the
 * hint line, which has a slot of its own, so that this place never changes size with a message.
 */
export function SpotifyDock() {
  const idle = useApp((s) => s.spotify === 'idle');
  const host = useRef<HTMLDivElement>(null);
  const handedOver = useRef(false);

  useEffect(() => {
    // The ref outlives StrictMode's second run of this effect.
    if (handedOver.current || !host.current) return;
    handedOver.current = true;
    useApp.getState().actions.mountSpotify(host.current);
  }, []);

  return (
    <div
      className="tt-dock"
      data-idle={idle}
      data-clear={idle ? undefined : ''}
      style={{visibility: idle ? 'hidden' : 'visible'}}
    >
      <div ref={host} className="tt-dock-host" />
    </div>
  );
}
