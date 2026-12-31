import {Box3, Raycaster, Vector3, type Object3D} from 'three/webgpu';
import {describe, expect, it} from 'vitest';
import {buildSpeaker} from './speaker';
import {fakeCtx, meshesOf} from './testing/fakeCtx';

function build() {
  const speaker = buildSpeaker(fakeCtx().ctx);
  speaker.root.updateMatrixWorld(true);
  return speaker;
}

const boxOf = (object: Object3D): Box3 => new Box3().setFromObject(object, true);

function named(root: Object3D, name: string): Object3D {
  const object = root.getObjectByName(name);
  if (!object) throw new Error(`nothing named ${name}`);
  return object;
}

/** The cabinet's bottom: what the drivers are measured from. */
const bottomOf = (root: Object3D): number => boxOf(named(root, 'cabinet')).min.y;

describe('the loudspeaker', () => {
  it('stands 0.94 high on its origin, within its footprint', () => {
    const box = boxOf(build().root);
    const size = box.getSize(new Vector3());
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(size.y).toBeGreaterThanOrEqual(0.9);
    expect(size.y).toBeLessThanOrEqual(0.96);
    expect(size.y).toBeCloseTo(0.94, 3);
    expect(size.x).toBeLessThanOrEqual(0.3);
    expect(size.z).toBeLessThanOrEqual(0.34);
  });

  it('has an upright wooden cabinet, its grain running up it', () => {
    const cabinet = named(build().root, 'cabinet');
    const size = boxOf(cabinet).getSize(new Vector3());
    expect(size.toArray().map((v) => Math.round(v * 1000))).toEqual([240, 420, 300]);
    const grain = new Vector3(1, 0, 0).transformDirection(cabinet.matrixWorld);
    expect(Math.abs(grain.y)).toBeCloseTo(1, 6);
  });

  it('has its drivers at their heights', () => {
    const {root, woofer, tweeter} = build();
    const bottom = bottomOf(root);
    expect(woofer.getWorldPosition(new Vector3()).y - bottom).toBeCloseTo(0.13, 5);
    expect(tweeter.getWorldPosition(new Vector3()).y - bottom).toBeCloseTo(0.32, 5);
  });

  it('moves the cone and dust cap with the woofer, not the surround or the trim', () => {
    const {root, woofer} = build();
    const where = (name: string) => boxOf(named(root, name)).getCenter(new Vector3()).z;
    const before = ['cone', 'dustCap', 'surround', 'trim'].map(where);
    woofer.position.z += 0.003;
    root.updateMatrixWorld(true);
    const moved = ['cone', 'dustCap', 'surround', 'trim'].map((name, i) => where(name) - before[i]);
    expect(moved[0]).toBeCloseTo(0.003, 6);
    expect(moved[1]).toBeCloseTo(0.003, 6);
    expect(moved[2]).toBe(0);
    expect(moved[3]).toBe(0);
  });

  it('cuts its baffle open behind the woofer and the port', () => {
    const {root} = build();
    const baffle = named(root, 'baffle');
    const front = boxOf(baffle).max.z;
    expect(boxOf(named(root, 'cabinet')).max.z - front).toBeGreaterThan(0.008);
    const hits = (x: number, y: number) => {
      const ray = new Raycaster(new Vector3(x, y, 1), new Vector3(0, 0, -1));
      return ray.intersectObject(baffle, false).length > 0;
    };
    const bottom = bottomOf(root);
    const port = boxOf(named(root, 'port'));
    const centre = port.getCenter(new Vector3());
    expect(hits(0, bottom + 0.13)).toBe(false);
    expect(hits(centre.x + 0.001, centre.y + 0.001)).toBe(false);
    expect(hits(0.06, bottom + 0.3)).toBe(true);
    expect(centre.x).toBeLessThan(0);
    expect(centre.y - bottom).toBeLessThan(0.1);
    expect(front - port.min.z).toBeCloseTo(0.03, 3);
  });

  it('keeps the port clear of the woofer and inside the baffle', () => {
    const {root} = build();
    const port = boxOf(named(root, 'port'));
    const baffle = boxOf(named(root, 'baffle'));
    const trim = boxOf(named(root, 'trim'));
    const gap = port
      .getCenter(new Vector3())
      .setZ(0)
      .distanceTo(trim.getCenter(new Vector3()).setZ(0));
    expect(gap).toBeGreaterThan(0.1 + 0.024);
    expect(port.min.x).toBeGreaterThanOrEqual(baffle.min.x);
    expect(port.min.y).toBeGreaterThanOrEqual(baffle.min.y);
  });

  it('makes every mesh through the context', () => {
    for (const mesh of meshesOf(build().root)) {
      expect(mesh.userData.slot).toBeDefined();
    }
  });
});
