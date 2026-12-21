import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { QRCardPage } from './components/QRCardPage';
import { parseQrCardHash } from './utils/qrCard';
import './index.css';

// Links sent to students open just their QR card, without signing in.
const sharedCard = parseQrCardHash(window.location.hash);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {sharedCard ? <QRCardPage card={sharedCard} /> : <App />}
  </StrictMode>
);
