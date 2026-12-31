import {cleanup} from '@testing-library/react';
import {afterEach, vi, type Mock} from 'vitest';
import {initialState, unboundActions, useApp} from '../state/store';
import type {AppActions, AppState} from '../state/types';

export type FakeActions = {[K in keyof AppActions]: Mock<AppActions[K]>};

/** Sets the state for one test, with every action a `vi.fn()`. */
export function setState(patch: Partial<Omit<AppState, 'actions'>> = {}): FakeActions {
  const actions = Object.fromEntries(
    Object.keys(unboundActions).map((name) => [name, vi.fn()]),
  ) as unknown as FakeActions;
  useApp.setState({...patch, actions});
  return actions;
}

/** Unmounts and puts the store back after each test of a file that imports this. */
afterEach(() => {
  cleanup();
  useApp.setState({...initialState, actions: unboundActions});
});
