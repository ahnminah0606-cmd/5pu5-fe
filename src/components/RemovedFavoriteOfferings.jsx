// # 2026-11-16 | 확정된 delisted만 별도 보관 표시. 현재 순위·통계·엑셀 가격에 섞지 않는다.
import { useId, useState } from 'react';
import { OfferingDetails } from './ProviderDetails.jsx';
import { favoriteOfferingKey, favoriteOfferingLabel } from '../utils/favoriteOfferings.js';
import { lastCheckedLabel, removedFavorites } from '../utils/favoriteListingStatus.js';
export default function RemovedFavoriteOfferings({ model, favoriteOfferings, onRefresh }) {
  const [selected, setSelected] = useState(null);
  const id = useId();
  const state = favoriteOfferings.detailsState;
  if (!state) return null;
  const rows = removedFavorites(favoriteOfferings.favorites, model, state.results);
  const failed = state.status === 'error' || state.results.some(result => result.status === 'error');
  if (!rows.length) return failed ? <p className="provider-favorite-notice" role="status">일부 즐겨찾기의 목록 상태를 확인하지 못했어요. <button type="button" onClick={onRefresh}>다시 확인</button></p> : null;
  return <section className="removed-favorites" aria-label="목록에서 내려간 즐겨찾기">
    <div className="removed-favorites-heading"><h3>목록에서 내려간 즐겨찾기</h3><button type="button" onClick={onRefresh}>새로고침</button></div>
    <ul>{rows.map(({ favorite, data }) => {
      const key = favoriteOfferingKey(favorite);
      const active = selected === key;
      return <li key={key}>
        <div className="removed-favorite-heading">
          <button type="button" className="provider-favorite-button" disabled={favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && !favoriteOfferings.canRemoveOnError)} aria-pressed="true" aria-label={`${favoriteOfferingLabel(favorite)} 즐겨찾기 해제`} onClick={() => favoriteOfferings.toggleFavorite(favorite)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.08 6.3L12 17.37l-5.63 2.98 1.08-6.3L2.9 9.6l6.3-.9L12 3Z" /></svg>
          </button>
          <div><strong>{favorite.providerName}</strong><p>저장한 구성 · {favoriteOfferingLabel(favorite)}</p><small>목록에서 내려감{data.fetched_at ? ` · ${lastCheckedLabel(data.fetched_at)}` : ''}</small></div>
          <button type="button" aria-expanded={active} aria-controls={active ? id : undefined} onClick={() => setSelected(active ? null : key)}>상세 보기</button>
        </div>
        {active && <OfferingDetails model={model} configuration={favorite} panelId={id} onClose={() => setSelected(null)} resolvedState={{ status: 'success', data }} />}
      </li>;
    })}</ul>
    <p className="provider-favorite-notice">출처 목록에서 빠진 상품을 현재 필터와 별도로 보관합니다. 즐겨찾기와 과거 가격 이력은 유지됩니다.</p>
  </section>;
}
