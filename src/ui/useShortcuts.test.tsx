import {act, fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import {useApp} from '../state/store';
import type {AppState} from '../state/types';
import {LOOKS} from '../world/types';
import {App} from './App';
import {SAMPLE_CATALOG} from './sampleCatalog';
import {setState, type FakeActions} from './testState';

function room(patch: Partial<Omit<AppState, 'actions'>> = {}) {
  const actions = setState({phase: 'entered', ...patch});
  const view = render(<App />);
  return {actions, ...view};
}

/** Returns false when the key's default was prevented. */
const press = (key: string, init: KeyboardEventInit = {}, on: Element = document.body) =>
  fireEvent.keyDown(on, {key, ...init});

/** Every action a shortcut can reach. */
const called = (actions: FakeActions) =>
  Object.entries(actions)
    .filter(([name, action]) => name !== 'mountSpotify' && action.mock.calls.length > 0)
    .map(([name, action]) => [name, ...action.mock.calls.flat()]);

const KEYS = [' ', 'c', 'ArrowRight', 'ArrowLeft', 'f', 'b', 'l', '1', 'k', 'r', '/', 'Escape'];

describe('keyboard shortcuts', () => {
  it.each([
    [' ', ['startStop']],
    ['c', ['cue']],
    ['C', ['cue']],
    ['ArrowRight', ['nextBand']],
    ['ArrowLeft', ['previousBand']],
    ['b', ['brush']],
    ['l', ['setLook', 'toon']],
    ['1', ['setSpeed', 33]],
    ['2', ['setSpeed', 45]],
    ['3', ['setSpeed', 78]],
    ['k', ['setPanel', 'controls']],
    ['r', ['setPanel', 'library']],
    ['/', ['setPanel', 'library']],
    ['Escape', ['goTo', 'overview']],
  ])('"%s" calls its action and nothing else', (key, call) => {
    const {actions} = room({look: 'studio'});
    expect(press(key)).toBe(false);
    expect(called(actions)).toEqual([call]);
  });

  it.each([
    [0, 1],
    [1, 0],
  ])('F flips the record from side %i to side %i', (side, other) => {
    const {actions} = room({onPlatter: {recordId: 'a', side}});
    press('f');
    expect(called(actions)).toEqual([['playSide', other]]);
  });

  it('F does nothing without a record', () => {
    const {actions} = room({onPlatter: null});
    press('f');
    expect(called(actions)).toEqual([]);
    press('b');
    expect(called(actions)).toEqual([['brush']]);
  });

  it('L wraps from the last look to the first', () => {
    const {actions} = room({look: LOOKS.at(-1)!.id});
    press('l');
    expect(actions.setLook).toHaveBeenCalledExactlyOnceWith(LOOKS[0]!.id);
  });

  it('K closes the controls it opened', () => {
    const {actions} = room({panel: 'controls'});
    press('k');
    expect(called(actions)).toEqual([['setPanel', 'none']]);
  });

  it('Escape closes the open panel before anything else', () => {
    const {actions} = room({panel: 'help'});
    press('Escape');
    expect(called(actions)).toEqual([['setPanel', 'none']]);
  });

  it('Escape hurries a hand-over, and stays where it is', () => {
    const {actions} = room({handingOver: true});
    expect(press('Escape')).toBe(false);
    expect(called(actions)).toEqual([['skip']]);
  });

  it('Escape closes a panel open during a hand-over first, and hurries it the next time', () => {
    const {actions} = room({handingOver: true, panel: 'help'});
    press('Escape');
    expect(called(actions)).toEqual([['setPanel', 'none']]);
    act(() => useApp.setState({panel: 'none'}));
    press('Escape');
    expect(called(actions)).toEqual([['setPanel', 'none'], ['skip']]);
  });

  it.each([
    ['an input', '<input />'],
    ['a textarea', '<textarea></textarea>'],
    ['a select', '<select></select>'],
    ['editable content', '<div contenteditable="true"><span></span></div>'],
  ])('are ignored while typing in %s', (_, html) => {
    const {actions} = room({onPlatter: {recordId: 'a', side: 0}});
    const host = document.body.appendChild(document.createElement('div'));
    host.innerHTML = html;
    const field = host.querySelector('span') ?? host.firstElementChild!;
    for (const key of KEYS) expect(press(key, {}, field)).toBe(true);
    expect(called(actions)).toEqual([]);
    host.remove();
    press('c');
    expect(called(actions)).toEqual([['cue']]);
  });

  it('lets "/" be typed into the search field', async () => {
    const {actions} = room({panel: 'library', catalog: SAMPLE_CATALOG});
    await userEvent.type(screen.getByRole('searchbox'), 'r/ c');
    expect(screen.getByRole('searchbox')).toHaveValue('r/ c');
    expect(called(actions)).toEqual([]);
    press('c');
    expect(called(actions)).toEqual([['cue']]);
  });

  it.each(['metaKey', 'ctrlKey', 'altKey'])('are ignored with %s held', (modifier) => {
    const {actions} = room({onPlatter: {recordId: 'a', side: 0}});
    for (const key of KEYS) expect(press(key, {[modifier]: true})).toBe(true);
    expect(called(actions)).toEqual([]);
    press('c');
    expect(called(actions)).toEqual([['cue']]);
  });

  it.each(['loading', 'ready', 'unsupported'] as const)('are ignored while %s', (phase) => {
    const {actions} = room({phase, onPlatter: {recordId: 'a', side: 0}});
    for (const key of KEYS) expect(press(key)).toBe(true);
    expect(called(actions)).toEqual([]);
    act(() => useApp.setState({phase: 'entered'}));
    press('c');
    expect(called(actions)).toEqual([['cue']]);
  });

  it('leave Space on a focused button to the button', async () => {
    const {actions} = room();
    screen.getByRole('button', {name: 'Help'}).focus();
    await userEvent.keyboard(' ');
    expect(called(actions)).toEqual([['setPanel', 'help']]);
    await userEvent.keyboard('c');
    expect(actions.cue).toHaveBeenCalledOnce();
  });

  /** A click or a tap on a control: the pointer goes down on it and the focus follows. */
  const click = (control: HTMLElement) => {
    fireEvent.pointerDown(control);
    act(() => control.focus());
  };
  /** The Tab key brings the focus to a control. */
  const tabTo = (control: HTMLElement) => {
    press('Tab', {}, document.activeElement ?? document.body);
    act(() => control.focus());
  };

  it('leave Space to a button the keyboard is on', () => {
    const {actions} = room();
    const button = screen.getByRole('button', {name: 'Help'});
    tabTo(button);
    expect(press(' ', {}, button)).toBe(true);
    expect(called(actions)).toEqual([]);
    expect(button).toHaveFocus();
  });

  it('take Space from a button that a click or a tap left the focus on', () => {
    const {actions} = room();
    const button = screen.getByRole('button', {name: 'Help'});
    click(button);
    expect(press(' ', {}, button)).toBe(false);
    expect(actions.startStop).toHaveBeenCalledOnce();
    expect(called(actions)).toEqual([['startStop']]);
    // Off the button, so that the key's release cannot press it either.
    expect(button).not.toHaveFocus();
  });

  it('still take it after another key, when the browser has drawn the ring round it', () => {
    const {actions} = room();
    const button = screen.getByRole('button', {name: 'Help'});
    click(button);
    press('c', {}, button);
    expect(press(' ', {}, button)).toBe(false);
    expect(actions.startStop).toHaveBeenCalledOnce();
  });

  it('still take it when the window lost the focus and got it back', () => {
    const {actions} = room();
    const button = screen.getByRole('button', {name: 'Help'});
    click(button);
    press('c', {}, button);
    // Another tab comes to the front, and this one again: the focus is reported once more.
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    fireEvent.focusOut(button);
    hasFocus.mockReturnValue(true);
    fireEvent.focusIn(button);
    expect(press(' ', {}, button)).toBe(false);
    expect(actions.startStop).toHaveBeenCalledOnce();
    hasFocus.mockRestore();
  });

  it('take Space from a control the keyboard was on, once it has been clicked', () => {
    const {actions} = room();
    const button = screen.getByRole('button', {name: 'Help'});
    tabTo(button);
    // The focus is there already, so the click moves none.
    fireEvent.pointerDown(button);
    expect(press(' ', {}, button)).toBe(false);
    expect(actions.startStop).toHaveBeenCalledOnce();
  });

  it('take Space from a choice clicked by its label while the keyboard was on it', () => {
    const {actions} = room({panel: 'controls'});
    const speed = screen.getByRole('radio', {name: '45'});
    tabTo(speed);
    fireEvent.pointerDown(speed.closest('label')!);
    expect(press(' ', {}, speed)).toBe(false);
    expect(actions.startStop).toHaveBeenCalledOnce();
  });

  it('leave Space to a button reached with Tab after a click somewhere else', () => {
    const {actions} = room();
    fireEvent.pointerDown(document.body);
    const button = screen.getByRole('button', {name: 'Help'});
    tabTo(button);
    expect(press(' ', {}, button)).toBe(true);
    expect(called(actions)).toEqual([]);
  });

  it('take Space from a clicked choice too, and leave it its arrows', () => {
    const {actions} = room({panel: 'controls'});
    const speed = screen.getByRole('radio', {name: '45'});
    click(speed);
    expect(press('ArrowRight', {}, speed)).toBe(true);
    expect(called(actions)).toEqual([]);
    expect(press(' ', {}, speed)).toBe(false);
    expect(called(actions)).toEqual([['startStop']]);
  });

  it('leave Space to a choice the keyboard is on', () => {
    const {actions} = room({panel: 'controls'});
    const speed = screen.getByRole('radio', {name: '45'});
    tabTo(speed);
    expect(press(' ', {}, speed)).toBe(true);
    expect(called(actions)).toEqual([]);
  });

  it('leave Space in a text field that was clicked', () => {
    const {actions} = room({panel: 'library', catalog: SAMPLE_CATALOG});
    const search = screen.getByRole('searchbox');
    click(search);
    expect(press(' ', {}, search)).toBe(true);
    expect(called(actions)).toEqual([]);
    expect(search).toHaveFocus();
  });

  it('leave the arrows to the list of records', async () => {
    const {actions} = room({panel: 'library', catalog: SAMPLE_CATALOG});
    screen.getByRole('button', {name: /Quiet Hours/}).focus();
    await userEvent.keyboard('{ArrowRight}{ArrowLeft}');
    expect(called(actions)).toEqual([]);
    press('ArrowRight');
    expect(called(actions)).toEqual([['nextBand']]);
  });

  it('act once while a key is held down', () => {
    const {actions} = room();
    press(' ');
    press(' ', {repeat: true});
    press(' ', {repeat: true});
    expect(actions.startStop).toHaveBeenCalledOnce();
  });

  it('stop with the interface', () => {
    const {actions, unmount} = room();
    press('c');
    unmount();
    press('c');
    expect(actions.cue).toHaveBeenCalledOnce();
  });
});
