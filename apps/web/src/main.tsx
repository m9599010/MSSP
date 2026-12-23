import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './app/App';
import { createNotebook } from './app/create-notebook';
import './shared/theme.css';

const root = document.getElementById('root');
if (!root) throw new Error('找不到應用程式根節點');
const notebook = createNotebook();

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <App notebook={notebook} />
    </HashRouter>
  </StrictMode>,
);
