import useFavoriteOrder from '../hooks/useFavoriteOrder.js';
import useFavoriteDrag from '../hooks/useFavoriteDrag.js';
import FavoriteSyncNotice from './FavoriteSyncNotice.jsx';
// 저장한 상품은 필터와 별개로 확인. 목록에서 내려간 상품도 삭제하지 않는다.
import { useEffect, useId, useRef, useState } from 'react';
import useFavoriteDetails from '../hooks/useFavoriteDetails.js';
import { OfferingDetails } from './ProviderDetails.jsx';
import ProviderLogo from './ProviderLogo.jsx';
import { favoriteOfferingKey, favoriteOfferingLabel } from '../utils/favoriteOfferings.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { offeringName } from '../utils/offeringName.js';
import { lastCheckedLabel } from '../utils/favoriteListingStatus.js';

export default function FavoriteOfferingsPanel({ favoriteOfferings, onClose, comparisonItems = [], onToggleComparison, onCompare, comparisonMessage, onProductOpen }) {
  const panel = useRef(null), closeButton = useRef(null), id = useId();
  const [model, setModel] = useState('all'), [selected, setSelected] = useState(null);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 600px)').matches);
  const state = useFavoriteDetails(favoriteOfferings.favorites, null);
  const models = [...new Set(favoriteOfferings.favorites.map(item => item.model))];
  const activeModel = model === 'all' || models.includes(model) ? model : 'all';
  const reorderDisabled = !!favoriteOfferings.blocked || ['loading', 'syncing', 'error'].includes(favoriteOfferings.status) || favoriteOfferings.storageMode === 'checking';
  const { ordered, move, orderSaveError } = useFavoriteOrder(favoriteOfferings.favorites, favoriteOfferings.orderScope, !reorderDisabled);
  const rows = ordered.filter(item => activeModel === 'all' || item.model === activeModel);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => { setAnnouncement(''); }, [favoriteOfferings.orderScope, activeModel]);
  function moveRow(source, target) {
    const keys = rows.map(favoriteOfferingKey);
    if (!move(source, target, keys)) return;
    const item = rows.find(value => favoriteOfferingKey(value) === source);
    setAnnouncement(`${favoriteOfferingLabel(item)}을 ${keys.indexOf(target) + 1}번째로 옮겼어요.`);
    requestAnimationFrame(() => [...panel.current?.querySelectorAll('[data-favorite-key]') || []].find(row => row.dataset.favoriteKey === source)?.querySelector('.favorite-order-handle')?.focus({ preventScroll: true }));
  }
  const { drag, handleProps, cancel: cancelDrag } = useFavoriteDrag({ panel, keys: rows.map(favoriteOfferingKey), disabled: reorderDisabled, onMove: moveRow });
  const selectedItem = rows.find(item => favoriteOfferingKey(item) === selected);
  const selectedDetailId = selectedItem ? `${id}-detail-${selectedItem.id}` : null;
  // 고정 사이드 패널 안에서만 상세가 보이도록 이동한다. 본문 위치는 유지한다.
  useEffect(() => {
    if (!selectedDetailId) return;
    const frame = requestAnimationFrame(() => {
      const viewport = panel.current?.querySelector('.favorites-panel-content');
      const detail = document.getElementById(selectedDetailId);
      if (!viewport || !detail) return;
      const top = viewport.scrollTop + detail.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 12;
      viewport.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedDetailId, state.status]);
  useEffect(() => {
    closeButton.current?.focus({ preventScroll: true });
    const media = window.matchMedia('(max-width: 600px)');
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!compact) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const siblings = [...panel.current.parentElement.children].filter(el => el !== panel.current);
    const inert = siblings.map(el => el.inert);
    siblings.forEach(el => { el.inert = true; });
    return () => { document.body.style.overflow = previous; siblings.forEach((el, index) => { el.inert = inert[index]; }); };
  }, [compact]);
  const close = () => {
    onClose();
    requestAnimationFrame(() => document.querySelector('.favorites-rail-tab')?.focus({ preventScroll: true }));
  };
  return <section ref={panel} className="favorites-side-panel" role="dialog" aria-modal={compact ? true : undefined} aria-label="즐겨찾기" onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); if (drag) cancelDrag(); else close(); }
    if (compact && event.key === 'Tab') {
      const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled),select,a[href]')];
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  }}>
    <header className="favorites-panel-heading"><h2>즐겨찾기 <span>{favoriteOfferings.favorites.length}</span></h2><button ref={closeButton} type="button" onClick={close} aria-label="즐겨찾기 닫기">×</button></header>
    <div className="favorites-panel-filter"><label htmlFor={`${id}-model`}>GPU 모델</label><select id={`${id}-model`} value={activeModel} onChange={event => setModel(event.target.value)}>
      <option value="all">전체 모델</option>{models.map(value => <option key={value} value={value}>{value}</option>)}
    </select></div>
    {onCompare && <div className="favorite-comparison-launch"><p id={`${id}-comparison-help`}>상품을 눌러 선택·해제</p><button type="button" onClick={onCompare}>비교하기 <strong>{comparisonItems.length}/3</strong></button>{comparisonMessage && <p className="favorite-comparison-message" role="status">{comparisonMessage}</p>}</div>}
    <div className="favorites-panel-content">
      <FavoriteSyncNotice state={favoriteOfferings} />
      {orderSaveError && <p className="favorites-panel-notice" role="alert">순서를 브라우저에 저장하지 못했어요. 지금 열린 목록에만 적용됩니다.</p>}
      <p className="favorite-order-announcement" role="status" aria-live="polite">{announcement}</p>
      {!rows.length ? <p className="favorites-panel-empty">{favoriteOfferings.status === 'loading' || favoriteOfferings.status === 'syncing' ? '즐겨찾기를 준비하고 있어요.' : favoriteOfferings.status === 'error' ? '서버 목록을 다시 확인해 주세요.' : '상품 옆의 별을 눌러 즐겨찾기에 저장해 보세요.'}</p> : <ul>
        {rows.map((item, index) => {
          const key = favoriteOfferingKey(item), result = state.results.find(value => value.model === item.model && value.offeringId === item.id);
          const comparisonSelected = comparisonItems.some(value => favoriteOfferingKey(value) === key);
          const data = result?.status === 'success' ? result.data : null;
          const contract = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' }[(data || item).billing_type] || '미확인';
          const months = (data || item).contract_months;
          const memory = (data || item).memory_gb_per_gpu;
          const stock = data ? ({ in_stock: '재고 있음', out_of_stock: '품절', preorder: '예약 판매', waitlist: '대기', unknown: '미확인' }[data.availability] || '미확인') : state.status === 'loading' ? '확인 중' : '확인 불가';
          const resolvedState = result?.status === 'error' ? { status: 'error', error: '이 상품의 정보를 확인하지 못했어요.', retry: state.retry }
            : data ? { status: 'success', data } : { status: state.status === 'error' ? 'error' : 'loading', error: '상품 정보를 확인하지 못했어요.', retry: state.retry };
          return <li key={key} data-favorite-key={key} className={`${drag?.key === key ? 'favorite-order-dragging' : ''} ${drag?.target === key && drag.key !== key ? `favorite-order-target ${rows.findIndex(value => favoriteOfferingKey(value) === drag.key) < index ? 'favorite-order-target-after' : ''}` : ''}`}>
            <div className="favorite-order-row"><span>{index + 1}번째</span><button type="button" className="favorite-order-handle" disabled={reorderDisabled || rows.length < 2}
              aria-label={`${favoriteOfferingLabel(item)} 순서 바꾸기`} aria-describedby={`${id}-order-help`} {...handleProps(key)}
              onKeyDown={event => {
                const target = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: rows.length - 1 }[event.key];
                if (target === undefined) return;
                event.preventDefault(); event.stopPropagation();
                if (target >= 0 && target < rows.length) moveRow(key, favoriteOfferingKey(rows[target]));
              }}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">{[4, 8, 12].flatMap(y => [5, 11].map(x => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" />))}</svg></button></div>
            <div className="favorite-selectable-product" data-comparison-selected={comparisonSelected ? 'true' : 'false'}>
              {onToggleComparison && <button type="button" className="favorite-product-select" aria-label={`${favoriteOfferingLabel(item)} 비교 선택`} aria-pressed={comparisonSelected} aria-describedby={`${id}-comparison-help`} onClick={() => onToggleComparison(item)} />}
            <div className="favorite-side-product-heading"><ProviderLogo id={item.providerId} name={item.providerName} />
              <div><strong>{item.providerName}{comparisonSelected && <svg className="favorite-product-check" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 10 4 4 8-8" /></svg>}</strong><span>{offeringName(item.name, item.model, item.gpu_count)}</span></div>
              <button type="button" className="provider-favorite-button" disabled={favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && !favoriteOfferings.canRemoveOnError)} aria-pressed="true" aria-label={`${favoriteOfferingLabel(item)} 즐겨찾기 해제`} onClick={() => favoriteOfferings.toggleFavorite(item)}>★</button>
            </div>
            <div className="favorite-side-product-facts"><span><b>메모리</b> {memory == null ? '미확인' : `${memory}GB/장`}</span><span><b>계약</b> {contract}{months ? ` · ${contractTermLabel(months)}` : ''}</span></div>
            <div className="favorite-side-product-tags"><b>재고</b><span data-stock={data?.availability || 'unknown'}>{stock}</span></div>
            {(data?.listing_status ?? item.listing_status) === 'delisted' && <p className="favorite-side-delisted">목록에서 내려감{(data?.fetched_at ?? item.fetched_at) ? ` · ${lastCheckedLabel(data?.fetched_at ?? item.fetched_at)}` : ''}</p>}
            <div className="favorite-side-product-footer"><span>{Number.isFinite(data?.normalized_price_usd_per_gpu_hour) ? `$${data.normalized_price_usd_per_gpu_hour.toFixed(2)}` : data ? '견적 문의' : state.status === 'loading' ? '확인 중…' : '가격 확인 불가'}</span>
              <button type="button" className="favorite-product-shortcut" aria-label={`${favoriteOfferingLabel(item)} 상품 상세 바로가기`} aria-controls={onProductOpen ? 'workspace-comparison' : `${id}-detail-${item.id}`} aria-expanded={onProductOpen ? undefined : selected === key} onClick={() => onProductOpen ? onProductOpen(item) : setSelected(current => current === key ? null : key)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button></div>
            </div>
            {selected === key && <OfferingDetails model={item.model} configuration={item} panelId={`${id}-detail-${item.id}`} resolvedState={resolvedState} onClose={() => setSelected(null)} />}
          </li>;
        })}
      </ul>}
      {state.results.some(result => result.status === 'error') && <p className="favorites-panel-notice">일부 상품 정보를 확인하지 못했어요. <button type="button" onClick={state.retry}>다시 확인</button></p>}
    </div>
    <footer><p>USD / GPU 1장 / 1시간 · {favoriteOfferings.storageMode === 'server' ? '로그인 계정에 저장' : favoriteOfferings.storageMode === 'checking' ? '로그인 확인 중' : '이 브라우저에 저장'}</p><p>목록 순서는 이 브라우저에만 저장되며, 다른 기기에는 반영되지 않아요.</p><details className="favorite-order-instructions"><summary>순서 변경 안내</summary><p id={`${id}-order-help`}>손잡이를 끌어 순서를 바꾸세요. 키보드는 손잡이에 초점을 둔 뒤 ↑·↓ 또는 Home·End를 사용하세요. 모델 필터에서는 보이는 상품끼리 이동합니다.</p></details></footer>
  </section>;
}
