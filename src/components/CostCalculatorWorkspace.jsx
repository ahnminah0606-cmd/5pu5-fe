import { useEffect, useId, useRef, useState } from 'react';
import { additionalCostFields, billingHoursError, createCostDraft, createPrefilledCostDraft, costExampleValues, enteredCostDraft, monthlyCostFields, monthlyCostTotal, operatingFields } from '../utils/costDraft.js';
import { readCostInvoice, CostInvoiceError } from '../services/readCostInvoice.js';
import './cost-calculator-workspace.css';
import useCostSession, { costApiEnabled } from '../hooks/useCostSession.js';
import { costCalculateRequest, costSaveRequest } from '../utils/costRequest.js';
import CostAccount from './CostAccount.jsx';
import CostCalculationResult from './CostCalculationResult.jsx';
import CostRecords from './CostRecords.jsx';
import { costErrorFeedback } from '../utils/costErrors.js';
import { costInvoiceProvenance } from '../utils/costInvoiceProvenance.js';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from './ui/select.jsx';

const formatNumber = value => new Intl.NumberFormat('ko-KR').format(value);

function CostNumberField({ id, label, unit, value, onChange, disabled, min = 0, max, step = 'any', error, onBlur, provenance, placeholder, isExample = provenance?.badge === '예시값' }) {
  return <label className="cost-field" htmlFor={id}>
    <span className="cost-field-heading"><span id={`${id}-label`}>{label}</span>{provenance && <small id={`${id}-provenance`} className={provenance.changed ? 'cost-field-badge cost-field-badge-modified' : 'cost-provenance-accessible'}>{provenance.badge}</small>}</span>
    <span className="cost-input-wrap"><input id={id} className={isExample ? 'cost-example-value' : undefined} type="number" min={min} max={max} step={step} inputMode={step === 1 ? 'numeric' : 'decimal'}
      value={value} placeholder={placeholder} disabled={disabled} onBlur={onBlur} aria-labelledby={`${id}-label ${id}-unit`} aria-invalid={error ? true : undefined} aria-describedby={[error ? `${id}-error` : '', provenance ? `${id}-provenance` : '', provenance && (provenance.changed || provenance.source) ? `${id}-origin` : ''].filter(Boolean).join(' ') || undefined}
      onChange={event => onChange(event.target.value)} /><span id={`${id}-unit`}>{unit}</span></span>
    {provenance && (provenance.changed || provenance.source) && <small id={`${id}-origin`} className="cost-field-origin">
      {provenance.changed && <>원본 {formatNumber(provenance.original)}{unit}{provenance.source ? ' · ' : ''}</>}
      {provenance.source && <>출처: {provenance.source}</>}
    </small>}
    {error && <small id={`${id}-error`} className="cost-field-error" role="alert">{error}</small>}
  </label>;
}

