// # 2026-11-16 | 그래프의 위치를 밀지 않는 커서 위 툴팁. 단일 상품과 시장 집계 정보를 구분
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { lastCheckedLabel } from '../utils/favoriteListingStatus.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { historyLineDash } from '../utils/historyLineStyle.js';
import { formatChartPrice } from '../utils/chartCurrency.js';
const billing = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' };
const billingKeys = { on_demand: 'ON_DEMAND', spot: 'SPOT', reserved: 'RESERVATION', custom: 'CUSTOM' };
function SeriesMark({ line, date }) {
  return <svg className="history-series-mark" width="28" height="12" viewBox="0 0 28 12" aria-hidden="true" style={{ color: line.color }}>
    <line x1="1" y1="6" x2="27" y2="6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeDasharray={historyLineDash(line, date)} />
    <circle cx="14" cy="6" r="3" fill="currentColor" />
  </svg>;
}
export default function PriceHistoryTooltip({ currency = 'USD', position, anchor, offer, row, gap, date, interval = 'weekly', timeZone = 'UTC', marketRows = [] }) {
  const format = value => formatChartPrice(value, currency);
  const root = useRef(null);
  const [size, setSize] = useState({ width: 280, height: 160 });
  const [brokenLogo, setBrokenLogo] = useState(false);
  const [anchorPosition, setAnchorPosition] = useState(null);
  useLayoutEffect(() => {
    const rect = root.current.getBoundingClientRect();
    setSize({ width: rect.width, height: rect.height });
  }, [offer?.id, row?.date, gap?.firstMissing,gap?.lastMissing,date, marketRows.length, offer?.logo, brokenLogo]);
  // 키보드로 선택한 점은 페이지가 부드럽게 스크롤되는 동안에도 점 위를 따라감
  useLayoutEffect(() => {
    if (!anchor) { setAnchorPosition(null); return; }
    let frame;
    const update = () => {
      const rect = anchor.getBoundingClientRect();
      setAnchorPosition({ x: rect.left + rect.width / 2, y: rect.top });
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule, true); window.removeEventListener('resize', schedule); };
  }, [anchor]);
  const cursor = anchor && anchorPosition ? anchorPosition : position;
  const left = Math.max(8, Math.min(cursor.x - size.width / 2, window.innerWidth - size.width - 8));
  const above = cursor.y - size.height - 14;
  const top = above >= 8 ? above : Math.max(8, Math.min(cursor.y + 14, window.innerHeight - size.height - 8));
  return createPortal(<div ref={root} className={`price-history-hover${offer ? ' is-offering' : ''}`} role="tooltip" style={{ left, top }}>
    {offer ? <>
      <div className="price-history-hover-heading">
        {offer.logo && !brokenLogo ? <img src={offer.logo} alt="" width="28" height="28" onError={() => setBrokenLogo(true)} />
          : <span className="price-history-hover-logo" aria-hidden="true">{offer.providerName[0]}</span>}
        <div><strong>{offer.providerName}</strong><span>{offer.productName}</span></div>
        <SeriesMark line={{ key: offer.key || billingKeys[offer.billingType], favorite: true, offer, color: offer.color }} />
      </div>
      <div className="price-history-hover-spec">{offer.aggregate === 'provider'
        ? `${offer.billingType === 'all' ? '전체 계약' : billing[offer.billingType]}${offer.contractMonths ? ` · ${contractTermLabel(offer.contractMonths)}` : ''}${gap ? '' : ` · 상품 ${row?.offering_count ?? offer.sampleCount ?? '—'}개 기준`}`
        : <>{offer.gpuCount}장{offer.memory == null ? '' : ` · ${offer.memory}GB/장`} · {billing[offer.billingType]}{offer.contractMonths ? ` · ${contractTermLabel(offer.contractMonths)}` : ''}</>}</div>
      {gap ? <div className="price-history-gap-explanation"><strong>{gap.firstMissing} – {gap.lastMissing} 관측 없음</strong>
        <p>점선은 앞뒤 실제 관측을 연결한 선입니다.</p>
        <p>{gap.before.date}: {format(gap.before.median_price)}<br/>{gap.after.date}: {format(gap.after.median_price)}</p>
      </div> : <div className="price-history-hover-price"><span>{offer.aggregate === 'provider'
        ? row ? `${row.date} 중앙값` : '현재 중앙값'
        : row ? `${row.date} ${interval === 'daily' ? '일별' : '주간'} 단가` : '현재 단가'}</span><strong>{format(row?.median_price ?? offer.price)}</strong></div>}
      <small>{currency} / GPU 1장 / 1시간</small>
      {row && <small>{timeZone === 'Asia/Seoul' ? '한국 날짜 기준' : 'UTC 기준'}</small>}
      {offer.listingStatus === 'delisted' && <small>목록에서 내려감{offer.fetchedAt ? ` · ${lastCheckedLabel(offer.fetchedAt)}` : ''}</small>}
    </> : <>
      <strong>{date} 시장 가격</strong><small>{currency} / GPU 1장 / 1시간</small>
      <small>{marketRows.some(line => line.external) ? '실제 관측일 · 외부 값은 주간 집계' : `${interval === 'daily' ? '일별' : '주간'} 중앙값`} · {timeZone === 'Asia/Seoul' ? '한국 날짜 기준' : 'UTC 기준'}</small>
      <table><thead><tr><th>구분</th><th>중앙값</th><th>가격 범위</th><th>사업자</th><th>상품</th></tr></thead>
        <tbody>{marketRows.map(line => <tr key={line.id}><th><SeriesMark line={line} date={date} />{line.label}</th><td>{format(line.row.median_price)}</td><td>{format(line.row.min_price)}–{format(line.row.max_price)}</td><td>{line.row.provider_count ?? '—'}</td><td>{line.row.offering_count ?? '—'}</td></tr>)}</tbody>
      </table>
    </>}
  </div>, document.body);
}
