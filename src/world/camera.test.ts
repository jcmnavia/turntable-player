import {PerspectiveCamera, Vector3} from 'three/webgpu';
import {describe, expect, it} from 'vitest';
import type {StationId} from '../state/types';
import {CameraRig, subjectOf, VIEWS} from './camera';
import type {ScreenRect} from './freeArea';

/** A rig on a screen of this size, already standing at `station`. */
function at(station: StationId, width: number, height: number, obstacles: ScreenRect[] = []) {
  const camera = new PerspectiveCamera(VIEWS[station].fov, width / height, 0.05, 60);
  const rig = new CameraRig(camera);
  rig.reducedMotion = true;
  rig.setScreen(width, height);
  rig.setObstacles(obstacles);
  rig.goTo(station, true);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  /** Where a point of the subject's plane, `x` and `y` metres from its middle, is on the screen. */
  const onScreen = (x: number, y: number) => {
    const point = new Vector3(...VIEWS[station].target)
      .addScaledVector(right, x)
      .addScaledVector(up, y)
      .project(camera);
    return {x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height};
  };
  /** The box the subject takes on the screen. */
  const box = (): ScreenRect => {
    const subject = subjectOf(station, width / height);
    const a = onScreen(-subject.width / 2, subject.height / 2);
    const b = onScreen(subject.width / 2, -subject.height / 2);
    return {left: a.x, top: a.y, right: b.x, bottom: b.y};
  };
  return {rig, camera, onScreen, box};
}

const rect = (left: number, top: number, right: number, bottom: number): ScreenRect => ({
  left,
  top,
  right,
  bottom,
});

describe('the camera keeps its subject clear of the interface', () => {
  it('puts the subject in the middle of an empty screen', () => {
    const middle = at('deck', 1280, 720).onScreen(0, 0);
    expect(middle.x).toBeCloseTo(640, 0);
    expect(middle.y).toBeCloseTo(360, 0);
  });

  it('on a phone, stands in the band between the top buttons and the bottom ones', () => {
    const obstacles = [rect(130, 16, 374, 60), rect(16, 560, 374, 828)];
    const {onScreen, box} = at('deck', 390, 844, obstacles);
    // Free: from 68 (a margin under the top buttons) to 552 (a margin over the bottom ones).
    expect(onScreen(0, 0).x).toBeCloseTo(195, 0);
    expect(onScreen(0, 0).y).toBeCloseTo((68 + 552) / 2, 0);
    const subject = box();
    expect(subject.left).toBeGreaterThanOrEqual(-0.5);
    expect(subject.right).toBeLessThanOrEqual(390.5);
    expect(subject.top).toBeGreaterThanOrEqual(67.5);
    expect(subject.bottom).toBeLessThanOrEqual(552.5);
  });

  it('on a wide screen, stands beside a tall card in the corner', () => {
    // Above a card this tall the deck would be far smaller than beside it.
    const {onScreen, box} = at('deck', 1280, 720, [rect(16, 400, 336, 704)]);
    expect(onScreen(0, 0).x).toBeCloseTo((344 + 1280) / 2, 0);
    expect(onScreen(0, 0).y).toBeCloseTo(360, 0);
    const subject = box();
    expect(subject.left).toBeGreaterThanOrEqual(343.5);
    expect(subject.right).toBeLessThanOrEqual(1280.5);
  });

  it('stands back as far as the free part asks, and no further', () => {
    const obstacles = [rect(0, 400, 390, 844)];
    const subject = at('top', 390, 844, obstacles).box();
    const across = subject.right - subject.left;
    const down = subject.bottom - subject.top;
    // One of the two fills its side of the free part (390 wide, 392 high) to the pixel.
    expect(Math.max(across / 390, down / 392)).toBeCloseTo(1, 2);
  });

  it('takes a panel that opens into account, and goes back when it closes', () => {
    const {rig, onScreen, camera} = at('deck', 1280, 720);
    rig.setObstacles([rect(900, 60, 1264, 704)]);
    camera.updateMatrixWorld();
    expect(onScreen(0, 0).x).toBeCloseTo(892 / 2, 0);
    rig.setObstacles([]);
    camera.updateMatrixWorld();
    expect(onScreen(0, 0).x).toBeCloseTo(640, 0);
  });

  it('keeps the subject in the same place when zoomed in', () => {
    const {rig, onScreen, camera} = at('deck', 1280, 720, [rect(16, 400, 336, 704)]);
    const before = camera.position.clone();
    rig.zoomBy(0.7);
    // The flight there is damped: give it time to arrive.
    for (let frame = 0; frame < 600; frame++) rig.update(1 / 60);
    camera.updateMatrixWorld();
    expect(camera.position.distanceTo(before)).toBeGreaterThan(0.1);
    expect(onScreen(0, 0).x).toBeCloseTo((344 + 1280) / 2, 0);
    expect(onScreen(0, 0).y).toBeCloseTo(360, 0);
  });
});
