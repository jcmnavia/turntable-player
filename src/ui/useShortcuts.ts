import {useEffect} from 'react';
import {useApp} from '../state/store';
import {SHORTCUTS} from './shortcuts';

/** Where a key is text, or moves a native control, and not a command. */
const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

function onKeyDown(event: KeyboardEvent) {
  const state = useApp.getState();
  if (state.phase !== 'entered' || event.defaultPrevented || event.repeat) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest(TYPING)) return;
  const key = event.key.toLowerCase();
  // Space on a button presses the button.
  if (key === ' ' && target?.closest('button')) return;
  const shortcut = SHORTCUTS.find(({keys}) => keys.includes(key));
  if (!shortcut) return;
  event.preventDefault();
  shortcut.run(state, key);
}

export function useShortcuts(): void {
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
