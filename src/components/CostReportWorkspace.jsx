import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState } from 'react';
import useCostSession, { costApiEnabled } from '../hooks/useCostSession.js';
import useApiResource from '../hooks/useApiResource.js';
import CostReportSheet from './CostReportSheet.jsx';
import CostReportPreview from './CostReportPreview.jsx';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from './ui/select.jsx';
import { canPrintCostReport, customerSections, hasReportRecord, reportDate,
  reportPresets, reportSections } from '../utils/costReport.js';
import './cost-report.css';

export default function CostReportWorkspace({ onBack, recordId = null }) {
  const session = useCostSession();
  const ready = costApiEnabled && session.status === 'signed-in';
  if (!ready) return <section className="cost-report-workspace"><button type="button" className="cost-report-back" onClick={onBack}>‹ 원가계산</button>
    <h1>원가 분석 보고서</h1><div className="cost-report-access" role="status"><h2>저장한 원가 기록으로 보고서를 만들어요.</h2>
      <p>{!costApiEnabled ? '이 미리보기 환경에서는 실제 원가 기록을 불러올 수 없어요.'
        : ['checking', 'loading'].includes(session.status) ? '로그인 상태를 확인하고 있어요…' : '로그인하면 내 원가 기록을 선택할 수 있어요.'}</p>
      {costApiEnabled && !['checking', 'loading'].includes(session.status) && <button type="button" onClick={session.requireLogin}>로그인</button>}</div></section>;
  // 같은 API 객체를 쓰더라도 계정이 바뀌면 기록·선택·출력용 문서까지 함께 폐기한다.
  return <ReportEditor key={`${session.revision}:${recordId || ''}`} api={session.api} initialRecordId={recordId} onBack={onBack} />;
}

