import { RADIUS, type Point } from './model.ts';

export type NodeShape = 'circle' | 'rectangle' | 'diamond' | 'oval';
export type ShapeResolver = (state: import('./model.ts').State) => NodeShape;
export const NODE_DIMENSIONS: Record<NodeShape, { x: number; y: number }> = {
  circle: { x: RADIUS, y: RADIUS },
  rectangle: { x: 36, y: 26 },
  diamond: { x: 44, y: 32 },
  oval: { x: 40, y: 25 }
};

/** Distance from the center to the outline along a unit direction. */
export function outlineDistance(shape: NodeShape, direction: Point): number {
  const { x, y } = NODE_DIMENSIONS[shape];
  const dx = Math.abs(direction.x), dy = Math.abs(direction.y);
  if (!dx && !dy) return 0;
  if (shape === 'rectangle') return Math.min(dx ? x / dx : Infinity, dy ? y / dy : Infinity);
  if (shape === 'diamond') return 1 / (dx / x + dy / y);
  return 1 / Math.hypot(dx / x, dy / y);
}
