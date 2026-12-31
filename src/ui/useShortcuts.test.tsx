import {act, fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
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
