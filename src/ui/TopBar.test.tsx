import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import {setState} from './testState';
import {TopBar} from './TopBar';

const button = (name: string) => screen.getByRole('button', {name});

describe('top bar', () => {
  it.each([
    ['Records', 'library'],
    ['Deck controls', 'controls'],
    ['Settings', 'settings'],
    ['Help', 'help'],
  ] as const)('%s opens its panel and pressing it again closes it', async (name, panel) => {
    const actions = setState({phase: 'entered', panel: 'none'});
    render(<TopBar />);
    expect(screen.getByText('Turntable')).toBeInTheDocument();
    expect(button(name)).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(button(name));
    expect(actions.setPanel).toHaveBeenLastCalledWith(panel);

    act(() => useApp.setState({panel}));
    expect(button(name)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('button', {expanded: true})).toHaveLength(1);

    await userEvent.click(button(name));
    expect(actions.setPanel).toHaveBeenLastCalledWith('none');
  });

  it('marks the buttons, not the wordmark, as space the interface occupies', () => {
    setState({phase: 'entered'});
    const {container} = render(<TopBar />);
    const marked = container.querySelectorAll('[data-clear]');
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveAttribute('data-clear', '');
    expect(marked[0]).toContainElement(button('Records'));
    expect(marked[0]).toContainElement(button('Mute'));
    expect(marked[0]).not.toContainElement(screen.getByText('Turntable'));
  });

  it('has a mute toggle whose label follows the state', async () => {
    const actions = setState({phase: 'entered', muted: false});
    render(<TopBar />);
    expect(button('Mute')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(button('Mute'));
    expect(actions.setMuted).toHaveBeenLastCalledWith(true);

    act(() => useApp.setState({muted: true}));
    expect(button('Unmute')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button('Unmute'));
    expect(actions.setMuted).toHaveBeenLastCalledWith(false);
  });

  it('takes the focus when pressed, so a panel can give it back (Safari does not)', async () => {
    setState({phase: 'entered'});
    render(<TopBar />);
    const records = button('Records');
    // A bare click, as Safari delivers it: no focus of its own.
    act(() => records.click());
    expect(records).toHaveFocus();
  });
});
