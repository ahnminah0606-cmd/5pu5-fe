// # 2026-11-05 | React 앱 실행과 공통 스타일 연결 및 잘못된 주소 처리
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import AuthDialog from './components/AuthDialog.jsx';
import './styles.css';
import './components/agent-panel.css';
import './components/price-chart-layout.css';
import './components/offering-comparison.css';
import './components/dashboard-ui.css';
if (!['/', '/index.html'].includes(window.location.pathname)) {
  window.location.replace('/404.html');
} else
  createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
      <AuthDialog />
    </React.StrictMode>,
  );
