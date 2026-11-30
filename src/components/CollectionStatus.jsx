import { priceDataMode } from '../services/priceApi.js';
// # 2026-11-13 | 공개 사이트에는 방문자용 갱신 안내만 표시. 내부 출처명·수집 실행 집계는 노출하지 않음
import usePriceData from '../hooks/usePriceData.js';
import { collectionTime, collectionStatusLabel } from '../utils/collectionStatus.js';
export default function CollectionStatus() {
  const state = usePriceData('collectionStatus', { days: 14 });
  if (state.status === 'loading') return <p role="status">업데이트 정보를 확인하고 있습니다.</p>;
  if (state.status === 'error') return <div role="alert"><p>업데이트 정보를 확인할 수 없습니다.</p><button type="button" onClick={state.retry}>다시 시도</button></div>;
  const updatedAt = state.data.last_data_at;
  return <div aria-label="데이터 업데이트">
    <p>{updatedAt ? `최근 데이터 업데이트: ${collectionTime(updatedAt)}` : '최근 업데이트 정보가 없습니다.'}</p>
    {state.data.last_run_status === 'ARCHIVE_IMPORTED' && <p>자료 반영 방식: {collectionStatusLabel(state.data.last_run_status)}</p>}
    <p>상품별 정보의 갱신 시점은 서로 다를 수 있습니다. 최신 가격과 이용 가능 여부는 각 사업자의 안내를 확인해 주세요.</p>
  </div>;
}

export function CollectionUpdatedAt() {
  const apiMode = priceDataMode === 'api';
  const state = usePriceData('collectionStatus', { days: 14 }, { enabled: apiMode });
  if (!apiMode) return null;
  if (state.status !== 'success') return <span>{state.status === 'error' ? '가격 갱신 시각을 확인할 수 없습니다.' : '가격 갱신 시각 확인 중'}</span>;
  const at = state.data.last_data_at;
  return <span>{at ? <>가격 갱신: <time dateTime={at}>{new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(at))}</time> (한국 시간)</> : '가격 저장 이력이 없습니다.'}</span>;
}
