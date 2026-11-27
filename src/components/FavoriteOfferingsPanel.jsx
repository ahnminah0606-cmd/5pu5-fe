import FavoriteSyncNotice from './FavoriteSyncNotice.jsx';
// 저장한 상품은 필터와 별개로 확인. 목록에서 내려간 상품도 삭제하지 않는다.
import { useEffect, useId, useRef, useState } from 'react';
import useFavoriteDetails from '../hooks/useFavoriteDetails.js';
import { OfferingDetails } from './ProviderDetails.jsx';
import ProviderLogo from './ProviderLogo.jsx';
import { favoriteOfferingKey, favoriteOfferingLabel } from '../utils/favoriteOfferings.js';
import { offeringName } from '../utils/offeringName.js';
import { lastCheckedLabel } from '../utils/favoriteListingStatus.js';

export default function FavoriteOfferingsPanel({ favoriteOfferings, onClose }) {
  const panel = useRef(null), closeButton = useRef(null), id = useId();
  const [model, setModel] = useState('all'), [selected, setSelected] = useState(null);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 600px)').matches);
  const state = useFavoriteDetails(favoriteOfferings.favorites, null);
  const models = [...new Set(favoriteOfferings.favorites.map(item => item.model))];
  const activeModel = model === 'all' || models.includes(model) ? model : 'all';
  const rows = favoriteOfferings.favorites.filter(item => activeModel === 'all' || item.model === activeModel);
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
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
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
    <div className="favorites-panel-content">
      <FavoriteSyncNotice state={favoriteOfferings} />
      {!rows.length ? <p className="favorites-panel-empty">{favoriteOfferings.status === 'loading' || favoriteOfferings.status === 'syncing' ? '즐겨찾기를 준비하고 있어요.' : favoriteOfferings.status === 'error' ? '서버 목록을 다시 확인해 주세요.' : '상품 옆의 별을 눌러 즐겨찾기에 저장해 보세요.'}</p> : <ul>
        {rows.map(item => {
          const key = favoriteOfferingKey(item), result = state.results.find(value => value.model === item.model && value.offeringId === item.id);
          const data = result?.status === 'success' ? result.data : null;
          const resolvedState = result?.status === 'error' ? { status: 'error', error: '이 상품의 정보를 확인하지 못했어요.', retry: state.retry }
            : data ? { status: 'success', data } : { status: state.status === 'error' ? 'error' : 'loading', error: '상품 정보를 확인하지 못했어요.', retry: state.retry };
          return <li key={key}>
            <div className="favorite-side-product-heading"><ProviderLogo id={item.providerId} name={item.providerName} />
              <div><strong>{item.providerName}</strong><span>{offeringName(item.name, item.model, item.gpu_count)}</span></div>
              <button type="button" className="provider-favorite-button" disabled={favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && !favoriteOfferings.canRemoveOnError)} aria-pressed="true" aria-label={`${favoriteOfferingLabel(item)} 즐겨찾기 해제`} onClick={() => favoriteOfferings.toggleFavorite(item)}>★</button>
            </div>
            <p>{item.model} · {item.gpu_count == null ? '수량 미확인' : `${item.gpu_count}장`} · {item.memory_gb_per_gpu == null ? '메모리 미확인' : `${item.memory_gb_per_gpu}GB/장`}</p>
            {(data?.listing_status ?? item.listing_status) === 'delisted' && <p className="favorite-side-delisted">목록에서 내려감{(data?.fetched_at ?? item.fetched_at) ? ` · ${lastCheckedLabel(data?.fetched_at ?? item.fetched_at)}` : ''}</p>}
            <div className="favorite-side-product-footer"><span>{Number.isFinite(data?.normalized_price_usd_per_gpu_hour) ? `$${data.normalized_price_usd_per_gpu_hour.toFixed(2)}` : data ? '견적 문의' : state.status === 'loading' ? '확인 중…' : '가격 확인 불가'}</span>
              <button type="button" aria-controls={`${id}-detail-${item.id}`} aria-expanded={selected === key} onClick={() => setSelected(current => current === key ? null : key)}>상세 보기</button></div>
            {selected === key && <OfferingDetails model={item.model} configuration={item} panelId={`${id}-detail-${item.id}`} resolvedState={resolvedState} onClose={() => setSelected(null)} />}
          </li>;
        })}
      </ul>}
      {state.results.some(result => result.status === 'error') && <p className="favorites-panel-notice">일부 상품 정보를 확인하지 못했어요. <button type="button" onClick={state.retry}>다시 확인</button></p>}
    </div>
    <footer>USD / GPU 1장 / 1시간 · {favoriteOfferings.storageMode === 'server' ? '로그인 계정에 저장' : favoriteOfferings.storageMode === 'checking' ? '로그인 확인 중' : '이 브라우저에 저장'}</footer>
  </section>;
}
