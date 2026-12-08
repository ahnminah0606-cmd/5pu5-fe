import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import { MODEL_TABS_KEY, baseModel, closeModelTab, moveModelTab, normalizeModelTabs, readModelTabs } from '../utils/modelTabs.js';
import './model-tabs.css';

export default function ModelTabs({ models, selected, onSelect, onHover, onMenuOpen }) {
  const [tabs, setTabs] = useState(() => {
    try { return readModelTabs(localStorage.getItem(MODEL_TABS_KEY), models); }
    catch { return normalizeModelTabs([], models); }
  });
  const lastSelection = useRef(selected);
  const tabsRef = useRef(tabs), nav = useRef(null), plus = useRef(null), menu = useRef(null), trash = useRef(null), gesture = useRef(null);
  const [open, setOpen] = useState(false), [search, setSearch] = useState(''), [position, setPosition] = useState({ left: 0, top: 0 });
  const [editing, setEditing] = useState(false), [drag, setDrag] = useState(null), [ready, setReady] = useState(false), [notice, setNotice] = useState('');
  function commit(next, persist = true) {
    tabsRef.current = next; setTabs(next);
    if (persist) try { localStorage.setItem(MODEL_TABS_KEY, JSON.stringify(next)); } catch { /* 현재 화면에서는 계속 사용할 수 있다. */ }
  }
  useEffect(() => {
    let next = normalizeModelTabs(tabsRef.current, models);
    if (models.includes(selected) && !next.includes(selected)) {
      if(lastSelection.current===selected) { if(next[0])onSelect(next[0]); }
      else next=[...next,selected];
    }
    lastSelection.current=selected;
    if (next.join('|') !== tabsRef.current.join('|')) commit(next);
  }, [models, selected]);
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
    setReady(g.deleteArmed && tabsRef.current.length > 1 && inTrash(x, y));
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
    if (cancelled) { commit(g.before, false); setEditing(false); return; }
    if (g.active && g.deleteArmed && inTrash(event.clientX, event.clientY)) {
      const next = closeModelTab(tabsRef.current, g.model, selected, models); commit(next.tabs);
      if (next.selected !== selected) onSelect(next.selected);
      setNotice(next.tabs.length === tabsRef.current.length && next.tabs.includes(g.model) ? '마지막 모델 탭은 유지합니다.' : `${g.model} 탭을 닫았어요. +에서 다시 추가할 수 있어요.`);
    } else if (!g.active && !editing) onSelect(g.model);
    if (g.active) commit([...tabsRef.current]);
  }
  function down(event, model) {
    if (event.button !== 0) return;
    event.preventDefault(); event.currentTarget.focus(); onMenuOpen();
    const r = event.currentTarget.getBoundingClientRect();
    const g = { model, id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY,
      offsetX: event.clientX - r.left, offsetY: event.clientY - r.top, width: r.width, height: r.height, top: r.top,
      before: [...tabsRef.current], active: false, deleteArmed: editing };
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
    if (target) { const r = target.getBoundingClientRect(); commit(moveModelTab(tabsRef.current, g.model, target.dataset.modelTab, event.clientX > r.left + r.width / 2), false); }
  }
  function keyboard(event, model) {
    if (event.key === 'Escape') { end(event, true); setEditing(false); setOpen(false); return; }
    if (event.key === 'F2') { event.preventDefault(); setEditing(true); onMenuOpen(); return; }
    const index = tabs.indexOf(model);
    if (editing && ['Delete', 'Backspace'].includes(event.key)) {
      event.preventDefault(); const next = closeModelTab(tabs, model, selected, models); commit(next.tabs); if (next.selected !== selected) onSelect(next.selected); return;
    }
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === undefined) return;
    event.preventDefault(); const target = tabs[next];
    if (event.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) commit(moveModelTab(tabs, model, target, event.key === 'ArrowRight'));
    else onSelect(target);
    requestAnimationFrame(() => [...nav.current.querySelectorAll('[data-model-tab]')].find(button => button.dataset.modelTab === (event.shiftKey ? model : target))?.focus());
  }
  const available = models.filter(model => !tabs.includes(model) && model.toLowerCase().includes(search.trim().toLowerCase()));
  return <>
    <div ref={nav} className={`gpu-navigation-tabs personalized-model-tabs${editing ? ' is-editing' : ''}`} role="tablist" aria-label="GPU 모델"
      onPointerMove={move} onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)} onLostPointerCapture={event => { if (gesture.current) end(event, true); }}>
      {tabs.map(model => <div className="gpu-model-tab-wrap" key={model}><button type="button" role="tab" data-model-tab={model} aria-selected={selected === model} aria-controls="main-content"
        tabIndex={selected === model ? 0 : -1} title="클릭해 보기 · 꾹 눌러 탭 편집"
        className={`gpu-navigation-tab gpu-model-tab${selected === model ? ' active' : ''}${drag?.model === model ? ' is-dragging' : ''}`}
        onPointerDown={event => down(event, model)} onKeyDown={event => keyboard(event, model)}
        onClick={event => { if (event.detail === 0 && !editing) onSelect(model); }}
        onMouseEnter={() => { if (!gesture.current && !editing && !open) onHover(model); }}>{model}</button><button type="button" className="gpu-model-close" aria-label={`${model} 탭 닫기`} disabled={tabs.length===1} title={tabs.length===1?'마지막 모델 탭은 유지합니다':'탭 닫기'} onPointerDown={event=>event.stopPropagation()} onClick={()=>{onMenuOpen();const next=closeModelTab(tabsRef.current,model,selected,models);commit(next.tabs);if(next.selected!==selected)onSelect(next.selected);setNotice(`${model} 탭을 닫았어요. +에서 다시 추가할 수 있어요.`);}}>×</button></div>)}
      <button ref={plus} type="button" className="gpu-model-add" aria-label="모델 탭 추가" aria-expanded={open} aria-controls="gpu-model-menu"
        onClick={() => { setOpen(value => !value); setSearch(''); setEditing(false); onMenuOpen(); }}><Plus size={18} aria-hidden="true" /></button>
      {editing && <button type="button" className="gpu-model-done" onClick={() => setEditing(false)}>완료</button>}
    </div>
    <span className="model-tabs-status" role="status">{notice}</span>
    {open && createPortal(<section ref={menu} id="gpu-model-menu" className="gpu-model-menu" style={{ left: position.left, top: position.top, maxHeight: Math.max(120, innerHeight - position.top - 16) }} aria-label="모델 탭 추가 목록"
      onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); plus.current?.focus(); } }}>
      <label className="gpu-model-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="추가할 모델 검색" placeholder="추가할 모델 검색" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <p>필요한 모델을 메뉴에 추가하세요</p>
      <div className="gpu-model-options">{available.map(model => <button type="button" key={model} onClick={() => { commit([...tabsRef.current, model]); setOpen(false); onSelect(model); }}><span>{model}</span><Plus size={16} aria-hidden="true" /></button>)}</div>
      {!available.length && <p>{search ? '검색한 모델이 없어요.' : '모든 모델이 메뉴에 있어요.'}</p>}
      <small>끌어서 순서 이동 · 꾹 누르면 ×로 닫기</small>
    </section>, document.body)}
    {editing && createPortal(<div ref={trash} data-model-tab-trash className={`gpu-model-trash${ready ? ' is-ready' : ''}`}><Trash2 size={19} aria-hidden="true" /><span>{tabs.length===1 ? '마지막 모델 탭은 유지해요' : ready ? '놓으면 메뉴에서 닫혀요' : '탭 버리기'}</span><button type="button" aria-label="탭 편집 완료" onClick={() => setEditing(false)}><Check size={17} aria-hidden="true" /></button></div>, document.body)}
    {drag && createPortal(<div className="gpu-model-drag-ghost" style={{ width: drag.width, height: drag.height, transform: `translate(${drag.x}px,${drag.y}px)` }} aria-hidden="true">{drag.model}</div>, document.body)}
  </>;
}
