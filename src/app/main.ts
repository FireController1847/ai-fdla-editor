import { createApp } from 'vue';
import { initializeTheme } from './theme.ts';
import { App } from './App.ts';
import '../styles/index.css';
import '../styles/theme.css';

initializeTheme();
createApp(App).mount('#app');
