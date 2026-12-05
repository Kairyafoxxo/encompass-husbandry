import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startTilt } from './tilt';
import { startSync } from './sync';
import './styles.css';

startTilt();
// Someone opening an invite link after setup lands on Settings, where the join form is.
if (new URLSearchParams(location.search).has('invite') && !location.hash.startsWith('#/')) location.hash = '#/settings';
startSync();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
