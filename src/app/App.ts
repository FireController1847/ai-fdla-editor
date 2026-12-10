import { defineComponent, h } from 'vue';

export const App = defineComponent({
  name: 'App',
  setup() {
    return () => h('div', { class: 'app-shell' }, [
      h('header', { class: 'app-header' }, [
        h('h1', 'FDLA Editor')
      ]),
      h('main', { class: 'app-workspace', 'aria-label': 'Editor workspace' })
    ]);
  }
});
