import { h, type VNode } from 'vue';
import { expressionChildren, expressionLabel, type Expression } from './expression.ts';

export function renderExpressionTree(node: Expression, select: (node: Expression) => void): VNode {
  const children = expressionChildren(node);
  return h('li', { class: 're-tree-item' }, [
    h('button', {
      type: 'button',
      class: ['re-tree-node', 're-node-' + node.kind],
      title: 'Select this subexpression in the editor',
      onClick: () => select(node)
    }, expressionLabel(node)),
    children.length ? h('ul', { class: 're-tree-children' },
      children.map(child => renderExpressionTree(child, select))) : null
  ]);
}
