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
    expect(container).toHaveTextContent('The Lantern Jazz Band, Gennett 5132, 1923');
    expect(container).toHaveTextContent('Public domain in the United States');
    const link = screen.getByRole('link', {name: 'Source'});
    expect(link).toHaveAttribute('href', 'https://example.org/harbour-stomp');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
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
