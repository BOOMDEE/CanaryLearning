import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './features/overview/learning-overview.css';
import './features/knowledge-space/knowledge-space.css';
import './features/podcast-studio/podcast-studio.css';
import './features/auth/auth.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('应用根节点不存在。');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
