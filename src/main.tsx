import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener(
    'unhandledrejection',
    (event) => {
      const reason = event?.reason;
      const message = reason instanceof Error ? reason.message : String(reason ?? '');
      const stack = reason instanceof Error ? String(reason.stack ?? '') : '';
      if (
        message.includes('WebSocket closed without opened') ||
        message.includes('failed to connect to websocket') ||
        stack.includes('@vite/client')
      ) {
        event.preventDefault();
      }
    },
    true
  );
}

createRoot(document.getElementById('root')!).render(<App />);

