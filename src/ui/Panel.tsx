import {useId, useLayoutEffect, useRef, type ReactNode} from 'react';
import {useApp} from '../state/store';
import {CloseIcon} from './icons';
import {PANEL_TITLES, type PanelId} from './panelTitles';

/**
 * The sheet every panel sits in. It takes the focus when it opens (into `data-autofocus` if a
 * child asks for it) and gives it back when it closes.
 */
export function Panel({panel, children}: {panel: PanelId; children: ReactNode}) {
  const setPanel = useApp((s) => s.actions.setPanel);
  const sheet = useRef<HTMLElement>(null);
  const heading = useId();

  useLayoutEffect(() => {
    const dialog = sheet.current!;
    const opener = document.activeElement;
    // Focusing a field on a touch screen would raise the keyboard over half of the panel.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    const wanted = touch ? null : dialog.querySelector<HTMLElement>('[data-autofocus]');
    (wanted ?? dialog).focus();
    return () => {
      // Only if the focus is still ours: a click elsewhere may have moved it already.
      if (dialog.contains(document.activeElement) && opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <section
      ref={sheet}
      className="tt-paper tt-sheet"
      role="dialog"
      aria-labelledby={heading}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        setPanel('none');
      }}
    >
      <header className="tt-sheet-head">
        <h2 id={heading} className="tt-label">
          {PANEL_TITLES[panel]}
        </h2>
        <button
          type="button"
          className="tt-button tt-icon"
          aria-label="Close"
          onClick={() => setPanel('none')}
        >
          <CloseIcon />
        </button>
      </header>
      <div className="tt-sheet-body">{children}</div>
    </section>
  );
}
