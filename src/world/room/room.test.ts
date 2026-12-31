import {Box3, Group, Vector3, type Mesh, type Object3D} from 'three/webgpu';
import {describe, expect, it} from 'vitest';
import {LAYOUT} from '../types';
import {buildRoom} from './room';
import {fakeCtx, meshesOf} from './testing/fakeCtx';

/** The space the deck stands in: nothing of the room may enter it. */
const DECK_SPACE = new Box3(new Vector3(-0.34, 0.001, -0.2), new Vector3(0.14, 0.6, 0.24));

function build() {
  const room = buildRoom(fakeCtx().ctx);
  room.root.updateMatrixWorld(true);
  return room;
}

const boxOf = (object: Object3D): Box3 => new Box3().setFromObject(object, true);

function named(root: Object3D, name: string): Object3D {
  const object = root.getObjectByName(name);
  if (!object) throw new Error(`nothing named ${name}`);
  return object;
}

function allNamed(root: Object3D, name: string): Object3D[] {
  const found: Object3D[] = [];
  root.traverse((object) => {
    if (object.name === name) found.push(object);
  });
  return found;
}

describe('the sideboard', () => {
  it('has its top at y = 0 and spans its footprint', () => {
    const box = boxOf(named(build().root, 'sideboard'));
    expect(box.max.y).toBeCloseTo(0, 3);
    expect(box.max.x - box.min.x).toBeCloseTo(LAYOUT.sideboard.width, 3);
    expect(box.max.z - box.min.z).toBeCloseTo(LAYOUT.sideboard.depth, 3);
  });

  it('has four doors set in by 4 mm with 6 mm gaps', () => {
    const {root} = build();
    const doors = allNamed(root, 'door')
      .map(boxOf)
      .sort((a, b) => a.min.x - b.min.x);
    expect(doors).toHaveLength(4);
    const bodyFront = boxOf(named(root, 'side')).max.z;
    expect(bodyFront).toBeCloseTo(LAYOUT.sideboard.depth / 2 - 0.015, 4);
    for (const door of doors) expect(bodyFront - door.max.z).toBeCloseTo(0.004, 4);
    for (let i = 1; i < 4; i++) expect(doors[i].min.x - doors[i - 1].max.x).toBeCloseTo(0.006, 4);
    expect(allNamed(root, 'pull')).toHaveLength(4);
  });

  it('stands on four legs that lean outwards down to the floor', () => {
    const legs = allNamed(build().root, 'leg') as Mesh[];
    expect(legs).toHaveLength(4);
    for (const leg of legs) {
      // A leg lies along its local X, so that its grain runs along it; +X is its top.
      leg.geometry.computeBoundingBox();
      const length = leg.geometry.boundingBox!.max.x;
      const top = leg.localToWorld(new Vector3(length, 0, 0));
      const foot = leg.localToWorld(new Vector3(-length, 0, 0));
      expect(top.y).toBeCloseTo(-0.46, 3);
      expect(foot.y).toBeCloseTo(LAYOUT.floorY, 3);
      expect(Math.abs(foot.x)).toBeGreaterThan(Math.abs(top.x));
      expect(Math.abs(foot.z)).toBeGreaterThan(Math.abs(top.z));
      const lean = top
        .clone()
        .sub(foot)
        .angleTo(new Vector3(0, 1, 0));
      expect(lean).toBeCloseTo((6 * Math.PI) / 180, 3);
    }
  });

  it('lays every wooden part along its local X, so the grain runs with it', () => {
    const wood = meshesOf(build().root).filter((mesh) =>
      ['wood', 'woodDark'].includes(mesh.userData.slot),
    );
    expect(wood.length).toBeGreaterThan(10);
    for (const mesh of wood) {
      mesh.geometry.computeBoundingBox();
      const size = mesh.geometry.boundingBox!.getSize(new Vector3());
      expect(size.x).toBeGreaterThanOrEqual(size.y);
    }
  });
});

