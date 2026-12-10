import { createApp } from 'vue';
import { initializeTheme } from './theme.ts';
import { App } from './App.ts';
import { initializeWorkspace } from './workspace.ts';
import '../styles/index.css';
import '../styles/theme.css';
import '../styles/popup-dialog.css';

initializeTheme();
createApp(App).mount('#app');
void initializeWorkspace();
