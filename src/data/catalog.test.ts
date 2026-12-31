import {describe, expect, it} from 'vitest';
import {validate} from '../../scripts/lib/validate';
import {catalog} from './catalog';

describe('the committed catalogue', () => {
  const {records} = catalog;

  it('has records and nothing wrong with them', () => {
    expect(records.length).toBeGreaterThan(0);
    expect(validate(catalog)).toEqual([]);
  });

  it('names every record with its own URL-safe id', () => {
    const ids = records.map((record) => record.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('has a whole Spotify album id on every Spotify record', () => {
    for (const {source} of records) {
      if (source.kind === 'spotify') expect(source.albumId).toMatch(/^[A-Za-z0-9]{22}$/);
    }
  });
});
