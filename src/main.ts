import { mount } from 'svelte';
import App from './App.svelte';
import { uiScale } from './lib/uiScale.svelte';
import './app.css';

// Sent before the first frame so the window opens at the remembered interface size.
uiScale.apply();
mount(App, { target: document.getElementById('app')! });
