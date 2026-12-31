import {act, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {useApp} from '../state/store';
import {setState} from './testState';
import {Toasts} from './Toasts';

describe('toasts', () => {
  it('shows each toast in a status region and dismisses the one asked for', async () => {
    const actions = setState({
      toasts: [
        {id: 4, text: 'Stylus changed', tone: 'info'},
        {id: 7, text: 'Cover art did not load', tone: 'warn'},
      ],
    });
    render(<Toasts />);
    const region = screen.getByRole('status');
    const [first, second] = within(region).getAllByRole('button', {name: 'Dismiss'});
    expect(first!.parentElement).toHaveTextContent('Stylus changed');
    expect(first!.parentElement).toHaveAttribute('data-tone', 'info');
    expect(second!.parentElement).toHaveTextContent('Cover art did not load');
    expect(second!.parentElement).toHaveAttribute('data-tone', 'warn');

    await userEvent.click(second!);
    expect(actions.dismissToast).toHaveBeenCalledExactlyOnceWith(7);
  });

  it('keeps an empty region in the page to announce the next one', () => {
    setState({toasts: []});
    render(<Toasts />);
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();
    act(() => useApp.setState({toasts: [{id: 1, text: 'Hello', tone: 'info'}]}));
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('Hello');
  });
});
