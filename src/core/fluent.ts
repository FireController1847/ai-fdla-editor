import { setTheme, ButtonDefinition, FluentDesignSystem } from '@fluentui/web-components';
import { webDarkTheme, webLightTheme } from '@fluentui/tokens';

export function initializeFluent(): void {
  ButtonDefinition.define(FluentDesignSystem.registry);

  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const applyTheme = (): void => {
    setTheme(dark.matches ? webDarkTheme : webLightTheme);
    document.documentElement.style.colorScheme = dark.matches ? 'dark' : 'light';
  };

  applyTheme();
  dark.addEventListener('change', applyTheme);
}
