import {useEffect} from 'react';
import {useApp} from '../state/store';
import {SHORTCUTS} from './shortcuts';

/** Where a key is text, or moves a native control, and not a command. */
const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * What has the focus, if the browser showed it as keyboard focus when it got there. Asking at the
 * key is too late: by then Chrome matches `:focus-visible` on a clicked button too.
 */
let keyboardFocus: Element | null = null;

function onFocusIn({target}: FocusEvent) {
  keyboardFocus = target instanceof Element && target.matches(':focus-visible') ? target : null;
}

function onKeyDown(event: KeyboardEvent) {
  const state = useApp.getState();
  if (state.phase !== 'entered' || event.defaultPrevented || event.repeat) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest(TYPING)) return;
  const key = event.key.toLowerCase();
  const button = key === ' ' ? target?.closest('button') : null;
  // Space presses a button the keyboard is on. A click or a tap only leaves the focus behind.
  if (button && button === keyboardFocus) return;
  const shortcut = SHORTCUTS.find(({keys}) => keys.includes(key));
  if (!shortcut) return;
  event.preventDefault();
  // Off a clicked button, so that the key's release cannot press it.
  button?.blur();
  shortcut.run(state, key);
}

export function useShortcuts(): void {
  useEffect(() => {
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
