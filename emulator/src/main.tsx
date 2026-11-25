// Entry point. Loads the Kit (unchanged, from assets/), the self-hosted fonts and
// the page layout CSS, then mounts the site.

import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/800';
import '@fontsource/atkinson-hyperlegible-next/400';
import '@fontsource/atkinson-hyperlegible-next/700';
import '@fontsource/atkinson-hyperlegible-mono/500';
import '@fontsource/atkinson-hyperlegible-mono/700';
import '@fontsource/courier-prime/700';
import '@fontsource/vt323/400';
import '../../assets/tokens.css';
import '../../assets/components/bundle.css';
import './styles/site.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
