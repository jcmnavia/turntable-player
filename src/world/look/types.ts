import type {Material, PerspectiveCamera, Scene, WebGPURenderer} from 'three/webgpu';
import type {Quality} from '../../state/types';
import type {Look} from '../types';

/** What a look needs from the world to set itself up. */
export interface LookHost {
  renderer: WebGPURenderer;
  scene: Scene;
  camera: PerspectiveCamera;
}

/** Lights in the scene that the app switches or dims. */
export type Practical = 'lamp' | 'strobe' | 'target' | 'meters';

/** A look installed in a scene: its lights, environment and post-processing. */
export interface LookRuntime {
  /** Draws one frame. */
  render(): void;
  setQuality(quality: Quality): void;
  /** Brightness 0..1 of a practical light. */
  setPractical(light: Practical, level: number): void;
  /** Distance from the camera that should be sharpest, metres. */
  setFocus(distance: number): void;
  dispose(): void;
}

export interface FullLook extends Look {
  /** The material a part shows while the pointer is over it. */
  hover(material: Material): Material;
  install(host: LookHost): LookRuntime;
}
