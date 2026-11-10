// # 2026-11-10 | 화면 모드 전환과 선택 저장. 첫 방문은 기기의 화면 설정 사용
import { useEffect, useState } from 'react';

export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('5pus-theme', theme); } catch { /* 저장 제한 시 현재 화면에서만 적용 */ }
  }, [theme]);
  const dark = theme === 'dark';
  return <button type="button" className="theme-toggle" aria-label={dark ? '라이트 모드로 전환' : '다크 모드로 전환'} title={dark ? '라이트 모드' : '다크 모드'} aria-pressed={dark} onClick={() => setTheme(dark ? 'light' : 'dark')}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></> : <path d="M20.2 15.2A8.7 8.7 0 0 1 8.8 3.8a8.8 8.8 0 1 0 11.4 11.4Z" fill="currentColor" stroke="none" />}
    </svg>
  </button>;
}
