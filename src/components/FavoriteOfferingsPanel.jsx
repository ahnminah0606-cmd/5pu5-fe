import useFavoriteOrder from '../hooks/useFavoriteOrder.js';
import useFavoriteDrag from '../hooks/useFavoriteDrag.js';
import FavoriteSyncNotice from './FavoriteSyncNotice.jsx';
// 저장한 상품은 필터와 별개로 확인. 목록에서 내려간 상품도 삭제하지 않는다.
import { useEffect, useId, useRef, useState } from 'react';
import useFavoriteDetails from '../hooks/useFavoriteDetails.js';
import { OfferingDetails } from './ProviderDetails.jsx';
import FavoriteProductCard from './FavoriteProductCard.jsx';
import { favoriteOfferingKey, favoriteOfferingLabel } from '../utils/favoriteOfferings.js';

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
    {onCompare && <div className="favorite-comparison-launch"><p id={`${id}-comparison-help`}>상품을 눌러 선택·해제</p><button type="button" onClick={onCompare} aria-label={`선택 상품 ${comparisonItems.length}개, 최대 3개 비교 보기`}><strong>{comparisonItems.length}/3</strong></button>{comparisonMessage && <p className="favorite-comparison-message" role="status">{comparisonMessage}</p>}</div>}
    <div className="favorites-panel-content">
      <FavoriteSyncNotice state={favoriteOfferings} />
      {orderSaveError && <p className="favorites-panel-notice" role="alert">순서를 브라우저에 저장하지 못했어요. 지금 열린 목록에만 적용됩니다.</p>}
      <p className="favorite-order-announcement" role="status" aria-live="polite">{announcement}</p>
      {!rows.length ? <p className="favorites-panel-empty">{favoriteOfferings.status === 'loading' || favoriteOfferings.status === 'syncing' ? '즐겨찾기를 준비하고 있어요.' : favoriteOfferings.status === 'error' ? '서버 목록을 다시 확인해 주세요.' : '상품 옆의 별을 눌러 즐겨찾기에 저장해 보세요.'}</p> : <ul>
        {rows.map((item, index) => {
          const key = favoriteOfferingKey(item), result = state.results.find(value => value.model === item.model && value.offeringId === item.id);
          const comparisonSelected = comparisonItems.some(value => favoriteOfferingKey(value) === key);
          const data = result?.status === 'success' ? result.data : null;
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
            <FavoriteProductCard item={item} data={data} loading={state.status === 'loading'} selected={comparisonSelected}
              onToggle={onToggleComparison ? () => onToggleComparison(item) : undefined} comparisonHelpId={`${id}-comparison-help`}
              favorite favoriteDisabled={favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && !favoriteOfferings.canRemoveOnError)} onFavorite={() => favoriteOfferings.toggleFavorite(item)}
              detailControls={onProductOpen ? 'workspace-comparison' : `${id}-detail-${item.id}`} detailExpanded={onProductOpen ? undefined : selected === key}
              onOpen={() => onProductOpen ? onProductOpen(item) : setSelected(current => current === key ? null : key)} />
            {selected === key && <OfferingDetails model={item.model} configuration={item} panelId={`${id}-detail-${item.id}`} resolvedState={resolvedState} onClose={() => setSelected(null)} />}
          </li>;
        })}
      </ul>}
      {state.results.some(result => result.status === 'error') && <p className="favorites-panel-notice">일부 상품 정보를 확인하지 못했어요. <button type="button" onClick={state.retry}>다시 확인</button></p>}
    </div>
    <footer><p>USD / GPU 1장 / 1시간 · {favoriteOfferings.storageMode === 'server' ? '로그인 계정에 저장' : favoriteOfferings.storageMode === 'checking' ? '로그인 확인 중' : '이 브라우저에 저장'}</p><details className="favorite-order-instructions"><summary>순서 변경 안내</summary><p id={`${id}-order-help`}>손잡이를 끌어 순서를 바꾸세요. 키보드는 손잡이에 초점을 둔 뒤 ↑·↓ 또는 Home·End를 사용하세요. 모델 필터에서는 보이는 상품끼리 이동합니다.</p></details></footer>
  </section>;
}
