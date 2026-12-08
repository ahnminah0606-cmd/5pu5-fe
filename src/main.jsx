// # 2026-11-05 | React 앱 실행과 공통 스타일 연결 및 잘못된 주소 처리
import React from 'react';
import { createRoot } from 'react-dom/client';
import { NewsFeedProvider } from './hooks/useNewsFeed.jsx';
import { getRuntimeConfig } from './services/runtimeConfig.js';
import { getPublicSettings } from './services/publicSettings.js';
import './styles.css';
import './components/agent-panel.css';
import './components/price-chart-layout.css';
import './components/offering-comparison.css';
import './components/dashboard-ui.css';
// UI와 인증 서비스가 모드를 확정하기 전에 ConfigMap 설정을 먼저 읽는다.
// 읽기에 실패하면 데모로 조용히 전환하지 않고 재시도를 안내한다.
if (!['/', '/index.html'].includes(window.location.pathname)) {
  window.location.replace('/404.html');
} else {
  const root = createRoot(document.getElementById('root'));
  let starting = false;
  async function start() {
    if (starting) return;
    starting = true;
    root.render(<main className="app-startup" role="status">화면을 준비하고 있어요…</main>);
    try {
      await getRuntimeConfig();
      getPublicSettings();
      const [{ default: App }, { default: AuthDialog }] = await Promise.all([import('./App.jsx'), import('./components/AuthDialog.jsx')]);
      root.render(<React.StrictMode><NewsFeedProvider><App /><AuthDialog /></NewsFeedProvider></React.StrictMode>);
    } catch (error) {
      root.render(<main className="app-startup"><p role="alert">{error.message || '화면을 불러올 수 없어요.'}</p><button type="button" onClick={start}>다시 시도</button></main>);
    } finally { starting = false; }
  }
  start();
}
