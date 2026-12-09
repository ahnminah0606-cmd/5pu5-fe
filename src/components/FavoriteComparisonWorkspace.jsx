import { useWorkspaceSource } from '../hooks/useWorkspaceBridge.js';
import { fixedUsdGpuHour } from '../utils/workspaceContract.js';
import RecentOfferings from './RecentOfferings.jsx';
import useFavoriteDetails from '../hooks/useFavoriteDetails.js';
import ProviderLogo from './ProviderLogo.jsx';
import { favoriteOfferingKey } from '../utils/favoriteOfferings.js';
import { offeringName } from '../utils/offeringName.js';
import { listingLabel, lastCheckedLabel } from '../utils/favoriteListingStatus.js';
import { comparisonContract, comparisonContractsDiffer } from '../utils/comparisonContract.js';
import './favorite-comparison-workspace.css';

const money = value => Number.isFinite(value) ? `$${value.toFixed(2)}` : '—';
const stock = { in_stock: '재고 있음', out_of_stock: '품절', preorder: '예약 판매', waitlist: '대기', unknown: '미확인' };
export default function FavoriteComparisonWorkspace({ items, onRemove, onOpenFavorites, recentItems = [], onToggleRecent, onOpenRecent, recentStorageError, notice }) {
  const state = useFavoriteDetails(items, null);
  const columns = items.map(item => ({ item, result: state.results.find(value => value.model === item.model && value.offeringId === item.id) }));
  useWorkspaceSource('comparison-prices', { order: 15, read: base => !['comparison', 'favorites'].includes(base?.page) ? null : ({
    offerings: columns.map(({ item, result }) => ({ item, selected: true, fixedUsdGpuHour: result?.status === 'success' ? fixedUsdGpuHour(result.data) : null })),
    busy: state.status === 'loading',
  }) });
  const contracts = columns.map(({ result }) => comparisonContract(result?.status === 'success' ? result.data : null));
  const contractsDiffer = comparisonContractsDiffer(contracts);
  const rows = [
    ['GPU 모델', (_, item) => item.model],
    ['GPU 수량¹', (_, item) => `${item.gpu_count}장`],
    ['메모리 / GPU 1장', data => data.memory_gb_per_gpu == null ? '미확인' : `${data.memory_gb_per_gpu}GB`],
    ['CPU', data => data.vcpu == null ? '미확인' : `${data.vcpu} vCPU`],
    ['RAM', data => data.ram_gb == null ? '미확인' : `${data.ram_gb}GB`],
    ['상품 전체 / 1시간', data => money(data.node_price_usd_per_hour)],
    ['재고', data => stock[data.availability] || '미확인'],
    ['목록 상태', data => listingLabel(data.listing_status)],
    ['마지막 확인', data => lastCheckedLabel(data.fetched_at)?.replace('마지막 확인 ', '') || '미확인'],
  ];
  return <section data-workspace-sector="offers" className="favorite-comparison-workspace" aria-labelledby="favorite-comparison-title">
    <div className="favorite-comparison-heading"><div><p>관심 있는 상품을 한곳에서</p><h1 id="favorite-comparison-title" tabIndex={-1}>한눈에 비교하기</h1></div></div>
    <div className="favorite-comparison-toolbar"><p>상품 <strong>{items.length} / 3</strong></p>{items.length > 0 && <button type="button" onClick={onOpenFavorites}>비교 상품 고르기</button>}</div>
    {notice && <p className="favorite-product-notice" role="status">{notice}</p>}
    {!items.length ? <div className="favorite-comparison-empty"><h2>어떤 상품을 비교할까요?</h2><button type="button" onClick={onOpenFavorites}>비교 상품 고르기</button></div> : <>
      <div className="favorite-comparison-scroll" style={{ '--comparison-min-width': `${160 + items.length * 220}px` }} role="region" aria-label="상품 사양 비교표 · 가로로 스크롤 가능" tabIndex={0}>
        <table className="favorite-comparison-table"><caption className="sr-only">상품별 가격과 사양 비교</caption><thead><tr><th scope="col">{contractsDiffer ? <span className="favorite-contract-difference">계약 조건이 달라요</span> : '비교 항목'}</th>{columns.map(({ item, result }, index) => <th scope="col" data-agent-model={item.model} data-workspace-offering={favoriteOfferingKey(item)} key={favoriteOfferingKey(item)}><button className="favorite-comparison-remove" type="button" onClick={() => onRemove(item)} aria-label={`${item.providerName} ${offeringName(item.name, item.model, item.gpu_count)} 비교에서 빼기`}>×</button><ProviderLogo id={item.providerId} name={item.providerName}/><strong>{item.providerName}</strong><span>{offeringName(item.name, item.model, item.gpu_count)}</span><span className="favorite-comparison-contract" data-different={contractsDiffer && contracts[index].key !== null}>{result?.status === 'success' ? contracts[index].label : result?.status === 'error' || state.status === 'error' ? '계약 조건 확인 불가' : '계약 조건 확인 중…'}</span></th>)}</tr></thead>
        <tbody><tr className="favorite-comparison-price"><th scope="row">GPU 1장 / 1시간<small>USD</small></th>{columns.map(({ item, result }) => <td data-agent-model={item.model} data-workspace-offering={favoriteOfferingKey(item)} key={favoriteOfferingKey(item)}>{result?.status === 'success' ? result.data.normalized_price_usd_per_gpu_hour === null ? '견적 문의' : money(result.data.normalized_price_usd_per_gpu_hour) : result?.status === 'error' || state.status === 'error' ? '확인 불가' : '확인 중…'}</td>)}</tr>
          {rows.map(([label, render]) => <tr key={label}><th scope="row">{label}</th>{columns.map(({ item, result }) => <td data-agent-model={item.model} data-workspace-offering={favoriteOfferingKey(item)} key={favoriteOfferingKey(item)}>{label === 'GPU 모델' || label === 'GPU 수량¹' ? render(null, item) : result?.status === 'success' ? render(result.data, item) : result?.status === 'error' || state.status === 'error' ? '확인 불가' : '확인 중…'}</td>)}</tr>)}
        </tbody></table>
      </div>
      {(state.status === 'error' || state.results.some(row => row.status === 'error')) && <p role="status">일부 상품 정보를 가져오지 못했어요. <button type="button" onClick={state.retry}>다시 확인</button></p>}
      <div className="favorite-comparison-notes"><p>가격은 USD / GPU 1장 / 1시간 기준이에요. GPU 모델·수량·계약 조건이 다르면 가격만으로 비교하기 어려워요.</p><p>¹ GPU 수량은 선택한 상품의 구성 기준이에요. 목록에서 내려간 상품은 마지막으로 확인된 정보일 수 있어요.</p><p>비교 선택은 즐겨찾기 저장과 별개예요.</p></div>
    </>}
    <RecentOfferings items={recentItems} selected={items} onToggle={onToggleRecent} onOpen={onOpenRecent} storageError={recentStorageError} />
  </section>;
}
