import {CanvasTexture, LinearFilter, PlaneGeometry, SRGBColorSpace, type Mesh} from 'three/webgpu';
import type {BuildContext} from '../types';

const FONT = "600 64px 'Avenir Next Condensed', 'Arial Narrow', 'Helvetica Neue', sans-serif";

/**
 * A printed legend lying flat on a surface (facing +Y), `height` metres tall, centred on the
 * origin. `ink` is a CSS colour.
 */
export function legend(ctx: BuildContext, text: string, height: number, ink = '#2a2a2f'): Mesh {
  const canvas = document.createElement('canvas');
  const measure = canvas.getContext('2d');
  if (!measure) throw new Error('2D canvas is not available');
  measure.font = FONT;
  const spacing = 6;
  const textWidth = [...text].reduce((w, ch) => w + measure.measureText(ch).width + spacing, 0);
  canvas.width = Math.ceil(textWidth + 24);
  canvas.height = 96;
  const draw = canvas.getContext('2d');
  if (!draw) throw new Error('2D canvas is not available');
  draw.font = FONT;
  draw.fillStyle = ink;
  draw.textBaseline = 'middle';
  let x = 12;
  for (const ch of text) {
    draw.fillText(ch, x, 50);
    x += draw.measureText(ch).width + spacing;
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  map.anisotropy = 4;
  const width = (height * canvas.width) / canvas.height;
  const plane = ctx.part(new PlaneGeometry(width, height).rotateX(-Math.PI / 2), 'ink', {
    map,
    cutout: true,
  });
  plane.castShadow = false;
  plane.receiveShadow = false;
  plane.name = `legend:${text}`;
  return plane;
}
