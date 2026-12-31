import {useApp} from '../state/store';

/**
 * For small screens. It is true of every house recording: the project takes only recordings
 * that are public domain in the US (see CLAUDE.md).
 */
const SHORT_LICENCE = 'Public domain (US)';

export function NowPlayingCard() {
  const now = useApp((s) => s.nowPlaying);
  // A Spotify record is shown by Spotify's own card instead.
  if (!now || now.record.source.kind !== 'house') return null;

  const {record, side, track, fraction} = now;
  // Each side of a 78 is its own recording, with its own source and licence.
  const playing = record.sides[side]?.tracks[track ?? 0];
  const credit = playing?.credit ?? now.record.source.credit;
  const licence = playing?.licence ?? now.record.source.licence;
  const sourceUrl = playing?.sourceUrl ?? now.record.source.sourceUrl;
  const title = track === null ? null : playing?.title;
  const percent = Math.round(fraction * 100);

  return (
    <section className="tt-paper tt-now" aria-label="Now playing" data-clear="">
      <p className="tt-label">Now playing</p>
      <h2 className="tt-now-title">{record.title}</h2>
      <p>
        {record.artist} · <span className="tt-num">{record.year}</span>
      </p>
      <p className="tt-now-track">{title}</p>
      <div
        className="tt-progress"
        role="progressbar"
        aria-label="Track progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span style={{width: `${percent}%`}} />
      </div>
      <p className="tt-credit">
        {credit} · <span className="tt-licence-full">{licence}</span>
        <span className="tt-licence-short" title={licence}>
          {SHORT_LICENCE}
        </span>{' '}
        ·{' '}
        <a href={sourceUrl} target="_blank" rel="noreferrer">
          Source
        </a>
      </p>
    </section>
  );
}
