import {useState, type KeyboardEvent} from 'react';
import {GENRES, type Genre} from '../data/types';
import {useApp} from '../state/store';
import {Choices, type Choice} from './Choices';
import {Panel} from './Panel';

const FILTERS: readonly Choice<Genre | 'all'>[] = [
  {value: 'all', label: 'All'},
  ...GENRES.map(({id, label}) => ({value: id, label})),
];

/** Lower case without accents, so that "beyonce" finds "Beyoncé". */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const STEPS: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

function moveBetweenRecords(event: KeyboardEvent<HTMLUListElement>) {
  const step = STEPS[event.key];
  if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const at = buttons.indexOf(event.target as HTMLButtonElement);
  buttons[(at + step + buttons.length) % buttons.length]?.focus();
}

export function LibraryPanel() {
  const catalog = useApp((s) => s.catalog);
  const actions = useApp((s) => s.actions);
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState<Genre | 'all'>('all');

  const wanted = fold(query.trim());
  const records = catalog.filter(
    (record) =>
      (genre === 'all' || record.genre === genre) &&
      (fold(record.artist).includes(wanted) || fold(record.title).includes(wanted)),
  );

  return (
    <Panel panel="library">
      <input
        type="search"
        className="tt-search"
        aria-label="Search artist or title"
        placeholder="Search artist or title"
        data-autofocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <Choices legend="Genre" value={genre} options={FILTERS} onChoose={setGenre} scroll />
      {records.length === 0 ? (
        <p className="tt-soft">No records match.</p>
      ) : (
        <ul className="tt-records" onKeyDown={moveBetweenRecords}>
          {records.map(({id, title, artist, year, format, cover, pressing}) => (
            <li key={id}>
              <button
                type="button"
                className="tt-record"
                onClick={() => {
                  actions.pick(id);
                  actions.setPanel('none');
                }}
              >
                <span
                  className="tt-swatch"
                  style={{backgroundColor: cover.palette[0]}}
                  aria-hidden="true"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="tt-record-title font-semibold">{title}</span>
                  <span className="tt-soft">
                    {artist} · <span className="tt-num">{year}</span>
                    {pressing && ` · ${pressing.name}`}
                  </span>
                </span>
                {format === 'shellac10' && <span className="tt-badge tt-num">78</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
