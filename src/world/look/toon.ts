import {
  Color,
  DataTexture,
  DoubleSide,
  HemisphereLight,
  MeshBasicNodeMaterial,
  MeshToonNodeMaterial,
  NearestFilter,
  NoToneMapping,
  PCFShadowMap,
  PointLight,
  RedFormat,
  RenderPipeline,
  UnsignedByteType,
  type Material,
  type Node,
  type Texture,
} from 'three/webgpu';
import {
  float,
  materialColor,
  max,
  mix,
  modelPosition,
  positionWorld,
  smoothstep,
  texture,
  toonOutlinePass,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type {Pressing} from '../../data/types';
import type {MaterialOptions, MaterialSlot} from '../types';
import {pressed, seeThrough} from './pressing';
import {cacheKey, cutOut, LAMP_AT, sunlight, vignette} from './studio';
import type {FullLook, LookHost, LookRuntime} from './types';

/** Flat colours, bright and playful, as in an illustrated game world. */
const PALETTE: Record<MaterialSlot, string> = {
  plinth: '#f7efe2',
  plate: '#3a3550',
  platter: '#3d3856',
  mat: '#e0a66a',
  rubber: '#2b2740',
  metal: '#cfd3dc',
  darkMetal: '#4a4466',
  chrome: '#eef1f6',
  carbon: '#35304c',
  accent: '#ff6a3d',
  key: '#fff6e6',
  acrylic: '#cfe9f2',
  ink: '#2b2740',
  vinyl: '#27233a',
  shellac: '#3a2a2a',
  paper: '#fff8ea',
  card: '#fffdf6',
  kraft: '#e3b877',
  wood: '#d9894f',
  woodDark: '#a55f34',
  wall: '#f6e7cf',
  floor: '#f0bd84',
  rug: '#7b6fe0',
  fabric: '#f2e8d8',
  cone: '#fff6e6',
  ceramic: '#fff6e6',
  leaf: '#3fae6b',
  brass: '#f2b84b',
  bristle: '#2b2740',
  white: '#fffaf0',
  black: '#2b2740',
};

/** The colour of the outlines. */
const INK = '#2b2740';

/** The light levels of the four steps that shading falls in, from facing away to facing. */
function lightSteps(): DataTexture {
  const levels = new Uint8Array([0.45, 0.72, 0.9, 1].map((level) => Math.round(level * 255)));
  const steps = new DataTexture(levels, 4, 1, RedFormat, UnsignedByteType);
  steps.minFilter = NearestFilter;
  steps.magFilter = NearestFilter;
  steps.generateMipmaps = false;
  steps.needsUpdate = true;
  return steps;
}

/**
 * Shaded like the rest, but without an outline: the ink pass picks out toon materials by these
 * two flags (the node material takes the first one from `MeshToonMaterial`'s defaults), and
 * this one carries neither.
 */
class BareToonMaterial extends MeshToonNodeMaterial {
  constructor(parameters?: ConstructorParameters<typeof MeshToonNodeMaterial>[0]) {
    super(parameters);
    Object.assign(this, {isMeshToonMaterial: false, isMeshToonNodeMaterial: false});
  }
}

/** A surface that is simply bright, more so when lit. */
class GlowMaterial extends MeshBasicNodeMaterial {
  /** Share of the glow colour that shows. A clone keeps the same uniform. */
  brightness = uniform(0.25);
}

/** The half angle of a highlight wedge. */
const WEDGE = Math.PI / 12;
/** The line through the middle of both wedges, seen from above. */
const SHINE = vec3(Math.SQRT1_2, 0, Math.SQRT1_2);

/**
 * A record in the cartoon manner: the tracks read as rings, and two wedges of shine stay where
 * they are while it turns under them. `own` is the record's colour.
 */
function recordColor(grooves: Texture, own: Node<'vec3'> | Node<'color'> = materialColor) {
  const cut = texture(grooves, vec2(0.5, uv().y)).r;
  const rings = mix(float(1.35), float(1), smoothstep(0.35, 0.6, cut));
  // From the record's centre in world space, which turning does not change.
  const along = positionWorld.sub(modelPosition).normalize().dot(SHINE).abs();
  const edge = float(Math.cos(WEDGE));
  const soft = along.fwidth();
  const shine = mix(float(1), float(1.5), smoothstep(edge.sub(soft), edge.add(soft), along));
  return own.mul(rings).mul(shine);
}

/**
 * A record pressed in colour: two flat colours. Where it is clear, what lies behind shows through
 * its playing surfaces; the body stays solid.
 */
function press(material: MeshToonNodeMaterial, pressing: Pressing, grooves?: Texture): void {
  const vinyl = pressed(pressing);
  const rgb = grooves ? recordColor(grooves, vinyl.flat) : vinyl.flat;
  // The shadow pass reads the alpha of a transparent material's colour.
  material.colorNode = vec4(rgb, 1);
  if (!grooves || !seeThrough(pressing)) return;
  material.transparent = true;
  material.opacityNode = max(vinyl.opacity, 0.45);
}

export function createToonLook(): FullLook {
  const materials = new Map<string, Material>();
  const hovers = new WeakMap<Material, Material>();
  const gradientMap = lightSteps();

  function make(slot: MaterialSlot, options: MaterialOptions): MeshToonNodeMaterial {
    const clear = slot === 'acrylic';
    const pressing = slot === 'vinyl' ? options.pressing : undefined;
    // The ink pass would show through the playing surfaces of a clear record.
    const showsThrough =
      options.grooves !== undefined && pressing !== undefined && seeThrough(pressing);
    const bare = clear || options.cutout || options.inkless || showsThrough;
    const Toon = bare ? BareToonMaterial : MeshToonNodeMaterial;
    const material = new Toon({
      color: new Color(
        options.map && !options.color ? '#ffffff' : (options.color ?? PALETTE[slot]),
      ),
    });
    material.gradientMap = gradientMap;
    if (options.map) material.map = options.map;
    if (options.doubleSided) material.side = DoubleSide;
    if (options.cutout) cutOut(material);
    if (clear) {
      material.transparent = true;
      material.opacity = 0.22;
      material.depthWrite = false;
      material.side = DoubleSide;
    }
    if (pressing) {
      press(material, pressing, options.grooves);
    } else if ((slot === 'vinyl' || slot === 'shellac') && options.grooves) {
      material.colorNode = recordColor(options.grooves);
    }
    material.name = slot;
    return material;
  }

  return {
    id: 'toon',

    material(slot, options = {}) {
      const key = cacheKey(slot, options);
      let material = materials.get(key);
      if (!material) {
        material = make(slot, options);
        materials.set(key, material);
      }
      return material;
    },

    glowMaterial(hex) {
      const material = new GlowMaterial({color: new Color(hex)});
      material.colorNode = materialColor.mul(material.brightness);
      return material;
    },

    setGlowLevel(material, level) {
      (material as GlowMaterial).brightness.value = 0.25 + 0.75 * Math.max(0, level);
    },

    hover(material) {
      let lit = hovers.get(material);
      if (!lit) {
        lit = material.clone();
        (lit as MeshToonNodeMaterial).color.multiplyScalar(1.12);
        hovers.set(material, lit);
      }
      return lit;
    },

    install(host) {
      return installToon(host);
    },
  };
}

function installToon({renderer, scene, camera}: LookHost): LookRuntime {
  renderer.toneMapping = NoToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  scene.background = new Color('#bfe0ff');
  scene.environment = null;

  // The sky light is what turns the shadows lavender.
  const sky = new HemisphereLight('#dfe9ff', '#b9a6e8', 1.25);
  const sun = sunlight('#fff4e0', 2.4);
  sun.shadow.radius = 1;
  const lamp = new PointLight('#ffd08a', 0, 3, 2);
  lamp.position.set(...LAMP_AT);
  scene.add(sky, sun, sun.target, lamp);

  const pipeline = new RenderPipeline(renderer);
  const inked = toonOutlinePass(scene, camera, new Color(INK), 0.0028);
  pipeline.outputNode = inked.mul(vignette(0.9));

  return {
    render() {
      pipeline.render();
    },

    compile: () => inked.compileAsync(renderer),

    setQuality(quality) {
      sun.castShadow = quality !== 'low';
    },

    setPractical(name, level) {
      // The deck's own lights are bright surfaces here: they light nothing around them.
      if (name === 'lamp') lamp.intensity = level * 0.28;
    },

    setFocus() {},

    dispose() {
      scene.remove(sky, sun, sun.target, lamp);
      sun.dispose();
      scene.background = null;
      pipeline.dispose();
      inked.dispose();
    },
  };
}
