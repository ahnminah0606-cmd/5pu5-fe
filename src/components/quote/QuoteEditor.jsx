// 2026-12-04 | 견적 만들기와 고치기. 품목은 내 원가 기록을 바탕으로 한다.
// 2026-12-07 | BE PR #118 기준. 미리 계산 API가 없어 금액과 이익률은 저장한 뒤 상세에서 보인다.
// 고치기는 초안일 때만 열린다. 보낸 견적은 BE가 더 바꾸지 않는다.
// 입력 칸은 원가계산 화면과 같은 cost-field, cost-input-wrap, cost-submit-row를 쓴다.
// 2026-12-11 | AI #115 견적 품목 단가 수정 연결: 고른 품목을 채팅 quote_line으로 알리고 edit_quote_draft의 단가를 저장 전 폼에만 넣는다.
// 품목이 여럿이면 사용자가 품목마다 있는 "AI 수정 대상"으로 하나를 고른다(FE 리뷰).
import { useEffect, useId, useRef, useState } from 'react';
import GroupedNumberInput from '../GroupedNumberInput.jsx';
import useApiResource from '../../hooks/useApiResource.js';
import { useWorkspaceSource } from '../../hooks/useWorkspaceBridge.js';
import { aiTargetIndex, applyQuoteLineEdit, buildPatch, buildQuote, emptyLine, krw, limits, mapQuoteErrors, pickQuoteCalculation, priceInput, quoteLineForAgent,
  todayKst } from '../../utils/quoteModel.js';

function Field({ label, error, hint, children, wide = false }) {
  return <label className={`cost-field${wide ? ' quote-field-wide' : ''}`}><span>{label}</span>{children}
    {hint && !error && <small className="cost-field-meta">{hint}</small>}{error && <small className="cost-field-error" role="alert">{error}</small>}</label>;
}

// aiTarget: 품목이 여럿일 때만 { name, selected, onSelect }. 같은 name의 라디오라 한 품목만 고를 수 있다.
function LineEditor({ index, line, records, errors = {}, aiTarget = null, onChange, onRemove }) {
  const id = useId();
  const record = records.find(item => String(item.calculation_id) === String(line.calculationId));
  const set = patch => onChange({ ...line, ...patch });
  const pick = value => {
    const next = records.find(item => String(item.calculation_id) === value);
    onChange(pickQuoteCalculation(line, value, next));
  };
  const quick = [['고른 판매가', record?.selected_price_krw], ['권장 판매가', record?.recommended_price_krw]].filter(([, value]) => Number.isFinite(value));
  return <div className={`quote-line quote-line-editor${aiTarget?.selected ? ' is-ai-target' : ''}`} role="group" aria-labelledby={`${id}-title`}>
    <div className="cost-flow-heading"><h3 id={`${id}-title`}>품목 {index + 1}{record ? ` · ${record.gpu_model}` : ''}</h3>
      <span className="quote-line-actions">
        {aiTarget && <label className="quote-ai-target"><input type="radio" name={aiTarget.name} checked={aiTarget.selected} onChange={aiTarget.onSelect} />AI 수정 대상</label>}
        <button type="button" className="cost-text-button quote-remove-button" onClick={onRemove}>빼기</button></span></div>
    <div className="cost-fields-grid">
      <Field label="원가 기록" error={errors.calculation_id} wide
        hint={record ? `시간당 원가 ${krw(record.cost_per_gpu_hour_krw)}, 권장 판매가 ${krw(record.recommended_price_krw)} (GPU 1장 1시간)` : undefined}>
        <select value={line.calculationId} onChange={event => pick(event.target.value)} aria-invalid={!!errors.calculation_id}>
          <option value="">원가 기록 고르기</option>
          {records.map(item => <option key={item.calculation_id} value={item.calculation_id}>{item.label} · {item.gpu_model} · 원가 {krw(item.cost_per_gpu_hour_krw)}</option>)}
        </select>
      </Field>
      <Field label="GPU 수" error={errors.gpu_count}><span className="cost-input-wrap"><GroupedNumberInput inputMode="numeric" value={line.gpuCount} placeholder="8" onChange={value => set({ gpuCount: value })} aria-invalid={!!errors.gpu_count} /><span>장</span></span></Field>
      <Field label="기간" error={errors.months} hint="비우면 1개월"><span className="cost-input-wrap"><GroupedNumberInput inputMode="numeric" value={line.months} placeholder="1" onChange={value => set({ months: value })} aria-invalid={!!errors.months} /><span>개월</span></span></Field>
      <Field label="제안 단가" error={errors.unit_price_krw} hint="GPU 1장 1시간 기준이에요." wide>
        <span className="cost-input-wrap"><GroupedNumberInput value={line.unitPrice} placeholder={record ? String(Math.round(record.recommended_price_krw)) : '15000'} onChange={value => set({ unitPrice: value, unitPriceEdited: true })} aria-invalid={!!errors.unit_price_krw} /><span>원</span></span>
        {!!quick.length && <span className="quote-quick-prices">{quick.map(([label, value]) => <button key={label} type="button" className="quote-link" onClick={() => set({ unitPrice: priceInput(value), unitPriceEdited: true })}>{label} {krw(value)} 넣기</button>)}</span>}
      </Field>
    </div>
  </div>;
}

