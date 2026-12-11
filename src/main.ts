import { mount } from 'svelte';
import App from './App.svelte';
// Inter with its optical-size axis, bundled with the app (no remote font requests).
import '@fontsource-variable/inter/opsz.css';
import './app.css';

mount(App, { target: document.getElementById('app')! });
