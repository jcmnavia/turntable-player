import {
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  PointLight,
  RenderPipeline,
  UnsignedByteType,
  type Material,
  type Object3D,
} from 'three/webgpu';
import {
  builtinAOContext,
  color,
  float,
  floor,
  fract,
  mix,
  mrt,
  mx_noise_float,
  normalView,
  packNormalToRGB,
  pass,
  positionLocal,
  positionWorld,
  sample,
  screenUV,
  sin,
  smoothstep,
  texture,
  unpackRGBToNormal,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {ssao} from 'three/addons/tsl/display/SSAONode.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {Quality} from '../../state/types';
import {LAYOUT, type MaterialOptions, type MaterialSlot} from '../types';
import type {FullLook, LookHost, LookRuntime, Practical} from './types';

interface Spec {
  color: string;
  roughness: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  sheenColor?: string;
  sheenRoughness?: number;
  anisotropy?: number;
  anisotropyRotation?: number;
  opacity?: number;
  transmission?: number;
  thickness?: number;
  ior?: number;
  envMapIntensity?: number;
}

const QUARTER = Math.PI / 2;

/** Late afternoon in a listening room: warm wood, a pale deck, one orange accent. */
const SPECS: Record<MaterialSlot, Spec> = {
  plinth: {color: '#ebe5d9', roughness: 0.48, clearcoat: 0.4, clearcoatRoughness: 0.3},
  plate: {color: '#2b2b30', roughness: 0.42, metalness: 0.85},
  platter: {
    color: '#222226',
    roughness: 0.3,
    metalness: 1,
    anisotropy: 0.7,
    anisotropyRotation: QUARTER,
  },
  mat: {color: '#b08a63', roughness: 0.95},
  rubber: {color: '#161618', roughness: 0.85},
  metal: {color: '#c8c6c1', roughness: 0.3, metalness: 1},
  darkMetal: {color: '#27272c', roughness: 0.4, metalness: 0.9},
  chrome: {color: '#f2f2f2', roughness: 0.07, metalness: 1},
  carbon: {color: '#1a1a1e', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12},
  accent: {color: '#ff5a1f', roughness: 0.42, metalness: 0.5},
  key: {color: '#dcd7cd', roughness: 0.6},
  acrylic: {
    color: '#dfe7ea',
    roughness: 0.03,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    opacity: 0.16,
  },
  ink: {color: '#2a2a2f', roughness: 0.8},
  vinyl: {
    color: '#060607',
    roughness: 0.22,
    anisotropy: 0.94,
    anisotropyRotation: QUARTER,
    envMapIntensity: 0.18,
  },
  shellac: {color: '#17120e', roughness: 0.42, anisotropy: 0.5, anisotropyRotation: QUARTER},
  paper: {color: '#efe9dc', roughness: 0.92},
  card: {color: '#f4f1ea', roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.4},
  kraft: {color: '#c9a66b', roughness: 0.95},
  wood: {color: '#7d4c2b', roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.4},
  woodDark: {color: '#412818', roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.5},
  wall: {color: '#3d5a56', roughness: 0.96},
  floor: {color: '#b88a5c', roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.5},
  rug: {color: '#b3553a', roughness: 1, sheen: 0.6, sheenColor: '#e8a184', sheenRoughness: 0.7},
  fabric: {color: '#c9bfb1', roughness: 1, sheen: 0.4, sheenColor: '#ffffff', sheenRoughness: 0.8},
  cone: {color: '#e6dfd0', roughness: 0.85},
  ceramic: {color: '#e4ded2', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2},
  leaf: {color: '#2f6b45', roughness: 0.55},
  brass: {color: '#c9a04a', roughness: 0.28, metalness: 1},
  bristle: {color: '#101012', roughness: 0.5, anisotropy: 0.7},
  white: {color: '#f4f1ea', roughness: 0.7},
  black: {color: '#121214', roughness: 0.6},
};

/** Brightness of a fully lit glow surface, in emissive units (above 1 so that it blooms). */
const GLOW_GAIN = 5;

function base(slot: MaterialSlot, options: MaterialOptions): MeshPhysicalNodeMaterial {
  const spec = SPECS[slot];
  const material = new MeshPhysicalNodeMaterial({
    color: new Color(options.map && !options.color ? '#ffffff' : (options.color ?? spec.color)),
    roughness: spec.roughness,
    metalness: spec.metalness ?? 0,
    clearcoat: spec.clearcoat ?? 0,
    clearcoatRoughness: spec.clearcoatRoughness ?? 0,
    sheen: spec.sheen ?? 0,
    sheenRoughness: spec.sheenRoughness ?? 1,
    anisotropy: spec.anisotropy ?? 0,
    anisotropyRotation: spec.anisotropyRotation ?? 0,
  });
  if (spec.sheenColor) material.sheenColor = new Color(spec.sheenColor);
  if (spec.envMapIntensity !== undefined) material.envMapIntensity = spec.envMapIntensity;
  if (spec.transmission) {
    material.transmission = spec.transmission;
    material.thickness = spec.thickness ?? 0.002;
    material.ior = spec.ior ?? 1.5;
    material.side = DoubleSide;
  }
  if (options.map) material.map = options.map;
  if (options.doubleSided) material.side = DoubleSide;
  if (options.cutout) {
    material.transparent = true;
    material.alphaTest = 0.25;
    material.depthWrite = false;
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
    material.polygonOffsetUnits = -2;
  }
  if (spec.opacity !== undefined) {
    material.transparent = true;
    material.opacity = spec.opacity;
    material.depthWrite = false;
    material.side = DoubleSide;
  }
  material.name = slot;
  return material;
}

/** Adds what a flat colour cannot say: grain, planks, speckle, grooves. */
function detail(
  material: MeshPhysicalNodeMaterial,
  slot: MaterialSlot,
  options: MaterialOptions,
): void {
  const tint = color(material.color);
  switch (slot) {
    case 'wood':
    case 'woodDark': {
      // Grain runs along the part's local X.
      const p = positionLocal.mul(vec3(4, 90, 90));
      const grain = mx_noise_float(p).mul(0.5).add(0.5);
      const figure = mx_noise_float(positionLocal.mul(vec3(1.5, 14, 14)))
        .mul(0.5)
        .add(0.5);
      material.colorNode = tint.mul(
        mix(float(0.72), float(1.12), grain.mul(0.6).add(figure.mul(0.4))),
      );
      material.roughnessNode = mix(float(0.42), float(0.62), grain);
      break;
    }
    case 'floor': {
      // Boards 12 cm wide running along X, each row offset and tinted on its own.
      const row = floor(positionWorld.z.div(0.12));
      const along = positionWorld.x.div(1.4).add(row.mul(0.37));
      const board = floor(along).add(row.mul(17.0));
      const boardTint = fract(sin(board.mul(12.9898)).mul(43758.5453));
      const seamZ = smoothstep(0.0, 0.012, fract(positionWorld.z.div(0.12)));
      const seamX = smoothstep(0.0, 0.004, fract(along));
      const grain = mx_noise_float(positionWorld.mul(vec3(3, 1, 70)))
        .mul(0.5)
        .add(0.5);
      material.colorNode = tint
        .mul(mix(float(0.82), float(1.1), boardTint))
        .mul(mix(float(0.9), float(1.05), grain))
        .mul(mix(float(0.45), float(1), seamZ.mul(seamX)));
      break;
    }
    case 'wall': {
      const blotch = mx_noise_float(positionWorld.mul(1.3)).mul(0.5).add(0.5);
      const fine = mx_noise_float(positionWorld.mul(40)).mul(0.5).add(0.5);
      material.colorNode = tint
        .mul(mix(float(0.9), float(1.06), blotch))
        .mul(mix(float(0.97), float(1.03), fine));
      break;
    }
    case 'mat': {
      const speck = mx_noise_float(positionLocal.mul(700)).mul(0.5).add(0.5);
      const patch = mx_noise_float(positionLocal.mul(120)).mul(0.5).add(0.5);
      material.colorNode = tint.mul(
        mix(float(0.7), float(1.12), speck.mul(0.6).add(patch.mul(0.4))),
      );
      break;
    }
    case 'rug': {
      const weave = sin(positionWorld.x.mul(900)).mul(sin(positionWorld.z.mul(900)));
      material.colorNode = tint.mul(mix(float(0.86), float(1.05), weave.mul(0.5).add(0.5)));
      break;
    }
    case 'carbon': {
      const weave = sin(uv().x.mul(260)).mul(sin(uv().y.mul(40)));
      material.colorNode = tint.mul(mix(float(0.75), float(1.5), smoothstep(-0.2, 0.2, weave)));
      break;
    }
    case 'kraft':
    case 'paper': {
      const fibre = mx_noise_float(positionLocal.mul(vec3(900, 900, 300)))
        .mul(0.5)
        .add(0.5);
      if (!options.map) material.colorNode = tint.mul(mix(float(0.93), float(1.04), fibre));
      break;
    }
    case 'vinyl':
    case 'shellac': {
      if (options.grooves) {
        // V of a record's playing surface runs from the label edge to the disc edge.
        const cut = texture(options.grooves, vec2(0.5, uv().y)).r;
        const smooth = slot === 'vinyl' ? 0.07 : 0.2;
        const grooved = slot === 'vinyl' ? 0.24 : 0.4;
        material.roughnessNode = mix(float(smooth), float(grooved), cut);
        material.colorNode = tint.mul(mix(float(1.4), float(1), cut));
      }
      break;
    }
    default:
      break;
  }
}

function cacheKey(slot: MaterialSlot, options: MaterialOptions): string {
  return [
    slot,
    options.color ?? '',
    options.map?.uuid ?? '',
    options.grooves?.uuid ?? '',
    options.doubleSided ? 'd' : '',
    options.cutout ? 'c' : '',
  ].join('|');
}

export function createStudioLook(): FullLook {
  const materials = new Map<string, Material>();
  const hovers = new WeakMap<Material, Material>();

  return {
    id: 'studio',

    material(slot, options = {}) {
      const key = cacheKey(slot, options);
      let material = materials.get(key);
      if (!material) {
        const made = base(slot, options);
        detail(made, slot, options);
        material = made;
        materials.set(key, material);
      }
      return material;
    },

    glowMaterial(hex) {
      const dark = new Color(hex).multiplyScalar(0.12);
      const material = new MeshStandardNodeMaterial({color: dark, roughness: 0.35});
      material.emissive = new Color(hex);
      material.emissiveIntensity = 0;
      return material;
    },

    setGlowLevel(material, level) {
      (material as MeshStandardNodeMaterial).emissiveIntensity = Math.max(0, level) * GLOW_GAIN;
    },

    hover(material) {
      let lit = hovers.get(material);
      if (!lit) {
        lit = material.clone();
        const standard = lit as MeshStandardNodeMaterial;
        if (standard.emissive) {
          standard.emissive = new Color('#ffd9b0');
          standard.emissiveIntensity = Math.max(standard.emissiveIntensity, 0) + 0.09;
        }
        hovers.set(material, lit);
      }
      return lit;
    },

    install(host) {
      return installStudio(host);
    },
  };
}

function installStudio({renderer, scene, camera}: LookHost): LookRuntime {
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  scene.background = new Color('#17151d');

  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  const sky = new HemisphereLight('#cfe0ff', '#6e5140', 0.5);
  scene.add(sky);

  // The sun through the window on the left.
  const sun = new DirectionalLight('#ffe1c2', 2.7);
  sun.position.set(-2.6, 2.9, 2.6);
  sun.target.position.set(-0.1, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -2.4;
  sun.shadow.camera.right = 2.4;
  sun.shadow.camera.top = 1.7;
  sun.shadow.camera.bottom = -1.7;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 9;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const lamp = new PointLight('#ffb56b', 0, 3.2, 2);
  lamp.position.set(LAYOUT.lamp.x - 0.12, 0.44, LAYOUT.lamp.z + 0.1);
  scene.add(lamp);

  const practicals = new Map<Practical, PointLight>();
  const anchors: Record<Practical, string> = {
    lamp: 'anchor:lamp',
    strobe: 'anchor:strobe',
    target: 'anchor:target',
    meters: 'anchor:meters',
  };
  const tints: Record<Practical, {color: string; gain: number; reach: number}> = {
    lamp: {color: '#ffb56b', gain: 1.5, reach: 3.2},
    strobe: {color: '#ff4a2a', gain: 0.006, reach: 0.12},
    target: {color: '#fff1d6', gain: 0.03, reach: 0.2},
    meters: {color: '#ffb347', gain: 0.03, reach: 0.4},
  };

  const pipeline = new RenderPipeline(renderer);
  const scenePass = pass(scene, camera, {samples: 4});
  const sceneColor = scenePass.getTextureNode('output');
  const glare = bloom(sceneColor, 0.22, 0.55, 0.9);
  const centre = screenUV.sub(0.5).length();
  const vignette = mix(float(0.74), float(1), smoothstep(0.86, 0.34, centre));

  // Ambient occlusion: a cheap pass of normals and depth feeds the scene's ambient light, so
  // small parts sit on their surfaces instead of floating.
  const prePass = pass(scene, camera, {type: UnsignedByteType});
  prePass.transparent = false;
  prePass.setMRT(mrt({output: packNormalToRGB(normalView)}));
  const prePassNormal = sample((at) => unpackRGBToNormal(prePass.getTextureNode().sample(at)));
  const occlusion = ssao(prePass.getTextureNode('depth'), prePassNormal, camera);
  occlusion.radius.value = 0.035;
  occlusion.intensity.value = 1.6;
  const shade = builtinAOContext(occlusion.getTextureNode().sample(screenUV).r);

  let quality: Quality = 'high';
  const compose = (): void => {
    scenePass.contextNode = quality === 'high' ? shade : null;
    scenePass.needsUpdate = true;
    const lit = quality === 'low' ? sceneColor : sceneColor.add(glare);
    pipeline.outputNode = lit.mul(vignette);
    pipeline.needsUpdate = true;
  };
  compose();

  return {
    render() {
      pipeline.render();
    },

    setQuality(next) {
      quality = next;
      sun.castShadow = next !== 'low';
      const size = next === 'high' ? 2048 : 1024;
      if (sun.shadow.mapSize.x !== size) {
        sun.shadow.mapSize.set(size, size);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      compose();
    },

    setPractical(name, level) {
      if (name === 'lamp') {
        lamp.intensity = level * tints.lamp.gain;
        return;
      }
      let light = practicals.get(name);
      if (!light) {
        const anchor: Object3D | undefined = scene.getObjectByName(anchors[name]);
        if (!anchor) return;
        light = new PointLight(tints[name].color, 0, tints[name].reach, 2);
        anchor.add(light);
        practicals.set(name, light);
      }
      light.intensity = level * tints[name].gain;
    },

    setFocus() {},

    dispose() {
      scene.remove(sky, sun, sun.target, lamp);
      for (const light of practicals.values()) light.removeFromParent();
      environment.dispose();
      scene.environment = null;
      pipeline.dispose();
    },
  };
}
