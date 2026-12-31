import type {Catalog, CatalogRecord} from '../../src/data/types';

const COLOUR = /^#[0-9a-f]{6}$/i;
/**
 * What every house recording's licence has to say: the rule the project plays them under, and
 * what the player's card says of them in short.
 */
const HOUSE_LICENCE = 'public domain in the United States';

const allows = (licence: string): boolean =>
  licence.toLowerCase().includes(HOUSE_LICENCE.toLowerCase());

function recordProblems({sides, source, cover}: CatalogRecord): string[] {
  const problems: string[] = [];
  if (sides.length !== 2) problems.push(`number of sides is ${sides.length}, not 2`);
  if (source.kind === 'spotify' && !sides[0]?.tracks.length) problems.push('no track on side A');
  if (source.kind === 'house' && !allows(source.licence)) {
    problems.push(`its licence does not say "${HOUSE_LICENCE}"`);
  }
  for (const track of sides.flatMap((side) => side.tracks)) {
    if (source.kind === 'spotify' && !track.spotifyUri) {
      problems.push(`"${track.title}" has no spotifyUri`);
    }
    if (source.kind === 'house' && !track.url) problems.push(`"${track.title}" has no url`);
    if (source.kind === 'house' && track.licence !== undefined && !allows(track.licence)) {
      problems.push(`the licence of "${track.title}" does not say "${HOUSE_LICENCE}"`);
    }
    if (!(track.duration > 20)) problems.push(`"${track.title}" lasts 20 s or less`);
  }
  if (cover.palette.length !== 3 || !cover.palette.every((colour) => COLOUR.test(colour))) {
    problems.push('palette is not three #rrggbb colours');
  }
  return problems;
}

/** What is wrong with a catalogue, one line a problem. Empty when nothing is. */
export function validate({records}: Catalog): string[] {
  const seen = new Set<string>();
  return records.flatMap((record) => {
    const problems = recordProblems(record);
    if (seen.has(record.id)) problems.unshift('duplicate id');
    seen.add(record.id);
    return problems.map((problem) => `${record.id}: ${problem}`);
  });
}
