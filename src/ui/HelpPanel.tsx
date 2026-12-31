import {Fragment} from 'react';
import {Panel} from './Panel';
import {SHORTCUTS} from './shortcuts';

const STEPS = [
  'Pick a record from the crates.',
  'Brush it.',
  'Pick a stylus from the tray.',
  'Press Start and lower the cue lever.',
  'Drag the arm, or pick a track on the record.',
];

const MOVES = [
  'Drag the room to look around. Pinch or scroll to zoom.',
  'Slide over a crate to flip through it, then pick the sleeve that shows.',
  'Every control of the deck is also in the Deck controls panel, at a comfortable size.',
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
      <h3 className="tt-label">Moving around</h3>
      <ul className="list-disc space-y-1 pl-5">
        {MOVES.map((move) => (
          <li key={move}>{move}</li>
        ))}
      </ul>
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
