// # 2026-11-05 | 5PUS 로고와 GPU 모델 탭 표시 및 선택·키보드 이동 처리
import { useEffect, useRef, useState } from 'react';
import GpuFilterPanel from './GpuFilterPanel.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import { GPU_MODELS } from '../utils/gpuModels.js';
import useAuthSession from '../hooks/useAuthSession.js';
import { authEnabled } from '../services/authSession.js';

export default function GpuNavigation({ models = GPU_MODELS, selectedGpu, onGpuChange, onHome, filtersByModel, onApplyFilters }) {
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

  function handleKeyDown(event, index) {
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % models.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + models.length) % models.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = models.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    onGpuChange(models[next]);
    event.currentTarget.parentElement.children[next].focus();
  }

  return (
    <header className="gpu-navigation" onMouseLeave={closeLater}>
      <button className="gpu-navigation-brand" type="button" aria-label="5PUS 홈" onClick={onHome}>
        <img src="/assets/5PUS-master.svg" alt="5PUS" width="76" height="32" />
      </button>
      <div className="gpu-navigation-tabs" role="tablist" aria-label="GPU 모델">
        {models.map((model, index) => (
          <button key={model} type="button" role="tab" aria-selected={selectedGpu === model}
            onMouseEnter={() => { keepOpen(); setHoveredModel(model); }}
            aria-controls="main-content" tabIndex={selectedGpu === model || (!models.includes(selectedGpu) && index === 0) ? 0 : -1}
            className={`gpu-navigation-tab${selectedGpu === model ? ' active' : ''}`}
            onClick={() => onGpuChange(model)} onKeyDown={event => handleKeyDown(event, index)}>
            {model}
          </button>
        ))}
      </div>
      <div className="gpu-navigation-actions">
        <ThemeToggle />
        {authEnabled && (session.status === 'signed-in' ? (
          <details className="gpu-account-menu">
            <summary className="gpu-account-button" aria-label={`${session.user?.display_name || '내 계정'} 계정 메뉴`}>
              {session.user?.display_name || '내 계정'}
            </summary>
            <div className="gpu-account-popover">
              <button type="button" onClick={() => session.logout()}>로그아웃</button>
            </div>
          </details>
        ) : (
          <button type="button" className="gpu-account-button" onClick={() => session.requireLogin()}
            disabled={session.status === 'checking' || session.status === 'loading'}>로그인</button>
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
