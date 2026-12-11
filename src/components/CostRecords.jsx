import CostHistoryCharts, { recordDay } from './CostHistoryCharts.jsx';
import { costFxSourceLabel } from '../utils/costFx.js';
import CostWarnings from './CostWarnings.jsx';
import { useEffect, useRef, useState } from 'react';
import { costAmount, strategyLabels } from './CostCalculationResult.jsx';
import { RotateCw } from 'lucide-react';
const billFields = [['facility_krw', '상면·전력·냉각'], ['network_krw', '네트워크'], ['operations_krw', '운영·부가서비스'], ['usage_krw', '종량·초과 요금'], ['billing_hours', '월 시간']];
const valueText = (value, key) => value == null ? '미기재' : `${costAmount(value)}${key === 'billing_hours' ? '시간' : '원'}`;
// 2026-12-04 | 견적 품목이 쓰는 기록(quote_count > 0)은 BE가 409로 지우지 못하게 막는다. 화면도 미리 막고, 그사이 견적이 생긴 경우의 409도 견적 제목과 번호로 안내한다.
// 2026-12-07 | 견적 목록에는 원가 기록 조건 검색이 없어(PR #118) 견적 보기는 견적 화면만 연다.
const quoteSource = record => ({ calculation_id: record.calculation_id, label: record.label, gpu_model: record.gpu_model ?? record.input?.gpu_model,
  selected_price_krw: record.selected_price_krw ?? null, recommended_price_krw: record.recommended_price_krw ?? record.result?.recommended_price_krw ?? null });
