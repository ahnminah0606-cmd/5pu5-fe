import { useEffect, useId, useRef, useState } from 'react';
import './searchable-filter-select.css';
import useContainedFilterMenu from '../hooks/useContainedFilterMenu.js';

export default function SearchableFilterSelect({ label, description, value, options, onChange, disabled = false, className = '', searchPlaceholder = '사업자명 검색' }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const root = useRef(null);
  const input = useRef(null);
  const list = useRef(null);
  const id = useId();
  const selected = options.find(([key]) => key === value)?.[1] || '';
  const matches = options.filter(([,text]) => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const menuStyle = useContainedFilterMenu(open && !disabled, root, input, list, matches.length);
  const close = () => { setOpen(false); setQuery(''); };
  const show = () => { if (!open) { setQuery(''); setActive(Math.max(0, options.findIndex(([key]) => key === value))); setOpen(true); } };
  const choose = key => { onChange(key); close(); input.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const dismiss = event => { if (!root.current?.contains(event.target)) { setOpen(false); setQuery(''); } };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-active="true"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, query, open]);
  return <div className={`filter-select filter-select-searchable ${className}`.trim()} ref={root}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
    <label htmlFor={`${id}-input`} className="filter-select-label">{label}{description && <span className="filter-select-description">{description}</span>}</label>
    <div className="filter-select-search-field">
      <input id={`${id}-input`} ref={input} type="text" role="combobox" autoComplete="off" disabled={disabled}
        aria-expanded={open && !disabled} aria-autocomplete="list" aria-controls={`${id}-options`}
        aria-activedescendant={open && matches[active] ? `${id}-option-${active}` : undefined}
        placeholder={open ? searchPlaceholder : ''} value={open ? query : selected}
        onFocus={show} onClick={show}
        onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); }}
        onKeyDown={event => {
          if(event.nativeEvent.isComposing) return;
          if(event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); }
          else if(event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if(!open) { show(); return; }
            setActive(index => Math.max(0, Math.min(matches.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
          } else if(event.key === 'Enter' && open) {
            event.preventDefault(); if(matches[active]) choose(matches[active][0]);
          }
        }} />
      <svg className={`filter-search-chevron${open ? ' is-open' : ''}`} width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="m3 4.5 3 3 3-3"/></svg>
    </div>
    {open && !disabled && <div ref={list} style={menuStyle} className="filter-select-options filter-search-options" id={`${id}-options`} role="listbox" aria-label={`${label} 목록`}>
      {matches.map(([key,text], index) => <div key={key} id={`${id}-option-${index}`} role="option" aria-selected={key === value} data-active={index === active}
        onPointerMove={() => setActive(index)} onMouseDown={event => event.preventDefault()} onClick={() => choose(key)}>
        <span>{text}</span><span aria-hidden="true">{key === value ? '✓' : ''}</span>
      </div>)}
      {!matches.length && <p className="filter-search-empty" role="status">검색 결과가 없어요.</p>}
    </div>}
  </div>;
}
