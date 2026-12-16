import { mount } from 'svelte';
import App from './App.svelte';
import { uiScale } from './lib/uiScale.svelte';
import { installRendererLogging } from './lib/diagnostics';
import './app.css';

installRendererLogging();
// Sent before the first frame so the window opens at the remembered interface size.
uiScale.apply();
mount(App, { target: document.getElementById('app')! });
