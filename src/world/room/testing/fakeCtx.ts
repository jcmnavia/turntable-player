import {Mesh, MeshBasicMaterial, type Object3D, type Texture} from 'three/webgpu';
import type {BuildContext} from '../../types';

/**
 * A stand-in `BuildContext` for tests in Node: plain meshes that remember what they were asked to
 * be, and a record of every level and map set on them.
 */
export function fakeCtx() {
  const levels: [Mesh, number][] = [];
  const maps: [Mesh, Texture | null][] = [];
  const ctx: BuildContext = {
    part(geometry, slot, options = {}) {
      const mesh = new Mesh(geometry, new MeshBasicMaterial());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.slot = slot;
      mesh.userData.options = options;
      return mesh;
    },
    glow(geometry, color) {
      const mesh = new Mesh(geometry, new MeshBasicMaterial());
      mesh.userData.glowColor = color;
      return mesh;
    },
    setLevel(glow, level) {
      levels.push([glow, level]);
    },
    setMap(part, map) {
      maps.push([part, map]);
    },
  };
  return {ctx, levels, maps};
}

/** Every mesh at or under `root`. */
export function meshesOf(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
}
