import {
  CircleGeometry,
  PerspectiveCamera,
  Scene,
  Timer,
  WebGPURenderer,
  type Object3D,
} from 'three/webgpu';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createBuildContext, rematerial} from './build';
import {getLook} from './look';
import type {LookRuntime} from './look/types';
import type {LookId, ViewerPart} from './types';

declare global {
  interface Window {
    /** For screenshots: lets a script move the viewer's camera and switch looks. */
    __viewer?: {
      camera: PerspectiveCamera;
      controls: OrbitControls;
      scene: Scene;
      root: Object3D;
      setLook(id: LookId): void;
      runtime(): LookRuntime;
      /** True once the first frame is on screen. */
      ready: boolean;
    };
  }
}

/** Shows one 3D part alone on a neutral floor, with a camera that can be dragged around. */
export async function showModel(
  canvas: HTMLCanvasElement,
  part: Extract<ViewerPart, {kind: 'model'}>,
): Promise<void> {
  const params = new URLSearchParams(location.search);
  let look = getLook((params.get('look') as LookId | null) ?? 'studio');

  const renderer = new WebGPURenderer({canvas, antialias: true});
  await renderer.init();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.02, 40);
  const distance = part.distance ?? 1.1;
  const target = part.target ?? [0, 0.05, 0];
  camera.position.set(
    target[0] + distance * 0.55,
    target[1] + distance * 0.5,
    target[2] + distance * 0.75,
  );

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...target);
  controls.enableDamping = true;
  controls.update();

  const ctx = createBuildContext(() => look);
  const floor = ctx.part(new CircleGeometry(6, 48).rotateX(-Math.PI / 2), 'wall');
  floor.castShadow = false;
  floor.name = 'viewer-floor';
  scene.add(floor);

  const root = part.build(ctx);
  scene.add(root);

  let runtime = look.install({renderer, scene, camera});
  runtime.setPractical('lamp', params.get('lamp') === '0' ? 0 : 1);

  const resize = (): void => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  const viewer = {
    camera,
    controls,
    scene,
    root,
    ready: false,
    runtime: () => runtime,
    setLook(id: LookId) {
      runtime.dispose();
      look = getLook(id);
      rematerial(scene, look);
      runtime = look.install({renderer, scene, camera});
      runtime.setPractical('lamp', 1);
    },
  };
  window.__viewer = viewer;

  const timer = new Timer();
  let frames = 0;
  renderer.setAnimationLoop(() => {
    timer.update();
    part.animate?.(timer.getElapsed(), timer.getDelta());
    controls.update();
    runtime.render();
    if (++frames === 3) viewer.ready = true;
  });
}
