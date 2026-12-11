import { createPortal } from 'react-dom';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { additionalCostFields, billingHoursError, createCostDraft, costExampleValues, fillCostExampleValues, enteredCostDraft, monthlyCostFields, monthlyCostTotal, operatingFields } from '../utils/costDraft.js';
import { readCostInvoice, CostInvoiceError } from '../services/readCostInvoice.js';
import './cost-calculator-workspace.css';
import useCostFx from '../hooks/useCostFx.js';
import { applyInitialFx, costFxNotice } from '../utils/costFx.js';
import useCostSession, { costApiEnabled } from '../hooks/useCostSession.js';
import { costCalculateRequest, costSaveRequest } from '../utils/costRequest.js';
import { useWorkspaceSource } from '../hooks/useWorkspaceBridge.js';
import { calculatedCostForContext, costDraftForContext } from '../utils/workspaceContract.js';
import { quotePreviewDraft } from '../utils/quotePreview.js';
import { invoiceValuesForPlan, patchCostDraft } from '../utils/workspaceActions.js';
import CostCalculationResult from './CostCalculationResult.jsx';
import GroupedNumberInput from './GroupedNumberInput.jsx';
import CostRecords from './CostRecords.jsx';
import { restoreCostRecord, costBillForSave } from '../utils/costHistory.js';
import { costErrorFeedback } from '../utils/costErrors.js';
import { createCostRecordEditor } from '../utils/costRecordEditor.js';
import { costInvoiceProvenance } from '../utils/costInvoiceProvenance.js';
import { agentPanelDefault, agentPanelMinimum, agentPanelMaximum, clampAgentPanelWidth, draggedAgentPanelWidth } from '../utils/agentPanelWidth.js';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from './ui/select.jsx';

const formatNumber = value => new Intl.NumberFormat('ko-KR').format(value);

