import {act, render} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import {App} from './App';
import {setState} from './testState';

describe('app', () => {
  it('marks the interface when motion is to be reduced', () => {
    setState({phase: 'entered', reducedMotion: false});
    const {container} = render(<App />);
    expect(container.firstChild).toHaveAttribute('data-reduced-motion', 'false');
    act(() => useApp.setState({reducedMotion: true}));
    expect(container.firstChild).toHaveAttribute('data-reduced-motion', 'true');
  });

  it('marks the layout while a panel is open', () => {
    setState({phase: 'entered'});
    const {container} = render(<App />);
    expect(container.firstChild).toHaveAttribute('data-panel', 'false');
    act(() => useApp.setState({panel: 'help'}));
    expect(container.firstChild).toHaveAttribute('data-panel', 'true');
  });
});
