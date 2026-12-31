import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {StrictMode} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {useApp} from '../state/store';
import {App} from './App';
import {setState} from './testState';

/** The room with a `setPanel` that really opens and closes, as the controller's does. */
function renderRoom() {
  const actions = setState({phase: 'entered'});
  actions.setPanel.mockImplementation((panel) => useApp.setState({panel}));
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  return actions;
}

const button = (name: string) => screen.getByRole('button', {name});
const dialog = () => screen.getByRole('dialog');

const PANELS = ['Records', 'Deck controls', 'Settings', 'Help'];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('panels', () => {
  it.each(PANELS)('%s is a dialog named by its heading, with focus inside', async (name) => {
    renderRoom();
    await userEvent.click(button(name));
    expect(dialog()).toHaveAccessibleName(name);
    expect(screen.getByRole('heading', {name, level: 2})).toBeInTheDocument();
    expect(dialog()).toContainElement(document.activeElement as HTMLElement);
  });

  it.each(PANELS)('%s closes on Close and gives the focus back', async (name) => {
    renderRoom();
    await userEvent.click(button(name));
    await userEvent.click(button('Close'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button(name)).toHaveFocus();
  });

  it.each(PANELS)('%s closes on Escape and gives the focus back', async (name) => {
    const actions = renderRoom();
    await userEvent.click(button(name));
    await userEvent.keyboard('{Escape}');
    expect(actions.setPanel).toHaveBeenCalledTimes(2);
    expect(actions.setPanel).toHaveBeenLastCalledWith('none');
    // One Escape does one thing: it does not also send the camera to the room.
    expect(actions.goTo).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button(name)).toHaveFocus();
  });

  it('marks the sheet as space the interface occupies', async () => {
    renderRoom();
    await userEvent.click(button('Help'));
    expect(dialog()).toHaveAttribute('data-clear', '');
  });

  it('returns to the button of the panel that replaced another', async () => {
    renderRoom();
    await userEvent.click(button('Records'));
    await userEvent.click(button('Help'));
    expect(dialog()).toContainElement(document.activeElement as HTMLElement);
    await userEvent.keyboard('{Escape}');
    expect(button('Help')).toHaveFocus();
  });

  it('gives the focus back even after it has dropped to the page', async () => {
    renderRoom();
    await userEvent.click(button('Settings'));
    act(() => (document.activeElement as HTMLElement).blur());
    expect(document.body).toHaveFocus();
    act(() => useApp.setState({panel: 'none'}));
    expect(button('Settings')).toHaveFocus();
  });

  it('starts the library in its search field', async () => {
    renderRoom();
    await userEvent.click(button('Records'));
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('does not raise a touch keyboard by focusing the search field', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({matches: query === '(pointer: coarse)'}));
    renderRoom();
    await userEvent.click(button('Records'));
    expect(dialog()).toHaveFocus();
  });
});
