import { computed, defineComponent, h, ref } from 'vue';
import { features } from '../features/feature-registry.ts';
import { ThemeMenu, type ThemeMenuHandle } from './theme-menu.ts';
import type { FeatureId } from '../features/feature-definitions.ts';

const appIconUrl = new URL('../assets/app-icon.webp', import.meta.url).href;

const ACTIVE_TAB_KEY = 'fdla-editor.ui.active-tab.v1';

function restoreActiveTab(): FeatureId {
  try {
    const saved = window.localStorage.getItem(ACTIVE_TAB_KEY);
    return features.find(feature => feature.id === saved)?.id ?? 'regular-expression';
  } catch {
    return 'regular-expression';
  }
}

const tabId = (id: FeatureId): string => `feature-tab-${id}`;
const panelId = (id: FeatureId): string => `feature-panel-${id}`;

export const App = defineComponent({
  name: 'App',
  setup() {
    const themeMenu = ref<ThemeMenuHandle | null>(null);
    const activeId = ref<FeatureId>(restoreActiveTab());
    const activeFeature = computed(() => features.find(feature => feature.id === activeId.value));

    function activate(id: FeatureId): void {
      activeId.value = id;
      try { window.localStorage.setItem(ACTIVE_TAB_KEY, id); }
      catch { /* Navigation still works when browser storage is unavailable. */ }
    }

    function onTabKeydown(event: KeyboardEvent, index: number): void {
      let nextIndex: number;
      switch (event.key) {
        case 'ArrowRight':
          nextIndex = (index + 1) % features.length;
          break;
        case 'ArrowLeft':
          nextIndex = (index + features.length - 1) % features.length;
          break;
        case 'Home':
          nextIndex = 0;
          break;
        case 'End':
          nextIndex = features.length - 1;
          break;
        default:
          return;
      }

      const next = features[nextIndex];
      if (!next) return;
      event.preventDefault();
      activate(next.id);
      document.getElementById(tabId(next.id))?.focus();
    }

    return () => h('div', { class: 'app-shell' }, [
      h('header', { class: 'app-header' }, [
        h('img', { class: 'app-icon', src: appIconUrl, alt: '', width: 32, height: 32 }),
        h('h1', { class: 'app-title' }, [
          h('span', { class: 'app-title-brand' }, 'FDLA Editor'),
          activeFeature.value ? h('span', { class: 'app-title-context' }, [
            h('span', { class: 'app-title-dot', 'aria-hidden': 'true' }, '·'),
            h('span', { class: 'app-title-feature' }, activeFeature.value.label),
            h('span', { class: 'app-version', title: 'Application version' }, 'v' + activeFeature.value.version)
          ]) : null
        ]),
        h('button', { type: 'button', class: 'theme-trigger', 'aria-haspopup': 'dialog', onClick: (event: MouseEvent) => themeMenu.value?.open(event.currentTarget) }, 'Theme')
      ]),
      h('nav', { class: 'app-navigation', 'aria-label': 'Formal language applications' }, [
        h('div', { class: 'app-tab-list', role: 'tablist', 'aria-label': 'Applications' },
          features.map((feature, index) => h('button', {
            key: feature.id,
            id: tabId(feature.id),
            type: 'button',
            role: 'tab',
            class: 'app-tab',
            'aria-selected': activeId.value === feature.id,
            'aria-controls': panelId(feature.id),
            tabindex: activeId.value === feature.id ? 0 : -1,
            onClick: () => activate(feature.id),
            onKeydown: (event: KeyboardEvent) => onTabKeydown(event, index)
          }, feature.label))
        )
      ]),
      h(ThemeMenu, { ref: themeMenu }),
      h('main', { class: 'app-workspace', 'aria-label': 'Editor workspace' },
        features.map(feature => h('section', {
          key: feature.id,
          id: panelId(feature.id),
          role: 'tabpanel',
          'aria-labelledby': tabId(feature.id),
          tabindex: 0,
          hidden: activeId.value !== feature.id,
          class: 'app-panel'
        }, [
          h(feature.component)
        ]))
      )
    ]);
  }
});
