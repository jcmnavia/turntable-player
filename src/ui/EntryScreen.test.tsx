import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import {App} from './App';
import {setState} from './testState';

const drop = () => screen.getByRole('button', {name: 'Drop the needle'});

describe('entry screen', () => {
  it('shows the wordmark and progress, with the button disabled, while loading', () => {
    setState({phase: 'loading', progress: 0.45});
    render(<App />);
    expect(screen.getByRole('heading', {name: 'Turntable'})).toBeInTheDocument();
    expect(screen.getByText('A record player you operate by hand. Sound on.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '45');
    expect(drop()).toBeDisabled();
  });

  it('enables and focuses the button when ready, and enters', async () => {
    const actions = setState({phase: 'loading'});
    render(<App />);
    expect(drop()).not.toHaveFocus();
    act(() => useApp.setState({phase: 'ready', progress: 1}));
    expect(drop()).toBeEnabled();
    expect(drop()).toHaveFocus();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    await userEvent.click(drop());
    expect(actions.enter).toHaveBeenCalledOnce();
  });

  it.each(['loading', 'ready'] as const)('renders nothing else while %s', (phase) => {
    setState({phase, panel: 'controls', hover: 'Cue lever'});
    render(<App />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Cue lever')).not.toBeInTheDocument();
  });

  it('gives way to the interface once entered', () => {
    setState({phase: 'ready'});
    render(<App />);
    act(() => useApp.setState({phase: 'entered'}));
    expect(screen.getByRole('button', {name: 'Records'})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Drop the needle'})).not.toBeInTheDocument();
  });
});
