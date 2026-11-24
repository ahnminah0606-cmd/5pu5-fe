import { useId, useState } from 'react';
import { additionalCostFields, createCostDraft, monthlyCostFields, monthlyCostTotal, operatingFields } from '../utils/costDraft.js';
import './cost-calculator-workspace.css';

const formatNumber = value => new Intl.NumberFormat('ko-KR').format(value);

function CostNumberField({ id, label, unit, value, onChange, min = 0, max, step = 'any', placeholder = '금액 입력' }) {
  return <label className="cost-field" htmlFor={id}>
    <span>{label}</span>
    <span className="cost-input-wrap"><input id={id} type="number" min={min} max={max} step={step} inputMode={step === 1 ? 'numeric' : 'decimal'}
      value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} /><span>{unit}</span></span>
  </label>;
}

export default function CostCalculatorWorkspace({ models, defaultModel, onShowPrices }) {
  const id = useId();
  const [draft, setDraft] = useState(createCostDraft);
  const [example, setExample] = useState(false);
  const model = models.includes(draft.model) ? draft.model : defaultModel;
  const enteredTotal = monthlyCostTotal(draft);
  function update(key, value) {
    setDraft(previous => ({ ...previous, [key]: value }));
    setExample(false);
  }
  return <section className="cost-workspace" aria-labelledby={`${id}-title`}>
    <header className="cost-workspace-heading">
      <div><h1 id={`${id}-title`}>원가계산</h1><p>월 운영비와 GPU 운영 조건을 입력하세요.</p></div>
      <button type="button" className="cost-text-button" onClick={() => { setDraft(createCostDraft()); setExample(false); }}>입력 초기화</button>
    </header>
    <div className="cost-workspace-grid">
      <div className="cost-input-stack">
        <section className="cost-card" aria-labelledby={`${id}-invoice-title`}>
          <div className="cost-card-heading"><h2 id={`${id}-invoice-title`}>청구서와 월 운영비</h2><span>원 / 월</span></div>
          {/* 파일 파서는 아직 연결하지 않는다. 원본 청구서를 외부로 전송하는 입력도 만들지 않는다. */}
          <div className="cost-invoice-placeholder">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M7 3h7l4 4v14H6V3h1Zm7 0v5h5M9 12h6m-6 4h6" /></svg>
            <div><strong>청구서 엑셀 가져오기</strong><p>자동 읽기는 준비 중입니다. 아래에 금액을 직접 입력할 수 있어요.</p></div>
          </div>
          <div className="cost-fields-grid">
            {monthlyCostFields.map(([key, label]) => <CostNumberField key={key} id={`${id}-${key}`} label={label} unit="원" value={draft[key]} onChange={value => update(key, value)} />)}
          </div>
          <details className="cost-additional-fields"><summary>청구서에 없는 운영비</summary><div className="cost-fields-grid">
            {additionalCostFields.map(([key, label]) => <CostNumberField key={key} id={`${id}-${key}`} label={label} unit="원" value={draft[key]} onChange={value => update(key, value)} />)}
          </div></details>
          <div className="cost-input-total"><span>입력한 월 운영비 합계</span><strong>{enteredTotal === null ? '—' : `${formatNumber(enteredTotal)}원`}</strong></div>
          <p className="cost-card-note">입력한 항목만 합산합니다. 미입력 비용은 확인이 필요합니다.</p>
        </section>
        <section className="cost-card" aria-labelledby={`${id}-operating-title`}>
          <div className="cost-card-heading"><h2 id={`${id}-operating-title`}>GPU 운영 조건</h2></div>
          <div className="cost-fields-grid">
            <label className="cost-field" htmlFor={`${id}-model`}><span>GPU 모델</span><select id={`${id}-model`} value={model} onChange={event => update('model', event.target.value)}>
              {models.map(name => <option key={name} value={name}>{name}</option>)}
            </select></label>
            {operatingFields.map(({ key, ...field }) => <CostNumberField key={key} {...field} id={`${id}-${key}`} value={draft[key]} onChange={value => update(key, value)} />)}
          </div>
          <p className="cost-card-note">입력값은 현재 화면에서만 유지됩니다.</p>
          <div className="cost-submit-row"><span>계산 기능은 준비 중입니다.</span><button type="button" disabled>계산하기</button></div>
        </section>
      </div>
      <aside className="cost-results-stack" aria-label="원가 계산 결과">
        <section className="cost-card cost-result-card" aria-labelledby={`${id}-result-title`}>
          <div className="cost-card-heading"><h2 id={`${id}-result-title`}>원가와 권장 판매가</h2>
            <button type="button" className="cost-example-toggle" aria-pressed={example} onClick={() => setExample(value => !value)}>{example ? '예시 닫기' : '결과 예시 보기'}</button></div>
          {example ? <div className="cost-example-result" role="status">
            <p className="cost-example-notice">예시 결과 · 현재 입력값의 계산 결과가 아닙니다.</p>
            <div className="cost-result-values"><div><span>시간당 원가</span><strong>3,701<small>원</small></strong></div><div><span>권장 판매가</span><strong>5,288<small>원</small></strong></div></div>
            <p className="cost-result-unit">KRW / GPU 1장 / 1시간</p>
            <dl className="cost-example-assumptions">
              <div><dt>GPU 구성</dt><dd>B300 · 24장</dd></div><div><dt>GPU 1장 취득가</dt><dd>4,000만 원</dd></div>
              <div><dt>월 운영비</dt><dd>2,534만 원</dd></div><div><dt>내용연수</dt><dd>48개월</dd></div>
              <div><dt>가용률 / 유상가동률</dt><dd>98% / 70%</dd></div><div><dt>목표 매출총이익률</dt><dd>30%</dd></div>
            </dl>
          </div> : <div className="cost-result-empty" role="status">
            <strong>계산 준비 중</strong><p>결과 예시를 먼저 확인할 수 있어요.</p>
          </div>}
        </section>
        <section className="cost-card cost-market-link" aria-labelledby={`${id}-market-title`}>
          <div><h2 id={`${id}-market-title`}>시장 가격과 비교</h2><p>기존 가격 화면에서 {model}의 공개 가격을 확인하세요.</p></div>
          <button type="button" onClick={() => onShowPrices(model)}>가격 비교 보기</button>
        </section>
      </aside>
    </div>
  </section>;
}
