import {act, render} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import {App} from './App';
import {HOUSE_78, SAMPLE_CATALOG} from './sampleCatalog';
import {setState} from './testState';

describe('app', () => {
  it('marks the interface when motion is to be reduced', () => {
    setState({phase: 'entered', reducedMotion: false});
    const {container} = render(<App />);
    expect(container.firstChild).toHaveAttribute('data-reduced-motion', 'false');
    act(() => useApp.setState({reducedMotion: true}));
    expect(container.firstChild).toHaveAttribute('data-reduced-motion', 'true');
  });

  it('puts the hint line above the actions', () => {
    setState({phase: 'entered', onPlatter: {recordId: 'a', side: 0}});
    const {container} = render(<App />);
    expect([...container.querySelector('.tt-center')!.children].map((c) => c.className)).toEqual([
      'tt-hintline',
      'tt-context',
    ]);
  });

  it('marks what the interface occupies, and nothing else', () => {
    setState({
      phase: 'entered',
      panel: 'help',
      spotify: 'ready',
      catalog: SAMPLE_CATALOG,
      nowPlaying: {record: HOUSE_78, side: 0, track: 0, fraction: 0, playing: true},
    });
    const {container} = render(<App />);
    const marked = [...container.querySelectorAll('[data-clear]')];
    for (const element of marked) expect(element).toHaveAttribute('data-clear', '');
    const wanted = ['.tt-top > div', '.tt-sheet', '.tt-center', '.tt-now', '.tt-dock'];
    expect(new Set(marked)).toEqual(
      new Set([...wanted, '.tt-stations'].map((s) => container.querySelector(s))),
    );
    expect(marked).toHaveLength(6);
  });

  it('marks the layout while a panel is open', () => {
    setState({phase: 'entered'});
    const {container} = render(<App />);
    expect(container.firstChild).toHaveAttribute('data-panel', 'false');
    act(() => useApp.setState({panel: 'help'}));
    expect(container.firstChild).toHaveAttribute('data-panel', 'true');
  });
});
