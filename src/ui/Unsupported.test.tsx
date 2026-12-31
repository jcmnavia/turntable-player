import {render, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {App} from './App';
import {SAMPLE_CATALOG} from './sampleCatalog';
import {setState} from './testState';

describe('unsupported', () => {
  it('lists the catalogue, with Spotify links for Spotify records', () => {
    setState({phase: 'unsupported', catalog: SAMPLE_CATALOG});
    render(<App />);
    expect(screen.getByText(/This browser can't draw the room/)).toHaveTextContent(
      "This browser can't draw the room (it needs WebGL 2 or WebGPU). Here are the records:",
    );
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(SAMPLE_CATALOG.length);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    const link = within(items[0]!).getByRole('link', {name: /Quiet Hours/});
    expect(link).toHaveAttribute('href', 'https://open.spotify.com/album/album-miles-quiet-hours');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');

    const house = items.at(-1)!;
    expect(house).toHaveTextContent('Harbour Stomp');
    expect(within(house).queryByRole('link')).not.toBeInTheDocument();
  });
});
