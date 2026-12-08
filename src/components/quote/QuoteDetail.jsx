// 2026-12-04 | 견적 상세: 견적 정보, 상태, 합계, 품목별 금액과 시장 위치, 삭제.
// 2026-12-07 | BE PR #118 기준. 상태 버튼은 응답의 next_statuses로 그리고, 상태 변경은 같은 PATCH로 보낸다.
import { useEffect, useId, useState } from 'react';
import useApiResource from '../../hooks/useApiResource.js';
import { QuoteLine, QuoteTotals, StatusBadge } from './QuoteParts.jsx';
import { dateTimeKst, isExpired, statusActionLabels, statusLabels } from '../../utils/quoteModel.js';

function StatusFlow({ status }) {
  const steps = [['draft', '초안'], ['sent', '보냄']];
  const reached = { draft: 0, sent: 1 }[status];
  return <ol className="quote-flow" aria-label={`진행 상태 ${statusLabels[status]}`}>
    {steps.map(([key, label], index) => <li key={key} className={index <= reached ? 'is-done' : ''} aria-current={key === status ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}
  </ol>;
}

export default function QuoteDetail({ api, quoteId, onEdit, onDeleted, onChanged }) {
  const id = useId();
  const detailState = useApiResource(signal => api.getQuote(quoteId, signal), [quoteId], { keepPrevious: true });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [action, setAction] = useState({ status: 'idle' });
  useEffect(() => { setConfirmDelete(false); setAction({ status: 'idle' }); }, [quoteId]);
  const detail = detailState.data?.quote_id === quoteId ? detailState.data : null;

  if (detailState.status === 'error' && !detail) return <section className="cost-card"><div className="cost-result-empty" role="alert">
    <p>{detailState.error.status === 404 ? '이 견적을 찾을 수 없어요. 지워졌거나 다른 계정의 견적이에요.' : detailState.error.message}</p>
    <button type="button" className="quote-button" onClick={detailState.retry}>다시 시도</button></div></section>;
  if (!detail) return <section className="cost-card"><div className="cost-result-empty" role="status"><p>견적을 불러오는 중…</p></div></section>;

  const busy = action.status === 'loading';
  async function changeStatus(status) {
    setAction({ status: 'loading' });
    try { const data = await api.updateQuote(detail.quote_id, { status }); setAction({ status: 'idle' }); detailState.replace(data); onChanged?.(); }
    catch (error) { setAction({ status: 'error', message: [error.message, ...(error.details || []).map(item => item.reason)].join(' ') }); }
  }
  async function remove() {
    setAction({ status: 'loading' });
    try { await api.deleteQuote(detail.quote_id); onDeleted?.(detail.quote_id); }
    catch (error) { setAction({ status: 'error', message: error.message }); }
  }
  const expired = isExpired(detail);
  // 내용은 초안일 때만 고친다. 보낸 견적은 BE가 더 바꾸지 않으므로 next_statuses도 비어 있다.
  const editable = detail.status === 'draft';
  return <article className="quote-detail" aria-labelledby={`${id}-title`}>
    <section className="cost-card" aria-labelledby={`${id}-title`}>
      <div className="cost-card-heading"><h2 id={`${id}-title`}>{detail.title}</h2><StatusBadge status={detail.status} expired={expired} /></div>
      <dl className="cost-example-assumptions">
        <div><dt>견적 번호</dt><dd>#{detail.quote_id}</dd></div>
        <div><dt>고객</dt><dd>{detail.customer_name || '없음'}</dd></div>
        <div><dt>유효기간</dt><dd className={expired ? 'quote-warn-text' : ''}>{detail.valid_until ? `${detail.valid_until}까지${expired ? ' (지남)' : ''}` : '없음'}</dd></div>
        <div><dt>만든 시각, 고친 시각</dt><dd>{dateTimeKst(detail.created_at)}, {dateTimeKst(detail.updated_at)}</dd></div>
      </dl>
      {detail.note && <div className="quote-note"><h3>조건과 메모</h3><p>{detail.note}</p></div>}
      <div className="quote-status-row">
        <StatusFlow status={detail.status} />
        <p className="cost-card-note">{detail.status === 'sent' ? '보낸 견적은 고칠 수 없어요. 조건을 바꾸려면 새 견적을 만들어 주세요.'
          : expired ? '유효기간이 지나 이대로는 보낼 수 없어요. 내용 고치기에서 유효기간을 바꿔 주세요.'
            : '보냄으로 표시하면 더 고칠 수 없어요.'}</p>
      </div>
      <div className="cost-submit-row quote-actions">
        {!confirmDelete ? <button type="button" className="quote-button quote-delete" disabled={busy} onClick={() => setConfirmDelete(true)}>견적 지우기</button>
          : <div role="group" aria-label="견적 삭제 확인" className="quote-delete-confirm"><span>이 견적을 지울까요? 원가 기록은 남아요.</span>
            <button type="button" className="quote-button" disabled={busy} onClick={remove}>{busy ? '지우는 중…' : '삭제 확인'}</button>
            <button type="button" className="quote-button" disabled={busy} onClick={() => setConfirmDelete(false)}>취소</button></div>}
        {editable && <button type="button" className="quote-button" disabled={busy} onClick={() => onEdit(detail)}>내용 고치기</button>}
        {detail.next_statuses.map(status => <button key={status} type="button" className="cost-primary-button" disabled={busy} onClick={() => changeStatus(status)}>{statusActionLabels[status] || status}</button>)}
        {action.status === 'error' && <p className="cost-field-error" role="alert">{action.message}</p>}
      </div>
    </section>
    <QuoteTotals totals={detail.totals} titleId={`${id}-totals`} />
    <section className="cost-card" aria-labelledby={`${id}-lines`}>
      <div className="cost-card-heading"><h2 id={`${id}-lines`}>품목</h2><span>{detail.lines.length}개</span></div>
      {!detail.lines.length ? <p className="cost-card-note">아직 품목이 없어요. 내용 고치기에서 원가 기록을 골라 품목을 넣어 주세요.</p>
        : detail.lines.map((line, index) => <QuoteLine key={line.line_no ?? index} index={index} line={line} />)}
    </section>
  </article>;
}
