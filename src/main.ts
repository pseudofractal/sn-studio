import { mount } from 'svelte';
import App from './App.svelte';
// Inter with its optical-size axis, bundled with the app (no remote font requests).
import '@fontsource-variable/inter/opsz.css';
import './app.css';

mount(App, { target: document.getElementById('app')! });

// The service worker caches the app so it keeps working offline; development builds skip it so
// edits are never served stale.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    // The PDF writer is loaded on demand; fetch it once through the worker so PDF export also
    // works offline.
    .then(() => import('./lib/render/pdf'))
    .catch((error: unknown) => {
      console.warn('Offline support is unavailable:', error);
    });
}
