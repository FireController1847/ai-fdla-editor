import { readonly, ref } from 'vue';
import { applyFluentTheme } from '../core/fluent.ts';

export const themes = Object.freeze([
  { id: 'light', label: 'Light', appearance: 'light', browserColor: '#0f6cbd' },
  { id: 'dark', label: 'Dark', appearance: 'dark', browserColor: '#1f1f1f' }
] as const);

export type ThemeId = (typeof themes)[number]['id'];
export type ThemePreference = 'system' | ThemeId;

const THEME_STORAGE_KEY = 'fdla-editor.theme-preferences';
const preference = ref<ThemePreference>('system');
const currentTheme = ref<ThemeId>('light');
let systemAppearance: MediaQueryList | null = null;
let initialized = false;

function parsePreference(value: unknown): ThemePreference {
  if (value === 'system') return value;
  return themes.find(theme => theme.id === value)?.id ?? 'system';
}

function readSavedPreference(): ThemePreference {
  try {
    return parsePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

function applyTheme(): void {
  const resolved = preference.value === 'system'
    ? (systemAppearance?.matches ? 'dark' : 'light')
    : preference.value;
  const definition = themes.find(theme => theme.id === resolved);
  if (!definition) return;

  document.documentElement.dataset.theme = definition.id;
  document.documentElement.style.colorScheme = definition.appearance;
  applyFluentTheme(definition.appearance);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', definition.browserColor);
  currentTheme.value = definition.id;
}

export function initializeTheme(): void {
  if (initialized) return;
  initialized = true;
  systemAppearance = window.matchMedia('(prefers-color-scheme: dark)');
  preference.value = readSavedPreference();
  applyTheme();

  systemAppearance.addEventListener('change', () => {
    if (preference.value === 'system') applyTheme();
  });

  window.addEventListener('storage', event => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    preference.value = readSavedPreference();
    applyTheme();
  });
}

export function setThemePreference(value: ThemePreference): void {
  preference.value = parsePreference(value);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference.value);
  } catch {
    /* UI preferences are best-effort only. */
  }
  applyTheme();
}

export function useTheme() {
  return {
    themes,
    preference: readonly(preference),
    currentTheme: readonly(currentTheme),
    setThemePreference
  };
}
