import {useApp} from '../state/store';

export function Toasts() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.actions.dismissToast);

  return (
    <div className="tt-toasts" role="status" aria-atomic="false">
      {toasts.map(({id, text, tone}) => (
        <div key={id} className="tt-paper tt-toast" data-tone={tone}>
          <p>{text}</p>
          <button type="button" className="tt-button" onClick={() => dismiss(id)}>
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