export function ReportEditor({ api, onBack, initialRecordId = null }) {
  const id = useId();
  const [page, setPage] = useState(0), [refresh, setRefresh] = useState(0);
  const [selectedId, setSelectedId] = useState(() => /^\d+$/.test(String(initialRecordId)) && Number(initialRecordId) > 0 ? String(initialRecordId) : '');
  const [audience, setAudience] = useState('internal');
  const [controlsOpen, setControlsOpen] = useState(true);
  const preview = useRef(null);
  const [fullView, setFullView] = useState(false);
  useEffect(() => {
    const escape = event => { if (event.key === 'Escape') setFullView(false); };
    document.addEventListener?.('keydown', escape);
    return () => { document.removeEventListener?.('keydown', escape); };
  }, []);
  useEffect(() => {
    if (!fullView) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, [fullView]);
  function toggleFullView() { setFullView(value => !value); }
  const [selected, setSelected] = useState(() => [...reportPresets.pricing]);
  const [customerSelected, setCustomerSelected] = useState(() => customerSections.map(([key]) => key));
  const [customer, setCustomer] = useState({ name: '', supplier: '', quantity: '', service: '', terms: '' });
  const list = useApiResource(async signal => {
    const data = await api.list(page, signal);
    if (!Array.isArray(data?.items) || typeof data.has_next !== 'boolean') throw new Error('저장 기록 목록을 확인할 수 없어요.');
    return { ...data, requestedPage: page };
  }, [page, refresh]);
  const detail = useApiResource(signal => api.detail(selectedId, signal), [selectedId, refresh], { enabled: !!selectedId });
  const record = detail.status === 'success' && String(detail.data?.calculation_id) === selectedId && hasReportRecord(detail.data) ? detail.data : null;
  const items = list.status === 'success' && list.data.requestedPage === page ? list.data.items : [];
  useEffect(() => {
    if (!selectedId && page === 0 && items.length) setSelectedId(String(items[0].calculation_id));
  }, [selectedId, list.data, page]);
  const changeRecord = value => {
    setSelectedId(value);
    // 다른 계산 기록에 고객용 조건을 그대로 가져가지 않는다.
    setCustomer({ name: '', supplier: '', quantity: '', service: '', terms: '' });
  };
  const toggle = (setValues, key) => setValues(values => values.includes(key) ? values.filter(value => value !== key) : [...values, key]);
  const reset = () => {
    setSelected([...reportPresets.pricing]); setCustomerSelected(customerSections.map(([key]) => key));
    setAudience('internal'); setCustomer({ name: '', supplier: '', quantity: '', service: '', terms: '' });
  };
  const printable = !!record && canPrintCostReport(record, audience);
  const sheet = record && <CostReportSheet record={record} audience={audience} selected={selected} customerSelected={customerSelected} customer={customer} />;
  return <section className="cost-report-workspace" aria-labelledby={`${id}-title`}>
    <button type="button" className="cost-report-back" onClick={onBack}>‹ 원가계산</button>
    <header className="cost-report-page-heading"><div><h1 id={`${id}-title`}>원가 분석 보고서</h1>
      <p>저장 기록과 출력 항목을 선택하세요.</p></div>
      <div className="cost-report-actions"><button type="button" aria-expanded={controlsOpen} onClick={() => setControlsOpen(value => !value)}>{controlsOpen ? '설정 접기' : '출력 설정'}</button><button type="button" onClick={reset}>설정 초기화</button>
        <button type="button" className="is-primary" disabled={!printable} onClick={() => { if (printable) window.print(); }}>PDF 저장 / 인쇄</button></div></header>
    <div className={`cost-report-layout${controlsOpen ? '' : ' is-settings-collapsed'}`}>
      <aside hidden={!controlsOpen} className="cost-report-controls" aria-label="보고서 출력 설정">
        <header><h2>보고서 구성</h2></header>
        <section><div className="cost-report-control-heading"><h3>대상 원가 기록</h3><button type="button" onClick={() => setRefresh(value => value + 1)} aria-label="원가 기록 새로고침">↻</button></div>
          <div className="cost-report-field"><label id={`${id}-record-label`} htmlFor={`${id}-record`}>저장 기록</label>
            <Select value={selectedId} onValueChange={value => { if (value != null) changeRecord(value); }} disabled={list.status === 'loading'} items={[
              {value:'',label:'기록을 선택해 주세요'},
              ...(selectedId && !items.some(item => String(item.calculation_id) === selectedId) ? [{value:selectedId,label:record?.label || `선택한 기록 #${selectedId}`}] : []),
              ...items.map(item => ({value:String(item.calculation_id),label:`${item.label || `기록 #${item.calculation_id}`} · ${item.gpu_model || 'GPU 모델 미기재'}`})),
            ]}>
              <SelectTrigger id={`${id}-record`} aria-labelledby={`${id}-record-label`} className="cost-report-record-trigger"><SelectValue placeholder="기록을 선택해 주세요" /></SelectTrigger>
              <SelectContent className="cost-report-record-popup" align="start" side="bottom" sideOffset={6} alignItemWithTrigger={false}><SelectGroup>
                <SelectItem value="">기록을 선택해 주세요</SelectItem>
                {selectedId && !items.some(item => String(item.calculation_id) === selectedId) && <SelectItem value={selectedId}>{record?.label || `선택한 기록 #${selectedId}`}</SelectItem>}
                {items.map(item => <SelectItem key={item.calculation_id} value={String(item.calculation_id)}>{item.label || `기록 #${item.calculation_id}`} · {item.gpu_model || 'GPU 모델 미기재'}</SelectItem>)}
              </SelectGroup></SelectContent>
            </Select>
          </div>
          {list.status === 'loading' && <p role="status">저장 기록을 불러오는 중…</p>}
          {list.status === 'error' && <p role="alert" className="cost-report-error">{list.error.message} <button type="button" onClick={list.retry}>다시 시도</button></p>}
          {list.status === 'success' && !items.length && <p className="cost-report-note">{page === 0 ? '저장한 원가 기록이 없어요. 원가계산에서 계산·저장한 뒤 다시 열어 주세요.' : '이 페이지에 저장 기록이 없어요. 이전 페이지를 확인해 주세요.'}</p>}
          <div className="cost-report-pagination"><button type="button" disabled={page === 0 || list.status === 'loading'} onClick={() => setPage(value => value - 1)}>이전</button><span>{page + 1}페이지</span>
            <button type="button" disabled={list.status !== 'success' || !list.data.has_next} onClick={() => setPage(value => value + 1)}>다음</button></div>
          {record && <p className="cost-report-note">기록 #{record.calculation_id} · {reportDate(record.created_at)}<br />저장 당시 입력과 계산 결과를 사용합니다.</p>}
        </section>
        <section><h3>출력 용도</h3><div className="cost-report-audience" role="group" aria-label="보고서 출력 용도">
          {[['internal', '회사 보관용', '원가·시장 근거 포함'], ['customer', '고객 제출용', '제안 단가·조건만']].map(([key, label, note]) =>
            <button key={key} type="button" aria-pressed={audience === key} onClick={() => setAudience(key)}><strong>{label}</strong><small>{note}</small></button>)}
        </div></section>
        {audience === 'internal' ? <>
          <section><h3>빠른 선택</h3><div className="cost-report-presets" role="group" aria-label="보고서 빠른 선택">
            {[['basic', '간단 요약'], ['pricing', '가격 검토'], ['full', '전체 내용']].map(([key, label]) => <button type="button" key={key}
              aria-pressed={reportPresets[key].length === selected.length && reportPresets[key].every(value => selected.includes(value))}
              onClick={() => setSelected([...reportPresets[key]])}>{label}</button>)}
          </div></section>
          <section><div className="cost-report-control-heading"><h3>보고서 본문</h3><span>{selected.length + 2}개 항목</span></div>
            <label className="cost-report-check"><input type="checkbox" checked disabled /><span><strong>원가·판매가 요약</strong><small>시간당 원가·최저 판매가 (목표 이익률 유지)·선택 판매가</small></span><em>필수</em></label>
            {reportSections.map(([key, label, note]) => <label className="cost-report-check" key={key}><input type="checkbox" checked={selected.includes(key)} onChange={() => toggle(setSelected, key)} /><span><strong>{label}</strong><small>{note}</small></span></label>)}
            <label className="cost-report-check"><input type="checkbox" checked disabled /><span><strong>단위·출처·이용 안내</strong></span><em>필수</em></label>
          </section>
        </> : <>
          <section><h3>고객용 표시 항목</h3><p className="cost-report-note">상품·제안 단가·계약 안내는 항상 포함됩니다.</p>
            {customerSections.map(([key, label]) => <label className="cost-report-check" key={key}><input type="checkbox" checked={customerSelected.includes(key)} onChange={() => toggle(setCustomerSelected, key)} /><span>{label}</span></label>)}
          </section>
          <section><h3>고객용 정보</h3>{[['name', '고객사', 'text'], ['supplier', '공급자', 'text'], ['quantity', '제안 GPU 수량', 'number']].map(([key, label, type]) =>
            <label className="cost-report-field" key={key}>{label}<input type={type} min={type === 'number' ? 1 : undefined} step={type === 'number' ? 1 : undefined} maxLength={type === 'text' ? 100 : undefined}
              value={customer[key]} onChange={event => setCustomer(value => ({ ...value, [key]: event.target.value }))} placeholder="미기재" /></label>)}
            {[['service', '서비스 조건'], ['terms', '견적 안내']].map(([key, label]) => <label className="cost-report-field" key={key}>{label}<textarea maxLength={1500} rows={3} value={customer[key]}
              onChange={event => setCustomer(value => ({ ...value, [key]: event.target.value }))} placeholder="확정되지 않은 조건은 비워 두세요" /></label>)}
            <p className="cost-report-note">운영 GPU 수량을 제안 수량으로 자동 입력하지 않습니다. 고객용 정보는 이 화면에서만 사용됩니다.</p>
          </section>
        </>}
        <div className="cost-report-control-note">{audience === 'internal' ? '원가와 이익률이 포함된 내부 검토 문서입니다.' : '고객용 문서에는 내부 원가·이익률·청구서 원본·경쟁사 가격이 포함되지 않습니다.'}</div>
      </aside>
      <section ref={preview} className={`cost-report-preview${fullView ? ' is-full-view' : ''}`} aria-label="보고서 미리보기"><div className="cost-report-preview-bar"><h2>{audience === 'internal' ? '회사 보관용 미리보기' : '고객 제출용 미리보기'}</h2><div className="cost-report-viewer-actions"><span>A4 · 두 쪽 보기</span><button type="button" onClick={toggleFullView} aria-pressed={fullView}>{fullView ? '전체화면 닫기' : '전체화면'}</button></div></div>
        {selectedId && detail.status === 'loading' ? <div className="cost-report-access" role="status">계산 기록을 불러오는 중…</div>
          : selectedId && (detail.status === 'error' || (detail.status === 'success' && !record)) ? <div className="cost-report-access" role="alert"><h2>보고서를 불러오지 못했어요.</h2>
            <p>{detail.error?.message || '저장된 기록 형식을 확인할 수 없어요.'}</p><button type="button" onClick={detail.retry}>다시 시도</button></div>
            : <CostReportPreview>{sheet || <CostReportSheet record={null} />}</CostReportPreview>}
      </section>
    </div>
    {printable && createPortal(<div className="cost-report-print-root" aria-hidden="true">{sheet}</div>, document.body)}
  </section>;
}
