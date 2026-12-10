import { RADIUS, WIDTH, HEIGHT, type GraphMachine, type Point, type State } from './model.ts';
import { outlineDistance, type NodeShape, type ShapeResolver } from './node-shape.ts';
export interface RoutedEdge {
  from: number; to: number; symbols: string[]; path: string; label: Point;
}
const add = (a: Point, b: Point, scale = 1): Point => ({ x: a.x + b.x * scale, y: a.y + b.y * scale });
const vector = (a: Point, b: Point): Point => ({ x: b.x - a.x, y: b.y - a.y });
const length = (p: Point): number => Math.hypot(p.x, p.y);
const unit = (p: Point): Point => { const d = length(p) || 1; return { x: p.x / d, y: p.y / d }; };
const distance = (a: Point, b: Point): number => length(vector(a, b));
const xy = (p: Point): string => p.x.toFixed(2) + ' ' + p.y.toFixed(2);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function quadratic(a: Point, b: Point, c: Point, t: number): Point {
  const u = 1 - t;
  return { x: u*u*a.x + 2*u*t*b.x + t*t*c.x, y: u*u*a.y + 2*u*t*b.y + t*t*c.y };
}
function penalty(point: Point, obstacles: readonly State[], clearance: number): number {
  let result = 0;
  for (const state of obstacles) result += Math.max(0, clearance - distance(point, state)) * 5;
  result += 3 * (Math.max(0, 16 - point.x) + Math.max(0, point.x - WIDTH + 16)
    + Math.max(0, 16 - point.y) + Math.max(0, point.y - HEIGHT + 16));
  return result;
}
function between(a: State, b: State, states: State[], reverse: boolean, shapeOf: ShapeResolver): { path: string; label: Point } {
  const direction = unit(vector(a, b));
  const normal = { x: -direction.y, y: direction.x };
  const center = mid(a, b);
  const obstacles = states.filter(s => s.id !== a.id && s.id !== b.id);
  const offsets = reverse ? [58, 96, 144, 192, 252, 312] : [0, 58, -58, 96, -96, 144, -144, 216, -216, 312, -312];
  let best: { path: string; label: Point; score: number } | undefined;
  for (const offset of offsets) {
    const control = add(center, normal, offset);
    const fromDirection = unit(vector(a, control)), toDirection = unit(vector(b, control));
    const start = add(a, fromDirection, outlineDistance(shapeOf(a), fromDirection) + 1);
    const end = add(b, toDirection, outlineDistance(shapeOf(b), toDirection) + 5);
    const label = add(quadratic(start, control, end, .5), normal, offset < 0 ? -13 : 13);
    let score = Math.abs(offset) * .2 + penalty(label, obstacles, RADIUS + 25);
    for (let i = 0; i <= 20; i++) score += penalty(quadratic(start, control, end, i / 20), obstacles, RADIUS + 15);
    if (!best || score < best.score) best = { path: 'M ' + xy(start) + ' Q ' + xy(control) + ' ' + xy(end), label, score };
  }
  return best!;
}
function loop(state: State, states: State[], shape: NodeShape): { path: string; label: Point } {
  const obstacles = states.filter(s => s.id !== state.id);
  const directions = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
  let best: { path: string; label: Point; score: number } | undefined;
  for (const [index, outward] of directions.entries()) {
    const side = { x: -outward.y, y: outward.x };
    const fromDirection = unit(add({ x: outward.x * 25, y: outward.y * 25 }, side, -20));
    const toDirection = unit(add({ x: outward.x * 28, y: outward.y * 28 }, side, 24));
    const start = shape === 'circle' ? add(add(state, outward, 25), side, -20) : add(state, fromDirection, outlineDistance(shape, fromDirection) + 1);
    const end = shape === 'circle' ? add(add(state, outward, 28), side, 24) : add(state, toDirection, outlineDistance(shape, toDirection) + 5);
    const c1 = add(add(state, outward, 94), side, -54);
    const c2 = add(add(state, outward, 94), side, 54);
    const label = add(state, outward, 94);
    const score = index + penalty(label, obstacles, 72) + penalty(c1, obstacles, 45) + penalty(c2, obstacles, 45);
    if (!best || score < best.score) best = { path: 'M ' + xy(start) + ' C ' + xy(c1) + ' ' + xy(c2) + ' ' + xy(end), label, score };
  }
  return best!;
}
export function routeEdges(machine: GraphMachine, shapeOf: ShapeResolver = () => 'circle'): RoutedEdge[] {
  const groups = new Map<string, { from: number; to: number; symbols: string[] }>();
  for (const t of machine.transitions) {
    const key = t.from + ':' + t.to;
    let group = groups.get(key);
    if (!group) { group = { from: t.from, to: t.to, symbols: [] }; groups.set(key, group); }
    group.symbols.push(t.symbol);
  }
  const result: RoutedEdge[] = [];
  for (const group of groups.values()) {
    const a = machine.states.find(s => s.id === group.from);
    const b = machine.states.find(s => s.id === group.to);
    if (!a || !b) continue;
    const geometry = a.id === b.id ? loop(a, machine.states, shapeOf(a)) :
      between(a, b, machine.states, groups.has(b.id + ':' + a.id), shapeOf);
    result.push({ ...group, symbols: [...new Set(group.symbols)].sort((a, b) => a.localeCompare(b)), ...geometry });
  }
  return result;
}
