import type {Object3D} from 'three/webgpu';
import type {CatalogRecord} from '../data/types';
import type {StationId} from '../state/types';
import type {Handlers, Hit} from '../world/interaction';
import type {CratesModel, Riffle} from '../world/records/crates';

/** Pixels a finger slides over a crate to flip one record. */
const FLIP_EVERY = 16;
/** How long a crate stays open after the mouse has left it, in milliseconds. */
const LINGER = 1400;

/** What flipping through the crates needs from the rest of the app. */
export interface CrateHost {
  crates: CratesModel;
  riffle: Riffle;
  /** Makes a part answer the pointer. */
  add(object: Object3D, handlers: Handlers): void;
  /** The last pointer to act was a finger or a pen, not a mouse. */
  touch(): boolean;
  /** The hands are moving a record. */
  busy(): boolean;
  /** A jacket is in the hand. */
  held(): boolean;
  station(): StationId;
  goTo(station: StationId): void;
  /** Pulls a record out of its crate. */
  pick(recordId: string): void;
}

export interface CrateHands {
  /** The record whose cover shows in the crate last flipped through, if one shows. */
  showing(): CatalogRecord | null;
  /** Shuts the crates that nothing keeps open. Call when the view changes or the hands come free. */
  review(): void;
}

/**
 * Flipping through the crates. The sleeve under a hovering pointer shows its cover; a click
 * or a tap on the cover that shows pulls it out, on another sleeve it opens the crate there;
 * a finger flips a record for every bit it slides.
 *
 * A crate, once open, stays open while one of these holds (`review`): the pointer is within
 * it, a jacket is in the hand, the hands are moving a record, or a finger opened it by
 * touching it and the view is still on the crates. Otherwise it falls shut: a moment after
 * the pointer has left it, when the view changes, or when the hands come free.
 */
export function wireCrates(host: CrateHost): CrateHands {
  const {crates, riffle} = host;
  /** The crate last flipped through. */
  let last: number | null = null;
  /** Per crate: the pointer is on it, or in the room round it. */
  const within = [false, false];
  /** Per crate: a finger or a pen opened it by touching it. Nothing hovers there afterwards. */
  const byContact = [false, false];
  const lingering = [0, 0];

  const review = (crate: number): void => {
    if (within[crate] || host.held() || host.busy()) return;
    const station = host.station();
    if (byContact[crate] && (station === 'crate' || station === 'jacket')) return;
    riffle.close(crate);
    byContact[crate] = false;
  };

  crates.holders.forEach((holder, crate) => {
    const enter = (): void => {
      within[crate] = true;
      clearTimeout(lingering[crate]);
    };
    const leave = (): void => {
      within[crate] = false;
      clearTimeout(lingering[crate]);
      lingering[crate] = Number(setTimeout(() => review(crate), LINGER));
    };
    /** Opens the crate at the sleeve the pointer is on: touching it (`contact`), or over it. */
    const flipTo = (hit: Hit, contact: boolean): void => {
      const slot = crates.slotOf(hit.object);
      if (!slot) return;
      riffle.focusOn(slot);
      last = crate;
      byContact[crate] = contact && host.touch();
    };
    /** A sleeve still falling out of the way is not what a pointer passing over it is after. */
    const passing = (hit: Hit): boolean => {
      const slot = crates.slotOf(hit.object);
      return slot !== null && riffle.moving(slot);
    };

    // The room round the crate: a tab or a sleeve moves away from under a still pointer when
    // the crate opens there, and the crate must not fall shut for that.
    host.add(crates.targets[crate]!, {
      name: '',
      plain: true,
      yields: true,
      cursor: 'default',
      hoverMove: enter,
      hoverEnd: leave,
    });

    host.add(holder, {
      // The record that shows is named from `showing`, also once the pointer has gone.
      name: '',
      plain: true,
      hoverMove(hit) {
        enter();
        if (!passing(hit)) flipTo(hit, false);
      },
      hoverEnd: leave,
      dragStart(hit) {
        enter();
        if (riffle.focused(crate) === null) flipTo(hit, true);
      },
      drag(drag) {
        enter();
        if (host.touch()) {
          // A finger hides what it is on: it flips a record for every bit it slides.
          riffle.step(crate, -drag.dy / FLIP_EVERY);
          last = crate;
          byContact[crate] = true;
          return;
        }
        const hit = drag.pick();
        if (hit && !passing(hit)) flipTo(hit, false);
      },
      click(hit) {
        // With a record in the hands' way, a stray tap on the crates behind is not a pick.
        if (host.busy()) return;
        const slot = crates.slotOf(hit.object);
        // The sleeve that shows comes out, also while it is still coming to rest.
        if (slot?.recordId && slot === riffle.focused(crate)) {
          host.pick(slot.recordId);
          return;
        }
        flipTo(hit, true);
        if (host.station() !== 'crate') host.goTo('crate');
      },
    });
  });

  return {
    showing: () => (last === null ? null : (riffle.opened(last)?.jacket?.record ?? null)),
    review: () => crates.holders.forEach((_, crate) => review(crate)),
  };
}
