import OfferingEvidence from './OfferingEvidence.jsx';
// # 2026-11-09 | 회사별 상세 상품 펼치기. GPU 수량과 1장당 메모리를 구분해 선택
import { useEffect, useId, useState } from 'react';
import usePriceData from '../hooks/usePriceData.js';
import { offeringSourceUrl } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
import StockIndicator from './StockIndicator.jsx';
import ProviderLogo from './ProviderLogo.jsx';
import { offeringName } from '../utils/offeringName.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { listingLabel } from '../utils/favoriteListingStatus.js';
import { favoriteOffering, favoriteOfferingLabel } from '../utils/favoriteOfferings.js';

const money = value => Number.isFinite(value) ? `$${value.toFixed(2)}` : '—';
const types = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' };

export default function ProviderDetails({ model, configurations = [], billingType, hideUnknown, header, provider, favoriteOfferings, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [selectedId, setSelectedId] = useState(null);
  const panelId = useId();
  const contentId = useId();
  const [count, setCount] = useState('all');
  const [memory, setMemory] = useState('all');
  const base = configurations.filter(row => (billingType === 'all' || row.billing_type === billingType)
    && (!hideUnknown || row.availability !== 'unknown'));
  const counts = [...new Set(base.map(row => row.gpu_count).filter(Number.isFinite))].sort((a, b) => a - b);
  const memories = [...new Set(base.map(row => row.memory_gb_per_gpu).filter(Number.isFinite))].sort((a, b) => a - b);
  const rows = base.filter(row => (count === 'all' || !counts.includes(count) || row.gpu_count === count)
    && (memory === 'all' || !memories.includes(memory) || row.memory_gb_per_gpu === memory));
  const selected = rows.find(row => row.id === selectedId);
  return <div className="provider-details">
    {/* # 2026-11-16 | 표와 분리한 헤더 안에서 가격·출처를 항상 세로 중앙 정렬 */}
    <div className="provider-card-header">
      {header}
      <button type="button" className="provider-details-toggle" aria-expanded={open} aria-controls={contentId}
        aria-label={`상품 구성 보기${base.length ? ` (${base.length})` : ''}`}
        onClick={() => { setOpen(value => !value); setSelectedId(null); }}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span> 상품 구성 보기{base.length ? ` (${base.length})` : ''}
      </button>
    </div>
    <div id={contentId} hidden={!open}>{open && <div className="provider-details-content">
      {counts.length > 1 && <div className="provider-spec-toggle" role="group" aria-label="상품 GPU 수량">
        <span>GPU 수량</span>{['all', ...counts].map(value => <button key={value} type="button" aria-pressed={(counts.includes(count) ? count : 'all') === value} onClick={() => { setCount(value); setSelectedId(null); }}>{value === 'all' ? '전체' : `${value}장`}</button>)}
      </div>}
      {memories.length > 1 && <div className="provider-spec-toggle" role="group" aria-label="GPU 1장당 메모리">
        <span>메모리 / GPU 1장</span>{['all', ...memories].map(value => <button key={value} type="button" aria-pressed={(memories.includes(memory) ? memory : 'all') === value} onClick={() => { setMemory(value); setSelectedId(null); }}>{value === 'all' ? '전체' : `${value}GB`}</button>)}
      </div>}
      {rows.length ? <div className="provider-details-scroll"><table>
        <colgroup><col className="provider-favorite-column" /><col span="9" /></colgroup>
        <thead><tr><th className="provider-favorite-cell" scope="col" aria-label="즐겨찾기" /><th scope="col">상품</th><th>GPU 수량</th><th>메모리 / 1장</th><th>CPU</th><th>RAM</th><th>계약</th><th>GPU 1장·1시간</th><th>상품 전체·1시간</th><th>재고</th></tr></thead>
        <tbody>{rows.map(row => {
          const offering = favoriteOffering(model, provider, row);
          const favorite = favoriteOfferings.isFavorite(offering);
          return <tr key={row.id}>
          <td className="provider-favorite-cell">
            {/* # 2026-11-16 | 회사가 아닌 configurations[].id별 저장. 상품 상세 열기와 별 버튼을 분리 */}
            <button type="button" className="provider-favorite-button" aria-pressed={favorite}
              aria-label={`${favoriteOfferingLabel(offering)} 즐겨찾기 ${favorite ? '해제' : '추가'}`}
              disabled={favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && (!favorite || !favoriteOfferings.canRemoveOnError))} title={favorite ? '즐겨찾기 해제' : '즐겨찾기 추가'} onClick={() => favoriteOfferings.toggleFavorite(offering)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                <path d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.08 6.3L12 17.37l-5.63 2.98 1.08-6.3L2.9 9.6l6.3-.9L12 3Z" />
              </svg>
            </button>
          </td>
          <td><button type="button" className="provider-offering-button" aria-expanded={selected?.id === row.id} aria-controls={selected?.id === row.id ? panelId : undefined}
            onClick={() => setSelectedId(current => current === row.id ? null : row.id)}>{offeringName(row.name, model, row.gpu_count)}</button></td>
          <td>{row.gpu_count}장</td><td>{row.memory_gb_per_gpu == null ? '—' : `${row.memory_gb_per_gpu}GB`}</td>
          <td>{row.vcpu ?? '—'}</td><td>{row.ram_gb == null ? '—' : `${row.ram_gb}GB`}</td>
          <td>{types[row.billing_type]}{row.contract_months ? ` · ${contractTermLabel(row.contract_months)}` : ''}</td>
          {/* # 2026-11-13 | PRICE-003 공개 가격 null은 0원·사양 미확인과 구분해 견적 문의로 표시 */}
          <td className="provider-detail-unit-price">{row.normalized_price_usd_per_gpu_hour === null ? '견적 문의' : money(row.normalized_price_usd_per_gpu_hour)}</td>
          <td>{money(row.node_price_usd_per_hour)}</td><td><StockIndicator value={row.availability} /></td>
        </tr>; })}</tbody>
      </table></div> : <p className="model-empty">확인된 상세 사양 없음</p>}
      {selected && <OfferingDetails key={`${model}:${selected.id}`} model={model} configuration={selected} panelId={panelId} onClose={() => setSelectedId(null)} />}
    </div>}</div>
  </div>;
}

// # 2026-11-11 | 클릭한 상품만 PRICE-004 조회. 닫기·상품 변경 시 기존 hook이 요청 취소
export function OfferingDetails({ model, configuration, panelId, onClose, resolvedState, provider, wide = false }) {
  const fetched = usePriceData('offering', { offering_id: configuration.id, gpu_model: model }, { enabled: !resolvedState });
  const state = resolvedState || fetched;
  const data = state.data;
  // 응답으로 상세 높이가 커진 뒤에도 페이지에서 확인 가능하게 한다. 목록 내부 스크롤은 건드리지 않는다.
  useEffect(() => {
    if (!wide) return;
    const frame = requestAnimationFrame(() => {
      const panel = document.getElementById(panelId);
      if (!panel) return;
      const ranking = panel.closest('.provider-ranking');
      const header = document.querySelector('.gpu-navigation')?.getBoundingClientRect().height || 54;
      const fitsTogether = ranking && ranking.getBoundingClientRect().height <= window.innerHeight - header - 24;
      // 상세를 누르면 가격 비교 제목부터 상세 박스 하단까지 한 화면에 맞춘다.
      // 좁거나 낮은 화면에서는 상세 박스를 우선 보여주고 페이지 스크롤을 유지한다.
      (fitsTogether ? ranking : panel).scrollIntoView({
        block: fitsTogether ? 'start' : 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [wide, panelId, configuration.id, state.status]);
  // # 2026-11-13 | PRICE-004 404는 사양·가격 결측과 구분. 기존 오류 영역과 재시도 동작 유지
  const displayState = state.status === 'error' && state.httpStatus === 404
    ? { ...state, error: '이 상품을 찾을 수 없어요. 상품 목록을 다시 확인해 주세요.' } : state;
  return <section id={panelId} className={`provider-offering-panel${wide ? ' comparison-wide-detail' : ''}`} tabIndex={wide ? -1 : undefined}
    aria-label={`${offeringName(configuration.name, model, configuration.gpu_count)} 상세 정보`}>
    <div className="provider-offering-heading"><strong>상품 상세 <small className="usd-scope-label">달러 기준</small></strong>
      <div className="comparison-detail-actions">
        {/* 2026-12-08 | BE #115: 상품 대표 가격 출처(price_source.url)를 먼저, 없으면 사업자 링크 */}
        {wide && data && offeringSourceUrl(data, provider) && <a className="comparison-detail-source" href={offeringSourceUrl(data, provider)} target="_blank" rel="noreferrer" aria-label={`${provider?.name || '상품'} 출처 (새 창)`}>출처</a>}
        <button type="button" className={wide ? 'comparison-detail-close' : undefined} aria-label={wide ? '상품 상세 닫기' : undefined} onClick={onClose}>
          {wide ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg> : '닫기'}
        </button>
      </div>
    </div>
    <PriceDataState state={displayState}>
      {data && <div className={wide ? 'comparison-wide-detail-body' : undefined}>
      {wide && <div className="comparison-wide-detail-summary">
        <div className="comparison-wide-detail-identity">
          <ProviderLogo id={provider.id} name={provider.name} logo={provider.logo} />
          <div><strong>{provider.name}</strong><p>{offeringName(data.name, model, configuration.gpu_count)}</p></div>
        </div>
        <div className="comparison-wide-detail-pricing">
          <strong className="comparison-wide-detail-price">{data.normalized_price_usd_per_gpu_hour === null ? '견적 문의' : money(data.normalized_price_usd_per_gpu_hour)}</strong>
          <p className="comparison-wide-detail-unit">{data.listing_status === 'delisted' ? '마지막 확인 단가 · ' : ''}USD / GPU 1장 / 1시간</p>
        </div>
      </div>}
      <dl className="provider-offering-fields">
        {[
          ...(!wide ? [['상품', offeringName(data.name, model, configuration.gpu_count)]] : []), ['목록 상태', listingLabel(data.listing_status)],
          ['마지막 확인 (UTC)', data.fetched_at ? new Date(data.fetched_at).toISOString().replace('T', ' ').replace('.000Z', ' UTC').replace('Z', ' UTC') : '—'],
          [data.listing_status === 'delisted' ? '저장한 GPU 수량' : 'GPU 수량', configuration.gpu_count == null ? '미확인' : `${configuration.gpu_count}장`],
          ['메모리 / GPU 1장', data.memory_gb_per_gpu == null ? '—' : `${data.memory_gb_per_gpu}GB`],
          ['CPU', data.vcpu ?? '—'], ['RAM', data.ram_gb == null ? '—' : `${data.ram_gb}GB`],
          ['계약', `${types[data.billing_type]}${data.contract_months ? ` · ${contractTermLabel(data.contract_months)}` : ''}`],
          // # 2026-11-13 | PRICE-004 유효 가격 없음은 0원으로 환산하지 않고 003 구성 표와 같은 문구 사용
          ...(!wide ? [[data.listing_status === 'delisted' ? '마지막 확인 단가 (USD / GPU 1장 / 1시간)' : 'GPU 1장 · 1시간 (USD)', data.normalized_price_usd_per_gpu_hour === null ? '견적 문의' : money(data.normalized_price_usd_per_gpu_hour)]] : []),
          ['상품 전체 · 1시간 (USD)', money(data.node_price_usd_per_hour)], ['재고', <StockIndicator value={data.availability} />],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl></div>}
      {data && <OfferingEvidence rows={data.evidence} />}
    </PriceDataState>
  </section>;
}
