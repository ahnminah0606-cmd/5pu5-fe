// 2026-12-04 | 견적 작업 화면: 목록, 상세, 만들기와 고치기. 견적 API는 원가와 같은 로그인으로 부른다.
// 2026-12-07 | BE PR #118 기준(QUOTE-001~005). 목록은 최근에 고친 순 쪽 넘김만 있고 조건 검색은 없다.
// 원가계산 화면과 같은 머리말, 카드, 버튼(cost-*)을 쓰고 견적에만 있는 목록과 상태 표시만 quote-*로 둔다.
import { useEffect, useId, useRef, useState } from 'react';
import './quote-workspace.css';
import useQuoteSession, { quoteApiEnabled } from '../hooks/useQuoteSession.js';
import useApiResource from '../hooks/useApiResource.js';
import { dateTimeKst, draftFromQuote, emptyDraft, emptyLine, isExpired, krw, krwCompact, priceInput } from '../utils/quoteModel.js';
import { StatusBadge } from './quote/QuoteParts.jsx';
import QuoteDetail from './quote/QuoteDetail.jsx';
import QuoteEditor from './quote/QuoteEditor.jsx';

function QuoteList({ api, selectedId, onSelect, revision }) {
  const id = useId();
  const [page, setPage] = useState(0);
  const list = useApiResource(signal => api.listQuotes({ page, size: 20 }, signal), [page, revision], { keepPrevious: true });
  const items = list.data?.items || [];
  return <section className="cost-card quote-list-card" aria-labelledby={`${id}-title`}>
    <div className="cost-card-heading"><h2 id={`${id}-title`}>견적 목록</h2><span>최근에 고친 순</span></div>
    {list.status === 'error' && <p className="cost-field-error" role="alert">{list.error.message} <button type="button" className="quote-link" onClick={list.retry}>다시 시도</button></p>}
    {list.status === 'loading' && !list.data && <p className="cost-card-note" role="status">견적을 불러오는 중…</p>}
    {list.data && !items.length && <p className="cost-card-note">아직 만든 견적이 없어요. 원가 기록을 바탕으로 첫 견적을 만들어 보세요.</p>}
    <ul className={`quote-list${list.status === 'loading' ? ' is-stale' : ''}`} aria-label="견적 목록">{items.map(item => <li key={item.quote_id}>
      <button type="button" className="quote-row" aria-current={item.quote_id === selectedId ? 'true' : undefined} onClick={() => onSelect(item.quote_id)}>
        <span className="quote-row-top"><strong>{item.title}</strong><StatusBadge status={item.status} expired={isExpired(item)} /></span>
        <span className="quote-row-meta">#{item.quote_id} · {item.customer_name || '고객 없음'} · {item.gpu_models.join(', ') || '품목 없음'}{item.line_count > 1 ? ` · 품목 ${item.line_count}개` : ''}</span>
        <span className="quote-row-bottom"><b title={krw(item.total_krw)}>{krwCompact(item.total_krw)}</b>
          <small>{item.valid_until ? `${item.valid_until}까지` : `고친 시각 ${dateTimeKst(item.updated_at)}`}</small></span>
      </button></li>)}</ul>
    {list.data && (page > 0 || list.data.has_next) && <div className="cost-record-pagination"><button type="button" className="quote-button" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button><span>{page + 1}페이지</span><button type="button" className="quote-button" disabled={!list.data.has_next} onClick={() => setPage(page + 1)}>다음</button></div>}
  </section>;
}

