import {Quaternion, Vector3, type Scene} from 'three/webgpu';
import type {Sfx} from '../audio/types';
import type {CatalogRecord} from '../data/types';
import {DECK, FORMATS, omegaOf, surfaceY} from '../sim/constants';
import type {DeckCommand, DeckState, LoadedRecord} from '../sim/types';
import type {StationId} from '../state/types';
import {ease, pose, type Pose, type Tweens} from '../world/choreo/tween';
import {detach, reattach, restHeight, type Slot} from '../world/records/crates';
import type {DiscModel} from '../world/records/disc';
import {DustSpecks} from '../world/records/dust';
import {OUT, SHOWN} from '../world/records/handover';
import type {JacketModel} from '../world/records/jacket';
import {LAYOUT} from '../world/types';
import type {Stage} from './stage';

/** What the record handling needs from the rest of the app. */
export interface RecordsHost {
  scene: Scene;
  tweens: Tweens;
  stage: Stage;
  /** The deck's state, to read. */
  deck: DeckState;
  /** A finger on the deck. */
  send(command: DeckCommand): void;
  goTo(station: StationId): void;
  sfx: Sfx;
  /** Dust on a record side right now, 0..1. */
  dustOf(recordId: string, side: number): number;
  /** A side has landed on the platter: get its music ready. */
  sideSeated(record: CatalogRecord, side: number): void;
  /** The record left the platter. */
  sideLifted(record: CatalogRecord, side: number): void;
  /** Something the interface shows has changed. */
  changed(): void;
  toast(text: string): void;
}

interface Held {
  record: CatalogRecord;
  jacket: JacketModel;
  slot: Slot;
  back: boolean;
}

interface Playing {
  record: CatalogRecord;
  jacket: JacketModel;
  slot: Slot;
  disc: DiscModel;
  side: number;
  specks: DustSpecks;
}

/** How many times faster a hurried hand-over runs. */
const RUSH = 6;

const cratesX = (LAYOUT.crates[0].x + LAYOUT.crates[1].x) / 2;
const spindle = {
  x: LAYOUT.deck.x + DECK.spindle.x,
  y: LAYOUT.deck.y,
  z: LAYOUT.deck.z + DECK.spindle.z,
};

/** The jacket held up to the camera at the `jacket` station. */
const HAND = (back: boolean): Pose =>
  pose(cratesX + 0.1, 0.5, 0.5, -0.04, back ? Math.PI - 0.14 : 0.14, 0);
/** Standing on the wall ledge while its record plays. */
const onLedge = (jacket: JacketModel): Pose =>
  pose(
    LAYOUT.ledge.x,
    LAYOUT.ledge.y + jacket.size / 2 + 0.002,
    LAYOUT.wallZ + 0.03 + jacket.size * 0.05,
    -0.1,
    0,
    0,
  );

const FLAT_UP = new Quaternion();
const FLAT_DOWN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);

/**
 * The hands on the records: out of the crate, turned over, out of the sleeve, onto the platter,
 * flipped, and all the way back. Every method is one uninterrupted motion, which `hurry` can
 * only quicken; the caller runs them one at a time (see `createHands`).
 */
export class Records {
  held: Held | null = null;
  playing: Playing | null = null;
  /** True while the view is on a hand-over. */
  shot = false;

  constructor(private readonly host: RecordsHost) {}

  /** Runs the rest of a hand-over at `RUSH` times the speed. Without one it does nothing. */
  hurry(): void {
    if (this.shot) this.host.tweens.rush = RUSH;
  }

  /** The view goes to the hand-over. */
  private enter(): void {
    this.shot = true;
    this.host.changed();
    this.host.goTo('handover');
  }

  /** The view leaves the hand-over, and the hands are back at their own pace. */
  private leave(station: StationId): void {
    this.shot = false;
    this.host.tweens.rush = 1;
    this.host.changed();
    this.host.goTo(station);
  }

  /** Out of the crate and up to the camera. */
  async pick(recordId: string): Promise<void> {
    const {host} = this;
    const {riffle} = host.stage;
    if (this.playing?.record.id === recordId) {
      host.toast('That record is on the platter.');
      host.goTo('deck');
      return;
    }
    if (this.held) {
      if (this.held.record.id === recordId) return;
      await this.putBack();
    }
    const slot = riffle.open(recordId);
    if (!slot?.jacket || slot.empty) return;
    host.goTo('crate');
    await host.tweens.wait(0.35);

    const jacket = detach(slot, host.scene);
    if (!jacket) return;
    host.sfx.sleeve();
    const up = {position: jacket.root.position.clone(), quaternion: jacket.root.quaternion.clone()};
    up.position.y += jacket.size + 0.04;
    await host.tweens.move(jacket.root, up, 0.42, {easing: ease.out});
    jacket.prepare();
    this.held = {record: jacket.record, jacket, slot, back: false};
    host.changed();
    host.goTo('jacket');
    await host.tweens.move(jacket.root, HAND(false), 0.7, {lift: 0.06});
  }

