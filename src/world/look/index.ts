import type {LookId} from '../types';
import {createNightLook} from './night';
import {createStudioLook} from './studio';
import {createToonLook} from './toon';
import type {FullLook} from './types';

const makers: Partial<Record<LookId, () => FullLook>> = {
  studio: createStudioLook,
  toon: createToonLook,
  night: createNightLook,
};

/** Looks are created once and keep their materials. An unknown or unbuilt id gives Studio. */
const made = new Map<LookId, FullLook>();

export function getLook(id: LookId): FullLook {
  const known: LookId = makers[id] ? id : 'studio';
  let look = made.get(known);
  if (!look) {
    look = (makers[known] ?? createStudioLook)();
    made.set(known, look);
  }
  return look;
}

/** Registers a look built in another file (toon.ts, night.ts). */
export function registerLook(id: LookId, maker: () => FullLook): void {
  makers[id] = maker;
  made.delete(id);
}
