import {useEffect, useRef} from 'react';
import {useApp} from '../state/store';

export function EntryScreen() {
  const ready = useApp((s) => s.phase === 'ready');
  const progress = useApp((s) => s.progress);
  const enter = useApp((s) => s.actions.enter);
  const button = useRef<HTMLButtonElement>(null);
  const percent = Math.round(progress * 100);

  useEffect(() => {
    if (ready) button.current?.focus();
  }, [ready]);

  return (
    <main className="tt-veil">
      <div className="tt-paper tt-entry">
        <h1 className="tt-wordmark text-3xl">Turntable</h1>
        <p>A record player you operate by hand. Sound on.</p>
        <div className="tt-loading">
          {!ready && (
            <div
              className="tt-progress"
              role="progressbar"
              aria-label="Loading the room"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <span style={{width: `${percent}%`}} />
            </div>
          )}
        </div>
        <button
          ref={button}
          type="button"
          className="tt-button tt-primary"
          disabled={!ready}
          onClick={enter}
        >
          Drop the needle
        </button>
      </div>
    </main>
  );
}
