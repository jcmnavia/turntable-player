import {Fragment} from 'react';
import {Panel} from './Panel';
import {SHORTCUTS} from './shortcuts';

const STEPS = [
  'Pick a record from the crates.',
  'Brush it.',
  'Pick a stylus from the tray.',
  'Press Start and lower the cue lever.',
  'Drag the arm, or click a track on the record.',
];

export function HelpPanel() {
  return (
    <Panel panel="help">
      <h3 className="tt-label">How it works</h3>
      <ol className="list-decimal space-y-1 pl-5">
        {STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <table className="tt-keys">
        <caption className="tt-label">Keyboard shortcuts</caption>
        <tbody>
          {SHORTCUTS.map(({show, label}) => (
            <tr key={label}>
              <th scope="row">
                {show.map((key, index) => (
                  <Fragment key={key}>
                    {index > 0 && ' '}
                    <kbd>{key}</kbd>
                  </Fragment>
                ))}
              </th>
              <td>{label}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="tt-label">About the music</h3>
      <p>
        Famous albums play through Spotify's own player. Without a Spotify sign-in it plays short
        previews. The 78s in the Shellac crate are public-domain recordings played by this deck
        itself, so speed, pitch, scratching, the stylus and dust all change what you hear.
      </p>
    </Panel>
  );
}
