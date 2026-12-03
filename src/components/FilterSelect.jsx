// # 2026-11-05 | 입력칸 아래에 같은 너비로 펼쳐지는 필터 목록
import { useEffect, useId, useRef, useState } from 'react';
import useContainedFilterMenu from '../hooks/useContainedFilterMenu.js';

export default function FilterSelect({ label, description, value, options, onChange, disabled = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const id = useId();
  const menu = useRef(null);
  const menuStyle = useContainedFilterMenu(open && !disabled, root, trigger, menu, options.length);
  useEffect(() => {
    if (!open) return;
    const close = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return <div className={`filter-select ${className}`.trim()} ref={root}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); trigger.current.focus(); } }}>
    <span id={`${id}-label`} className="filter-select-label">{label}{description && <span className="filter-select-description">{description}</span>}</span>
    <button ref={trigger} disabled={disabled} type="button" className="filter-select-trigger" aria-labelledby={`${id}-label ${id}-value`} aria-expanded={open} aria-controls={`${id}-options`} onClick={() => setOpen(current => !current)}>
      <span id={`${id}-value`}>{options.find(option => option[0] === value)?.[1]}</span>
      {!disabled && <span aria-hidden="true" className={`filter-select-chevron${open ? ' is-open' : ''}`}>⌄</span>}
    </button>
    {open && !disabled && <div ref={menu} style={menuStyle} id={`${id}-options`} className="filter-select-options" role="group" aria-labelledby={`${id}-label`}>
      {options.map(([key, text]) => <button key={key} type="button" aria-pressed={key === value} onClick={() => { onChange(key); setOpen(false); trigger.current.focus(); }}>
        <span>{text}</span><span aria-hidden="true">{key === value ? '✓' : ''}</span>
      </button>)}
    </div>}
  </div>;
}
