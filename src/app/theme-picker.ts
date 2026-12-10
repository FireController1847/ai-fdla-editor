import { defineComponent, h } from 'vue';
import { useTheme } from './theme.ts';

export const ThemePicker = defineComponent({
  name: 'ThemePicker',
  setup() {
    const theme = useTheme();

    return () => h('label', { class: 'theme-picker' }, [
      h('span', 'Theme'),
      h('select', {
        value: theme.preference.value,
        'aria-label': 'Theme',
        onChange: (event: Event) => {
          if (!(event.target instanceof HTMLSelectElement)) return;
          const value = event.target.value;
          if (value === 'system') {
            theme.setThemePreference(value);
            return;
          }
          const selected = theme.themes.find(option => option.id === value);
          if (selected) theme.setThemePreference(selected.id);
        }
      }, [
        h('option', { value: 'system' }, 'System'),
        ...theme.themes.map(option => h('option', {
          key: option.id,
          value: option.id
        }, option.label))
      ])
    ]);
  }
});
