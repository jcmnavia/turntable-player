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
  /** The last pointer to act was a finger or a pen: it is on nothing once it lifts. */
  touch(): boolean;
  /** The hands are moving a record. */
  busy(): boolean;
  /** A jacket is in the hand. */
  held(): boolean;
  station(): StationId;
  goTo(station: StationId): void;
  /** Pulls a record out of its crate. */
  pick(recordId: string): void;
  /** The record whose sleeve the pointer has just opened a crate at. */
  pointed(record: CatalogRecord | null): void;
}

export interface CrateHands {
  /** The record whose cover shows in the crate last flipped through, if it is open. */
  showing(): CatalogRecord | null;
  /** Shuts the crates that nothing keeps open. Call when the view changes or the hands come free. */
  review(): void;
}

/**
 * Flipping through the crates. The sleeve under a mouse shows its cover; a click or a tap on
 * the cover that shows pulls it out, on another sleeve it opens the crate there; a finger
 * flips a record for every bit it slides.
 *
 * A crate, once open, stays open while one of these holds (`review`): the pointer is within
 * it, a jacket is in the hand, the hands are moving a record, or a finger opened it and the
 * view is still on the crates. Otherwise it falls shut: a moment after a mouse has left it,
 * when the view changes, or when the hands come free.
 */
export function wireCrates(host: CrateHost): CrateHands {
  const {crates, riffle} = host;
  /** The crate last flipped through. */
  let last: number | null = null;
  /** Per crate: the pointer is on it, or in the room round it. */
  const within = [false, false];
  /** Per crate: a finger opened it. No pointer stays over it; the view keeps it open. */
  const byFinger = [false, false];
  const lingering = [0, 0];

  const review = (crate: number): void => {
    if (within[crate] || host.held() || host.busy()) return;
    const station = host.station();
    if (byFinger[crate] && (station === 'crate' || station === 'jacket')) return;
    riffle.close(crate);
    byFinger[crate] = false;
  };

  crates.holders.forEach((holder, crate) => {
    const enter = (): void => {
      within[crate] = true;
      clearTimeout(lingering[crate]);
    };
    const leave = (): void => {
      within[crate] = false;
      clearTimeout(lingering[crate]);
      // A finger that lifts has not gone anywhere: the view it is in decides (see `review`).
      if (!host.touch()) lingering[crate] = Number(setTimeout(() => review(crate), LINGER));
    };
    /** The crate is being flipped through, by a mouse or a finger. */
    const touched = (): void => {
      last = crate;
      byFinger[crate] = host.touch();
    };
    /** Opens the crate at the sleeve the pointer is on. */
    const flipTo = (hit: Hit): void => {
      const slot = crates.slotOf(hit.object);
      // A sleeve still falling out of the way is not what the pointer is after.
      if (!slot || riffle.moving(slot)) return;
      riffle.focusOn(slot);
      touched();
      host.pointed(riffle.focused(crate)?.jacket?.record ?? null);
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
      // The hint line names the record that shows, also once the pointer has gone.
      name: '',
      plain: true,
      hoverMove(hit) {
        enter();
        flipTo(hit);
      },
      hoverEnd: leave,
      dragStart(hit) {
        enter();
        if (riffle.focused(crate) === null) flipTo(hit);
      },
      drag(drag) {
        enter();
        if (host.touch()) {
          // A finger hides what it is on: it flips a record for every bit it slides.
          riffle.step(crate, -drag.dy / FLIP_EVERY);
          touched();
          return;
        }
        const hit = drag.pick();
        if (hit) flipTo(hit);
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
        flipTo(hit);
        if (host.station() !== 'crate') host.goTo('crate');
      },
    });
  });

  return {
    showing: () => (last === null ? null : (riffle.focused(last)?.jacket?.record ?? null)),
    review: () => crates.holders.forEach((_, crate) => review(crate)),
  };
}
