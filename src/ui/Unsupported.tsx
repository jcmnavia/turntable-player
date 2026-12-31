import type {CatalogRecord} from '../data/types';
import {useApp} from '../state/store';

function Entry({record}: {record: CatalogRecord}) {
  const name = (
    <>
      <strong>{record.title}</strong>
      <span>
        {record.artist}, <span className="tt-num">{record.year}</span>
      </span>
    </>
  );
  return (
    <li>
      {record.source.kind === 'spotify' ? (
        <a
          href={`https://open.spotify.com/album/${record.source.albumId}`}
          target="_blank"
          rel="noreferrer"
        >
          {name}
        </a>
      ) : (
        <span>{name}</span>
      )}
    </li>
  );
}

export function Unsupported() {
  const catalog = useApp((s) => s.catalog);

  return (
    <main className="tt-page">
      <div className="tt-page-inner">
        <h1 className="tt-wordmark text-3xl">Turntable</h1>
        <p>This browser can't draw the room (it needs WebGL 2 or WebGPU). Here are the records:</p>
        <ul>
          {catalog.map((record) => (
            <Entry key={record.id} record={record} />
          ))}
        </ul>
      </div>
    </main>
  );
}
