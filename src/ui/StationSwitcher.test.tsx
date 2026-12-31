import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import {STATIONS} from '../state/types';
import {StationSwitcher} from './StationSwitcher';
import {setState} from './testState';

const current = () =>
  screen.getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'true');

describe('station switcher', () => {
  it('has one chip per station and marks the current one', () => {
    setState({phase: 'entered', station: 'deck'});
    render(<StationSwitcher />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(
      STATIONS.map((s) => s.label),
    );
    expect(current().map((b) => b.textContent)).toEqual(['Deck']);

    act(() => useApp.setState({station: 'jacket'}));
    expect(current()).toEqual([]);
  });

  it('marks the views as space the interface occupies', () => {
    setState({phase: 'entered'});
    render(<StationSwitcher />);
    expect(screen.getByRole('navigation', {name: 'Views'})).toHaveAttribute('data-clear', '');
  });

  it('goes to the chosen station', async () => {
    const actions = setState({phase: 'entered'});
    render(<StationSwitcher />);
    for (const {id, label} of STATIONS) {
      await userEvent.click(screen.getByRole('button', {name: label}));
      expect(actions.goTo).toHaveBeenLastCalledWith(id);
    }
  });
});
