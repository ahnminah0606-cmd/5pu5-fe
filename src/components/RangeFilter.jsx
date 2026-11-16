// # 2026-11-16 | 범위 없음·고정값도 같은 입력 틀을 사용하여 모델별 정렬과 높이를 유지
import { useId } from 'react';
import { rangeValue } from '../utils/rangeValue.js';
export default function RangeFilter({ label, unit, min, max, step = 1, value, onChange, disabled = false, emptyMessage = '데이터 준비 중' }) {
  const id = useId();
  const available = Number.isFinite(min) && Number.isFinite(max);
  const fixed = available && min === max;
  const inactive = disabled || !available || fixed;
  const selected = available ? value || [min, max] : ['', ''];
  function update(index, raw) {
    if (inactive) return;
    const number = rangeValue(raw, min, max, step);
    if (number === null) return;
    onChange(index === 0 ? [Math.min(number, selected[1]), selected[1]] : [selected[0], Math.max(number, selected[0])]);
  }
  return <fieldset className="range-filter" disabled={inactive}>
    <legend>{label} <span>{unit}</span></legend>
    <div className="range-values">
      <label htmlFor={`${id}-min`}>최소<input id={`${id}-min`} type="number" min={min} max={available ? selected[1] : undefined} step={Number.isInteger(step) ? step : 'any'} value={selected[0]} placeholder="—" onChange={e => update(0,e.target.value)} aria-label={`${label} 최소값`} /></label>
      <span aria-hidden="true">—</span>
      <label htmlFor={`${id}-max`}>최대<input id={`${id}-max`} type="number" min={available ? selected[0] : undefined} max={max} step={Number.isInteger(step) ? step : 'any'} value={selected[1]} placeholder="—" onChange={e => update(1,e.target.value)} aria-label={`${label} 최대값`} /></label>
    </div>
    {inactive ? <div className="dual-range is-inactive" aria-hidden="true"><div className="dual-range-track" /></div>
      : <div className="dual-range" style={{'--range-start':`${(selected[0]-min)/(max-min)*100}%`,'--range-end':`${(selected[1]-min)/(max-min)*100}%`}}>
        <div className="dual-range-track" />
        <input type="range" min={min} max={max} step={step} value={selected[0]} onChange={e=>update(0,e.target.value)} aria-label={`${label} 최소 슬라이더`} style={{zIndex:selected[0]===max?4:2}} />
        <input type="range" min={min} max={max} step={step} value={selected[1]} onChange={e=>update(1,e.target.value)} aria-label={`${label} 최대 슬라이더`} />
      </div>}
    <div className="range-limits">{!available ? <span>{emptyMessage}</span> : fixed ? <span>고정값 {min}</span> : <><span>{min}</span><span>{max}</span></>}</div>
  </fieldset>;
}
