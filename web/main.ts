import { mount } from 'svelte';
import '../src/app.css';
import './app.css';
import { installWebDesktop } from './lib/desktop';
import { uiScale } from '../src/lib/uiScale.svelte';

installWebDesktop();
uiScale.apply();

void import('./WebApp.svelte').then(({ default: WebApp }) => {
  mount(WebApp, { target: document.getElementById('app')! });
});
