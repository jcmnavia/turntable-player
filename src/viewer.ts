// The model viewer is completed with the world core (task T9).
// `/viewer.html?part=<name>&look=<id>` shows one entry of any `*.viewer.ts` file.
import type {ViewerParts} from './world/types';

const modules = import.meta.glob<{parts: ViewerParts}>('./**/*.viewer.ts');

export async function findPart(name: string) {
  for (const load of Object.values(modules)) {
    const {parts} = await load();
    if (parts[name]) return parts[name];
  }
  return null;
}

export async function listParts(): Promise<string[]> {
  const names: string[] = [];
  for (const load of Object.values(modules)) names.push(...Object.keys((await load()).parts));
  return names.sort();
}
