import {act, fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {STYLI, STYLUS_ORDER} from '../sim/constants';
import {initialState, useApp} from '../state/store';
import type {DeckSnapshot} from '../state/types';
import {ControlsPanel} from './ControlsPanel';
import {setState} from './testState';

function open(deck: Partial<DeckSnapshot> = {}, state: {volume?: number; lampOn?: boolean} = {}) {
  const actions = setState({
    phase: 'entered',
    panel: 'controls',
    deck: {...initialState.deck, ...deck},
    ...state,
  });
  render(<ControlsPanel />);
  return actions;
}

const report = (deck: Partial<DeckSnapshot>) =>
  act(() => useApp.setState((s) => ({deck: {...s.deck, ...deck}})));
const button = (name: string) => screen.getByRole('button', {name});
const radio = (name: string | RegExp) => screen.getByRole('radio', {name});
const pitch = () => screen.getByRole('slider', {name: 'Pitch'});
const volume = () => screen.getByRole('slider', {name: 'Volume'});

describe('deck controls', () => {
  it('toggles the power', async () => {
    const actions = open({power: false});
    expect(button('Power')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(button('Power'));
    expect(actions.power).toHaveBeenCalledOnce();
    report({power: true});
    expect(button('Power')).toHaveAttribute('aria-pressed', 'true');
  });

  it('starts and stops the motor only with the power on', async () => {
    const actions = open({power: false});
    expect(button('Start/Stop')).toBeDisabled();
    report({power: true});
    await userEvent.click(button('Start/Stop'));
    expect(actions.startStop).toHaveBeenCalledOnce();
  });

  it('chooses the speed', async () => {
    const actions = open({speed: 33});
    const group = screen.getByRole('group', {name: 'Speed'});
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
    expect(radio('33')).toBeChecked();
    await userEvent.click(radio('45'));
    expect(actions.setSpeed).toHaveBeenLastCalledWith(45);
    await userEvent.click(radio('78'));
    expect(actions.setSpeed).toHaveBeenLastCalledWith(78);
    report({speed: 78});
    expect(radio('78')).toBeChecked();
  });

  it('sets the pitch from -8 to 8 percent', () => {
    const actions = open();
    expect(pitch()).toHaveAttribute('min', '-8');
    expect(pitch()).toHaveAttribute('max', '8');
    expect(pitch()).toHaveAttribute('step', '0.1');
    expect(screen.getByText('0.0 %')).toBeInTheDocument();

    fireEvent.change(pitch(), {target: {value: '1.2'}});
    expect(actions.setPitch).toHaveBeenLastCalledWith(0.012);
    // The deck reports about ten times a second: the fader does not fall back meanwhile.
    expect(pitch()).toHaveValue('1.2');
    expect(screen.getByText('+1.2 %')).toBeInTheDocument();

    report({pitch: -0.035});
    expect(pitch()).toHaveValue('-3.5');
    expect(screen.getByText('-3.5 %')).toBeInTheDocument();
  });

  it('moves the cue lever', async () => {
    const actions = open({cueUp: true});
    expect(button('Cue up/down')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button('Cue up/down'));
    expect(actions.cue).toHaveBeenCalledOnce();
    report({cueUp: false});
    expect(button('Cue up/down')).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([
    ['Previous track', 'previousBand'],
    ['Next track', 'nextBand'],
    ['Return arm', 'returnArm'],
    ['Brush', 'brush'],
  ] as const)('%s calls its action', async (name, action) => {
    const actions = open();
    await userEvent.click(button(name));
    expect(actions[action]).toHaveBeenCalledOnce();
  });

  it('opens and closes the cover', async () => {
    const actions = open({coverOpen: false});
    await userEvent.click(button('Open cover'));
    expect(actions.toggleCover).toHaveBeenCalledOnce();
    report({coverOpen: true});
    await userEvent.click(button('Close cover'));
    expect(actions.toggleCover).toHaveBeenCalledTimes(2);
  });

  it('offers the tips in the tray order, each with its blurb and colour', async () => {
    const actions = open({stylus: 'elliptical'});
    const group = screen.getByRole('group', {name: 'Stylus'});
    const tips = within(group).getAllByRole('radio');
    expect(tips.map((tip) => tip.getAttribute('value'))).toEqual([...STYLUS_ORDER]);
    for (const [index, id] of STYLUS_ORDER.entries()) {
      const tip = tips[index]!;
      expect(tip).toHaveAccessibleName(STYLI[id].name);
      expect(tip).toHaveAccessibleDescription(STYLI[id].blurb);
      expect(tip.parentElement!.querySelector('.tt-dot')).toHaveStyle({
        backgroundColor: STYLI[id].color,
      });
    }
    expect(radio('Elliptical')).toBeChecked();
    await userEvent.click(radio('78 SP'));
    expect(actions.setStylus).toHaveBeenLastCalledWith('sp78');
  });

  it('sets the volume', () => {
    const actions = open({}, {volume: 0.8});
    expect(volume()).toHaveAttribute('min', '0');
    expect(volume()).toHaveAttribute('max', '100');
    expect(volume()).toHaveValue('80');
    fireEvent.change(volume(), {target: {value: '40'}});
    expect(actions.setVolume).toHaveBeenLastCalledWith(0.4);
    expect(volume()).toHaveValue('40');
  });

  it('switches the lamp', async () => {
    const actions = open({}, {lampOn: true});
    await userEvent.click(button('Lamp off'));
    expect(actions.toggleLamp).toHaveBeenCalledOnce();
    act(() => useApp.setState({lampOn: false}));
    expect(button('Lamp on')).toBeInTheDocument();
  });

  it('shows zero while the fader sits in its centre detent, as the deck does', () => {
    const actions = open();
    fireEvent.change(pitch(), {target: {value: '0.2'}});
    expect(actions.setPitch).toHaveBeenLastCalledWith(0.002);
    expect(pitch()).toHaveValue('0');
    fireEvent.change(pitch(), {target: {value: '-0.3'}});
    expect(pitch()).toHaveValue('0');
    fireEvent.change(pitch(), {target: {value: '0.4'}});
    expect(pitch()).toHaveValue('0.4');
  });

  it('locks speed and pitch for a sealed record, and says why', () => {
    open({sealed: false});
    const locked = () => screen.queryByText('Locked for Spotify records.');
    expect(locked()).not.toBeInTheDocument();
    expect(radio('45')).toBeEnabled();
    expect(pitch()).toBeEnabled();

    report({sealed: true});
    for (const speed of ['33', '45', '78']) expect(radio(speed)).toBeDisabled();
    expect(pitch()).toBeDisabled();
    expect(locked()).toBeInTheDocument();
    expect(radio('Conical')).toBeEnabled();
  });
});