describe('the room around it', () => {
  it('has a floor at -0.62 that casts no shadow, with a rug on it', () => {
    const {root} = build();
    const floor = named(root, 'floor');
    expect(boxOf(floor).min.y).toBeCloseTo(LAYOUT.floorY, 5);
    expect(boxOf(floor).max.y).toBeCloseTo(LAYOUT.floorY, 5);
    expect(floor.castShadow).toBe(false);
    const rug = boxOf(named(root, 'rug'));
    expect(rug.min.y).toBeCloseTo(LAYOUT.floorY, 4);
    expect(rug.max.y - rug.min.y).toBeCloseTo(0.012, 4);
  });

  it('has a wall tall enough to fill a phone held upright, with a skirting board along its foot', () => {
    const {root} = build();
    const wall = boxOf(named(root, 'wall'));
    expect(wall.min.z).toBeCloseTo(LAYOUT.wallZ, 5);
    expect(wall.min.y).toBeCloseTo(LAYOUT.floorY, 5);
    expect(wall.max.y).toBeGreaterThanOrEqual(7);
    const skirting = boxOf(named(root, 'skirting'));
    expect(skirting.max.y - skirting.min.y).toBeCloseTo(0.09, 4);
    expect(skirting.max.z - LAYOUT.wallZ).toBeCloseTo(0.014, 4);
  });

  it('has a window whose pane glows 4 mm proud of the wall', () => {
    const pane = named(build().root, 'windowPane') as Mesh;
    expect(pane.userData.glowColor).toBe('#bcd9ff');
    const box = boxOf(pane);
    expect(box.min.z - LAYOUT.wallZ).toBeCloseTo(0.004, 5);
    expect(box.getCenter(new Vector3()).x).toBeCloseTo(LAYOUT.window.x, 5);
    expect(box.getCenter(new Vector3()).y).toBeCloseTo(LAYOUT.window.y, 5);
  });

  it('has a picture ledge against the wall with its top at 0.62', () => {
    const board = boxOf(named(build().root, 'ledgeBoard'));
    expect(board.max.y).toBeCloseTo(LAYOUT.ledge.y, 5);
    expect(board.min.z).toBeCloseTo(LAYOUT.wallZ, 5);
    expect(board.max.x - board.min.x).toBeCloseTo(0.44, 5);
  });

  it('keeps out of the space reserved for the deck', () => {
    const inside = meshesOf(build().root).filter((mesh) => boxOf(mesh).intersectsBox(DECK_SPACE));
    expect(inside.map((mesh) => mesh.name || mesh.userData.slot)).toEqual([]);
  });

  it('makes every mesh through the context', () => {
    const meshes = meshesOf(build().root);
    expect(meshes.length).toBeGreaterThan(30);
    for (const mesh of meshes) {
      expect(mesh.userData.slot ?? mesh.userData.glowColor).toBeDefined();
    }
  });
});

describe('the lamp', () => {
  it('has a glowing bulb with an anchor at its position', () => {
    const {root, lampBulb} = build();
    expect(lampBulb.userData.glowColor).toBe('#ffd9a0');
    const bulb = lampBulb.getWorldPosition(new Vector3());
    expect(bulb.toArray()).toEqual([LAYOUT.lamp.x, 0.34, LAYOUT.lamp.z]);
    const anchor = named(root, 'anchor:lamp').getWorldPosition(new Vector3());
    expect(anchor.distanceTo(bulb)).toBeCloseTo(0, 6);
  });

  it('is switched by an invisible box around all of it', () => {
    const {root, lampSwitch} = build();
    expect(lampSwitch).toBeInstanceOf(Group);
    const hit = meshesOf(lampSwitch);
    expect(hit).toHaveLength(1);
    expect(hit[0].visible).toBe(false);
    const around = boxOf(lampSwitch);
    for (const mesh of meshesOf(named(root, 'lamp'))) {
      if (mesh !== hit[0]) expect(around.containsBox(boxOf(mesh))).toBe(true);
    }
  });
});

describe('the plant', () => {
  it('has nine leaves that pivot at the soil', () => {
    const {root, leaves} = build();
    expect(leaves).toHaveLength(9);
    const soil = boxOf(named(root, 'soil')).max.y;
    for (const leaf of leaves) {
      expect(leaf).toBeInstanceOf(Group);
      const base = leaf.getWorldPosition(new Vector3());
      expect(Math.hypot(base.x - LAYOUT.plant.x, base.z - LAYOUT.plant.z)).toBeLessThan(0.2);
      expect(base.y).toBeCloseTo(soil, 4);
    }
  });

  it('keeps its leaves in front of the wall, clear of the right speaker', () => {
    const speaker = LAYOUT.speakers[1];
    const taken = new Box3(
      new Vector3(speaker.x - 0.13, LAYOUT.floorY, speaker.z - 0.15),
      new Vector3(speaker.x + 0.13, LAYOUT.floorY + 0.94, speaker.z + 0.15),
    );
    for (const leaf of build().leaves) {
      // Room to sway a few degrees.
      expect(boxOf(leaf).min.z).toBeGreaterThan(LAYOUT.wallZ + 0.01);
      for (const mesh of meshesOf(leaf)) expect(boxOf(mesh).intersectsBox(taken)).toBe(false);
    }
  });

  it('is the same every time', () => {
    const boxes = () => build().leaves.map((leaf) => boxOf(leaf));
    expect(boxes()).toEqual(boxes());
  });
});