function CostNumberField({ id, label, unit, value, onChange, disabled, min = 0, max, step = 'any', error, onBlur, provenance, placeholder, info, warnings = [], isExample = provenance?.badge === '예시값' }) {
  return <label className="cost-field" htmlFor={id}>
    <span className="cost-field-heading"><span id={`${id}-label`}>{label}</span>{info && <small id={`${id}-info`} className="cost-field-meta">{info}</small>}{provenance && <small id={`${id}-provenance`} className={provenance.changed ? 'cost-field-badge cost-field-badge-modified' : 'cost-provenance-accessible'}>{provenance.badge}</small>}</span>
    <span className="cost-input-wrap"><GroupedNumberInput id={id} className={isExample ? 'cost-example-value' : undefined} min={min} max={max} step={step} inputMode={step === 1 ? 'numeric' : 'decimal'}
      value={isExample ? '' : value} placeholder={isExample ? String(value ?? '') : placeholder} disabled={disabled} onBlur={onBlur} onWheel={event => event.currentTarget.blur()} aria-labelledby={`${id}-label ${id}-unit`} aria-invalid={error ? true : undefined} aria-describedby={[info ? `${id}-info` : '', warnings.length ? `${id}-warnings` : '', error ? `${id}-error` : '', provenance ? `${id}-provenance` : '', provenance && (provenance.changed || provenance.source) ? `${id}-origin` : ''].filter(Boolean).join(' ') || undefined}
      onChange={onChange} /><span id={`${id}-unit`}>{unit}</span></span>
    {provenance && (provenance.changed || provenance.source) && <small id={`${id}-origin`} className="cost-field-origin">
      {provenance.changed && <>원본 {formatNumber(provenance.original)}{unit}{provenance.source ? ' · ' : ''}</>}
      {provenance.source && <>출처: {provenance.source}</>}
    </small>}
    {!!warnings.length && <ul id={`${id}-warnings`} className="cost-field-warnings" aria-live="polite">{warnings.map((warning,index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}</ul>}
    {error && <small id={`${id}-error`} className="cost-field-error" role="alert">{error}</small>}
  </label>;
}

export default function CostCalculatorWorkspace(props) {
  const session = useCostSession();
  // 계정 경계에서 폼 전체를 교체한다. 청구서·입력·결과·보호한 환율과 대기 요청도 이전 계정에서 끝낸다.
  // 같은 계정의 토큰 갱신은 revision을 바꾸지 않아 작성 중인 값은 유지된다.
  return <AccountCostCalculator key={session.revision} {...props} session={session} />;
}

function AccountCostCalculator({ session, exampleRequest, active = true, models, defaultModel, resultsOpen = false, onResultsOpenChange = () => {}, panelWidth = agentPanelDefault, onPanelWidthChange, onResizeStateChange, onPreviewQuote, onCreateQuote, onShowQuotes }) {
  const id = useId();
  const [resultTab,setResultTab]=useState('result');
  const [draft, setDraft] = useState(createCostDraft);
  const [presetKeys, setPresetKeys] = useState(() => new Set());
  const [restored, setRestored] = useState(null);
  const [historyError, setHistoryError] = useState('');
  // 2026-12-08 | AI V3: 폼의 기준 저장 원가(불러오기·basis_calculation_id). 새로 저장해 받은 ID와 따로 둔다.
  const [basisRecordId, setBasisRecordId] = useState(null);
  // AI prepare_invoice: 다음에 고르는 청구서에서 채울 범위({ mode: empty_only|replace, fields? }). 한 번 쓰면 지운다.
  const [invoicePlan, setInvoicePlan] = useState(null);
  const [invoiceDragging, setInvoiceDragging] = useState(false);
  const invoiceDragDepth = useRef(0);
  const resultsButton = useRef(null), resultPanel = useRef(null), resizeGesture = useRef(null);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  useEffect(() => {const fit = () => setViewportWidth(window.innerWidth);window.addEventListener('resize',fit);return () => window.removeEventListener('resize',fit);}, []);
  function stopResize() {resizeGesture.current = null;onResizeStateChange?.(false);}
  useEffect(() => {if (!resultsOpen || viewportWidth <= 600) stopResize();return () => {resizeGesture.current = null;onResizeStateChange?.(false);};},[resultsOpen, viewportWidth <= 600, onResizeStateChange]);
  const resultTabButton = useRef(null);
  const [invoice, setInvoice] = useState({ status: 'idle' });
  const [bill, setBill] = useState(null);
  const [hoursTouched, setHoursTouched] = useState(false);
  const fx = useCostFx(active), fxProtected = useRef(false);
  const [fxInfo, setFxInfo] = useState(null);
  // 2026-12-08 | BE 환율이 오면 빈 환율 칸에 채운다. 쓸 환율이 없으면(BE 기본값, 호출 실패) 칸을 비워 두고 직접 입력을 안내한다.
  // 빈 환율은 계산 요청 검사(normalizeCostInput)에서 막히므로 임의 환율로 계산되지 않는다.
  useEffect(() => {
    if (fxProtected.current || draft.exchangeRate !== '') return;
    const notice = costFxNotice(fx.status, fx.data);
    if (!notice) return;
    const next = applyInitialFx(draft, false, fx.data);
    if (next !== draft) setDraft(next);
    setFxInfo(notice);
  },[fx.data,fx.status]);
  const [errors, setErrors] = useState({}), [calculation, setCalculation] = useState({ status: 'idle' });
  const [recordsRevision, setRecordsRevision] = useState(0);
  const [recordState, setRecordState] = useState({ savedRecord: null, values: { label:'', strategy:'balanced', customPrice:'' }, errors:{}, status:'idle', message:'' });
  const recordEditor = useMemo(() => createCostRecordEditor({ patch: session.api.patch, onChange: setRecordState,
    onSaved: () => setRecordsRevision(value => value + 1) }), [session.api]);
  const editorScope = useRef(null);
  const calculationRequest = useRef(null);
  const calculationBusy = useRef(false);
  const fileInput = useRef(null);
  const readId = useRef(0);
  const additionalFields = useRef(null);
  const reading = invoice.status === 'loading';
  const handledExampleRequest = useRef(null);
  useEffect(() => {
    if (!active || reading || !exampleRequest || exampleRequest.sessionRevision !== session.revision || handledExampleRequest.current === exampleRequest.id) return;
    handledExampleRequest.current = exampleRequest.id;
    setDraft(previous => fillCostExampleValues(previous, presetKeys));
    setPresetKeys(new Set()); setRestored(null); setHistoryError(''); setErrors({});
  }, [exampleRequest, active, reading, session.revision]);

  useEffect(() => () => { readId.current += 1; }, []);
  const model = models.includes(draft.model) ? draft.model : defaultModel;
  const enteredDraft = enteredCostDraft(draft, presetKeys);
  const enteredTotal = monthlyCostTotal(enteredDraft);
  const inputKey = JSON.stringify([draft, [...presetKeys], model, bill, session.revision, enteredDraft.exchangeRate]);
  const activeRestored = restored?.key === inputKey && session.status === 'signed-in' ? restored : null;
  const currentCalculation = calculation.key === inputKey && session.status === 'signed-in' ? calculation : activeRestored || { status: 'idle' };
  const billNeedsFile = !!bill && !costBillForSave(bill);
  function provenance(key) {
    if (presetKeys.has(key)) return { badge: '예시값', changed: false, source: key === 'billingHours' ? '예시 744시간' : null };
    return costInvoiceProvenance(bill, key, draft[key]);
  }
  useEffect(() => {
    calculationRequest.current?.abort();
    calculationBusy.current = false;
    setCalculation({ status: 'idle' }); setErrors({});
    if (editorScope.current !== inputKey) { editorScope.current = inputKey; recordEditor.reset(); }
    return () => { calculationRequest.current?.abort(); };
  }, [inputKey, recordEditor]);
  useEffect(() => () => recordEditor.dispose(), [recordEditor]);
  function errorMessage(error) {
    const feedback = costErrorFeedback(error);
    setErrors(feedback.errors);
    if (additionalCostFields.some(([key]) => feedback.errors[key]) && additionalFields.current) additionalFields.current.open = true;
    return feedback.message;
  }
  // 2026-12-08 | 결과를 돌려준다(화면 버튼은 무시, AI calculate_cost는 성공·실패 확정까지 기다린다).
  async function calculate({ saveRecord = true } = {}) {
    if (!costApiEnabled || session.status !== 'signed-in') return { status: 'unavailable', message: '로그인 뒤 원가 계산을 쓸 수 있어요.' };
    if (calculationBusy.current) return { status: 'busy', message: '이미 계산 중이에요.' };
    setRestored(null);
    const parsed = costCalculateRequest({ ...enteredDraft, model }); setErrors(parsed.errors); setHoursTouched(true);
    if (!parsed.valid) return { status: 'invalid', message: Object.values(parsed.errors).find(Boolean) || '입력값을 확인해 주세요.' };
    let request;
    if (saveRecord) {
      try {
        if (billNeedsFile) throw new Error('엑셀 원본을 함께 저장하려면 파일을 다시 불러와 주세요.');
        request = costSaveRequest(parsed.input, { strategy:recordState.values.strategy, customPrice:recordState.values.customPrice, bill:costBillForSave(bill) });
      } catch (error) {
        setCalculation({ key:inputKey, status:'error', message:error.message });
        onResultsOpenChange(true);
        return { status:'invalid', message:error.message };
      }
    }
    onResultsOpenChange(true);
    calculationRequest.current?.abort(); const controller = new AbortController(); calculationRequest.current = controller;
    calculationBusy.current = true;
    recordEditor.reset();
    setCalculation({ key: inputKey, status: 'loading' });
    try {
      if (saveRecord) {
        const record = await session.api.save(request, controller.signal);
        controller.signal.throwIfAborted();
        editorScope.current = inputKey;
        recordEditor.reset(record);
        setCalculation({ key: inputKey, status: 'success', result:record.result, input:record.input, bill:record.bill });
        setRecordsRevision(value => value + 1);
      } else {
        const result = await session.api.calculate(parsed.input, controller.signal);
        controller.signal.throwIfAborted();
        setCalculation({ key: inputKey, status: 'success', result, input:parsed.input, bill });
      }
      return { status: 'success' };
    } catch (error) {
      if (controller.signal.aborted) return { status: 'cancelled', message: '입력이 바뀌어 계산을 멈췄어요.' };
      const message = errorMessage(error);
      setCalculation({ key: inputKey, status: 'error', message });
      return { status: 'error', message };
    }
    finally { if (calculationRequest.current === controller) calculationBusy.current = false; }
  }
  // 2026-12-08 | AI 화면 상태(cost_inputs 구역)와 원가 동작. 원가 화면이 열려 있을 때만 입력 초안을 보낸다.
  useWorkspaceSource('cost', { order: 20,
    read: base => base?.page !== 'cost' ? null : {
      costDraft: costDraftForContext(draft, { presetKeys, model }),
      costRecordId: currentCalculation.status === 'success' ? recordState.savedRecord?.calculation_id ?? basisRecordId : basisRecordId,
      hasCostResult: currentCalculation.status === 'success',
      // 현재 입력으로 성공한 BE 결과만. 입력이 바뀌면 currentCalculation이 idle이 되어 빠진다.
      calculatedCost: currentCalculation.status === 'success' ? calculatedCostForContext(currentCalculation.result, currentCalculation.input) : null,
      busy: reading || currentCalculation.status === 'loading',
    },
    handlers: {
      // 바꾼 칸만 실제 입력으로 반영한다(예시값 표시 해제). 18%는 18, 0원은 0으로 온다.
      // basis_calculation_id가 있으면 이 계정의 저장 원가인지 먼저 확인하고 그 기록을 폼의 기준으로 표시한다.
      async patch_cost({ changes, basisCalculationId }, { signal }) {
        if (reading) throw new Error('청구서를 읽는 중이라 입력을 바꾸지 않았어요.');
        if (basisCalculationId != null) {
          if (!costApiEnabled || session.status !== 'signed-in') throw new Error('로그인 뒤 저장 원가를 불러올 수 있어요.');
          await session.api.detail(basisCalculationId, signal);
          setBasisRecordId(basisCalculationId);
        }
        if (changes.model !== undefined && !models.includes(changes.model)) throw new Error(`${changes.model}은 원가 계산에서 고를 수 없어요.`);
        if (Object.hasOwn(changes, 'exchangeRate')) { fxProtected.current = true; setFxInfo({ label: '직접 입력', warnings: [] }); }
        setRestored(null); setHistoryError('');
        setDraft(previous => patchCostDraft(previous, new Set(), changes).draft);
        setPresetKeys(previous => patchCostDraft({}, previous, changes).presetKeys);
      },
      async prepare_invoice({ mode, fields }) {
        if (reading) throw new Error('청구서를 읽는 중이에요. 끝난 뒤 다시 요청해 주세요.');
        setInvoicePlan({ mode, fields: fields || null });
      },
      // 원가 API가 꺼진 환경(공개 데모)에서는 등록하지 않아 AI에도 알리지 않는다.
      ...(costApiEnabled ? {
        async preview_document(action, { context, batch, signal }) {
          signal?.throwIfAborted();
          if (!onPreviewQuote) throw new Error('견적 화면을 열 수 없어요.');
          const current = currentCalculation.status === 'success' ? currentCalculation : null;
          const calculatedCost = context.calculated_cost ?? (current ? calculatedCostForContext(current.result, current.input) : null);
          const draft = quotePreviewDraft(action, { calculatedCost,
            calculationId: current ? recordState.savedRecord?.calculation_id ?? (activeRestored ? basisRecordId : null) : null,
            result: current?.result, offerings: [...context.offerings, ...(batch.resolvedOfferings || [])] });
          onPreviewQuote(draft);
        },
        async calculate_cost() {
          const outcome = await calculate({ saveRecord:false });
          if (outcome.status !== 'success') throw new Error(outcome.message);
        },
      } : {}),
    } });
  function update(key, value) {
    if (key === 'exchangeRate') {fxProtected.current = true;setFxInfo(value === '' ? null : {label:'직접 입력',warnings:[]});}
    setRestored(null);setHistoryError('');
    setDraft(previous => ({ ...previous, [key]: value }));
    setPresetKeys(previous => { const next = new Set(previous); next.delete(key); return next; });

  }
  function reset() {
    invoiceDragDepth.current=0;setInvoiceDragging(false);
    fxProtected.current = true;setFxInfo(null);
    onResultsOpenChange(false);
    setRestored(null);setHistoryError('');
    readId.current += 1;
    setDraft(createCostDraft());
    setPresetKeys(new Set());
    setBasisRecordId(null); setInvoicePlan(null);

    setInvoice({ status: 'idle' });
    setBill(null);
    setHoursTouched(false);
    recordEditor.reset();
  }
  async function importInvoice(event) {
    const file = event.target.files?.[0];
    event.target.value = ''; // 같은 파일도 수정 후 다시 선택할 수 있다.
    await readInvoiceFile(file);
  }
  function isFileDrag(event) {return Array.from(event.dataTransfer.types || []).includes('Files');}
  function dropInvoice(event) {
    if(!isFileDrag(event))return;
    event.preventDefault();event.stopPropagation();
    invoiceDragDepth.current=0;setInvoiceDragging(false);
    if(reading)return;
    const files=Array.from(event.dataTransfer.files || []);
    if(files.length!==1){setInvoice({status:'error',message:'엑셀 파일을 한 개씩 놓아 주세요.'});return;}
    void readInvoiceFile(files[0]);
  }
  async function readInvoiceFile(file) {
    if (!file || reading) return;
    const request = ++readId.current;
    setInvoice({ status: 'loading' });
    try {
      const result = await readCostInvoice(file);
      if (readId.current !== request) return;
      // 확인한 항목만 반영한다. 파일에 없는 금액과 GPU 운영 조건은 기존 입력을 유지한다.
      // AI가 범위를 정해 뒀으면(prepare_invoice) 그 항목만, empty_only면 빈칸·예시값 칸만 채운다. 직접 입력한 0은 지키고 한 번 쓰면 지운다.
      const values = invoiceValuesForPlan(result.values, invoicePlan, draft, presetKeys);
      setInvoicePlan(null);
      setDraft(previous => ({ ...previous, ...values }));
      setPresetKeys(previous => new Set([...previous].filter(key => !Object.hasOwn(values, key))));
      setBill(result.bill);
      setRestored(null);setHistoryError('');
      setHoursTouched(true);

      setInvoice({ status: 'success', name: file.name, count: Object.keys(values).length, warnings: result.warnings });
    } catch (error) {
      if (readId.current !== request) return;
      setInvoice({ status: 'error', message: error instanceof CostInvoiceError ? error.message : '파일을 읽지 못했어요. 다시 선택해 주세요.' });
    }
  }
  function loadRecord(record) {
    try {
      const saved = restoreCostRecord(record, models);
      fxProtected.current = true;setFxInfo(saved.fxLabel ? {label:saved.fxLabel,warnings:[]} : null);
      readId.current += 1;
      calculationRequest.current?.abort();
      setDraft(saved.draft);setPresetKeys(new Set());setBill(saved.bill);setHoursTouched(false);setInvoice({status:'idle'});
      setBasisRecordId(Number.isSafeInteger(record.calculation_id) && record.calculation_id > 0 ? record.calculation_id : null);
      setInvoicePlan(null);
      const key = JSON.stringify([saved.draft, [], saved.draft.model, saved.bill, session.revision, saved.draft.exchangeRate]);
      editorScope.current = key; recordEditor.reset(record);
      setCalculation({status:'idle'});setErrors({});setHistoryError('');
      setRestored({ ...saved, status:'success', key });
      setResultTab('result');
      onResultsOpenChange(true);
      resultTabButton.current?.focus({preventScroll:true});
    } catch (error) { setHistoryError(error.message); }
  }
  return <section className="cost-workspace" aria-labelledby={`${id}-title`}>
    <header className="cost-workspace-heading">
      <h1 id={`${id}-title`}>원가계산</h1>
      <div className="cost-heading-actions">
        <button ref={resultsButton} type="button" className="cost-heading-button" aria-expanded={resultsOpen} aria-controls={`${id}-results`} onClick={() => {setResultTab('result');onResultsOpenChange(true);}}>결과 보기</button>
        <button type="button" className="cost-heading-button" onClick={reset}>입력 초기화</button>
      </div>
    </header>
    <p className="cost-preset-note">실제 비용·환율·운영 조건을 입력해 주세요.</p>
    <p className="cost-card-note cost-fx-basis-note">원가 환율은 당일 은행 고시 기준이며 직접 수정할 수 있어요. 대시보드는 수집 전날까지의 고시 환율을 사용하므로 값이 다를 수 있습니다.</p>
    {activeRestored && <p className="cost-restored-notice" role="status">‘{activeRestored.label}’의 입력값과 저장 당시 계산 결과를 불러왔어요. 값을 수정하면 다시 계산해 주세요.</p>}
    <div className="cost-workspace-grid">
      <div className="cost-invoice-import">
          {/* # 2026-11-24 | 파일은 브라우저에서만 읽는다. 서버 분석과 계산 API는 담당 팀의 연동 이후 연결한다. */}
          <input ref={fileInput} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={importInvoice} aria-label="청구서 엑셀 파일" />
          <div className={`cost-invoice-dropzone${invoiceDragging ? ' is-dragging' : ''}`} role="group" aria-label="청구서 엑셀 파일 놓기" aria-busy={reading}
            onDragEnter={event=>{if(!isFileDrag(event))return;event.preventDefault();invoiceDragDepth.current++;if(!reading)setInvoiceDragging(true);}}
            onDragOver={event=>{if(!isFileDrag(event))return;event.preventDefault();event.dataTransfer.dropEffect=reading?'none':'copy';}}
            onDragLeave={event=>{event.preventDefault();invoiceDragDepth.current=Math.max(0,invoiceDragDepth.current-1);if(!invoiceDragDepth.current)setInvoiceDragging(false);}}
            onDrop={dropInvoice}>
            <button type="button" className="cost-invoice-placeholder" onClick={() => fileInput.current.click()} disabled={reading} aria-label="청구서 엑셀 가져오기" aria-describedby={`${id}-invoice-help`}>
              <span className="cost-invoice-upload-main">
                <svg className="cost-invoice-document-icon" width="42" height="48" viewBox="0 0 42 48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M7 2h18l11 11v32H7zM25 2v12h11M13 23h17v15H13zM13 28h17m-17 5h17m-11-10v15"/></svg>
                <span className="cost-invoice-upload-copy"><strong>{reading ? '엑셀 파일 읽는 중…' : '엑셀 파일 불러오기'}</strong><span id={`${id}-invoice-help`}>{invoiceDragging ? '여기에 놓으면 엑셀을 불러옵니다.' : '여기를 클릭하거나 .xlsx 파일을 끌어다 놓으세요.'}</span></span>
              </span>
              <span className="cost-invoice-privacy"><svg width="12" height="14" viewBox="0 0 16 18" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><rect x="3" y="8" width="10" height="8" rx="1.5"/><path d="M5 8V5a3 3 0 0 1 6 0v3m-3 3v2"/></svg>파일은 브라우저에서만 처리돼요.</span>
            </button>
          </div>
          {invoice.status === 'loading' && <p className="cost-invoice-feedback" role="status">금액 확인 중</p>}
          {invoice.status === 'error' && <p className="cost-invoice-feedback cost-invoice-error" role="alert">{invoice.message} 기존 입력값은 유지했어요.</p>}
          {invoice.status === 'success' && <div className="cost-invoice-feedback" role="status">
            <p>{invoice.name} · {invoice.count}개 항목 반영</p>
            {invoice.count < monthlyCostFields.length + 1 && <p>엑셀에 없는 비용은 기존 입력값을 유지합니다.</p>}
            {invoice.warnings.length > 0 && <details><summary>확인할 항목 {invoice.warnings.length}개</summary><ul>{invoice.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></details>}
          </div>}
      </div>
      <div className="cost-input-stack">
        <section className="cost-card" aria-labelledby={`${id}-invoice-title`}>
          <div className="cost-card-heading"><h2 id={`${id}-invoice-title`}>월 운영비</h2><span>원 / 월</span></div>
          <div className="cost-fields-grid">
            {monthlyCostFields.map(([key, label]) => <CostNumberField key={key} disabled={reading} id={`${id}-${key}`} label={label} unit="원" step={0.01} placeholder={costExampleValues[key]} value={draft[key]} error={errors[key]} provenance={provenance(key)} onChange={value => update(key, value)} />)}
            <CostNumberField disabled={reading} id={`${id}-billingHours`} label="월 시간" unit="시간" min={0.01} max={744} step={0.01}
              value={draft.billingHours} placeholder="744" provenance={provenance('billingHours')} onChange={value => update('billingHours', value)} onBlur={() => setHoursTouched(true)}
              error={errors.billingHours || (hoursTouched || draft.billingHours !== '' ? billingHoursError(draft.billingHours) : '')} />
          </div>
          <p className="cost-card-note cost-month-hours-note">월 시간은 청구 기간 기준으로 입력해 주세요.<br />최대 744시간, 소수 둘째 자리까지 입력할 수 있어요.</p>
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
            {operatingFields.map(({ key, ...field }) => <CostNumberField key={key} {...field} placeholder={costExampleValues[key] ?? field.placeholder} info={key === 'exchangeRate' ? <>{fxInfo?.label}{fx.status === 'error' && <button type="button" className="fx-retry-button" onClick={fx.retry}>환율 다시 불러오기</button>}</> : undefined} warnings={key === 'exchangeRate' ? fxInfo?.warnings : undefined} isExample={presetKeys.has(key)} id={`${id}-${key}`} value={draft[key]} error={errors[key]} onChange={value => update(key, value)} />)}
          </div>
          <p className="cost-card-note cost-reset-note">새로고침하면 입력값이 초기화됩니다.</p>
          <div className="cost-submit-row"><button type="button" className={costApiEnabled && session.status === 'signed-in' ? 'cost-primary-button' : ''}
            disabled={!costApiEnabled || session.status !== 'signed-in' || reading || currentCalculation.status === 'loading'} onClick={calculate}>
            {currentCalculation.status === 'loading' ? '계산 중…' : '계산하기'}</button></div>
        </section>
      </div>
      {createPortal(<aside ref={resultPanel} id={`${id}-results`} className="cost-result-panel" hidden={!resultsOpen} aria-labelledby={`${id}-result-title`} onKeyDown={event => {if (event.key === 'Escape') {event.stopPropagation();onResultsOpenChange(false);resultsButton.current?.focus({preventScroll:true});}}}>
        {viewportWidth > 600 && onPanelWidthChange && <div className="agent-panel-resize-handle cost-result-resize-handle" role="separator" tabIndex={0} aria-label="계산 결과 사이드바 너비 조절" aria-orientation="vertical" aria-controls={`${id}-results`}
          aria-valuemin={agentPanelMinimum} aria-valuemax={agentPanelMaximum(viewportWidth)} aria-valuenow={panelWidth} aria-valuetext={`${Math.round(panelWidth)}픽셀`}
          title="끌어서 너비 조절 · 방향키로 조절 · 두 번 누르면 기본 너비"
          onPointerDown={event => {if(event.button !== 0)return;event.preventDefault();event.currentTarget.focus({preventScroll:true});resizeGesture.current={pointerId:event.pointerId,x:event.clientX,width:resultPanel.current.getBoundingClientRect().width};event.currentTarget.setPointerCapture(event.pointerId);onResizeStateChange?.(true);}}
          onPointerMove={event => {const gesture=resizeGesture.current;if(gesture?.pointerId===event.pointerId)onPanelWidthChange(draggedAgentPanelWidth(gesture.width,gesture.x,event.clientX,window.innerWidth));}}
          onPointerUp={event => {if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);stopResize();}}
          onPointerCancel={stopResize} onLostPointerCapture={stopResize} onDoubleClick={() => onPanelWidthChange(clampAgentPanelWidth(agentPanelDefault,window.innerWidth))}
          onKeyDown={event => {const step=event.shiftKey?64:24;const value={ArrowLeft:panelWidth+step,ArrowRight:panelWidth-step,Home:agentPanelMinimum,End:agentPanelMaximum(viewportWidth)}[event.key];if(value===undefined)return;event.preventDefault();event.stopPropagation();onPanelWidthChange(clampAgentPanelWidth(value,viewportWidth));}}><span aria-hidden="true"/></div>}
        <header className="cost-result-panel-header"><img src="/assets/5PUS-master.svg" alt="5PUS" width="56" height="24"/><h2 id={`${id}-result-title`}>계산 결과</h2><button type="button" aria-label="계산 결과 닫기" onClick={() => {onResultsOpenChange(false);resultsButton.current?.focus({preventScroll:true});}}>×</button></header>
        <div className="cost-panel-tabs" role="group" aria-label="원가계산 보기">{[['result','계산 결과'],['trends','추이'],['records','저장 기록']].map(([key,label])=><button key={key} ref={key === 'result' ? resultTabButton : undefined} type="button" aria-pressed={resultTab===key} onClick={()=>setResultTab(key)}>{label}</button>)}</div>
        <div className="cost-result-panel-content"><div hidden={resultTab!=='result'}><section className="cost-card cost-result-card" aria-labelledby={`${id}-result-title`}>
          {currentCalculation.status === 'success' ? <CostCalculationResult result={recordState.savedRecord?.result || currentCalculation.result} input={currentCalculation.input}
            {...recordState.values} patchState={recordState}
            setLabel={value => recordEditor.edit('label', value)}
            setStrategy={value => { recordEditor.edit('strategy', value); if (value !== 'custom') recordEditor.commit('strategy'); }}
            setCustomPrice={value => recordEditor.edit('customPrice', value)}
            onLabelCommit={() => recordEditor.commit('label')} onPriceCommit={() => recordEditor.commit('strategy')} />
            : currentCalculation.status === 'loading' ? <p role="status">계산 결과를 불러오는 중…</p>
            : currentCalculation.status === 'error' ? <p role="alert" className="cost-field-error">{currentCalculation.message}</p>
            : <div className="cost-result-empty" role="status">
            <p>{costApiEnabled ? '운영비와 GPU 운영 조건을 입력한 뒤 계산해 주세요.' : '계산 결과가 여기에 표시돼요.'}</p>
          </div>}
        </section></div><div hidden={resultTab==='result'}><CostRecords key={session.revision} api={costApiEnabled && session.status==='signed-in'?session.api:null} revision={recordsRevision} onRestore={loadRecord} view={resultTab} onCreateQuote={onCreateQuote} onShowQuotes={onShowQuotes} onSelectRecord={()=>setResultTab('records')}/>
          {resultTab === 'records' && historyError && <p role="alert" className="cost-field-error">{historyError}</p>}
        </div></div>
      </aside>, document.body)}
    </div>
  </section>;
}
