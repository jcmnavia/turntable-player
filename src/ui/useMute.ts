import {useApp} from '../state/store';

/** The mute toggle, as the top bar and the settings both show it. */
export function useMute() {
  const muted = useApp((s) => s.muted);
  const setMuted = useApp((s) => s.actions.setMuted);
  return {muted, label: muted ? 'Unmute' : 'Mute', toggle: () => setMuted(!muted)};
}
