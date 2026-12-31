import {useEffect} from 'react';
import {useApp} from '../state/store';
import {SHORTCUTS} from './shortcuts';

/** Where a key is text, or moves a native control, and not a command. */
const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
/** The controls that Space presses when the keyboard is on them. */
const PRESSED_BY_SPACE = 'button, input[type="radio"], input[type="checkbox"], input[type="range"]';

/**
 * The control a click or a tap left the focus on. Space is not meant for it: whoever clicked
 * "Deck" and then presses Space wants the platter, not "Deck" again. Asking the browser at the
 * key (`:focus-visible`) is no use: from the first key on it draws its ring there too.
 */
let leftBehind: Element | null = null;
/** What has the focus, to tell a focus that comes back with the window from one that moved. */
let focused: EventTarget | null = null;
/** The last thing done before the focus moved was a press of the pointer, not of a key. */
let pointing = false;

function onPointerDown({target}: PointerEvent) {
  pointing = true;
  // A press on the control the focus is on already moves no focus, and leaves it behind as well.
  const active = document.activeElement;
  if (!active?.matches(PRESSED_BY_SPACE) || !(target instanceof Element)) return;
  if (active.contains(target) || target.closest('label')?.contains(active)) leftBehind = active;
}

function onFocusIn({target}: FocusEvent) {
  if (target === focused) return;
  focused = target;
  const pressable = target instanceof Element && target.matches(PRESSED_BY_SPACE);
  leftBehind = pointing && pressable ? target : null;
}

function onFocusOut() {
  // Another window coming to the front takes the focus off the page, not off the control.
  if (document.hasFocus()) focused = null;
}

function onKeyDown(event: KeyboardEvent) {
  pointing = false;
  const state = useApp.getState();
  if (state.phase !== 'entered' || event.defaultPrevented || event.repeat) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target instanceof Element ? event.target : null;
  const key = event.key.toLowerCase();
  const behind = key === ' ' && target !== null && target === leftBehind ? target : null;
  if (!behind) {
    if (target?.closest(TYPING)) return;
    // Space on a button the keyboard is on presses the button.
    if (key === ' ' && target?.closest('button')) return;
  }
  const shortcut = SHORTCUTS.find(({keys}) => keys.includes(key));
  if (!shortcut) return;
  event.preventDefault();
  // Off the control, so that the key's release cannot press it either.
  if (behind instanceof HTMLElement) behind.blur();
  shortcut.run(state, key);
}

export function useShortcuts(): void {
  useEffect(() => {
    // The pointer is heard on its way down: a part of the page may keep the press to itself.
    // The key is heard last, after whatever has the focus has had it.
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
