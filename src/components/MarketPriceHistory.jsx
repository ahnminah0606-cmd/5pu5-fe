// # 2026-11-09 | 공개 주간 중앙값 이력. 날짜 비례 축과 진입 시 선 그리기 애니메이션
import { useEffect, useId, useRef, useState } from 'react';
import PriceChanges from './PriceChanges.jsx';
import usePriceData from '../hooks/usePriceData.js';
import { priceFilterQuery } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
import { historyPeriodStart, utcWeekStart } from '../utils/historyPeriod.js';
import { historySeries } from '../utils/historySeries.js';
import { selectedReservedTerm, contractTermLabel } from '../utils/contractTerms.js';

const kinds = [
  { key: 'ON_DEMAND', label: 'On-Demand', color: '#2864ed' },
  { key: 'SPOT', label: 'Spot', color: '#159a78' },
  { key: 'RESERVATION', label: 'Reserved', color: '#e98236' },
];
const day = 86400000;
const timestamp = date => Date.parse(`${date}T00:00:00Z`);
// # 2026-11-09 | 축 날짜를 월/일 형식으로 표시
const dateLabel = date => {
  const value = new Date(date);
  return `${value.getUTCMonth() + 1}/${value.getUTCDate()}`;
};

export default function MarketPriceHistory({ model, filters, filterMetadataState }) {
  const [months, setMonths] = useState(3);
  const [term, setTerm] = useState(12);
  const terms = filters.contractOptions || [];
  const selectedTerm = selectedReservedTerm(terms, term, true);
  const [visible, setVisible] = useState({ ON_DEMAND: true, SPOT: true, RESERVATION: true });
  const [entered, setEntered] = useState(false);
  const [replay, setReplay] = useState(0);
  const [hoverDate, setHoverDate] = useState(null);
  const root = useRef(null);
  const priceState = usePriceData('history', { ...priceFilterQuery(model, filters),
    billing_type: 'all', contract_months: selectedTerm, period_months: months, interval: 'weekly', statistic: 'median' },
    { enabled: filterMetadataState.status === 'success' });
  const state = filterMetadataState.status === 'success' ? priceState : filterMetadataState;
  const history = state.data;
  const clipId = useId().replace(/:/g, '');

  useEffect(() => {
    setEntered(false);
    setHoverDate(null);
    const observer = new IntersectionObserver(([entry]) => setEntered(entry.isIntersecting), { threshold: 0.2 });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, [model, state.status]);

  // # 2026-11-11 | PRICE-002: 날짜 축은 최신 관측일 기준. 기준일 없는 기존 데모만 마지막 주간 날짜 사용
  const sourceRows = history?.rows || [];
  const end = history?.snapshotDate
    ? timestamp(history.snapshotDate)
    : Math.max(0, ...sourceRows.map(row => timestamp(row.date)));
  // # 2026-11-11 | 개월×30일 재절삭 제거. 조회 시작일이 속한 주의 월요일 행도 보존
  const cutoff = historyPeriodStart(end, months);
  const rows = sourceRows.filter(row => timestamp(row.date) >= utcWeekStart(cutoff) && timestamp(row.date) <= end
    && (row.billing_type !== 'RESERVATION' || selectedTerm === null || row.reservation_months === selectedTerm));
  const start = Math.min(cutoff, ...rows.map(row => timestamp(row.date)));
  const dates = [...new Set(rows.map(row => row.date))].sort();
  const series = historySeries(kinds, rows);
  const plot = { left: 50, top: 24, width: 690, height: 250 };
  const maxPrice = Math.max(1, ...series.filter(s => visible[s.key]).flatMap(s => s.rows.map(r => r.median_price)));
  const ceiling = Math.ceil(maxPrice / 2) * 2;
  const x = date => plot.left + (timestamp(date) - start) / (end - start) * plot.width;
  const y = value => plot.top + plot.height * (1 - value / ceiling);
  // 결측 주간은 선으로 연결하거나 0원으로 채우지 않음
  const path = data => data.map((row, i) => `${!i || timestamp(row.date) - timestamp(data[i - 1].date) > 8 * day ? 'M' : 'L'}${x(row.date)},${y(row.median_price)}`).join(' ');
  const focused = series.filter(s => visible[s.key]).map(s => ({ ...s, row: s.rows.find(r => r.date === hoverDate) })).filter(s => s.row);

  return <div className="market-history" ref={root}>
    <div className="market-history-controls">
      <div className="market-history-legend" role="group" aria-label="표시할 계약 유형">
        {kinds.map(s => <button key={s.key} type="button" aria-pressed={visible[s.key]} onClick={() => setVisible(current => ({ ...current, [s.key]: !current[s.key] }))}>
          <i style={{ background: s.color }} />{s.label}
        </button>)}
      </div>
      <div className="market-history-settings">
        {terms.length > 0 && <label>약정 <select value={selectedTerm ?? 'all'} onChange={e => { setTerm(e.target.value === 'all' ? 'all' : Number(e.target.value)); setHoverDate(null); setReplay(current => current + 1); }}><option value="all">전체 약정기간</option>{terms.map(months => <option key={months} value={months}>{contractTermLabel(months)}</option>)}</select></label>}
        <div role="group" aria-label="조회 기간">{[1, 3, 6, 12].map(m => <button type="button" key={m} aria-pressed={months === m} onClick={() => { setMonths(m); setHoverDate(null); setReplay(current => current + 1); }}>{m === 12 ? '1년' : `${m}개월`}</button>)}</div>
      </div>
    </div>
    <PriceDataState state={state} empty={!rows.length}>
    <div className="market-history-unit">USD / GPU 1장 / 1시간 · 주간 중앙값</div>
    <div className="market-history-plot">
    {/* # 2026-11-10 | 가격 눈금은 왼쪽으로, 날짜 눈금은 아래로 띄워 그래프와 간격 확보 */}
    <svg className="market-history-svg" viewBox="0 0 760 340" role="img" aria-label={`${model} 시장 전체 계약 유형별 주간 중앙값 가격 추이`}
      onPointerMove={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const position = (event.clientX - bounds.left) / bounds.width * 760;
        setHoverDate(dates.reduce((best, date) => Math.abs(x(date) - position) < Math.abs(x(best) - position) ? date : best, dates[0]));
      }} onPointerLeave={() => setHoverDate(null)}>
      {/* # 2026-11-09 | 기간 버튼을 다시 눌러도 새 요소로 애니메이션 재생 */}
      <defs><clipPath id={clipId}><rect key={replay} className={`history-reveal${entered ? ' is-visible' : ''}`} x="49" y="0" width="694" height="300" /></clipPath></defs>
      {[0, 1, 2, 3, 4].map(tick => <g key={tick}>
        <line x1={plot.left} x2={740} y1={y(ceiling * tick / 4)} y2={y(ceiling * tick / 4)} stroke="#e9e9ed" strokeDasharray="3 5" />
        <text x="24" y={y(ceiling * tick / 4) + 4} textAnchor="end">${(ceiling * tick / 4).toFixed(1)}</text>
      </g>)}
      {[0, 1, 2, 3, 4].map(tick => { const time = start + (end - start) * tick / 4; return <text key={tick} x={plot.left + plot.width * tick / 4} y="320" textAnchor={tick === 0 ? 'start' : tick === 4 ? 'end' : 'middle'}>{dateLabel(time)}</text>; })}
      <g clipPath={`url(#${clipId})`}>
        {series.filter(s => visible[s.key]).map(s => <path key={s.id} d={path(s.rows)} fill="none" stroke={s.color} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.key === 'ON_DEMAND' ? undefined : '6 4'} />)}
      {/* # 2026-11-13 | 선과 점·라벨을 같은 마스크로 공개해 선이 해당 위치에 도달할 때 함께 표시 */}
      {entered && <g key={replay} className="market-history-annotations">
      {series.filter(s => visible[s.key] && s.rows.length).map(s => {
        const low = s.rows.reduce((best, row) => row.median_price < best.median_price ? row : best);
        const high = s.rows.reduce((best, row) => row.median_price > best.median_price ? row : best);
        const points = low.median_price === high.median_price
          ? [{ row: low, label: '최고·최저', offset: -12 }]
          : [{ row: low, label: '최저', offset: 20 }, { row: high, label: '최고', offset: -12 }];
        return <g key={s.id} className="market-history-extrema">
          {points.map(({ row, label, offset }) => <g key={label}>
            <circle cx={x(row.date)} cy={y(row.median_price)} r="4" fill={s.color} stroke="#fff" strokeWidth="2" />
            <text x={x(row.date)} y={y(row.median_price) + offset}
              textAnchor={x(row.date) > 650 ? 'end' : x(row.date) < 130 ? 'start' : 'middle'}
              style={{ fill: s.color }}>
              {label} ${row.median_price.toFixed(2)}
            </text>
            <title>{s.label} · {row.date} · {label} ${row.median_price.toFixed(2)}</title>
          </g>)}
        </g>;
      })}
      {hoverDate && <g><line x1={x(hoverDate)} x2={x(hoverDate)} y1={plot.top} y2={274} stroke="#aaaab3" strokeDasharray="3 4" />{focused.map(s => <circle key={s.id} cx={x(hoverDate)} cy={y(s.row.median_price)} r="4" fill={s.color} />)}</g>}
      </g>}
      </g>
    </svg>
    {/* # 2026-11-09 | 날짜 선택 메뉴 대신 커서 위치에 해당 주간 가격 표시 */}
    {hoverDate && <div className="market-history-tooltip">
      <strong>{hoverDate} 주간</strong>
      <table>
        <thead><tr><th scope="col">계약</th><th scope="col">중앙값</th><th scope="col">가격 범위</th><th scope="col">사업자</th></tr></thead>
        <tbody>{focused.map(s => <tr key={s.id}>
          <th scope="row"><i style={{ background: s.color }} />{s.label}</th>
          <td><strong>${s.row.median_price.toFixed(2)}</strong></td>
          <td>${s.row.min_price.toFixed(2)}–${s.row.max_price.toFixed(2)}</td>
          <td>{s.row.provider_count}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    </div>
    </PriceDataState>
    <PriceChanges model={model} filters={filters} months={months} contractMonths={selectedTerm} filterMetadataState={filterMetadataState} />
  </div>;
}
