import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {StrictMode} from 'react';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import type {SpotifyStatus} from '../state/types';
import {App} from './App';
import {SpotifyDock} from './SpotifyDock';
import {setState, type FakeActions} from './testState';

const host = (actions: FakeActions) => actions.mountSpotify.mock.calls[0]![0];
const to = (spotify: SpotifyStatus) => act(() => useApp.setState({spotify}));

describe('spotify dock', () => {
  it('hands its element over once, and not again on a re-render', () => {
    const actions = setState({spotify: 'idle'});
    const {rerender} = render(
      <StrictMode>
        <SpotifyDock />
      </StrictMode>,
    );
    to('loading');
    to('ready');
    rerender(
      <StrictMode>
        <SpotifyDock />
      </StrictMode>,
    );
    expect(actions.mountSpotify).toHaveBeenCalledOnce();
    expect(host(actions)).toBeInstanceOf(HTMLDivElement);
    expect(host(actions)).toBeInTheDocument();
    expect(host(actions)).toBeEmptyDOMElement();
  });

  it('keeps the same element in the page from entering on', () => {
    const actions = setState({phase: 'entered'});
    render(<App />);
    const element = host(actions);
    act(() => useApp.setState({panel: 'library', spotify: 'ready'}));
    act(() => useApp.setState({panel: 'none', spotify: 'idle'}));
    expect(element).toBeInTheDocument();
    expect(actions.mountSpotify).toHaveBeenCalledOnce();
  });

  it('is hidden while idle and visible otherwise', () => {
    const actions = setState({spotify: 'idle'});
    render(<SpotifyDock />);
    expect(host(actions)).not.toBeVisible();
    for (const status of ['loading', 'ready', 'needsTap', 'unavailable'] as const) {
      to(status);
      expect(host(actions)).toBeVisible();
    }
    to('idle');
    expect(host(actions)).not.toBeVisible();
  });

  it('counts as space the interface occupies, except while idle', () => {
    setState({spotify: 'idle'});
    const {container} = render(<SpotifyDock />);
    const dock = container.firstElementChild!;
    expect(dock).not.toHaveAttribute('data-clear');
    for (const status of ['loading', 'ready', 'needsTap', 'unavailable'] as const) {
      to(status);
      expect(dock).toHaveAttribute('data-clear', '');
    }
    to('idle');
    expect(dock).not.toHaveAttribute('data-clear');
  });

  it('says what the card is doing, above the card and never inside it', () => {
    const actions = setState({spotify: 'loading'});
    render(<SpotifyDock />);
    const status = screen.getByRole('status');
    const above = () =>
      expect(status.compareDocumentPosition(host(actions))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    expect(status).toHaveTextContent(/^Connecting to Spotify…$/);
    above();
    to('needsTap');
    expect(status).toHaveTextContent(/^Tap play on the Spotify card$/);
    expect(status.querySelector('svg')).toBeInTheDocument();
    above();
    to('unavailable');
    expect(status).toHaveTextContent("Spotify can't be reached.");
    above();
    to('ready');
    expect(status).toBeEmptyDOMElement();
  });

  it('offers a retry only when Spotify cannot be reached', async () => {
    const actions = setState({spotify: 'loading'});
    render(<SpotifyDock />);
    expect(screen.queryByRole('button', {name: 'Retry'})).not.toBeInTheDocument();
    to('unavailable');
    await userEvent.click(screen.getByRole('button', {name: 'Retry'}));
    expect(actions.retrySpotify).toHaveBeenCalledOnce();
  });
});
