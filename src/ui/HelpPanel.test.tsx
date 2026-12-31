import {render, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {HelpPanel} from './HelpPanel';
import {setState} from './testState';

/** What stands right under a section's heading. */
const under = (name: string) =>
  screen.getByRole('heading', {level: 3, name}).nextElementSibling as HTMLElement;
const lines = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('help', () => {
  it('explains the deck in five steps', () => {
    setState();
    render(<HelpPanel />);
    const steps = under('How it works');
    expect(steps.tagName).toBe('OL');
    expect(lines(steps)).toEqual([
      'Pick a record from the crates.',
      'Brush it.',
      'Pick a stylus from the tray.',
      'Press Start and lower the cue lever.',
      'Drag the arm, or pick a track on the record.',
    ]);
  });

  it('says what fingers do, between the steps and the keys', () => {
    setState();
    render(<HelpPanel />);
    const moves = under('Moving around');
    expect(moves.tagName).toBe('UL');
    expect(lines(moves)).toEqual([
      'Drag the room to look around. Pinch or scroll to zoom.',
      'Slide over a crate to flip through it, then pick the sleeve that shows.',
      'Every control of the deck is also in the Deck controls panel, at a comfortable size.',
    ]);
    const heading = screen.getByRole('heading', {name: 'Moving around'});
    expect(heading).toHaveClass('tt-label');
    expect(heading.previousElementSibling).toBe(under('How it works'));
    expect(moves.nextElementSibling).toBe(screen.getByRole('table', {name: 'Keyboard shortcuts'}));
  });

  it('tables every keyboard shortcut', () => {
    setState();
    render(<HelpPanel />);
    const rows = within(screen.getByRole('table', {name: 'Keyboard shortcuts'}))
      .getAllByRole('row')
      .map((row) => row.textContent);
    expect(rows).toEqual([
      'SpaceStart or stop',
      'CCue lever up or down',
      '→Next track',
      '←Previous track',
      'FFlip the record',
      'BBrush the record',
      'LNext look',
      '1 2 3Speed 33, 45, 78',
      'KDeck controls',
      'R /Records',
      'EscClose the panel, hurry a record change, or back to the room',
    ]);
  });

  it('says where the music comes from', () => {
    setState();
    render(<HelpPanel />);
    expect(screen.getByRole('heading', {name: 'About the music'})).toBeInTheDocument();
    expect(
      screen.getByText(
        "Famous albums play through Spotify's own player. Without a Spotify sign-in it plays short previews. The 78s in the Shellac crate are public-domain recordings played by this deck itself, so speed, pitch, scratching, the stylus and dust all change what you hear.",
      ),
    ).toBeInTheDocument();
  });
});
