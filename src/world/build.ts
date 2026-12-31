import {Mesh, type Material, type Object3D} from 'three/webgpu';
import type {FullLook} from './look/types';
import type {BuildContext, MaterialOptions, MaterialSlot} from './types';

interface PartTag {
  slot: MaterialSlot;
  options: MaterialOptions;
}

interface GlowTag {
  color: string;
  level: number;
}

/** Slots that let light through: they cast no shadow. */
const SHADOWLESS: ReadonlySet<MaterialSlot> = new Set(['acrylic']);

/**
 * The builder handed to every model. It tags each mesh with what it is made of, so that
 * `rematerial` can restyle a whole scene when the look changes.
 */
export function createBuildContext(look: () => FullLook): BuildContext {
  return {
    part(geometry, slot, options = {}) {
      const mesh = new Mesh(geometry, look().material(slot, options));
      mesh.castShadow = !SHADOWLESS.has(slot);
      mesh.receiveShadow = true;
      mesh.userData.part = {slot, options} satisfies PartTag;
      return mesh;
    },

    glow(geometry, color) {
      const material = look().glowMaterial(color);
      const mesh = new Mesh(geometry, material);
      mesh.userData.glow = {color, level: 0} satisfies GlowTag;
      return mesh;
    },

    setLevel(glow, level) {
      const tag = glow.userData.glow as GlowTag | undefined;
      if (!tag) return;
      tag.level = level;
      look().setGlowLevel(glow.material as Material, level);
    },

    setMap(part, map) {
      const tag = part.userData.part as PartTag | undefined;
      if (!tag) return;
      tag.options = {...tag.options, map: map ?? undefined};
      part.material = look().material(tag.slot, tag.options);
    },
  };
}

/** Gives every tagged mesh under `root` its material in `look`. */
export function rematerial(root: Object3D, look: FullLook): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const part = object.userData.part as PartTag | undefined;
    if (part) object.material = look.material(part.slot, part.options);
    const glow = object.userData.glow as GlowTag | undefined;
    if (glow) {
      const material = look.glowMaterial(glow.color);
      look.setGlowLevel(material, glow.level);
      object.material = material;
    }
  });
}
