import {render, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {HelpPanel} from './HelpPanel';
import {setState} from './testState';

describe('help', () => {
  it('explains the deck in five lines', () => {
    setState();
    render(<HelpPanel />);
    expect(screen.getByRole('heading', {name: 'How it works'})).toBeInTheDocument();
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(5);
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
      'EscClose the panel, or back to the room',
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
