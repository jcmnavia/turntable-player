import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import type {RefusalReason} from '../sim/types';
import {useApp} from '../state/store';
import {HintLine} from './HintLine';
import {setState} from './testState';

const region = (container: HTMLElement) => container.firstElementChild!;

/** The texts of the pills, from the top. */
const pills = (container: HTMLElement) =>
  [...region(container).querySelectorAll('p.tt-glass.tt-hint')].map((pill) => pill.textContent);

describe('hint line', () => {
  it('shows the hovered name above the refusal, or above the hint without one', () => {
    setState({
      refusal: 'noPower',
      hint: {text: 'Lower the cue lever', tone: 'info'},
      hover: 'Cue lever',
    });
    const {container} = render(<HintLine />);
    expect(pills(container)).toEqual(['Cue lever', 'The power is off.']);

    act(() => useApp.setState({refusal: null}));
    expect(pills(container)).toEqual(['Cue lever', 'Lower the cue lever']);

    act(() => useApp.setState({hint: null}));
    expect(pills(container)).toEqual(['Cue lever']);
  });

  it('shows the hovered name once when it says what the pill below says', () => {
    setState({hint: {text: 'Cue lever', tone: 'warn'}, hover: 'Cue lever'});
    const {container} = render(<HintLine />);
    expect(pills(container)).toEqual(['Cue lever']);
    // The one that stays is the lower pill: it keeps the warning's dot.
    expect(container.querySelector('.tt-dot')).toBeInTheDocument();
    act(() => useApp.setState({refusal: 'noPower', hover: 'The power is off.'}));
    expect(pills(container)).toEqual(['The power is off.']);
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

  it('offers Retry inside a hint that asks for it, and never inside a refusal', async () => {
    const actions = setState({
      hint: {text: "Spotify can't be reached.", tone: 'warn', retry: true},
    });
    render(<HintLine />);
    await userEvent.click(screen.getByRole('button', {name: 'Retry'}));
    expect(actions.retrySpotify).toHaveBeenCalledOnce();
    // The button goes with the hint: the focus stays in the line, not back at the top of the page.
    act(() => useApp.setState({hint: {text: 'Connecting to Spotify…', tone: 'info'}}));
    expect(screen.getByText('Connecting to Spotify…').parentElement).toHaveFocus();

    act(() => useApp.setState({refusal: 'noPower'}));
    expect(screen.queryByRole('button', {name: 'Retry'})).not.toBeInTheDocument();
    act(() => useApp.setState({refusal: null, hint: {text: 'Press Start', tone: 'info'}}));
    expect(screen.queryByRole('button', {name: 'Retry'})).not.toBeInTheDocument();
  });

  it('puts an orange dot before a warning only', () => {
    setState({hint: {text: 'Spotify is unreachable', tone: 'warn'}, hover: 'Cue lever'});
    const {container} = render(<HintLine />);
    // Before the warning, not before the name above it.
    expect(container.querySelectorAll('.tt-dot')).toHaveLength(1);
    expect(screen.getByText('Spotify is unreachable')).toContainElement(
      container.querySelector('.tt-dot'),
    );
    act(() => useApp.setState({refusal: 'noPower'}));
    expect(container.querySelector('.tt-dot')).not.toBeInTheDocument();
    act(() => useApp.setState({refusal: null, hint: {text: 'Press Start', tone: 'info'}}));
    expect(screen.getByText('Press Start')).toBeInTheDocument();
    expect(container.querySelector('.tt-dot')).not.toBeInTheDocument();
  });
});
