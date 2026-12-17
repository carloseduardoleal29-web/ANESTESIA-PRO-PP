import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { registerSW } from './registerServiceWorker';
import './index.css';

// Registra el Service Worker de forma segura para PWA offline y Push
try {
  registerSW();
} catch (swErr) {
  console.warn('[AnestesiaPro SW] Fallback:', swErr);
}

// Iniciar renderizado con blindaje total ante excepciones
try {
  const rootElement = document.getElementById('root');
  if (rootElement) {
    const root = ReactDOM.createRoot(rootElement);
    root.render(
      <React.StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </React.StrictMode>
    );

    // Indicar al watchdog que la aplicación cargó exitosamente
    if (typeof window !== 'undefined') {
      (window as any).__ANESTESIAPRO_MOUNTED__ = true;
      const rescue = document.getElementById('ap-rescue-panel');
      if (rescue) rescue.style.display = 'none';
    }
  }
} catch (fatalErr) {
  console.error('[AnestesiaPro] Fallo crítico al montar React:', fatalErr);
  if (typeof (window as any).apForceCleanAndRestart === 'function') {
    (window as any).apForceCleanAndRestart();
  }
}

