import {act, render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import type {RefusalReason} from '../sim/types';
import {useApp} from '../state/store';
import {HintLine} from './HintLine';
import {setState} from './testState';

const region = (container: HTMLElement) => container.firstElementChild!;

describe('hint line', () => {
  it('shows the refusal before the hint, and the hint before the hovered name', () => {
    setState({
      refusal: 'noPower',
      hint: {text: 'Lower the cue lever', tone: 'info'},
      hover: 'Cue lever',
    });
    const {container} = render(<HintLine />);
    expect(region(container)).toHaveTextContent(/^The power is off\.$/);

    act(() => useApp.setState({refusal: null}));
    expect(region(container)).toHaveTextContent(/^Lower the cue lever$/);

    act(() => useApp.setState({hint: null}));
    expect(region(container)).toHaveTextContent(/^Cue lever$/);
  });

  it.each<[RefusalReason, string]>([
    ['sealed', 'Spotify records play at their own speed. Try a 78 from the Shellac crate.'],
    ['wrongTip', "That tip doesn't fit this groove. Swap the stylus."],
    ['armBusy', 'The arm has to be in its rest first.'],
    ['noPower', 'The power is off.'],
    ['noRecord', 'Put a record on first.'],
  ])('words the refusal %s', (refusal, message) => {
    setState({refusal});
    render(<HintLine />);
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it('announces politely from a region that is there before anything is said', () => {
    setState();
    const {container} = render(<HintLine />);
    const before = region(container);
    expect(before).toHaveAttribute('aria-live', 'polite');
    expect(before).toBeEmptyDOMElement();
    act(() => useApp.setState({hover: 'Brush'}));
    expect(region(container)).toBe(before);
    act(() => useApp.setState({hover: null}));
    expect(before).toBeEmptyDOMElement();
  });

  it('puts an orange dot before a warning only', () => {
    setState({hint: {text: 'Spotify is unreachable', tone: 'warn'}});
    const {container} = render(<HintLine />);
    expect(container.querySelector('.tt-dot')).toBeInTheDocument();
    act(() => useApp.setState({hint: {text: 'Press Start', tone: 'info'}}));
    expect(screen.getByText('Press Start')).toBeInTheDocument();
    expect(container.querySelector('.tt-dot')).not.toBeInTheDocument();
  });
});
