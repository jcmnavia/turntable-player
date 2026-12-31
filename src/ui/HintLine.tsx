import type {RefusalReason} from '../sim/types';
import {useApp} from '../state/store';

const REFUSALS: Readonly<Record<RefusalReason, string>> = {
  sealed: 'Spotify records play at their own speed. Try a 78 from the Shellac crate.',
  wrongTip: "That tip doesn't fit this groove. Swap the stylus.",
  armBusy: 'The arm has to be in its rest first.',
  noPower: 'The power is off.',
  noRecord: 'Put a record on first.',
};

export function HintLine() {
  const refusal = useApp((s) => s.refusal);
  const hint = useApp((s) => s.hint);
  const hover = useApp((s) => s.hover);
  const retry = useApp((s) => s.actions.retrySpotify);
  const said = refusal ? REFUSALS[refusal] : hint?.text;
  const warn = !refusal && hint?.tone === 'warn';

  // The region stays in the page while empty, or screen readers would miss what appears in it.
  return (
    <div className="tt-hintline" aria-live="polite" tabIndex={-1}>
      {/* The part under the pointer, named above, so that a standing hint does not hide it. */}
      {hover && hover !== said && <p className="tt-glass tt-hint">{hover}</p>}
      {said && (
        <p className="tt-glass tt-hint">
          {warn && <span className="tt-dot" aria-hidden="true" />}
          {said}
          {!refusal && hint?.retry && (
            <button
              type="button"
              className="tt-button tt-primary"
              onClick={(event) => {
                // The button goes away with this hint: the focus stays here, in the line.
                event.currentTarget.closest<HTMLElement>('.tt-hintline')?.focus();
                retry();
              }}
            >
              Retry
            </button>
          )}
        </p>
      )}
    </div>
  );
}
