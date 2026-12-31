import {act, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import {LOOKS} from '../world/types';
import {SettingsPanel} from './SettingsPanel';
import {setState} from './testState';

const radio = (name: string) => screen.getByRole('radio', {name});

describe('settings', () => {
  it('chooses the look', async () => {
    const actions = setState({look: 'studio'});
    render(<SettingsPanel />);
    const group = screen.getByRole('group', {name: 'Look'});
    expect(within(group).getAllByRole('radio')).toHaveLength(LOOKS.length);
    expect(radio('Studio')).toBeChecked();
    await userEvent.click(radio('Night'));
    expect(actions.setLook).toHaveBeenCalledExactlyOnceWith('night');
  });

  it('checks Auto while the app chooses the quality, and the level otherwise', () => {
    setState({quality: 'medium', autoQuality: true});
    render(<SettingsPanel />);
    expect(radio('Auto')).toBeChecked();
    expect(radio('Medium')).not.toBeChecked();
    act(() => useApp.setState({autoQuality: false}));
    expect(radio('Medium')).toBeChecked();
    expect(radio('Auto')).not.toBeChecked();
  });

  it.each([
    ['High', 'high'],
    ['Medium', 'medium'],
    ['Low', 'low'],
    ['Auto', 'auto'],
  ] as const)('sets the quality to %s', async (name, quality) => {
    const actions = setState({autoQuality: quality !== 'auto', quality: 'high'});
    render(<SettingsPanel />);
    await userEvent.click(radio(name));
    expect(actions.setQuality).toHaveBeenCalledExactlyOnceWith(quality);
  });

  it('has the mute toggle too', async () => {
    const actions = setState({muted: true});
    render(<SettingsPanel />);
    const button = screen.getByRole('button', {name: 'Unmute'});
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button);
    expect(actions.setMuted).toHaveBeenCalledExactlyOnceWith(false);
  });
});
