import { h } from 'vue';
import type { Tree } from './membership.ts';

export function renderTree(root: Tree) {
  const nodes: { x: number; y: number; symbol: string; terminal: boolean }[] = [];
  const edges: { from: number; to: number }[] = [];
  let leaves = 0, depth = 0, limited = false;
  function visit(tree: Tree, level: number): number {
    const index = nodes.length;
    nodes.push({ x: 0, y: 30 + level * 64, symbol: tree.symbol, terminal: tree.children === null });
    depth = Math.max(depth, level);
    if (nodes.length >= 400 || level >= 80) { limited = true; nodes[index].x = 30 + leaves++ * 48; return index; }
    const children = tree.children === null ? [] : tree.children.length ? tree.children : [{ symbol: 'Λ', children: null }];
    const ids: number[] = [];
    for (const child of children) {
      if (nodes.length >= 400) { limited = true; break; }
      const to = visit(child, level + 1);
      ids.push(to); edges.push({ from: index, to });
    }
    nodes[index].x = ids.length ? (nodes[ids[0]].x + nodes[ids[ids.length - 1]].x) / 2 : 30 + leaves++ * 48;
    return index;
  }
  visit(root, 0);
  const width = Math.max(120, leaves * 48 + 12), height = depth * 64 + 62;
  return h('div', { class: 'cfg-tree-preview' }, [
    limited ? h('p', { class: 'cfg-muted' }, 'Tree preview reached its display limit.') : null,
    h('div', { class: 'cfg-tree-scroll', tabindex: 0, 'aria-label': 'Scrollable parse tree' }, [
      h('svg', { width, height, viewBox: '0 0 ' + width + ' ' + height, role: 'img', 'aria-label': 'Parse tree for selected derivation' }, [
        ...edges.map(e => h('line', { x1: nodes[e.from].x, y1: nodes[e.from].y + 15, x2: nodes[e.to].x, y2: nodes[e.to].y - 15, class: 'cfg-tree-edge' })),
        ...nodes.map((node, index) => h('g', { key: index, transform: 'translate(' + node.x + ' ' + node.y + ')' }, [
          h('circle', { r: 15, class: node.terminal ? 'cfg-tree-terminal' : 'cfg-tree-variable' }),
          h('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'cfg-tree-symbol' }, node.symbol)
        ]))
      ])
    ])
  ]);
}