  /** Front to back, or back to front. */
  async turn(): Promise<void> {
    const held = this.held;
    if (!held) return;
    held.back = !held.back;
    this.host.changed();
    await this.host.tweens.move(held.jacket.root, HAND(held.back), 0.55, {lift: 0.02});
  }

  /** From the hand back into its place in the crate. */
  async putBack(): Promise<void> {
    const held = this.held;
    if (!held) return;
    this.held = null;
    this.host.changed();
    this.host.goTo('crate');
    await this.home(held.jacket, held.slot);
  }

  /** Slides a jacket down into its slot. */
  private async home(jacket: JacketModel, slot: Slot): Promise<void> {
    const {tweens, stage, sfx} = this.host;
    stage.riffle.open(jacket.record.id);
    reattach(slot);
    const rest = restHeight(jacket);
    await tweens.move(jacket.root, pose(0, rest + jacket.size + 0.04, 0), 0.6, {lift: 0.05});
    sfx.sleeve();
    await tweens.move(jacket.root, pose(0, rest, 0), 0.38, {easing: ease.in});
  }

  /**
   * Plays a side: from the jacket in the hand, or by flipping (or restarting) the record on
   * the platter.
   */
  async playSide(side: number): Promise<void> {
    const {host} = this;
    if (this.held) {
      const held = this.held;
      if (side >= held.record.sides.length || held.record.sides[side].tracks.length === 0) {
        host.toast('That side is empty.');
        return;
      }
      if (this.playing) await this.putAway({shown: false});
      this.held = null;
      host.changed();
      await this.unsleeve(held, side);
      await this.autoplay();
      return;
    }
    const playing = this.playing;
    if (!playing) return;
    if (side >= playing.record.sides.length || playing.record.sides[side].tracks.length === 0) {
      host.toast('That side is empty.');
      return;
    }
    host.goTo('deck');
    if (side !== playing.side) await this.flip(side);
    await this.autoplay();
  }

  /** Resolves once the deck has taken up everything sent to it so far. */
  private heard(): Promise<void> {
    const {deck, tweens} = this.host;
    const sent = deck.time;
    return tweens.until(() => deck.time > sent, 1);
  }

  /** Brings the arm home and waits for it. */
  async armHome(): Promise<void> {
    const {host} = this;
    // The needle may have been sent to a track a moment ago: the deck has to hear of that first.
    await this.heard();
    if (!host.deck.arm.onRest) {
      host.send({type: 'armReturn'});
      await host.tweens.until(() => host.deck.arm.onRest, 6);
    }
  }

  /** Opens the dust cover and waits until it is out of the way. */
  async openCover(): Promise<void> {
    const {host} = this;
    if (!host.deck.cover.open) host.send({type: 'cover', open: true});
    await host.tweens.until(() => host.deck.cover.x > 0.8, 3);
  }

  private loaded(record: CatalogRecord, jacket: JacketModel, side: number): LoadedRecord {
    return {
      id: record.id,
      side,
      format: record.format,
      layout: jacket.layouts[side],
      sealed: record.source.kind === 'spotify',
      dust: this.host.dustOf(record.id, side),
    };
  }

  /** Where the centre of a record's underside is when it lies on the platter. */
  private seatY(): number {
    return spindle.y + surfaceY(null);
  }

  /** Lays the record on the platter with `side` up, and tells the deck. */
  private async land(
    disc: DiscModel,
    record: CatalogRecord,
    jacket: JacketModel,
    side: number,
  ): Promise<DustSpecks> {
    const {host} = this;
    const thickness = FORMATS[record.format].thickness;
    const up = side === 0;
    const y = this.seatY() + (up ? 0 : thickness);
    const facing = up ? FLAT_UP : FLAT_DOWN;
    await host.tweens.move(
      disc.root,
      {position: new Vector3(spindle.x, y + 0.085, spindle.z), quaternion: facing},
      0.75,
      {lift: 0.05},
    );
    await host.tweens.move(
      disc.root,
      {position: new Vector3(spindle.x, y, spindle.z), quaternion: facing},
      0.42,
      {easing: ease.in},
    );
    host.stage.deck.seat.attach(disc.root);
    disc.root.position.set(0, up ? 0 : thickness, 0);
    disc.root.rotation.set(up ? 0 : Math.PI, 0, 0);
    host.stage.deckView.bump(0.5);
    host.sfx.thump(0.25);

    const specks = new DustSpecks(host.stage.ctx, record.id, side, record.format);
    if (!up) {
      specks.mesh.rotation.x = Math.PI;
      specks.mesh.position.y = -0.00012;
    }
    disc.root.add(specks.mesh);
    host.send({type: 'place', record: this.loaded(record, jacket, side)});
    host.sideSeated(record, side);
    return specks;
  }

