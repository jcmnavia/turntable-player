import {act, render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import type {NowPlaying} from '../state/types';
import {NowPlayingCard} from './NowPlayingCard';
import {HOUSE_78, SAMPLE_CATALOG} from './sampleCatalog';
import {setState} from './testState';

const playing: NowPlaying = {record: HOUSE_78, side: 1, track: 0, fraction: 0.25, playing: true};

describe('now playing card', () => {
  it('shows a house record with its credit, licence and source', () => {
    setState({nowPlaying: playing});
    const {container} = render(<NowPlayingCard />);
    expect(container).toHaveTextContent('Harbour Stomp');
    expect(container).toHaveTextContent('The Lantern Jazz Band');
    expect(container).toHaveTextContent('1923');
    expect(screen.getByText('Gaslight Blues')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    // Side B is playing: its own credit, licence and source, not side A's.
    expect(container).toHaveTextContent('The Lantern Jazz Band, Gennett 5140, 1924');
    expect(container).toHaveTextContent('Public domain in the United States (1924)');
    // Small screens show the short one instead; the full licence stays one hover away.
    expect(screen.getByText('Public domain (US)')).toHaveAttribute(
      'title',
      'Public domain in the United States (1924)',
    );
    expect(screen.getByText('Public domain (US)')).toHaveClass('tt-licence-short');
    expect(screen.getByText('Public domain in the United States (1924)')).toHaveClass(
      'tt-licence-full',
    );
    const link = screen.getByRole('link', {name: 'Source'});
    expect(link).toHaveAttribute('href', 'https://example.org/gaslight-blues');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('marks itself as space the interface occupies', () => {
    setState({nowPlaying: playing});
    render(<NowPlayingCard />);
    expect(screen.getByRole('region', {name: 'Now playing'})).toHaveAttribute('data-clear', '');
  });

  it("falls back to the record's own credit when a side has none", () => {
    setState({nowPlaying: {...playing, side: 0}});
    const {container} = render(<NowPlayingCard />);
    expect(container).toHaveTextContent('The Lantern Jazz Band, Gennett 5132, 1923');
    expect(screen.getByRole('link', {name: 'Source'})).toHaveAttribute(
      'href',
      'https://example.org/harbour-stomp',
    );
  });

  it('names no track between tracks', () => {
    setState({nowPlaying: {...playing, track: null}});
    render(<NowPlayingCard />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('Gaslight Blues')).not.toBeInTheDocument();
  });

  it('is for house records only: a Spotify record shows the dock instead', () => {
    setState({nowPlaying: playing});
    const {container} = render(<NowPlayingCard />);
    expect(container).not.toBeEmptyDOMElement();
    act(() => useApp.setState({nowPlaying: {...playing, record: SAMPLE_CATALOG[0]!}}));
    expect(container).toBeEmptyDOMElement();
    act(() => useApp.setState({nowPlaying: null}));
    expect(container).toBeEmptyDOMElement();
  });
});
