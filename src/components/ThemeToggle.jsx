// # 2026-11-10 | 화면 모드 전환과 선택 저장. 첫 방문은 기기의 화면 설정 사용
import { useEffect, useRef, useState } from 'react';
import WinterScene from './WinterScene.jsx';

export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.season === 'winter' ? 'winter' : document.documentElement.dataset.theme || 'light');
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'winter' ? 'dark' : theme;
    document.documentElement.dataset.season = theme === 'winter' ? 'winter' : '';
    try { localStorage.setItem('5pus-theme', theme); } catch { /* 저장 제한 시 현재 화면에서만 적용 */ }
  }, [theme]);
  useEffect(() => {
    if (!open) return;
    const dismiss = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  const dark = theme === 'dark';
  return <><div className="theme-picker" ref={root} onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); root.current?.querySelector('button')?.focus(); } }}>
    <button type="button" className="theme-toggle" aria-label={`화면 모드 선택 · 현재 ${theme === 'winter' ? '겨울' : dark ? '다크' : '화이트'} 모드`} title="화면 모드 선택" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {theme === 'winter' ? <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M8 4l4 3 4-3M8 20l4-3 4 3M3 11l4-2V4M21 13l-4 2v5M3 13l4 2v5M21 11l-4-2V4" /> : dark ? <path d="M20.2 15.2A8.7 8.7 0 0 1 8.8 3.8a8.8 8.8 0 1 0 11.4 11.4Z" fill="currentColor" stroke="none" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>}
    </svg>
    </button>
    {open && <div className="theme-picker-menu" role="menu" aria-label="화면 모드">
      {[['light', '화이트 모드', '☀'], ['dark', '다크 모드', '☾'], ['winter', '겨울 모드', '❄']].map(([key, label, icon]) => <button key={key} type="button" role="menuitemradio" aria-checked={theme === key} onClick={() => { setTheme(key); setOpen(false); root.current?.querySelector('button')?.focus(); }}><span aria-hidden="true">{icon}</span>{label}<span aria-hidden="true">{theme === key ? '✓' : ''}</span></button>)}
    </div>}
  </div><WinterScene active={theme === 'winter'} /></>;
}