  /**
   * Out of the sleeve and onto the platter, in a hand-over shot; then the jacket goes to the
   * ledge.
   */
  private async unsleeve(held: Held, side: number): Promise<void> {
    const {host} = this;
    const {jacket, record, slot} = held;
    const {tweens} = host;
    try {
      this.enter();
      await this.armHome();
      void this.openCover();
      await tweens.move(jacket.root, SHOWN, 1.0, {lift: 0.08});

      const disc = jacket.prepare();
      const inner = jacket.inner;
      host.sfx.sleeve();
      if (inner) {
        inner.visible = true;
        await tweens.run(0.8, (t) => (inner.position.x = t * OUT.sleeve), ease.out);
        await tweens.wait(0.15);
      }
      const slideFrom = disc.root.position.x;
      const slide = inner ? OUT.record : OUT.bare;
      await tweens.run(
        inner ? 0.75 : 0.9,
        (t) => (disc.root.position.x = slideFrom + t * slide),
        ease.inOut,
      );
      host.scene.attach(disc.root);
      if (inner) {
        void tweens
          .run(0.45, (t) => (inner.position.x = (1 - t) * OUT.sleeve), ease.inOut)
          .then(() => (inner.visible = false));
      }
      // Turned to the light.
      const at = disc.root.position;
      await tweens.move(
        disc.root,
        pose(at.x, at.y + 0.02, at.z, Math.PI / 2 - 0.3, -0.15, 0),
        0.45,
      );
      await this.openCover();

      const specks = await this.land(disc, record, jacket, side);
      this.playing = {record, jacket, slot, disc, side, specks};
      this.leave('deck');
      await tweens.move(jacket.root, onLedge(jacket), 0.9, {lift: 0.12});
    } finally {
      if (this.shot) this.leave('deck');
    }
  }

  /** Lifts the record off the platter, clear of the spindle. */
  private async lift(playing: Playing): Promise<void> {
    const {host} = this;
    await this.armHome();
    await this.openCover();
    // A record is not taken off a turning platter.
    if (host.deck.motor) host.send({type: 'startStop'});
    await host.tweens.until(() => Math.abs(host.deck.platter.omega) < 0.05, 10);
    host.send({type: 'remove'});
    host.sideLifted(playing.record, playing.side);
    playing.specks.mesh.removeFromParent();
    host.scene.attach(playing.disc.root);
    const up = {
      position: playing.disc.root.position.clone(),
      quaternion: playing.disc.root.quaternion.clone(),
    };
    up.position.y += 0.1;
    await host.tweens.move(playing.disc.root, up, 0.45, {easing: ease.out});
  }

  /** Turns the record on the platter over. */
  private async flip(side: number): Promise<void> {
    const playing = this.playing;
    if (!playing) return;
    const {host} = this;
    await this.lift(playing);
    playing.side = side;
    playing.specks = await this.land(playing.disc, playing.record, playing.jacket, side);
    host.changed();
  }

  /**
   * Off the platter, into its sleeve, back into the crate: in a hand-over shot, or, with `shown`
   * false, on the way to another record, seen from the deck.
   */
  async putAway(options: {shown?: boolean} = {}): Promise<void> {
    const playing = this.playing;
    if (!playing) return;
    const {shown = true} = options;
    const {host} = this;
    const {tweens} = host;
    const {jacket, disc, slot} = playing;
    try {
      if (shown) this.enter();
      else host.goTo('deck');
      // The jacket comes down from the ledge while the record comes off the platter.
      const arriving = tweens.move(jacket.root, SHOWN, 0.9, {lift: 0.1});
      await this.lift(playing);
      this.playing = null;
      host.changed();
      await arriving;

      const inner = jacket.inner;
      const holder = inner ?? jacket.root;
      if (inner) {
        inner.visible = true;
        await tweens.run(0.5, (t) => (inner.position.x = t * OUT.sleeve), ease.out);
      }
      // The record meets its sleeve: upright in the sleeve's plane, side A to the front.
      holder.attach(disc.root);
      const thickness = FORMATS[playing.record.format].thickness;
      const travel = inner ? OUT.record : OUT.bare;
      const mouth = pose(travel, 0, -thickness / 2, Math.PI / 2, 0, 0);
      await tweens.move(disc.root, mouth, 0.8, {lift: 0.03});
      host.sfx.sleeve();
      await tweens.move(disc.root, pose(0, 0, -thickness / 2, Math.PI / 2, 0, 0), 0.6, {
        easing: ease.inOut,
      });
      if (inner) {
        await tweens.run(0.5, (t) => (inner.position.x = (1 - t) * OUT.sleeve), ease.inOut);
        inner.visible = false;
      }
      if (shown) this.leave('crate');
      await this.home(jacket, slot);
    } finally {
      if (this.shot) this.leave('crate');
    }
  }

  /** Power, motor up to speed, and the needle at the start of `band`. */
  async autoplay(band = 0): Promise<void> {
    const {host} = this;
    const {deck} = host;
    // The record may have landed this very frame: let the deck hear of it first.
    await host.tweens.until(() => deck.record !== null, 0.5);
    if (!deck.record) return;
    await this.openCover();
    if (!deck.power) host.send({type: 'power'});
    if (!deck.motor) host.send({type: 'startStop'});
    await host.tweens.until(
      () => Math.abs(deck.platter.omega - omegaOf(deck.speed, deck.pitch)) < 0.03,
      4,
    );
    host.send({type: 'armTo', band, lower: true});
  }
}
