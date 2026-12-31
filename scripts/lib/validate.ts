import type {Catalog, CatalogRecord, Pressing} from '../../src/data/types';

const COLOUR = /^#[0-9a-f]{6}$/i;
/**
 * What every house recording's licence has to say: the rule the project plays them under, and
 * what the player's card says of them in short.
 */
const HOUSE_LICENCE = 'public domain in the United States';

const allows = (licence: string): boolean =>
  licence.toLowerCase().includes(HOUSE_LICENCE.toLowerCase());

/** What is wrong with what a record says it is pressed in. */
function pressingProblems({name, color, pattern, second, clear}: Pressing): string[] {
  const problems: string[] = [];
  if (!name.trim()) problems.push('its pressing has no name');
  if (!COLOUR.test(color)) problems.push('the colour of its pressing is not #rrggbb');
  if (pattern === 'plain') {
    if (second !== undefined) problems.push('its pressing is plain and has a second colour');
  } else if (second === undefined) {
    problems.push(`its pressing is a ${pattern} without a second colour`);
  } else if (!COLOUR.test(second)) {
    problems.push('the second colour of its pressing is not #rrggbb');
  }
  if (clear !== undefined && !(clear >= 0 && clear <= 1)) {
    problems.push('how clear its pressing is has to be from 0 to 1');
  }
  return problems;
}

function recordProblems({sides, source, cover, format, pressing}: CatalogRecord): string[] {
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
  if (pressing) {
    if (format === 'shellac10') problems.push('a 78 is shellac and has no pressing');
    else problems.push(...pressingProblems(pressing));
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
