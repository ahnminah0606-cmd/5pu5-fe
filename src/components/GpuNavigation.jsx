// GPU 모델 탭과 계정 도구를 표시한다.
import { useEffect, useRef, useState } from 'react';
import { House } from 'lucide-react';
import GpuFilterPanel from './GpuFilterPanel.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import AccountMenu from './AccountMenu.jsx';
import { GPU_MODELS } from '../utils/gpuModels.js';
import useAuthSession from '../hooks/useAuthSession.js';
import { authEnabled } from '../services/authSession.js';
import NewsBell from './NewsBell.jsx';
import ModelTabs from './ModelTabs.jsx';

const loginProfileIcon = <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></svg>;

export default function GpuNavigation({ preferences, models = GPU_MODELS, selectedGpu, onGpuChange, onHome, filtersByModel, onApplyFilters, snapshot }) {
  // # 2026-11-05 | 마우스로 연 박스 안에서 필터 초안을 편집하고 적용 시 닫기
  const [hoveredModel, setHoveredModel] = useState(null);
  const session = useAuthSession();
  const closeTimer = useRef(null);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  function keepOpen() {
    clearTimeout(closeTimer.current);
  }

  function closeLater() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHoveredModel(null), 150);
  }

  return (
    <header className="gpu-navigation" onMouseLeave={closeLater}>
      {snapshot && <a className="gpu-header-wordmark" href="#dashboard" aria-label="5PUS 홈">
        <img src="/assets/5PUS-master.svg" alt="" width="76" height="28" />
      </a>}
      {onHome && <button className="gpu-navigation-brand" type="button" aria-label="5PUS 홈" onClick={onHome}>
        <House size={20} aria-hidden="true" />
      </button>}
      <ModelTabs key={session.revision} preferences={preferences} models={models} selected={selectedGpu} onSelect={onGpuChange}
        onHover={model => { keepOpen(); setHoveredModel(model); }} onMenuOpen={() => { keepOpen(); setHoveredModel(null); }} />
      <div className="gpu-navigation-actions">
        {snapshot}
        <NewsBell onLogin={session.requireLogin} />
        <ThemeToggle />
        {!authEnabled && <a className="gpu-account-button gpu-profile-button" href="/previews/auth/index.html" aria-label="로그인" title="로그인">{loginProfileIcon}</a>}
        {authEnabled && (session.status === 'signed-in' ? (
          <AccountMenu session={session} />
        ) : (
          <button type="button" className="gpu-account-button gpu-profile-button" aria-label="로그인" title="로그인" onClick={() => session.requireLogin()}
            disabled={session.status === 'checking' || session.status === 'loading'}>{loginProfileIcon}</button>
        ))}
      </div>
      {hoveredModel && models.includes(hoveredModel) && (
        <div className="gpu-hover-panel" onMouseEnter={keepOpen} onMouseLeave={closeLater}
          aria-label={`${hoveredModel} 필터 영역`}>
          <div className="gpu-hover-panel-box">
            <GpuFilterPanel key={hoveredModel} model={hoveredModel} appliedFilters={filtersByModel[hoveredModel]}
              onApply={(model, filters) => { onApplyFilters(model, filters); setHoveredModel(null); }} />
          </div>
        </div>
      )}
    </header>
  );
}