export default function CostCalculatorWorkspace({ models, defaultModel }) {
  const id = useId();
  const [draft, setDraft] = useState(createPrefilledCostDraft);
  const [presetKeys, setPresetKeys] = useState(() => new Set(Object.keys(costExampleValues)));
  const [example, setExample] = useState(false);
  const [invoice, setInvoice] = useState({ status: 'idle' });
  const [bill, setBill] = useState(null);
  const [hoursTouched, setHoursTouched] = useState(false);
  const session = useCostSession();
  const [errors, setErrors] = useState({}), [calculation, setCalculation] = useState({ status: 'idle' });
  const [saveState, setSaveState] = useState({ status: 'idle' }), [recordsRevision, setRecordsRevision] = useState(0);
  const [label, setLabel] = useState(''), [strategy, setStrategy] = useState('balanced'), [customPrice, setCustomPrice] = useState('');
  const calculationRequest = useRef(null), saveRequest = useRef(null);
  const calculationBusy = useRef(false), saveBusy = useRef(false);
  const fileInput = useRef(null);
  const readId = useRef(0);
  const additionalFields = useRef(null);
  const reading = invoice.status === 'loading';
  useEffect(() => () => { readId.current += 1; }, []);
  const model = models.includes(draft.model) ? draft.model : defaultModel;
  const enteredDraft = enteredCostDraft(draft, presetKeys);
  const enteredTotal = monthlyCostTotal(enteredDraft);
  const inputKey = JSON.stringify([draft, [...presetKeys], model, bill, session.revision]);
  const currentCalculation = calculation.key === inputKey && session.status === 'signed-in' ? calculation : { status: 'idle' };
  function provenance(key) {
    if (presetKeys.has(key)) return { badge: '예시값', changed: false, source: key === 'billingHours' ? '예시 744시간' : null };
    return costInvoiceProvenance(bill, key, draft[key]);
  }
  useEffect(() => {
    calculationRequest.current?.abort(); saveRequest.current?.abort();
    calculationBusy.current = false; saveBusy.current = false;
    setCalculation({ status: 'idle' }); setSaveState({ status: 'idle' }); setErrors({});
    return () => { calculationRequest.current?.abort(); saveRequest.current?.abort(); };
  }, [inputKey]);
  function errorMessage(error) {
    const feedback = costErrorFeedback(error);
    setErrors(feedback.errors);
    if (additionalCostFields.some(([key]) => feedback.errors[key]) && additionalFields.current) additionalFields.current.open = true;
    return feedback.message;
  }
  async function calculate() {
    if (!costApiEnabled || session.status !== 'signed-in' || calculationBusy.current) return;
    const parsed = costCalculateRequest({ ...enteredDraft, model }); setErrors(parsed.errors); setHoursTouched(true); setExample(false);
    if (!parsed.valid) return;
    calculationRequest.current?.abort(); const controller = new AbortController(); calculationRequest.current = controller;
    calculationBusy.current = true;
    setCalculation({ key: inputKey, status: 'loading' }); setSaveState({ status: 'idle' });
    try {
      const result = await session.api.calculate(parsed.input, controller.signal);
      if (!controller.signal.aborted) { setCalculation({ key: inputKey, status: 'success', result, input: parsed.input, bill }); setStrategy('balanced'); }
    } catch (error) { if (!controller.signal.aborted) setCalculation({ key: inputKey, status: 'error', message: errorMessage(error) }); }
    finally { if (calculationRequest.current === controller) calculationBusy.current = false; }
  }
  async function save() {
    if (currentCalculation.status !== 'success' || saveBusy.current) return;
    let request;
    try { request = costSaveRequest(currentCalculation.input, { label, strategy, customPrice, bill: currentCalculation.bill }); }
    catch (error) { setSaveState({ status: 'error', message: error.message }); return; }
    saveRequest.current?.abort(); const controller = new AbortController(); saveRequest.current = controller;
    saveBusy.current = true;
    setSaveState({ status: 'loading' });
    try {
      await session.api.save(request, controller.signal);
      if (!controller.signal.aborted) { setSaveState({ status: 'success' }); setRecordsRevision(value => value + 1); }
    } catch (error) { if (!controller.signal.aborted) setSaveState({ status: 'error', message: errorMessage(error) }); }
    finally { if (saveRequest.current === controller) saveBusy.current = false; }
  }
  function update(key, value) {
    setDraft(previous => ({ ...previous, [key]: value }));
    setPresetKeys(previous => { const next = new Set(previous); next.delete(key); return next; });
    setExample(false);
  }
  function reset() {
    readId.current += 1;
    setDraft(createCostDraft());
    setPresetKeys(new Set());
    setExample(false);
    setInvoice({ status: 'idle' });
    setBill(null);
    setHoursTouched(false);
    setLabel(''); setStrategy('balanced'); setCustomPrice('');
  }
  async function importInvoice(event) {
    const file = event.target.files?.[0];
    event.target.value = ''; // 같은 파일도 수정 후 다시 선택할 수 있다.
    if (!file) return;
    const request = ++readId.current;
    setInvoice({ status: 'loading' });
    try {
      const result = await readCostInvoice(file);
      if (readId.current !== request) return;
      // 확인한 항목만 반영한다. 파일에 없는 금액과 GPU 운영 조건은 기존 입력을 유지한다.
      setDraft(previous => ({ ...previous, ...result.values }));
      setPresetKeys(previous => new Set([...previous].filter(key => !Object.hasOwn(result.values, key))));
      setBill(result.bill);
      setHoursTouched(true);
      setExample(false);
      setInvoice({ status: 'success', name: file.name, count: Object.keys(result.values).length, warnings: result.warnings });
    } catch (error) {
      if (readId.current !== request) return;
      setInvoice({ status: 'error', message: error instanceof CostInvoiceError ? error.message : '파일을 읽지 못했어요. 다시 선택해 주세요.' });
    }
  }
  return <section className="cost-workspace" aria-labelledby={`${id}-title`}>
    <header className="cost-workspace-heading">
      <h1 id={`${id}-title`}>원가계산</h1>
      <button type="button" className="cost-text-button" onClick={reset}>입력 초기화</button>
    </header>
    <p className="cost-preset-note">미리 채운 값은 예시입니다. 실제 비용·환율·운영 조건으로 수정해 주세요.</p>
    {costApiEnabled && session.status === 'signed-in' && <CostAccount session={session} />}
    <div className="cost-workspace-grid">
      <div className="cost-input-stack">
        <section className="cost-card" aria-labelledby={`${id}-invoice-title`}>
          <div className="cost-card-heading"><h2 id={`${id}-invoice-title`}>월 운영비</h2><span>원 / 월</span></div>
          {/* # 2026-11-24 | 파일은 브라우저에서만 읽는다. 서버 분석과 계산 API는 담당 팀의 연동 이후 연결한다. */}
          <input ref={fileInput} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={importInvoice} aria-label="청구서 엑셀 파일" />
          <div className="cost-invoice-picker">
            <button type="button" className="cost-invoice-placeholder" onClick={() => fileInput.current.click()} disabled={reading} aria-label="청구서 엑셀 가져오기" aria-describedby={`${id}-invoice-help`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M7 3h7l4 4v14H6V3h1Zm7 0v5h5M9 12h6m-6 4h6" /></svg>
              <span>{reading ? '읽는 중…' : '엑셀 불러오기'}</span>
            </button>
            <span className="cost-invoice-file-hint">지원 양식: IDC 상세청구서 1종 · .xlsx · 최대 5MB</span>
          </div>
          <p className="cost-invoice-help" id={`${id}-invoice-help`}>파일은 브라우저에서만 읽습니다.</p>
          {invoice.status === 'loading' && <p className="cost-invoice-feedback" role="status">금액 확인 중</p>}
          {invoice.status === 'error' && <p className="cost-invoice-feedback cost-invoice-error" role="alert">{invoice.message} 기존 입력값은 유지했어요.</p>}
          {invoice.status === 'success' && <div className="cost-invoice-feedback" role="status">
            <p>{invoice.name} · {invoice.count}개 항목 반영</p>
            {invoice.count < monthlyCostFields.length + 1 && <p>엑셀에 없는 비용은 기존 입력값을 유지합니다.</p>}
            {invoice.warnings.length > 0 && <details><summary>확인할 항목 {invoice.warnings.length}개</summary><ul>{invoice.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></details>}
          </div>}
          <div className="cost-fields-grid">
            {monthlyCostFields.map(([key, label]) => <CostNumberField key={key} disabled={reading} id={`${id}-${key}`} label={label} unit="원" step={0.01} placeholder={`예: ${costExampleValues[key]}`} value={draft[key]} error={errors[key]} provenance={provenance(key)} onChange={value => update(key, value)} />)}
            <CostNumberField disabled={reading} id={`${id}-billingHours`} label="월 시간" unit="시간" min={0.01} max={744} step={0.01}
              value={draft.billingHours} placeholder="예: 744" provenance={provenance('billingHours')} onChange={value => update('billingHours', value)} onBlur={() => setHoursTouched(true)}
              error={errors.billingHours || (hoursTouched || draft.billingHours !== '' ? billingHoursError(draft.billingHours) : '')} />
          </div>
          <p className="cost-card-note">월 시간은 청구 기간 기준으로 입력해 주세요. 최대 744시간, 소수 둘째 자리까지 입력할 수 있어요.</p>
          {bill && <details className="cost-invoice-original"><summary>엑셀 원본값 확인</summary>
            <p>입력값을 수정해도 아래 원본값은 유지됩니다. 원본과 같은 값으로 되돌리면 ‘수정됨’ 표시도 사라집니다.</p>
            <dl>{[...monthlyCostFields.map(([key, label]) => [label, bill[`${key}_krw`], '원']), ['월 시간', bill.billing_hours, '시간']].map(([label, value, unit]) =>
              <div key={label}><dt>{label}</dt><dd>{value == null ? '미기재' : `${formatNumber(value)}${unit}`}</dd></div>)}</dl>
          </details>}
          <details ref={additionalFields} className="cost-additional-fields"><summary>추가 운영비</summary><div className="cost-fields-grid">
            {additionalCostFields.map(([key, label]) => <CostNumberField key={key} disabled={reading} id={`${id}-${key}`} label={label} unit="원" step={0.01} placeholder="비용이 없으면 0" value={draft[key]} error={errors[key]} onChange={value => update(key, value)} />)}
          </div><p className="cost-card-note">추가 운영비 3개 항목은 엑셀 자동 입력 대상이 아닙니다. 직접 입력해 주세요.</p></details>
          {errors.monthlyCosts && <p role="alert" className="cost-field-error">{errors.monthlyCosts}</p>}
          <div className="cost-input-total"><span>월 운영비 합계</span><strong>{enteredTotal === null ? '—원' : `${formatNumber(enteredTotal)}원`}</strong></div>
          <p className="cost-card-note">미입력 비용은 합계에서 제외됩니다.<br />원가 기준에서 제외되는 항목: 일회성 설치비, VAT, SLA 크레딧</p>
        </section>
        <section className="cost-card" aria-labelledby={`${id}-operating-title`}>
          <div className="cost-card-heading"><h2 id={`${id}-operating-title`}>GPU 운영 조건</h2></div>
          <div className="cost-fields-grid">
            <div className="cost-field"><label id={`${id}-model-label`} htmlFor={`${id}-model`}>GPU 모델</label>
              <Select value={model} items={models.map(name => ({ label: name, value: name }))} onValueChange={value => { if (models.includes(value)) update('model', value); }}>
                <SelectTrigger id={`${id}-model`} aria-labelledby={`${id}-model-label`} className="cost-model-trigger"><SelectValue /></SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false} sideOffset={8} className="cost-model-popup"><SelectGroup>
                  {models.map(name => <SelectItem key={name} value={name} className="cost-model-option">{name}</SelectItem>)}
                </SelectGroup></SelectContent>
              </Select>
            </div>
            {operatingFields.map(({ key, ...field }) => <CostNumberField key={key} {...field} isExample={presetKeys.has(key)} id={`${id}-${key}`} value={draft[key]} error={errors[key]} onChange={value => update(key, value)} />)}
          </div>
          <p className="cost-card-note">새로고침하면 입력값이 초기화됩니다.</p>
          <div className="cost-submit-row"><button type="button" className={costApiEnabled && session.status === 'signed-in' ? 'cost-primary-button' : ''}
            disabled={!costApiEnabled || session.status !== 'signed-in' || reading || currentCalculation.status === 'loading'} onClick={calculate}>
            {currentCalculation.status === 'loading' ? '계산 중…' : '계산하기'}</button></div>
        </section>
      </div>
      <aside className="cost-results-stack" aria-label="원가 계산 결과">
        <section className="cost-card cost-result-card" aria-labelledby={`${id}-result-title`}>
          <div className="cost-card-heading"><h2 id={`${id}-result-title`}>계산 결과</h2>
            {!costApiEnabled && <button type="button" className="cost-example-toggle" aria-pressed={example} onClick={() => setExample(value => !value)}>{example ? '예시 닫기' : '예시 보기'}</button>}</div>
          {currentCalculation.status === 'success' ? <CostCalculationResult result={currentCalculation.result} input={currentCalculation.input}
            label={label} setLabel={value => { setLabel(value); setSaveState({ status: 'idle' }); }} strategy={strategy} setStrategy={value => { setStrategy(value); setSaveState({ status: 'idle' }); }} customPrice={customPrice} setCustomPrice={value => { setCustomPrice(value); setSaveState({ status: 'idle' }); }} saveState={saveState} onSave={save} />
            : currentCalculation.status === 'loading' ? <p role="status">계산 결과를 불러오는 중…</p>
            : currentCalculation.status === 'error' ? <p role="alert" className="cost-field-error">{currentCalculation.message}</p>
            : example ? <div className="cost-example-result" role="status">
            <p className="cost-example-notice">입력값과 관계없는 예시입니다.</p>
            <div className="cost-result-values"><div><span>시간당 원가</span><strong>3,701<small>원</small></strong></div><div><span>권장 판매가</span><strong>5,288<small>원</small></strong></div></div>
            <p className="cost-result-unit">KRW / GPU 1장 / 1시간</p>
            <dl className="cost-example-assumptions">
              <div><dt>GPU 구성</dt><dd>B300 · 24장</dd></div><div><dt>GPU 1장 취득가</dt><dd>4,000만 원</dd></div>
              <div><dt>월 운영비</dt><dd>2,534만 원</dd></div><div><dt>내용연수</dt><dd>48개월</dd></div>
              <div><dt>가용률 / 유상가동률</dt><dd>98% / 70%</dd></div><div><dt>목표 매출총이익률</dt><dd>30%</dd></div>
            </dl>
          </div> : <div className="cost-result-empty" role="status">
            <p>{costApiEnabled ? '운영비와 GPU 운영 조건을 입력한 뒤 계산해 주세요.' : '미리보기에서는 ‘예시 보기’로 결과를 확인할 수 있어요.'}</p>
          </div>}
        </section>
      </aside>
    </div>
    {costApiEnabled && session.status === 'signed-in' && <CostRecords key={session.revision} api={session.api} revision={recordsRevision} />}
  </section>;
}
