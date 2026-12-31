import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import {ContextActions} from './ContextActions';
import {setState, type FakeActions} from './testState';

const names = () => screen.queryAllByRole('button').map((b) => b.textContent);
const press = (name: string) => userEvent.click(screen.getByRole('button', {name}));

const inHand = {recordId: 'a', back: false};

describe('context actions', () => {
  it('offers the jacket actions with a jacket in hand, record on the platter or not', async () => {
    const actions = setState({inHand, onPlatter: {recordId: 'b', side: 0}});
    render(<ContextActions />);
    expect(names()).toEqual(['Play side A', 'Play side B', 'Turn over', 'Put back']);

    await press('Play side A');
    expect(actions.playSide).toHaveBeenLastCalledWith(0);
    await press('Play side B');
    expect(actions.playSide).toHaveBeenLastCalledWith(1);
    await press('Turn over');
    expect(actions.turnJacket).toHaveBeenCalledOnce();
    await press('Put back');
    expect(actions.putBack).toHaveBeenCalledOnce();
  });

  it.each([
    [0, 'Flip to side B', 1],
    [1, 'Flip to side A', 0],
  ])('with side %i on the platter offers "%s"', async (side, flip, other) => {
    const actions: FakeActions = setState({onPlatter: {recordId: 'a', side}});
    render(<ContextActions />);
    expect(names()).toEqual([flip, 'Brush', 'Put away']);

    await press(flip);
    expect(actions.playSide).toHaveBeenLastCalledWith(other);
    await press('Brush');
    expect(actions.brush).toHaveBeenCalledOnce();
    await press('Put away');
    expect(actions.putAway).toHaveBeenCalledOnce();
  });

  it('offers to try Spotify again while it cannot be reached, hands busy or not', async () => {
    const actions = setState({onPlatter: {recordId: 'a', side: 0}, spotify: 'unavailable'});
    render(<ContextActions />);
    expect(names()).toEqual(['Retry Spotify', 'Flip to side B', 'Brush', 'Put away']);
    act(() => useApp.setState({busy: true}));
    expect(screen.getByRole('button', {name: 'Retry Spotify'})).toBeEnabled();
    await press('Retry Spotify');
    expect(actions.retrySpotify).toHaveBeenCalledOnce();

    for (const spotify of ['idle', 'loading', 'ready', 'needsTap'] as const) {
      act(() => useApp.setState({spotify}));
      expect(names()).not.toContain('Retry Spotify');
    }
  });

  it('offers nothing with empty hands and an empty platter', () => {
    setState({onPlatter: {recordId: 'a', side: 0}});
    const {container} = render(<ContextActions />);
    expect(names()).not.toEqual([]);
    act(() => useApp.setState({onPlatter: null}));
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ['in hand', {inHand}],
    ['on the platter', {onPlatter: {recordId: 'a', side: 0}}],
  ])('disables everything while a hand animation runs (%s)', (_, state) => {
    setState({...state, busy: true});
    render(<ContextActions />);
    const buttons = screen.getAllByRole('button');
    for (const button of buttons) expect(button).toBeDisabled();
    act(() => useApp.setState({busy: false}));
    for (const button of screen.getAllByRole('button')) expect(button).toBeEnabled();
  });
});
