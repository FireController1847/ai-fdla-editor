import { defineComponent, h } from 'vue';

// A temporary empty workspace; each feature may replace this with its own UI.
export function createEmptyWorkspace(name: string) {
  return defineComponent({
    name,
    setup() {
      return () => h('div', { class: 'feature-workspace' });
    }
  });
}
