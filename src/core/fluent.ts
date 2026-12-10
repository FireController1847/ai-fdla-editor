import { setTheme } from '@fluentui/web-components';
import { webDarkTheme, webLightTheme } from '@fluentui/tokens';

export function applyFluentTheme(appearance: 'light' | 'dark'): void {
  setTheme(appearance === 'dark' ? webDarkTheme : webLightTheme);
}
