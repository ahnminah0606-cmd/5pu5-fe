import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import { closeModelTab, moveModelTab } from '../utils/modelTabs.js';
import './model-tabs.css';

export default function ModelTabs({ models, preferences, selected, onSelect, onHover, onMenuOpen }) {
  const [draft, setDraft] = useState(null);
  const tabs = draft ?? preferences.tabs;
  const locked = ['loading', 'load-error'].includes(preferences.status);
  const nav = useRef(null), plus = useRef(null), menu = useRef(null), trash = useRef(null), gesture = useRef(null);
  const [open, setOpen] = useState(false), [search, setSearch] = useState(''), [position, setPosition] = useState({ left: 0, top: 0 });
  const [editing, setEditing] = useState(false), [drag, setDrag] = useState(null), [ready, setReady] = useState(false), [notice, setNotice] = useState('');
  function removeTab(model, current = tabs) {
    if (current.length <= 1) return;
    const next = closeModelTab(current, model, selected, models);
    preferences.change(next.tabs);
    if (next.selected && next.selected !== selected) onSelect(next.selected);
    setNotice(`${model} 탭을 닫았어요.`);
  }
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = plus.current.getBoundingClientRect(), width = Math.min(332, innerWidth - 32);
      setPosition({ left: Math.max(16, Math.min(anchor.left, innerWidth - width - 16)), top: anchor.bottom + 8 });
    };
    place(); menu.current?.querySelector('input')?.focus();
    const outside = event => { if (!menu.current?.contains(event.target) && !plus.current?.contains(event.target)) setOpen(false); };
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true); document.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); document.removeEventListener('pointerdown', outside); };
  }, [open]);
  useEffect(() => () => clearTimeout(gesture.current?.timer), []);
  const inTrash = (x, y) => {
    const r = trash.current?.getBoundingClientRect();
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };
  function moveGhost(g, x, y) {
    setDrag({ model: g.model, width: g.width, height: g.height, x: Math.max(0, Math.min(x - g.offsetX, innerWidth - g.width)),
      y: g.deleteArmed ? Math.max(0, Math.min(y - g.offsetY, innerHeight - g.height)) : g.top });
    setReady(g.deleteArmed && inTrash(x, y));
  }
  function begin(g, remove = false) {
    if (gesture.current !== g) return;
    clearTimeout(g.timer); g.active = true;
    if (remove) { g.deleteArmed = true; setEditing(true); }
    setOpen(false); onMenuOpen(); moveGhost(g, g.lastX, g.lastY);
  }
  function end(event, cancelled = false) {
    const g = gesture.current; if (!g) return;
    clearTimeout(g.timer); gesture.current = null;
    if (nav.current?.hasPointerCapture(g.id)) nav.current.releasePointerCapture(g.id);
    setDrag(null); setReady(false);
    setDraft(null);
    if (cancelled) { setEditing(false); return; }
    if (g.active && g.deleteArmed && inTrash(event.clientX, event.clientY)) removeTab(g.model, g.order);
    else if (g.active) preferences.change(g.order);
    else if (!editing) onSelect(g.model);
  }
  function down(event, model) {
    if (event.button !== 0 || locked) return;
    event.preventDefault(); event.currentTarget.focus(); onMenuOpen();
    const r = event.currentTarget.getBoundingClientRect();
    const g = { model, id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY,
      offsetX: event.clientX - r.left, offsetY: event.clientY - r.top, width: r.width, height: r.height, top: r.top,
      order: tabs, active: false, deleteArmed: editing };
    gesture.current = g; nav.current.setPointerCapture(event.pointerId);
    if (!editing) g.timer = setTimeout(() => begin(g, true), 650);
  }
  function move(event) {
    const g = gesture.current; if (!g || g.id !== event.pointerId) return;
    g.lastX = event.clientX; g.lastY = event.clientY;
    if (!g.active) { if (Math.hypot(g.x - event.clientX, g.y - event.clientY) < 6) return; begin(g); }
    event.preventDefault(); moveGhost(g, event.clientX, event.clientY);
    const target = [...nav.current.querySelectorAll('[data-model-tab]')].find(button => {
      const r = button.getBoundingClientRect();
      return button.dataset.modelTab !== g.model && event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top - 10 && event.clientY <= r.bottom + 10;
    });
    if (target) { const r = target.getBoundingClientRect(); g.order = moveModelTab(g.order, g.model, target.dataset.modelTab, event.clientX > r.left + r.width / 2); setDraft(g.order); }
  }
  function keyboard(event, model) {
    if (event.key === 'Escape') { end(event, true); setEditing(false); setOpen(false); return; }
    if (!locked && event.key === 'F2') { event.preventDefault(); setEditing(true); onMenuOpen(); return; }
    const index = tabs.indexOf(model);
    if (editing && ['Delete', 'Backspace'].includes(event.key)) {
      event.preventDefault(); removeTab(model); return;
    }
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === undefined) return;
    event.preventDefault(); const target = tabs[next];
    if (event.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) preferences.change(moveModelTab(tabs, model, target, event.key === 'ArrowRight'));
    else onSelect(target);
    requestAnimationFrame(() => [...nav.current.querySelectorAll('[data-model-tab]')].find(button => button.dataset.modelTab === (event.shiftKey ? model : target))?.focus());
  }
  const available = models.filter(model => !tabs.includes(model) && model.toLowerCase().includes(search.trim().toLowerCase()));
  return <>
    <div ref={nav} className={`gpu-navigation-tabs personalized-model-tabs${editing ? ' is-editing' : ''}`} role="tablist" aria-label="GPU 모델"
      onPointerMove={move} onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)} onLostPointerCapture={event => { if (gesture.current) end(event, true); }}>
      {tabs.filter(model => models.includes(model)).map(model => <div className="gpu-model-tab-wrap" key={model}><button type="button" role="tab" data-model-tab={model} aria-selected={selected === model} aria-controls="main-content"
        tabIndex={selected === model ? 0 : -1} title="클릭해 보기 · 꾹 눌러 탭 편집"
        className={`gpu-navigation-tab gpu-model-tab${selected === model ? ' active' : ''}${drag?.model === model ? ' is-dragging' : ''}`}
        onPointerDown={event => down(event, model)} onKeyDown={event => keyboard(event, model)}
        onClick={event => { if ((event.detail === 0 || locked) && !editing) onSelect(model); }}
        onMouseEnter={() => { if (!gesture.current && !editing && !open) onHover(model); }}>{model}</button><button type="button" className="gpu-model-close" disabled={tabs.length <= 1} aria-label={`${model} 탭 닫기`} title="탭 닫기" onPointerDown={event => event.stopPropagation()} onClick={() => { onMenuOpen(); removeTab(model); }}>×</button></div>)}
      <button ref={plus} type="button" className="gpu-model-add" aria-label="모델 탭 추가" aria-expanded={open} aria-controls="gpu-model-menu"
        onClick={() => { setOpen(value => !value); setSearch(''); setEditing(false); onMenuOpen(); }}><Plus size={18} aria-hidden="true" />{preferences.status.endsWith('-error') && <span className="gpu-tab-sync-alert" aria-label="탭 동기화 확인 필요">!</span>}</button>
      {editing && <button type="button" className="gpu-model-done" onClick={() => setEditing(false)}>완료</button>}
    </div>
    <span className="model-tabs-status" role="status">{notice}</span>
    {open && createPortal(<section ref={menu} id="gpu-model-menu" className="gpu-model-menu" style={{ left: position.left, top: position.top, maxHeight: Math.max(120, innerHeight - position.top - 16) }} aria-label="모델 탭 추가 목록"
      onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); plus.current?.focus(); } }}>
      <label className="gpu-model-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="추가할 모델 검색" placeholder="추가할 모델 검색" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <p>필요한 모델을 메뉴에 추가하세요</p>
      {preferences.status === 'loading' && <p role="status">탭을 불러오는 중이에요.</p>}
      {['load-error', 'save-error'].includes(preferences.status) && <p role="status">
        {preferences.status === 'load-error' ? '계정의 탭 구성을 불러오지 못했어요.' : '탭 변경을 계정에 저장하지 못했어요.'}
        {' '}<button type="button" onClick={preferences.retry}>다시 시도</button>
      </p>}
      <div className="gpu-model-options">{available.map(model => <button type="button" key={model} disabled={locked} onClick={() => { preferences.change([...tabs, model]); setOpen(false); onSelect(model); }}><span>{model}</span><Plus size={16} aria-hidden="true" /></button>)}</div>
      {!available.length && <p>{search ? '검색한 모델이 없어요.' : '모든 모델이 메뉴에 있어요.'}</p>}
      <small>끌어서 순서 이동 · 꾹 누르면 ×로 닫기</small>
    </section>, document.body)}
    {editing && createPortal(<div ref={trash} data-model-tab-trash className={`gpu-model-trash${ready ? ' is-ready' : ''}`}><Trash2 size={19} aria-hidden="true" /><span>{ready ? '놓으면 메뉴에서 닫혀요' : '탭 버리기'}</span><button type="button" aria-label="탭 편집 완료" onClick={() => setEditing(false)}><Check size={17} aria-hidden="true" /></button></div>, document.body)}
    {drag && createPortal(<div className="gpu-model-drag-ghost" style={{ width: drag.width, height: drag.height, transform: `translate(${drag.x}px,${drag.y}px)` }} aria-hidden="true">{drag.model}</div>, document.body)}
  </>;
}