export default function QuoteWorkspace({ active = true, request, onRequestHandled, onOpenCost }) {
  const id = useId();
  const session = useQuoteSession();
  const ready = quoteApiEnabled && session.status === 'signed-in';
  const [selectedId, setSelectedId] = useState(null);
  const [editor, setEditor] = useState(null);
  const [revision, setRevision] = useState(0), [detailRevision, setDetailRevision] = useState(0);
  const [notice, setNotice] = useState('');
  useEffect(() => { setEditor(null); setSelectedId(null); setNotice(''); }, [session.revision]);
  useEffect(() => { if (!notice) return undefined; const timer = setTimeout(() => setNotice(''), 6000); return () => clearTimeout(timer); }, [notice]);
  // 편집기를 열거나 저장한 뒤에는 본문 첫머리로 올려 새 화면의 시작을 보여 준다.
  // 문서 전체가 부드러운 스크롤이라, 긴 편집기가 짧은 상세로 바뀌는 동안 이동이 끊기지 않게 즉시 옮긴다.
  const layoutRef = useRef(null);
  const toTop = () => requestAnimationFrame(() => { const top = layoutRef.current?.getBoundingClientRect().top; if (top !== undefined && top < 0) layoutRef.current.scrollIntoView({ block: 'start', behavior: 'instant' }); });

  // 원가 화면에서 넘어온 요청: 그 원가 기록 하나를 품목으로 넣은 새 견적을 연다.
  useEffect(() => {
    if (!request || !ready || !active) return;
    if (request.kind === 'preview') {
      setSelectedId(null);
      setEditor({ mode: 'create', key: `preview-${request.id}`, draft: request.draft });
      toTop();
    } else if (request.kind === 'create') {
      const calculation = request.calculation;
      setEditor({ mode: 'create', key: `create-${request.id}`, draft: emptyDraft({ lines: [emptyLine({ calculationId: String(calculation.calculation_id),
        unitPrice: priceInput(calculation.selected_price_krw ?? calculation.recommended_price_krw) })] }) });
      toTop();
    }
    onRequestHandled?.();
  }, [request?.id, ready, active]);

  const heading = actions => <header className="cost-workspace-heading"><h1 id={`${id}-title`}>견적</h1>{actions && <div className="cost-heading-actions">{actions}</div>}</header>;
  if (!ready) {
    const checking = ['checking', 'loading'].includes(session.status);
    return <section className="cost-workspace quote-workspace" aria-labelledby={`${id}-title`}>
      {heading()}
      <section className="cost-card"><div className="cost-result-empty">
        <p>{!quoteApiEnabled ? '견적 기능은 로그인과 원가, 견적 API가 연결된 환경에서 쓸 수 있어요. 공개 데모에서는 꺼져 있어요.'
          : checking ? '로그인 상태를 확인하는 중…' : '로그인하면 내 원가 기록으로 견적을 만들 수 있어요.'}</p>
        {quoteApiEnabled && !checking && <button type="button" className="cost-primary-button" onClick={session.requireLogin}>로그인</button>}
      </div></section>
    </section>;
  }

  const openCreate = () => { setEditor({ mode: 'create', key: `create-${Date.now()}`, draft: emptyDraft({ lines: [emptyLine()] }) }); toTop(); };
  const selectQuote = quoteId => { setSelectedId(quoteId); setEditor(null); setNotice(''); };
  return <section className={`cost-workspace quote-workspace${selectedId || editor ? ' has-selection' : ''}`} aria-labelledby={`${id}-title`}>
    {heading(<>
      <button type="button" className="cost-heading-button" onClick={onOpenCost}>원가계산</button>
      <button type="button" className="cost-heading-button" onClick={openCreate}>새 견적</button>
    </>)}
    <p className="cost-preset-note">저장한 원가 기록을 품목으로 묶어 견적을 만들어요. 금액과 이익률은 서버가 원가 기록으로 계산해요.</p>
    <div className="quote-layout" ref={layoutRef}>
      <QuoteList api={session.api} selectedId={selectedId} onSelect={selectQuote} revision={revision} />
      <div className="quote-main">
        {notice && <p className="cost-restored-notice" role="status">{notice}</p>}
        <button type="button" className="cost-text-button quote-back-button" onClick={() => { setSelectedId(null); setEditor(null); }}>← 목록으로</button>
        {editor ? <QuoteEditor key={editor.key} mode={editor.mode} api={session.api} costApi={session.costApi} quote={editor.quote} initialDraft={editor.draft}
          draftKey={editor.key} active={active}
          onCancel={() => setEditor(null)}
          onDone={data => {
            setNotice(editor.mode === 'create' ? '견적을 초안으로 저장했어요.' : '견적을 고쳤어요.');
            setEditor(null); setRevision(value => value + 1); setDetailRevision(value => value + 1);
            setSelectedId(data.quote_id); toTop();
          }} />
          : selectedId ? <QuoteDetail key={`${selectedId}:${detailRevision}`} api={session.api} quoteId={selectedId}
            onChanged={() => setRevision(value => value + 1)}
            onDeleted={() => { setSelectedId(null); setRevision(value => value + 1); setNotice('견적을 지웠어요.'); toTop(); }}
            onEdit={quote => { setEditor({ mode: 'edit', quote, key: `edit-${quote.quote_id}-${Date.now()}`, draft: draftFromQuote(quote) }); toTop(); }} />
            : <section className="cost-card" aria-labelledby={`${id}-steps`}>
              <div className="cost-card-heading"><h2 id={`${id}-steps`}>견적 만드는 순서</h2></div>
              <div className="cost-calculation-flow quote-steps"><ol>
                <li><div className="cost-flow-heading"><h4>원가계산에서 원가를 계산하고 저장해요</h4><button type="button" className="quote-link" onClick={onOpenCost}>원가계산 열기</button></div></li>
                <li><div className="cost-flow-heading"><h4>원가 기록을 골라 GPU 수, 기간, 단가를 넣어요</h4><button type="button" className="quote-link" onClick={openCreate}>새 견적</button></div></li>
                <li><div className="cost-flow-heading"><h4>금액, 이익률, 시장 위치를 확인하고 보냄으로 표시해요</h4></div>
                  <p>보낸 견적은 고칠 수 없어요. 조건을 바꾸려면 새 견적을 만들어요.</p></li>
              </ol></div>
              <p className="cost-card-note">목록에서 견적을 고르면 여기에 열려요.</p>
            </section>}
      </div>
    </div>
  </section>;
}
