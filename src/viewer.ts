// The model viewer: `/viewer.html?part=<name>&look=<id>` shows one entry of any `*.viewer.ts`
// file alone. Flat parts (textures) are drawn here; 3D parts are shown by the world core.
import type {ViewerPart, ViewerParts} from './world/types';

const modules = import.meta.glob<{parts: ViewerParts}>('./**/*.viewer.ts');

export async function findPart(name: string): Promise<ViewerPart | null> {
  for (const load of Object.values(modules)) {
    const {parts} = await load();
    const part = parts[name];
    if (part) return part;
  }
  return null;
}

export async function listParts(): Promise<string[]> {
  const names: string[] = [];
  for (const load of Object.values(modules)) names.push(...Object.keys((await load()).parts));
  return names.sort();
}

async function start(): Promise<void> {
  const flat = document.getElementById('flat');
  const canvas = document.getElementById('viewer');
  if (!flat || !canvas) return;
  const name = new URLSearchParams(location.search).get('part');
  const part = name ? await findPart(name) : null;
  if (!part) {
    canvas.style.display = 'none';
    const names = await listParts();
    flat.textContent = names.length ? `Parts: ${names.join(', ')}` : 'No parts yet.';
    return;
  }
  if (part.kind === 'flat') {
    canvas.style.display = 'none';
    part.draw(flat);
    return;
  }
  const {showModel} = await import('./world/viewerScene');
  await showModel(canvas as HTMLCanvasElement, part);
}

void start();