function useCostRecords(costApi) {
  // 품목은 내 원가 기록을 바탕으로 한다. 한 번에 50개씩 세 쪽까지 읽어 고를 수 있게 한다.
  return useApiResource(async signal => {
    const items = [];
    for (let page = 0; page < 3; page += 1) {
      const data = await costApi.list(page, signal, 50);
      items.push(...data.items);
      if (!data.has_next) break;
    }
    return items;
  }, [costApi]);
}

// draftKey: 새 견적 폼의 로컬 ID(편집기 생명주기 동안 같음). active: 견적 화면이 보이고 AI 화면 동작을 쓸 수 있을 때만 true.
export default function QuoteEditor({ mode = 'create', api, costApi, quote, initialDraft, draftKey = null, active = false, onCancel, onDone }) {
  const id = useId();
  const [draft, setDraft] = useState(initialDraft);
  const [touched, setTouched] = useState(false);
  const [server, setServer] = useState({ errors: {}, lineErrors: {}, general: [] });
  const [submit, setSubmit] = useState({ status: 'idle' });
  const [aiTargetKey, setAiTargetKey] = useState(null);
  const records = useCostRecords(costApi);
  const recordList = records.data || [];
  const built = mode === 'create' ? buildQuote(draft, todayKst()) : buildPatch(quote, draft);
  const shown = touched ? built : { errors: {}, lineErrors: {} };
  const fieldError = key => server.errors[key] || shown.errors[key];
  const lineError = index => ({ ...shown.lineErrors[index], ...server.lineErrors[index] });
  const submitting = submit.status === 'loading';
  const mounted = useRef(true);
  // StrictMode는 효과를 두 번 돌리므로 다시 붙을 때 true로 되돌린다.
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const set = patch => { setDraft(current => ({ ...current, ...patch })); setServer({ errors: {}, lineErrors: {}, general: [] }); };
  const setLine = (index, line) => set({ lines: draft.lines.map((item, position) => position === index ? line : item) });

  // AI 화면 연결. 품목이 하나면 그 품목을, 여럿이면 사용자가 "AI 수정 대상"으로 고른 품목을 쓴다.
  // 고른 품목이 없거나 입력이 아직 틀리면 quote_line과 edit_quote_draft를 둘 다 알리지 않는다(AI는 계산 결과만 답한다).
  const selectedIndex = aiTargetIndex(draft.lines, aiTargetKey);
  const choosingTarget = active && draft.lines.length > 1;
  const selectedLine = draft.lines[selectedIndex];
  const quoteLine = quoteLineForAgent({ draftId: mode === 'edit' ? quote?.quote_id : draftKey, lineNo: selectedIndex + 1, line: selectedLine,
    record: selectedLine && recordList.find(item => String(item.calculation_id) === String(selectedLine.calculationId)) });
  useWorkspaceSource('quote', { order: 20,
    read: base => base?.page === 'quote' && active && quoteLine ? { quoteLine } : null,
    handlers: active && quoteLine && !submitting ? {
      // 같은 견적·같은 품목에 온 명령의 단가만 넣는다. 다른 문서·품목, 새 폼 열기, 모델·GPU 수·기간 변경은 실행하지 않고 이유를 보여 준다.
      async edit_quote_draft(action) {
        if (!action.draftId) throw new Error('지금은 열린 견적의 고른 품목만 바꿀 수 있어요. 새 견적은 "새 견적"에서 만들어 주세요.');
        if (action.draftId !== quoteLine.draft_id || action.lineNo !== quoteLine.line_no) throw new Error('지금 열린 견적 품목과 달라 바꾸지 않았어요.');
        if (action.model && action.model !== quoteLine.model) throw new Error('GPU 모델은 원가 기록을 다시 골라야 바꿀 수 있어요.');
        setLine(selectedIndex, applyQuoteLineEdit(selectedLine, action));
      },
    } : {},
  });

  async function save() {
    setTouched(true);
    if (!built.valid || submitting) return;
    if (mode === 'edit' && built.empty) { onCancel(); return; }
    setSubmit({ status: 'loading' });
    try {
      const data = mode === 'create' ? await api.createQuote(built.body) : await api.updateQuote(quote.quote_id, built.body);
      if (!mounted.current) return;
      setSubmit({ status: 'idle' });
      onDone?.(data);
    } catch (error) {
      if (!mounted.current) return;
      const mapped = error.status === 400 || error.status === 409 ? mapQuoteErrors(error.details) : { errors: {}, lineErrors: {}, general: [] };
      setServer(mapped);
      const marked = Object.keys(mapped.errors).length || Object.keys(mapped.lineErrors).length;
      setSubmit({ status: 'error', message: marked ? '표시한 칸을 확인해 주세요.' : error.message });
    }
  }

  return <div className="quote-editor">
    <section className="cost-card" aria-labelledby={`${id}-title`}>
      <div className="cost-card-heading"><h2 id={`${id}-title`}>{mode === 'create' ? '새 견적' : '견적 고치기'}</h2><span>{mode === 'create' ? '원가 기록으로 만들기' : `#${quote.quote_id}`}</span></div>
      <div className="cost-fields-grid">
        <Field label="제목" error={fieldError('title')} hint="비우면 만든 시각으로 붙여요." wide><input className="quote-input" value={draft.title} maxLength={limits.title} onChange={event => set({ title: event.target.value })} placeholder="예: A사 B300 8장" /></Field>
        <Field label="고객 이름" error={fieldError('customer_name')} hint="연락처 같은 개인정보는 넣지 않아요."><input className="quote-input" value={draft.customerName} maxLength={limits.customerName} onChange={event => set({ customerName: event.target.value })} placeholder="A사" /></Field>
        <Field label="유효기간" error={fieldError('valid_until')} hint="한국 날짜로 이날까지 유효해요."><input className="quote-input" type="date" min={todayKst()} value={draft.validUntil} onChange={event => set({ validUntil: event.target.value })} /></Field>
        <Field label="조건과 메모" error={fieldError('note')} wide><textarea className="quote-input" rows={2} maxLength={limits.note} value={draft.note} onChange={event => set({ note: event.target.value })} placeholder="부가세 별도, 월말 정산" /></Field>
      </div>
    </section>
    <section className="cost-card" aria-labelledby={`${id}-lines`}>
      <div className="cost-card-heading"><h2 id={`${id}-lines`}>품목</h2><span>{draft.lines.length} / {limits.lines}개</span></div>
      {fieldError('lines') && <p className="cost-field-error" role="alert">{fieldError('lines')}</p>}
      {records.status === 'loading' && <p className="cost-card-note" role="status">원가 기록을 불러오는 중…</p>}
      {records.status === 'error' && <p className="cost-field-error" role="alert">{records.error.message} <button type="button" className="quote-link" onClick={records.retry}>다시 시도</button></p>}
      {records.status === 'success' && !recordList.length && <p className="cost-card-note">아직 저장한 원가 기록이 없어요. 원가계산에서 계산하고 저장하면 여기서 고를 수 있어요.</p>}
      {!draft.lines.length && <p className="cost-card-note">품목 없이도 초안으로 저장할 수 있어요. 보내려면 품목이 하나 이상 있어야 해요.</p>}
      {choosingTarget && selectedIndex < 0 && <p className="cost-card-note quote-ai-target-note">AI에게 단가를 물어볼 품목을 "AI 수정 대상"으로 골라 주세요.</p>}
      {draft.lines.map((line, index) => <LineEditor key={line.key} index={index} line={line} records={recordList} errors={lineError(index)}
        aiTarget={choosingTarget ? { name: `${id}-ai-target`, selected: index === selectedIndex, onSelect: () => setAiTargetKey(line.key) } : null}
        onChange={next => setLine(index, next)} onRemove={() => set({ lines: draft.lines.filter((_, position) => position !== index) })} />)}
      <button type="button" className="quote-button quote-add-line" disabled={draft.lines.length >= limits.lines} onClick={() => set({ lines: [...draft.lines, emptyLine()] })}>품목 더하기</button>
      <p className="cost-card-note">월 금액 = 단가 × GPU 수 × 원가 기록의 월 과금 시간, 품목 금액 = 월 금액 × 기간(개월), 이익률 = 1 − 원가 ÷ 단가. 저장하면 서버가 계산해 상세에 보여 줘요.</p>
      <div className="cost-submit-row">
        {submit.status === 'error' && <p className="cost-field-error" role="alert">{submit.message}</p>}
        {server.general.length > 0 && <p className="cost-field-error" role="alert">{server.general.join(' ')}</p>}
        {touched && !built.valid && <p className="cost-field-error" role="alert">빨간 칸을 확인해 주세요.</p>}
        <button type="button" className="quote-button" onClick={onCancel}>취소</button>
        <button type="button" className="cost-primary-button" disabled={submitting} onClick={save}>{submitting ? '저장 중…' : mode === 'create' ? '초안으로 저장' : '저장'}</button>
      </div>
    </section>
  </div>;
}
