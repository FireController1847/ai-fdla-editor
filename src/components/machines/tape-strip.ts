import { h } from 'vue';
import './tape-strip.css';

export function tapeStrip(symbols: readonly string[], active: number, description: string) {
  return h('div', { class: 'machine-tape', role: 'group', 'aria-label': description, tabindex: 0 }, [
    h('div', { class: 'machine-tape-strip' }, symbols.map((symbol, index) =>
      h('span', { key: index, class: ['machine-tape-cell', index === active && 'machine-tape-active'],
        title: index === active ? 'Current cell' : undefined }, symbol)))
  ]);
}
