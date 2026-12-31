import {Quaternion, Vector3} from 'three/webgpu';
import {createAudioEngine} from '../audio/engine';
import {createSpotifySource} from '../audio/sources/spotify';
import type {MusicSource, SourceEvent} from '../audio/types';
import {catalog} from '../data/catalog';
import type {CatalogRecord} from '../data/types';
import {DECK, FORMATS, omegaOf, STYLI, surfaceY} from '../sim/constants';
import {command, createDeck, stepDeck} from '../sim/deck';
import {crackleLevel} from '../sim/dust';
import {locate} from '../sim/groove';
import {damp} from '../sim/springs';
import {radiusAtYaw, yawTowards} from '../sim/tonearm';
import type {DeckCommand, DeckEvent, SourceFeed, Speed, StylusId} from '../sim/types';
import {bindActions, useApp} from '../state/store';
import type {
  AppActions,
  DeckSnapshot,
  Hint,
  NowPlaying,
  Quality,
  SpotifyStatus,
  StationId,
} from '../state/types';
import {ease, pose, Tweens} from '../world/choreo/tween';
import {BRISTLE} from '../world/deck/brush';
import {xToPitch} from '../world/deck/model';
import type {Hit} from '../world/interaction';
import type {Slot} from '../world/records/crates';
import {LAYOUT} from '../world/types';
import {World} from '../world/World';
import {measureClearance} from './clearance';
import {createHands} from './hands';
import {Records} from './records';
import {buildStage} from './stage';
import {dustOf, loadSaved, save, setDust} from './storage';

const TURN = Math.PI * 2;
/** Pixels a finger slides over a crate to flip one record. */
const FLIP_EVERY = 16;

declare global {
  interface Window {
    /** Development and tests only: a way to look inside and push buttons. */
    __tt?: unknown;
  }
}

function firstQuality(): Quality {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const memory = (navigator as Navigator & {deviceMemory?: number}).deviceMemory ?? 8;
  return coarse || memory <= 4 ? 'medium' : 'high';
}

