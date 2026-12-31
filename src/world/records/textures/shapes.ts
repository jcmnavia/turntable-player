import type {Ctx2D} from './index';

function circle(ctx: Ctx2D, x: number, y: number, radius: number): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
}

export function fillCircle(ctx: Ctx2D, x: number, y: number, radius: number): void {
  circle(ctx, x, y, radius);
  ctx.fill();
}

export function strokeCircle(ctx: Ctx2D, x: number, y: number, radius: number): void {
  circle(ctx, x, y, radius);
  ctx.stroke();
}