export default function CostRecords({ api, revision, onRestore, view, onSelectRecord, onCreateQuote, onShowQuotes }) {
  const [page, setPage] = useState(0), [refresh, setRefresh] = useState(0), [list, setList] = useState({ status: 'loading' });
  const [detail, setDetail] = useState(null), [action, setAction] = useState(''), [error, setError] = useState(''), [deleteId, setDeleteId] = useState(null);
  const actionRequest = useRef(null);
  const [chartRecords,setChartRecords]=useState([]), [chartStatus,setChartStatus]=useState('loading'),[chartError,setChartError]=useState(''),[recordsOpen,setRecordsOpen]=useState(true);
  useEffect(()=>{
    if (view !== 'trends') return;
    const controller=new AbortController();setChartStatus('loading');setChartError('');
    if(!api){setChartRecords([]);setChartStatus('success');return ()=>controller.abort();}
    if(list.status!=='success')return ()=>controller.abort();
    Promise.all(list.data.items.map(item=>api.detail(item.calculation_id,controller.signal))).then(rows=>{if(!controller.signal.aborted){setChartRecords(rows);setChartStatus('success');}}).catch(err=>{if(!controller.signal.aborted){setChartRecords([]);setChartStatus('error');setChartError(err.message);}});
    return ()=>controller.abort();
  },[api,list,view]);
  useEffect(() => {
    const controller = new AbortController(); setList({ status: 'loading' });
    if(!api){setList({status:'success',data:{items:[],has_next:false}});return ()=>controller.abort();}
    api.list(page, controller.signal).then(data => {
      if (!controller.signal.aborted) {
        if (!Array.isArray(data?.items) || typeof data.has_next !== 'boolean') throw new Error('기록 목록을 확인할 수 없어요.');
        setList({ status: 'success', data });
      }
    }).catch(err => { if (!controller.signal.aborted) setList({ status: 'error', message: err.message }); });
    return () => controller.abort();
  }, [api, page, refresh, revision]);
  useEffect(() => () => actionRequest.current?.abort(), []);
  function handleActionError(err, record) {
    if (err.status === 404) {
      setError('이미 삭제된 기록이에요.'); setDetail(null); setDeleteId(null);
      setRefresh(value => value + 1);
    } else if (err.status === 409 && err.code === 'RESOURCE_IN_USE') {
      setDeleteId(null); setRefresh(value => value + 1);
      setError({ message: err.message || '견적에서 쓰는 원가 기록은 지울 수 없어요.', reasons: (err.details || []).filter(item => item.field === 'quotes').map(item => item.reason), record });
    } else setError(err.message);
  }
  async function loadDetail(id) {
    actionRequest.current?.abort(); const controller = new AbortController(); actionRequest.current = controller;
    setAction('detail'); setError(''); setDetail(null); setDeleteId(null);
    try { const data = await api.detail(id, controller.signal); if (!controller.signal.aborted) setDetail(data); }
    catch (err) { if (!controller.signal.aborted) handleActionError(err); }
    finally { if (!controller.signal.aborted) setAction(''); }
  }
  async function remove(id, record) {
    actionRequest.current?.abort(); const controller = new AbortController(); actionRequest.current = controller;
    setAction('delete'); setError('');
    try {
      await api.remove(id, controller.signal); if (controller.signal.aborted) return;
      if (detail?.calculation_id === id) setDetail(null);
      setDeleteId(null);
      if (page > 0 && list.data?.items.length === 1) setPage(page - 1); else setRefresh(value => value + 1);
    } catch (err) { if (!controller.signal.aborted) handleActionError(err, record); }
    finally { if (!controller.signal.aborted) setAction(''); }
  }
  const errorView = error && typeof error === 'object' ? <div role="alert" className="cost-field-error cost-record-in-use"><p>{error.message}</p>
    {error.reasons.length > 0 && <ul>{error.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
    <p className="cost-card-note">이 기록을 쓰는 품목을 견적에서 빼거나 그 견적을 지우면 지울 수 있어요.</p>
    {onShowQuotes && error.record && <button type="button" onClick={() => onShowQuotes()}>견적 화면 열기</button>}</div>
    : error ? <p role="alert" className="cost-field-error">{error}</p> : null;
  return <div data-view={view} className={`cost-history-layout${recordsOpen?'':' records-closed'}`}><div><CostHistoryCharts records={chartRecords} status={chartStatus} selected={detail?.calculation_id} onSelect={id=>{setRecordsOpen(true);loadDetail(id);onSelectRecord?.();}} recordsOpen={recordsOpen} onToggleRecords={()=>setRecordsOpen(v=>!v)} />{chartError && <p role="alert">{chartError}</p>}<p className="cost-card-note">현재 목록 페이지의 저장 기록 기준 · 점을 선택하면 해당 기록을 확인할 수 있어요.</p></div><section hidden={!recordsOpen} className="cost-card cost-records" aria-label="저장한 원가 기록"><div className="cost-card-heading"><h2>저장 기록</h2><button type="button" onClick={()=>setRecordsOpen(false)} aria-label="저장 기록 닫기">×</button><button className="cost-record-refresh" type="button" aria-label="원가 기록 새로고침" title="새로고침" onClick={() => setRefresh(value => value + 1)}><RotateCw size={9} aria-hidden="true" /></button></div>
    {list.status === 'loading' ? <p role="status">기록을 불러오는 중…</p> : list.status === 'error' ? <p role="alert">{list.message}</p> : <>
      {!list.data.items.length && <p className="cost-record-empty">저장한 기록이 없어요.</p>}
      <ul hidden={!!detail} className="cost-record-list">{list.data.items.map((item,index) => <li key={item.calculation_id}>{(index===0 || recordDay(item.created_at)!==recordDay(list.data.items[index-1].created_at)) && <div className="cost-record-day">{recordDay(item.created_at)}</div>}<button type="button" onClick={() => loadDetail(item.calculation_id)}>
        <strong>{item.label}{item.quote_count > 0 && <em className="cost-record-quote-count">견적 {item.quote_count}건</em>}</strong><span>{item.gpu_model} · 원가 {costAmount(item.cost_per_gpu_hour_krw)}원 / 시간</span>
        <small>{new Date(item.created_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</small></button>
        {deleteId === item.calculation_id ? <div role="group" aria-label="기록 삭제 확인"><span>이 기록을 삭제할까요?</span><button type="button" disabled={action === 'delete'} onClick={() => remove(item.calculation_id, item)}>삭제 확인</button><button type="button" disabled={action === 'delete'} onClick={() => setDeleteId(null)}>취소</button></div>
          : item.quote_count > 0 ? <span className="cost-record-locked"><button type="button" disabled aria-label={`${item.label} 삭제 불가: 견적 ${item.quote_count}건이 쓰는 중`} title="견적이 쓰는 원가 기록은 지울 수 없어요">삭제</button>
            {onShowQuotes && <button type="button" className="cost-text-button" onClick={() => onShowQuotes()}>견적 보기</button>}</span>
          : <button type="button" onClick={() => setDeleteId(item.calculation_id)} disabled={action === 'delete'} aria-label={`${item.label} 삭제`}>삭제</button>}</li>)}</ul>
      <div hidden={!!detail} className="cost-record-pagination"><button type="button" disabled={page === 0} onClick={() => setPage(value => value - 1)}>이전</button><span>{page + 1}페이지</span><button type="button" disabled={!list.data.has_next} onClick={() => setPage(value => value + 1)}>다음</button></div>
    </>}
    {action === 'detail' && <p role="status">상세를 불러오는 중…</p>}{errorView}
    {detail && <section className="cost-record-detail" aria-label="원가 기록 상세"><button type="button" onClick={()=>setDetail(null)}>기록 목록</button><div className="cost-card-heading"><h3>{detail.label}</h3><button type="button" onClick={() => setDetail(null)} aria-label="원가 기록 상세 닫기">×</button></div>
      <div className="cost-record-detail-actions">{onRestore && <button type="button" className="cost-primary-button" onClick={() => onRestore(detail)}>입력값·결과 불러오기</button>}
        {onCreateQuote && <button type="button" className="cost-quote-button" onClick={() => onCreateQuote(quoteSource(detail))}>이 원가로 견적 만들기</button>}
        {onShowQuotes && detail.quote_count > 0 && <button type="button" onClick={() => onShowQuotes()}>견적 {detail.quote_count}건 보기</button>}</div>
      <p>{detail.input.gpu_model} · {detail.input.gpu_count}장 · 시간당 원가 {costAmount(detail.result.cost_per_gpu_hour_krw)}원 · 선택 전략 {strategyLabels[detail.selected_strategy] || '선택 없음'}</p>
      <p>최저 판매가 (목표 이익률 유지) {costAmount(detail.result.recommended_price_krw)}원 · 선택 판매가 {costAmount(detail.selected_price_krw)}원 / GPU 1장 / 1시간</p>
      {costFxSourceLabel(detail.fx_source,detail.fx_base_date) && <p className="cost-card-note">환율 출처: {costFxSourceLabel(detail.fx_source,detail.fx_base_date)}</p>}
      <CostWarnings warnings={detail.result.warnings} />
      <dl className="cost-example-assumptions">{[['GPU 1장 취득가', `${costAmount(detail.input.unit_price_krw)}원`], ['내용연수', `${detail.input.useful_life_months}개월`], ['서비스 가용률', `${costAmount(detail.input.availability_rate * 100)}%`], ['유상가동률', `${costAmount(detail.input.paid_utilization_rate * 100)}%`], ['목표 매출총이익률', `${costAmount(detail.input.target_margin_rate * 100)}%`], ['환율', `${costAmount(detail.input.fx_krw_per_usd)}원/USD`]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="cost-record-table-wrap"><table><caption>청구서 원본과 최종 계산 입력</caption><thead><tr><th scope="col">항목</th><th scope="col">엑셀 원본</th><th scope="col">최종 입력</th></tr></thead><tbody>
        {billFields.map(([key, label]) => { const original = detail.bill?.[key], final = key === 'billing_hours' ? detail.input.billing_hours : detail.input.monthly_opex[key]; const changed = !!detail.bill && original !== final;
          return <tr key={key}><th scope="row">{label}</th><td>{detail.bill ? valueText(original, key) : '직접 입력'}</td><td>{valueText(final, key)}{changed && <small> · 수정됨</small>}</td></tr>; })}
        {[['labor_krw', '운영인건비'], ['software_license_krw', '소프트웨어·라이선스'], ['maintenance_support_krw', '유지보수·기술지원']].map(([key, label]) => <tr key={key}><th scope="row">{label}</th><td>직접 입력</td><td>{valueText(detail.input.monthly_opex[key], key)}</td></tr>)}
      </tbody></table></div>
      {detail.bill && <p className="cost-card-note">원본 파일: {detail.bill.file_name} · 월 시간 출처: {{ invoice_hours: '청구서 시간', days_x24: '청구 일수 × 24', default_720: '기본 720시간' }[detail.bill.billing_hours_source]}</p>}
      {!!detail.bill?.warnings?.length && <div><h4>엑셀 읽기 안내</h4><ul>{detail.bill.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}
    </section>}
  </section></div>;
}
