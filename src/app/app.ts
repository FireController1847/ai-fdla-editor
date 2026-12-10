import { createApp } from 'vue';
import { initializeFluent } from '../core/fluent.ts';
import { App } from './App.ts';
import '../styles/index.css';

initializeFluent();
createApp(App).mount('#app');
