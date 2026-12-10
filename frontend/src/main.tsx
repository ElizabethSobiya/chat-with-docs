import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initTheme } from './store/ui';
import './styles/index.css';

initTheme();

async function start() {
  // Until the real service is wired up, dev runs against MSW. The DEV guard is
  // statically false in a production build, so the worker is dropped from the
  // bundle rather than merely code-split out of the entry chunk.
  if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS !== 'false') {
    const { worker } = await import('./mocks/browser');
    await worker.start({ onUnhandledRequest: 'bypass' });
  }

  const container = document.getElementById('root');
  if (!container) throw new Error('No #root element');

  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
