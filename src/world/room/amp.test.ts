import {Box3, Vector3, type Object3D} from 'three/webgpu';
import {describe, expect, it} from 'vitest';
import {buildAmp} from './amp';
import {fakeCtx, meshesOf} from './testing/fakeCtx';

function build() {
  const amp = buildAmp(fakeCtx().ctx);
  amp.root.updateMatrixWorld(true);
  return amp;
}

const boxOf = (object: Object3D): Box3 => new Box3().setFromObject(object, true);
const centreOf = (object: Object3D): Vector3 => boxOf(object).getCenter(new Vector3());

describe('the amplifier', () => {
  it('stands on its origin within its measures', () => {
    const box = boxOf(build().root);
    const size = box.getSize(new Vector3());
    expect(size.x).toBeLessThanOrEqual(0.41);
    expect(size.y).toBeLessThanOrEqual(0.13);
    expect(size.z).toBeLessThanOrEqual(0.34);
    expect(box.min.y).toBeCloseTo(0, 5);
  });

  it('has twelve ventilation slots in its top', () => {
    const slots: Object3D[] = [];
    build().root.traverse((object) => {
      if (object.name === 'vent') slots.push(object);
    });
    expect(slots).toHaveLength(12);
  });

  it('has two backlit meters on the left of its front, left one first', () => {
    const {meterLights} = build();
    expect(meterLights).toHaveLength(2);
    for (const light of meterLights) expect(light.userData.glowColor).toBe('#ffb347');
    expect(centreOf(meterLights[0]).x).toBeLessThan(centreOf(meterLights[1]).x);
    expect(boxOf(meterLights[1]).max.x).toBeLessThan(0);
  });

  it('builds both needles at rest, 1 mm in front of their faces', () => {
    const {needles, meterLights} = build();
    expect(needles).toHaveLength(2);
    needles.forEach((needle, i) => {
      expect(needle.rotation.z).toBeCloseTo(-0.6, 6);
      expect(centreOf(needle).z - centreOf(meterLights[i]).z).toBeCloseTo(0.001, 5);
    });
  });

  it('swings each needle from the left to the right, inside its window', () => {
    const {root, needles, meterLights} = build();
    needles.forEach((needle, i) => {
      const face = boxOf(meterLights[i]);
      const pivot = needle.getWorldPosition(new Vector3());
      expect(pivot.x).toBeCloseTo(face.getCenter(new Vector3()).x, 6);
      expect(pivot.y).toBeCloseTo(face.min.y, 6);
      for (const [angle, side] of [
        [-0.6, -1],
        [0, 0],
        [0.6, 1],
      ]) {
        needle.rotation.z = angle;
        root.updateMatrixWorld(true);
        const tip = needle.localToWorld(new Vector3(0, 0.036, 0));
        expect(Math.sign(Math.round((tip.x - pivot.x) * 1000))).toBe(side);
        expect(tip.x).toBeGreaterThan(face.min.x);
        expect(tip.x).toBeLessThan(face.max.x);
        expect(tip.y).toBeLessThan(face.max.y);
      }
    });
  });

  it('has a volume knob built at -2.4 that turns about the axis out of its panel', () => {
    const {volumeKnob} = build();
    expect(volumeKnob.rotation.z).toBeCloseTo(-2.4, 6);
    const axis = new Vector3(0, 0, 1).transformDirection(volumeKnob.matrixWorld);
    expect(axis.z).toBeCloseTo(1, 6);
    expect(volumeKnob.position.x).toBeGreaterThan(0);
  });

  it('has a pointer that points up on a knob at zero', () => {
    const {root, volumeKnob} = build();
    volumeKnob.rotation.z = 0;
    root.updateMatrixWorld(true);
    const pointer = volumeKnob.getObjectByName('pointer')!;
    const offset = centreOf(pointer).sub(volumeKnob.getWorldPosition(new Vector3()));
    expect(offset.x).toBeCloseTo(0, 5);
    expect(offset.y).toBeGreaterThan(0.01);
  });

  it('marks the point in front of the panel between its meters', () => {
    const {root, meterLights} = build();
    const anchor = root.getObjectByName('anchor:meters')!.getWorldPosition(new Vector3());
    const between = centreOf(meterLights[0]).add(centreOf(meterLights[1])).multiplyScalar(0.5);
    expect(anchor.x).toBeCloseTo(between.x, 5);
    expect(anchor.y).toBeCloseTo(between.y, 5);
    expect(anchor.z).toBeCloseTo(boxOf(root.getObjectByName('panel')!).max.z + 0.05, 5);
  });

  it('has a power lamp and two input lamps that glow', () => {
    const {powerLamp, inputLamps} = build();
    expect(powerLamp.userData.glowColor).toBe('#ff5a1f');
    expect(inputLamps.phono.userData.glowColor).toBe('#ffb347');
    expect(inputLamps.stream.userData.glowColor).toBe('#ffb347');
    expect(centreOf(inputLamps.stream).x - centreOf(inputLamps.phono).x).toBeCloseTo(0.03, 5);
  });

  it('makes every mesh through the context', () => {
    for (const mesh of meshesOf(build().root)) {
      expect(mesh.userData.slot ?? mesh.userData.glowColor).toBeDefined();
    }
  });
});