/** Starts the whole app on `canvas`. Resolves when the room is loaded and waiting for the first click. */
export async function startApp(canvas: HTMLCanvasElement): Promise<void> {
  const set = useApp.setState;
  const get = useApp.getState;
  const saved = loadSaved(localStorage);
  const persist = (): void => save(localStorage, saved);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const records: CatalogRecord[] = catalog.records;

  set({
    look: saved.look,
    volume: saved.volume,
    muted: saved.muted,
    lampOn: saved.lamp,
    autoQuality: saved.quality === 'auto',
    quality: saved.quality === 'auto' ? firstQuality() : saved.quality,
    reducedMotion,
    catalog: records,
    progress: 0.15,
  });

  let world: World;
  try {
    world = await World.create({
      canvas,
      look: saved.look,
      quality: get().quality,
      reducedMotion,
    });
  } catch {
    set({phase: 'unsupported'});
    return;
  }
  set({progress: 0.45});

  const stage = buildStage(world, records);
  const tweens = new Tweens((callback) => world.onFrame((dt) => callback(dt)));
  set({progress: 0.8});

  // ---- the deck ----------------------------------------------------------------------------

  const deck = createDeck();
  deck.stylus = saved.stylus;
  const queue: DeckCommand[] = [];
  const send = (cmd: DeckCommand): void => void queue.push(cmd);

  // ---- sound -------------------------------------------------------------------------------

  const engine = createAudioEngine();
  engine.setVolume(saved.volume);
  engine.setMuted(saved.muted);
  const spotify = createSpotifySource();

  /** The source of the record on the platter. */
  let source: MusicSource | null = null;
  /** What we last asked the source to play, and whether it has finished it. */
  let engaged: {band: number; fraction: number; at: number; ended: boolean} | null = null;
  let spotifyStatus: SpotifyStatus = 'idle';
  let duckUntil = 0;

  const setSpotify = (status: SpotifyStatus): void => {
    spotifyStatus = status;
    set({spotify: status});
  };

  /** Says something for a few seconds; with `lasts` 0, until it is dismissed. Returns its id. */
  const toast = (text: string, tone: 'info' | 'warn' = 'info', lasts = 4600): number => {
    const id = Date.now() + Math.random();
    set({toasts: [...get().toasts, {id, text, tone}]});
    if (lasts > 0) window.setTimeout(() => actions.dismissToast(id), lasts);
    return id;
  };

  /**
   * A new look or quality can take the graphics card seconds the first time, with the picture
   * standing still: past a third of a second, say what is going on until it is there.
   */
  const whileGettingReady = (ready: Promise<void>, text: string): void => {
    let note = 0;
    const slow = window.setTimeout(() => (note = toast(text, 'info', 0)), 350);
    void ready.finally(() => {
      window.clearTimeout(slow);
      if (note) actions.dismissToast(note);
    });
  };

  let refusalTimer = 0;
  const refuse = (reason: NonNullable<ReturnType<typeof get>['refusal']>): void => {
    set({refusal: reason});
    window.clearTimeout(refusalTimer);
    refusalTimer = window.setTimeout(() => set({refusal: null}), 3800);
  };

  function engage(band: number, fraction: number): void {
    if (!source) return;
    engaged = {band, fraction, at: deck.time, ended: false};
    if (source.kind === 'spotify') {
      // Our own effects stop before Spotify can sound: its content is never overlapped.
      const active = source;
      window.setTimeout(() => {
        if (engaged?.band !== band || source !== active) return;
        engine.sfx.setDucked(true);
        active.engage({track: band, fraction});
      }, 150);
    } else {
      source.engage({track: band, fraction});
    }
  }

  /** The needle is already down but the source could not start yet: ask again. */
  function resume(): void {
    const needle = deck.needle;
    if (needle.where === 'groove' && !engaged?.ended) engage(needle.band, needle.fraction);
  }

  function disengage(): void {
    engaged = null;
    source?.disengage();
    duckUntil = deck.time + 0.4;
  }

  const onSource =
    (kind: MusicSource['kind']) =>
    (event: SourceEvent): void => {
      if (source?.kind !== kind) return;
      switch (event.type) {
        case 'ended':
          if (engaged && event.track === engaged.band) engaged.ended = true;
          break;
        case 'external':
          // Someone used the card's own button: the deck follows.
          if (!event.playing) {
            send({type: 'cue', up: true});
          } else if (deck.arm.onRest) {
            const track = source.getTransport().track;
            hands.run(() => playFrom(track));
          } else {
            send({type: 'cue', up: false});
          }
          break;
        case 'blocked':
          setSpotify(event.reason === 'gesture' ? 'needsTap' : 'unavailable');
          break;
        case 'unblocked':
          setSpotify('ready');
          resume();
          break;
        case 'transport':
          break;
      }
    };
  engine.house.subscribe(onSource('house'));
  spotify.subscribe(onSource('spotify'));

  function mismatch(): boolean {
    return deck.record ? STYLI[deck.stylus].groove !== FORMATS[deck.record.format].groove : false;
  }

  function applyTone(): void {
    engine.setTone(STYLI[deck.stylus].tone, mismatch());
  }

  // ---- hands -------------------------------------------------------------------------------

  const hands = createHands((busy) => {
    set({busy});
    if (!busy) tidyCrates();
  });

  /** Away from the crates they fall shut, unless a sleeve is out or on its way back in. */
  const tidyCrates = (): void => {
    const {station} = get();
    if (station === 'crate' || station === 'jacket' || hand.held || hands.busy) return;
    stage.riffle.closeAll();
  };

  const goTo = (station: StationId): void => {
    world.rig.goTo(station);
    set({station});
    tidyCrates();
  };

  const recordsHost = {
    scene: world.scene,
    tweens,
    stage,
    deck,
    send,
    goTo,
    sfx: engine.sfx,
    dustOf: (id: string, side: number) => dustOf(saved, `${id}:${side}`, Date.now()),
    sideSeated(record: CatalogRecord, side: number) {
      const tracks = record.sides[side].tracks.map((track) => ({
        title: track.title,
        duration: track.duration,
        spotifyUri: track.spotifyUri,
        url: track.url,
      }));
      source = record.source.kind === 'spotify' ? spotify : engine.house;
      engaged = null;
      applyTone();
      if (source.kind === 'spotify') setSpotify('loading');
      const loading = source;
      source
        .load(tracks)
        .then(() => {
          if (source !== loading) return;
          if (loading.kind === 'spotify' && spotifyStatus === 'loading') setSpotify('ready');
          resume();
        })
        .catch(() => {
          if (source !== loading) return;
          if (loading.kind === 'spotify') setSpotify('unavailable');
          else toast('That recording could not be loaded.', 'warn');
        });
    },
    sideLifted(record: CatalogRecord, side: number) {
      if (deck.record) {
        setDust(saved, `${record.id}:${side}`, deck.record.dust, Date.now());
        persist();
      }
      disengage();
      source = null;
      setSpotify('idle');
    },
    changed() {
      const held = hand.held;
      const playing = hand.playing;
      set({
        inHand: held ? {recordId: held.record.id, back: held.back} : null,
        onPlatter: playing ? {recordId: playing.record.id, side: playing.side} : null,
      });
    },
    toast,
  };
  const hand = new Records(recordsHost);

  /** Power, motor, and the needle at the start of a band. */
  async function playFrom(band: number): Promise<void> {
    if (!deck.record) {
      refuse('noRecord');
      return;
    }
    await hand.autoplay(band);
  }

  /** The band the stylus is in or over; -1 when the arm is home. */
  const bandNow = (): number => {
    const {needle, record} = deck;
    if (needle.where === 'groove') return needle.band;
    if (needle.where === 'gap') return needle.next - 1;
    if (!record || deck.arm.onRest) return -1;
    const last = record.layout.bands.length - 1;
    if (needle.where === 'runOut') return last;
    const place = locate(record.layout, radiusAtYaw(deck.arm.yaw));
    if (place.zone === 'band') return place.band;
    if (place.zone === 'gap') return place.next - 1;
    return place.zone === 'runOut' || place.zone === 'label' ? last : -1;
  };

  async function swapTip(id: StylusId): Promise<void> {
    if (deck.stylus === id) return;
    const {tray, deckView} = stage;
    goTo('stylus');
    await hand.armHome();
    await hand.openCover();

    const fitted = stage.deck.styli[deck.stylus];
    const seat = {position: new Vector3(), quaternion: new Quaternion()};
    fitted.getWorldPosition(seat.position);
    fitted.getWorldQuaternion(seat.quaternion);
    const forward = new Vector3(0, -0.003, 0.016).applyQuaternion(seat.quaternion);
    const off = {position: seat.position.clone().add(forward), quaternion: seat.quaternion};

    // The old tip slides off and goes to its place in the tray.
    const old = tray.tips[deck.stylus];
    const oldPlace = tray.places[deck.stylus];
    world.scene.attach(old);
    old.position.copy(seat.position);
    old.quaternion.copy(seat.quaternion);
    old.visible = true;
    deckView.hideStylus = true;
    engine.sfx.tipSnap();
    await tweens.move(old, off, 0.28, {easing: ease.out});
    tray.root.attach(old);
    await tweens.move(old, pose(...oldPlace, 0, Math.PI, 0), 0.7, {lift: 0.05});

    // The new one comes over and clicks on.
    const fresh = tray.tips[id];
    const freshPlace = tray.places[id];
    world.scene.attach(fresh);
    await tweens.move(fresh, off, 0.75, {lift: 0.06});
    await tweens.move(fresh, seat, 0.24, {easing: ease.in});
    engine.sfx.tipSnap();
    send({type: 'stylus', id});
    await tweens.until(() => deck.stylus === id, 0.5);
    deckView.hideStylus = false;
    fresh.visible = false;
    tray.root.attach(fresh);
    fresh.position.set(...freshPlace);
    fresh.rotation.set(0, Math.PI, 0);
    if (deck.stylus !== id) return;
    deckView.rebalance();
    saved.stylus = id;
    persist();
  }

  async function brushRecord(): Promise<void> {
    if (!hand.playing || !deck.record) {
      refuse('noRecord');
      return;
    }
    goTo('deck');
    await hand.armHome();
    await hand.openCover();
    if (!deck.power) send({type: 'power'});
    if (!deck.motor) send({type: 'startStop'});
    await tweens.until(() => deck.platter.omega > 1, 4);

    const {brush, root, home} = stage.brush;
    const spec = FORMATS[deck.record.format];
    const x = LAYOUT.deck.x + DECK.spindle.x - (spec.labelRadius + spec.outerRadius) / 2;
    const y = LAYOUT.deck.y + surfaceY(deck.record.format);
    const z = LAYOUT.deck.z + DECK.spindle.z;
    world.scene.attach(brush);
    await tweens.move(brush, pose(x, y + 0.05, z), 0.8, {lift: 0.07});
    await tweens.move(brush, pose(x, y - BRISTLE * 0.12, z), 0.3, {easing: ease.in});
    send({type: 'brush', down: true});
    engine.sfx.brush(0.8);
    const from = deck.platter.angle;
    await tweens.until(() => deck.platter.angle - from > 2.2 * TURN, 9);
    send({type: 'brush', down: false});
    engine.sfx.brush(0);
    await tweens.move(brush, pose(x - 0.1, y + 0.02, z), 0.5, {easing: ease.out});
    root.attach(brush);
    await tweens.move(brush, pose(...home), 0.8, {lift: 0.07});
    if (deck.record && hand.playing) {
      setDust(
        saved,
        `${hand.playing.record.id}:${hand.playing.side}`,
        deck.record.dust,
        Date.now(),
      );
      persist();
    }
  }

  // ---- what the interface can ask for ------------------------------------------------------

  const openCoverFirst = (): void => {
    if (!deck.cover.open) send({type: 'cover', open: true});
  };

  const actions: AppActions = {
    enter() {
      void engine.unlock().catch(() => toast('Sound could not be started.', 'warn'));
      set({phase: 'entered'});
      goTo('overview');
      const wanted = new URLSearchParams(location.search).get('record');
      if (wanted && records.some((record) => record.id === wanted)) actions.pick(wanted);
    },
    goTo,
    setPanel: (panel) => set({panel}),

    power: () => send({type: 'power'}),
    startStop: () => send({type: 'startStop'}),
    setSpeed: (speed) => send({type: 'speed', speed}),
    setPitch: (pitch) => send({type: 'pitch', value: pitch}),
    cue() {
      openCoverFirst();
      send({type: 'cue'});
    },
    toBand: (band) => hands.run(() => playFrom(band)),
    nextBand() {
      const last = (deck.record?.layout.bands.length ?? 0) - 1;
      if (last < 0) return refuse('noRecord');
      hands.run(() => playFrom(Math.min(last, bandNow() + 1)));
    },
    previousBand() {
      if (!deck.record) return refuse('noRecord');
      hands.run(() => playFrom(Math.max(0, bandNow() - 1)));
    },
    returnArm: () => send({type: 'armReturn'}),
    toggleCover: () => send({type: 'cover'}),
    brush: () => hands.run(brushRecord),
    setStylus: (id) => hands.run(() => swapTip(id)),

    pick: (id) => hands.run(() => hand.pick(id)),
    turnJacket: () => hands.run(() => hand.turn()),
    putBack: () => hands.run(() => hand.putBack()),
    playSide: (side) => hands.run(() => hand.playSide(side)),
    putAway: () => hands.run(() => hand.putAway()),

    setVolume(volume) {
      saved.volume = Math.min(1, Math.max(0, volume));
      engine.setVolume(saved.volume);
      set({volume: saved.volume});
      persist();
    },
    setMuted(muted) {
      saved.muted = muted;
      engine.setMuted(muted);
      set({muted});
      persist();
      // The page has no say over Spotify's volume.
      if (muted && source?.kind === 'spotify') {
        toast("Mute silences the deck's own sounds. Spotify plays at your device's volume.");
      }
    },
    toggleLamp() {
      saved.lamp = !saved.lamp;
      set({lampOn: saved.lamp});
      engine.sfx.click('switch');
      persist();
    },
    setLook(look) {
      saved.look = look;
      whileGettingReady(world.setLook(look), 'Getting the new look ready…');
      set({look});
      persist();
    },
    setQuality(quality) {
      saved.quality = quality;
      const next = quality === 'auto' ? firstQuality() : quality;
      whileGettingReady(world.setQuality(next), 'Getting the picture ready…');
      set({quality: next, autoQuality: quality === 'auto'});
      persist();
    },
    mountSpotify: (host) => spotify.mount(host),
    retrySpotify() {
      setSpotify('loading');
      spotify.retry();
    },
    dismissToast: (id) => set({toasts: get().toasts.filter((toast) => toast.id !== id)}),
  };
  bindActions(actions);

  world.onSlow = () => {
    if (!get().autoQuality) return;
    const next: Quality | null =
      get().quality === 'high' ? 'medium' : get().quality === 'medium' ? 'low' : null;
    if (!next) return;
    void world.setQuality(next);
    set({quality: next});
  };

  // ---- fingers on the parts ----------------------------------------------------------------

  /** What a finger or a mouse does to a part, for the hints. */
  const press = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
  /** The crate last flipped through: the hint line names the record showing in it. */
  let openCrate: number | null = null;

  const local = (point: Vector3): Vector3 => stage.deck.root.worldToLocal(point.clone());
  const pointer = world.pointer;
  pointer.onHover = (name) => set({hover: name});

  // The control strip is under the dust cover: shut, the cover has every click (see below),
  // also where a key's own stretch of the strip reaches out past its front.
  const uncovered = (): boolean => deck.cover.open || deck.cover.x >= 0.3;
  pointer.add(stage.deck.keys.power, {
    name: 'Power',
    enabled: uncovered,
    click: () => actions.power(),
  });
  pointer.add(stage.deck.keys.start, {
    name: 'Start · Stop',
    enabled: uncovered,
    click: () => actions.startStop(),
  });
  for (const speed of [33, 45, 78] as Speed[]) {
    pointer.add(stage.deck.keys.speed[speed], {
      name: `${speed} rpm`,
      enabled: uncovered,
      click: () => actions.setSpeed(speed),
    });
  }

  let lastPitchClick = 0;
  pointer.add(stage.deck.targets.pitch, {
    name: 'Pitch (drag; double-click for zero)',
    cursor: 'ew-resize',
    enabled: uncovered,
    click() {
      const now = performance.now();
      if (now - lastPitchClick < 350) actions.setPitch(0);
      lastPitchClick = now;
    },
    drag(drag) {
      const at = drag.onPlane(LAYOUT.deck.y);
      if (at) actions.setPitch(xToPitch(local(at).x));
    },
  });

  pointer.add(stage.deck.targets.cueLever, {name: 'Cue lever', click: () => actions.cue()});

  pointer.add(stage.deck.targets.headshell, {
    name: 'Tonearm (drag it over the record)',
    cursor: 'grab',
    click: () => goTo('stylus'),
    dragStart() {
      openCoverFirst();
      send({type: 'armGrab'});
    },
    drag(drag) {
      const at = drag.onPlane(LAYOUT.deck.y + surfaceY(deck.record?.format ?? null) + 0.012);
      if (!at) return;
      const p = local(at);
      send({type: 'armDrag', yaw: yawTowards(p.x, p.z)});
    },
    dragEnd: () => send({type: 'armRelease'}),
  });

  // The record: click a track to play it, drag to turn it by hand.
  let handAngle = 0;
  let handAt = 0;
  let handMoved = false;
  const angleOf = (at: Vector3): number => {
    const p = local(at);
    return Math.atan2(p.z - DECK.spindle.z, p.x - DECK.spindle.x);
  };
  const bandAt = (point: Vector3): number | null => {
    if (!deck.record) return null;
    const p = local(point);
    const radius = Math.hypot(p.x - DECK.spindle.x, p.z - DECK.spindle.z);
    const place = locate(deck.record.layout, radius);
    if (place.zone === 'band') return place.band;
    if (place.zone === 'gap') return place.next;
    if (place.zone === 'leadIn') return deck.record.layout.bands.length > 0 ? 0 : null;
    return null;
  };
  pointer.add(stage.deck.targets.platter, {
    name: 'Record',
    plain: true,
    cursor: 'grab',
    hoverMove(hit) {
      const playing = hand.playing;
      const band = bandAt(hit.point);
      if (!playing || band === null) return set({hover: playing ? 'Record' : 'Platter'});
      const track = playing.record.sides[playing.side].tracks[band];
      const letter = playing.side === 0 ? 'A' : 'B';
      set({hover: track ? `${letter}${band + 1} · ${track.title}` : 'Record'});
    },
    click(hit) {
      const band = bandAt(hit.point);
      if (band !== null) actions.toBand(band);
    },
    dragStart(hit) {
      handAngle = angleOf(hit.point);
      handAt = performance.now();
      handMoved = false;
      if (deck.record?.sealed) {
        stage.deckView.wobble();
        refuse('sealed');
        return;
      }
      send({type: 'handOn'});
    },
    drag(drag) {
      if (!deck.hand.on) return;
      const at = drag.onPlane(LAYOUT.deck.y + surfaceY(deck.record?.format ?? null));
      if (!at) return;
      const angle = angleOf(at);
      const now = performance.now();
      let turned = angle - handAngle;
      if (turned > Math.PI) turned -= TURN;
      if (turned < -Math.PI) turned += TURN;
      const seconds = Math.max(0.004, (now - handAt) / 1000);
      send({type: 'handMove', omega: turned / seconds});
      handAngle = angle;
      handAt = now;
      handMoved = true;
    },
    dragEnd: () => send({type: 'handOff'}),
  });

  pointer.add(stage.deck.targets.cover, {name: 'Dust cover', click: () => actions.toggleCover()});
  // Shut, the whole cover is in the way of everything under it: a click anywhere on it opens it.
  pointer.add(stage.deck.cover, {
    name: `Dust cover (${press.toLowerCase()} to open)`,
    plain: true,
    enabled: () => !deck.cover.open && deck.cover.x < 0.3,
    click: () => send({type: 'cover', open: true}),
  });
  // Open, its lip is up out of most views: the pane shuts it, wherever nothing else is behind it.
  pointer.add(stage.deck.cover, {
    name: `Dust cover (${press.toLowerCase()} to close)`,
    plain: true,
    yields: true,
    enabled: () => deck.cover.open && deck.cover.x > 0.7,
    click: () => send({type: 'cover', open: false}),
  });
  pointer.add(stage.deck.targets.tips, {
    name: 'Stylus (pick another from the tray)',
    click: () => goTo('stylus'),
  });

  for (const id of Object.keys(stage.tray.targets) as StylusId[]) {
    pointer.add(stage.tray.targets[id], {
      name: () => `${STYLI[id].name} stylus. ${STYLI[id].blurb}`,
      click: () => actions.setStylus(id),
    });
  }
  pointer.add(stage.brush.target, {name: 'Record brush', click: () => actions.brush()});
  pointer.add(stage.room.lampSwitch, {name: 'Lamp', click: () => actions.toggleLamp()});
  pointer.add(stage.amp.volumeKnob, {
    name: 'Volume',
    cursor: 'ns-resize',
    drag: (drag) => actions.setVolume(get().volume - drag.dy * 0.006),
  });

  // Crates: the sleeve under the pointer shows its cover; a click on the one showing pulls it out.
  stage.crates.holders.forEach((holder, crate) => {
    let closing = 0;
    /** The pointer has left the crate: with a mouse, it falls shut a moment later. */
    const leave = (): void => {
      window.clearTimeout(closing);
      // A finger that lifts has not gone anywhere: the crate stays open where it was.
      if (pointer.touch) return;
      closing = window.setTimeout(() => {
        if (!hand.held) stage.riffle.close(crate);
      }, 1400);
    };
    /** Opens the crate at the sleeve the pointer is on, and says which that is. */
    const flipTo = (hit: Hit): Slot | null => {
      window.clearTimeout(closing);
      const slot = stage.crates.slotOf(hit.object);
      // A sleeve still falling out of the way is not what the pointer is after.
      if (!slot || stage.riffle.moving(slot)) return null;
      stage.riffle.focusOn(slot);
      openCrate = crate;
      // With a jacket in the hand the hint line is silent: the sleeve is named beside it.
      const record = stage.riffle.focused(crate)?.jacket?.record;
      set({hover: record && hint() === null ? `${record.artist} · ${record.title}` : ''});
      return slot;
    };
    // The room round the crate: a tab or a sleeve moves away from under a still pointer when
    // the crate opens there, and the crate must not fall shut for that.
    pointer.add(stage.crates.targets[crate], {
      name: '',
      plain: true,
      yields: true,
      hoverMove: () => window.clearTimeout(closing),
      hoverEnd: leave,
      click() {
        if (!hands.busy && get().station !== 'crate') goTo('crate');
      },
    });
    pointer.add(holder, {
      // The hint line names the record that shows, also once the pointer has gone.
      name: '',
      plain: true,
      hoverMove: (hit) => void flipTo(hit),
      hoverEnd: leave,
      dragStart(hit) {
        if (stage.riffle.focused(crate) === null) flipTo(hit);
      },
      drag(drag) {
        window.clearTimeout(closing);
        openCrate = crate;
        if (pointer.touch) {
          // A finger hides what it is on: it flips a record for every bit it slides.
          stage.riffle.step(crate, -drag.dy / FLIP_EVERY);
          return;
        }
        const hit = drag.pick();
        if (hit) flipTo(hit);
      },
      click(hit) {
        // While a record is in the hands, a stray tap on the crates behind the buttons is not a pick.
        if (hands.busy) return;
        const showing = stage.riffle.focused(crate);
        const slot = flipTo(hit);
        // A tap opens the crate there; a tap on the sleeve that is showing pulls it out.
        if (slot?.recordId && slot === showing) actions.pick(slot.recordId);
        else if (get().station !== 'crate') goTo('crate');
      },
    });
  });

  // The jacket in the hand, and the one on the ledge.
  for (const jacket of stage.crates.jackets.values()) {
    pointer.add(jacket.root, {
      name: () => `${jacket.record.artist} · ${jacket.record.title}`,
      plain: true,
      enabled: () => hand.held?.jacket === jacket || hand.playing?.jacket === jacket,
      click() {
        if (hand.held?.jacket === jacket) actions.turnJacket();
        else goTo('deck');
      },
    });
  }

  // The stylus view follows the stylus. With the arm home it takes in the tray of tips as well.
  const stylusAt = new Vector3();
  const trayAt = new Vector3();
  world.rig.setFollow(() => {
    stage.deck.headshell.getWorldPosition(stylusAt);
    if (!deck.arm.onRest) return stylusAt;
    stage.tray.root.getWorldPosition(trayAt);
    trayAt.y += 0.03;
    return stylusAt.lerp(trayAt, 0.5);
  });

  // Real covers load in the background, the crates' front rows first.
  stage.crates.slots.forEach((slot) => {
    const url = slot.jacket?.record.cover.url;
    if (!url || !slot.jacket) return;
    const {front} = slot.jacket;
    stage.covers.request(url, -slot.index, (texture) => stage.ctx.setMap(front, texture));
  });

  // ---- every frame -------------------------------------------------------------------------

  let motorLevel = -1;
  let sinceSnapshot = 1;
  const needles = [0, 0];
  let hintLine: Hint | null = null;

  function react(events: DeckEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case 'click':
          engine.sfx.click(
            event.part === 'cue'
              ? 'lever'
              : event.part === 'detent'
                ? 'detent'
                : event.part === 'speed'
                  ? 'key'
                  : 'button',
          );
          if (event.part !== 'detent' && event.part !== 'cue' && event.part !== 'tip') {
            stage.deckView.press(event.part, event.part === 'speed' ? deck.speed : undefined);
          }
          break;
        case 'refused':
          refuse(event.reason);
          if (event.part === 'speed') stage.deckView.press('speed', deck.speed);
          break;
        case 'needleDown':
          engine.sfx.thump(event.on === 'groove' ? 0.45 : event.on === 'mat' ? 0.9 : 0.6);
          if (event.on === 'groove') engage(event.band, event.fraction);
          if (event.on === 'mat') refuse('noRecord');
          break;
        case 'bandStart':
          engage(event.band, 0);
          break;
        case 'needleUp':
        case 'bandEnd':
          disengage();
          break;
        case 'runOutTurn':
          engine.sfx.runOutTick();
          break;
        case 'coverLanded':
          engine.sfx.coverThud(0.6);
          stage.deckView.bump(1);
          break;
        case 'armRested':
          engine.sfx.click('detent');
          break;
        case 'stylusChanged':
          applyTone();
          break;
        case 'recordSeated':
          applyTone();
          break;
        default:
          break;
      }
    }
  }

  function feed(): SourceFeed | null {
    const needle = deck.needle;
    if (!source || !engaged || needle.where !== 'groove' || needle.band !== engaged.band)
      return null;
    const transport = source.getTransport();
    if (engaged.ended) return {playing: false, band: engaged.band, fraction: 1, ended: true};
    if (!transport.engaged || transport.track !== engaged.band) return null;
    // Just after the needle lands the source may still report where it was before.
    const settling = deck.time - engaged.at < 1.6;
    if (settling && transport.fraction < engaged.fraction - 0.04) return null;
    if (!transport.playing && transport.fraction === 0 && engaged.fraction > 0.02) return null;
    return {
      playing: transport.playing,
      band: transport.track,
      fraction: transport.fraction,
      ended: false,
    };
  }

  function hint(): Hint | null {
    if (get().phase !== 'entered') return null;
    if (hand.held || hands.busy) return null;
    // A crate that is open says whose sleeve is showing.
    const showing = openCrate === null ? null : stage.riffle.focused(openCrate)?.jacket?.record;
    if (showing) {
      const name = `${showing.artist} · ${showing.title}`;
      return {text: `${name}. ${press} it to pull it out.`, tone: 'info'};
    }
    const playing = hand.playing;
    if (!playing) return {text: 'Flip through the crates and pick a record.', tone: 'info'};
    // What Spotify is doing is said here, where a message moves nothing, and not at its card.
    if (spotifyStatus === 'unavailable')
      return {text: "Spotify can't be reached. The deck still works.", tone: 'warn'};
    if (spotifyStatus === 'needsTap')
      return {text: 'Tap play on the Spotify card to start it.', tone: 'warn'};
    if (spotifyStatus === 'loading') return {text: 'Connecting to Spotify…', tone: 'info'};
    const needle = deck.needle.where;
    if (needle === 'runOut')
      return {text: 'End of the side. Flip the record, or pick another.', tone: 'info'};
    if (needle !== 'up') return null;
    if (!deck.power) return {text: 'Press Power, then Start.', tone: 'info'};
    if (!deck.motor) return {text: 'Press Start to spin the platter.', tone: 'info'};
    if (deck.arm.onRest)
      return {text: `${press} a track on the record, or drag the arm over it.`, tone: 'info'};
    if (deck.arm.cueUp && !deck.arm.held && deck.arm.target === null) {
      return {text: 'Lower the cue lever to drop the needle.', tone: 'info'};
    }
    return null;
  }

  function snapshot(): void {
    const record = deck.record;
    const needle = deck.needle;
    const next: DeckSnapshot = {
      power: deck.power,
      motor: deck.motor,
      speed: deck.speed,
      pitch: deck.pitch,
      atSpeed: deck.motor && Math.abs(deck.platter.omega - omegaOf(deck.speed, deck.pitch)) < 0.035,
      cueUp: deck.arm.cueUp,
      armOnRest: deck.arm.onRest,
      needle: needle.where,
      band: needle.where === 'groove' ? needle.band : needle.where === 'gap' ? needle.next : null,
      coverOpen: deck.cover.open,
      stylus: deck.stylus,
      sealed: record?.sealed ?? false,
      dust: record ? Math.round(record.dust * 100) / 100 : null,
    };
    const before = get().deck;
    const same = (Object.keys(next) as (keyof DeckSnapshot)[]).every(
      (key) => before[key] === next[key],
    );
    if (!same) set({deck: next});

    const playing = hand.playing;
    let now: NowPlaying | null = null;
    if (playing) {
      const transport = source?.getTransport();
      const track = needle.where === 'groove' ? needle.band : null;
      now = {
        record: playing.record,
        side: playing.side,
        track,
        fraction: needle.where === 'groove' ? Math.round(needle.fraction * 200) / 200 : 0,
        playing: Boolean(transport?.playing),
      };
    }
    const was = get().nowPlaying;
    if (
      now?.record !== was?.record ||
      now?.side !== was?.side ||
      now?.track !== was?.track ||
      now?.fraction !== was?.fraction ||
      now?.playing !== was?.playing
    ) {
      set({nowPlaying: now});
    }

    // Each view keeps its subject clear of whatever the interface covers just now.
    world.rig.setObstacles(measureClearance());

    const line = hint();
    if (line?.text !== hintLine?.text) {
      hintLine = line;
      set({hint: line});
    }
  }

  world.onFrame((dt, time) => {
    const events: DeckEvent[] = [];
    for (const cmd of queue.splice(0)) events.push(...command(deck, cmd));
    // A hand that has stopped moving holds the record still.
    if (deck.hand.on && !handMoved) deck.hand.omega = damp(deck.hand.omega, 0, 30, dt);
    handMoved = false;
    // In steps of a sixtieth at most, so a slow frame still moves the deck in real time.
    const steps = Math.max(1, Math.ceil(dt * 60));
    for (let step = 0; step < steps; step++) events.push(...stepDeck(deck, dt / steps, feed()));
    // Nothing of ours sounds while Spotify does: decided before this frame's effects play.
    const spotifySounding =
      source?.kind === 'spotify' &&
      (engaged !== null || source.getTransport().playing || deck.time < duckUntil);
    engine.sfx.setDucked(Boolean(spotifySounding));
    react(events);

    const record = deck.record;
    const nominal = record ? omegaOf(FORMATS[record.format].speed) : omegaOf(33);
    const rate = deck.platter.omega / nominal;
    source?.setRate(rate);

    const inGroove = deck.needle.where !== 'up' && deck.needle.where !== 'mat';
    const house = source?.kind === 'house';
    engine.setSurface({
      level: record ? crackleLevel(record.dust, STYLI[deck.stylus].tone.noise, mismatch()) : 0,
      contact: Boolean(house && inGroove),
      rate,
    });

    const hum = deck.power ? Math.min(1, Math.abs(deck.platter.omega) / omegaOf(33)) * 0.7 : 0;
    if (Math.abs(hum - motorLevel) > 0.02) {
      motorLevel = hum;
      engine.sfx.motor(hum);
    }

    stage.deckView.update(deck, dt);
    stage.riffle.update(dt);
    hand.playing?.specks.setLevel(record?.dust ?? 0);
    for (const id of Object.keys(stage.tray.tips) as StylusId[]) {
      const tip = stage.tray.tips[id];
      if (tip.parent === stage.tray.root) tip.visible = id !== deck.stylus;
    }

    // The amplifier listens to what the deck plays itself.
    const levels = engine.levels();
    const lamp = get().lampOn;
    [levels.left, levels.right].forEach((level, index) => {
      needles[index] = damp(
        needles[index],
        Math.min(1, level * 1.5),
        level > needles[index] ? 30 : 6,
        dt,
      );
      stage.amp.needles[index].rotation.z = -0.6 + 1.2 * needles[index];
      stage.ctx.setLevel(stage.amp.meterLights[index], 0.22);
    });
    stage.ctx.setLevel(stage.amp.powerLamp, 1);
    stage.ctx.setLevel(stage.amp.inputLamps.phono, source?.kind === 'spotify' ? 0.05 : 1);
    stage.ctx.setLevel(stage.amp.inputLamps.stream, source?.kind === 'spotify' ? 1 : 0.05);
    stage.amp.volumeKnob.rotation.z = 2.4 - 4.8 * get().volume;
    for (const speaker of stage.speakers) {
      speaker.woofer.position.z = stage.wooferRest + levels.bass * 0.0026 * Math.sin(time * 340);
    }

    stage.ctx.setLevel(stage.room.lampBulb, lamp ? 1 : 0.02);
    // Daylight in the window, or a moonlit pane after dark.
    if (stage.windowPane)
      stage.ctx.setLevel(stage.windowPane, get().look === 'night' ? 0.018 : 0.35);
    world.setPractical('lamp', lamp ? 1 : 0);
    world.setPractical('strobe', deck.glow);
    world.setPractical('target', deck.glow * deck.targetLight.x);
    world.setPractical('meters', 1);

    // Leaves stir.
    stage.room.leaves.forEach((leaf, index) => {
      leaf.rotation.z = Math.sin(time * 0.6 + index * 1.7) * 0.018;
      leaf.rotation.x = Math.sin(time * 0.45 + index * 2.3) * 0.014;
    });

    sinceSnapshot += dt;
    if (sinceSnapshot > 0.1) {
      sinceSnapshot = 0;
      snapshot();
    }
  });

  // Hidden, nothing is drawn, but time goes on: the next track still has to be started.
  document.addEventListener('visibilitychange', () => world.setHidden(document.hidden));

  if (import.meta.env.DEV || import.meta.env.MODE === 'test') {
    window.__tt = {deck, send, world, stage, hand, engine, spotify, store: useApp, tweens};
  }

  // The shaders of everything in the room, made ready before the first frame has to wait for them.
  await world.settle();
  set({progress: 0.95});
  world.start();
  // And the few that only the first frames can ask for, before the entry button lights up.
  await tweens.wait(0.6);
  set({phase: 'ready', progress: 1});
}
