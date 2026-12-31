import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {GENRES} from '../data/types';
import {Choices} from './Choices';
import {LibraryPanel} from './LibraryPanel';
import {SAMPLE_CATALOG} from './sampleCatalog';
import {setState} from './testState';

function open() {
  const actions = setState({phase: 'entered', panel: 'library', catalog: SAMPLE_CATALOG});
  render(<LibraryPanel />);
  return actions;
}

const titles = () =>
  screen
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('.tt-record-title')!.textContent);
const search = () => screen.getByRole('searchbox', {name: 'Search artist or title'});
const chip = (name: string) => screen.getByRole('radio', {name});
const record = (name: RegExp) => screen.getByRole('button', {name});

describe('library panel', () => {
  it('lists every record with its swatch, title, artist and year', () => {
    open();
    expect(titles()).toEqual(SAMPLE_CATALOG.map((r) => r.title));
    const first = record(/Quiet Hours/);
    expect(first).toHaveTextContent('Ada Verne Quartet');
    expect(first).toHaveTextContent('1959');
    expect(first.querySelector('.tt-swatch')).toHaveStyle({backgroundColor: '#1f4e6b'});
  });

  it('says what a coloured record is pressed in, and nothing of a black one', () => {
    open();
    expect(record(/Small Weather/)).toHaveTextContent(
      'The Paper Orchard · 2007 · Moss green vinyl',
    );
    expect(record(/Quiet Hours/)).toHaveTextContent(/Ada Verne Quartet · 1959$/);
  });

  it.each([
    ['QUIET', ['Quiet Hours']],
    ['static harbour', ['Night Ferry']],
    ['beyonce', ['Lemonade']],
    ['Beyoncé', ['Lemonade']],
    ['cafe', ['Re']],
  ])('finds "%s" by artist or title, whatever the case and accents', async (query, found) => {
    open();
    await userEvent.type(search(), query);
    expect(titles()).toEqual(found);
  });

  it('filters by one genre at a time, with All to lift it', async () => {
    open();
    const group = screen.getByRole('group', {name: 'Genre'});
    expect(within(group).getAllByRole('radio')).toHaveLength(GENRES.length + 1);
    expect(chip('All')).toBeChecked();

    await userEvent.click(chip('Rock'));
    expect(titles()).toEqual(['Night Ferry', 'Re']);
    await userEvent.click(chip('Shellac 78s'));
    expect(titles()).toEqual(['Harbour Stomp']);

    await userEvent.click(chip('Rock'));
    await userEvent.type(search(), 'ferry');
    expect(titles()).toEqual(['Night Ferry']);

    await userEvent.clear(search());
    await userEvent.click(chip('All'));
    expect(titles()).toHaveLength(SAMPLE_CATALOG.length);
  });

  it('keeps the genres to one row that scrolls on a small screen', () => {
    open();
    expect(screen.getByRole('group', {name: 'Genre'})).toHaveAttribute('data-scroll', 'true');
  });

  it('leaves other choices to wrap, unless they ask to scroll', () => {
    render(
      <Choices legend="Size" value="s" options={[{value: 's', label: 'S'}]} onChoose={() => {}} />,
    );
    expect(screen.getByRole('group', {name: 'Size'})).not.toHaveAttribute('data-scroll');
  });

  it('picks the chosen record and closes', async () => {
    const actions = open();
    await userEvent.click(record(/Lemonade/));
    expect(actions.pick).toHaveBeenCalledExactlyOnceWith('beyonce-lemonade');
    expect(actions.setPanel).toHaveBeenCalledExactlyOnceWith('none');
  });

  it('says so when nothing matches', async () => {
    open();
    expect(screen.queryByText('No records match.')).not.toBeInTheDocument();
    await userEvent.type(search(), 'zzzz');
    expect(screen.getByText('No records match.')).toBeInTheDocument();
    expect(titles()).toEqual([]);
  });

  it('badges the 78s only', () => {
    open();
    expect(screen.getAllByText('78')).toHaveLength(1);
    expect(within(record(/Harbour Stomp/)).getByText('78')).toBeInTheDocument();
  });

  it('moves between the records with the arrow keys', async () => {
    open();
    record(/Quiet Hours/).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(record(/Night Ferry/)).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(record(/Small Weather/)).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}');
    expect(record(/Quiet Hours/)).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(record(/Harbour Stomp/)).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(record(/Quiet Hours/)).toHaveFocus();
    // Alt and an arrow is the browser's Back and Forward.
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(record(/Quiet Hours/)).toHaveFocus();
  });
});
