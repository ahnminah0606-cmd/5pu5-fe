import { priceChange } from './summaryPresentation.js';

export function snapshotChange(summary) {
  const change = priceChange(summary?.median, summary?.previous?.median_price);
  if (!change) return {text:'변동 미제공',direction:'unknown'};
  if (change.direction === 'same') return {text:'변동 없음',direction:'same'};
  if (change.percent == null) return {text:'변동률 미제공',direction:change.direction};
  return {text:`${change.percent > 0 ? '+' : '−'}${Math.abs(change.percent).toFixed(1)}%`,direction:change.direction};
}

// 원가 입력의 예시 환율(default)을 시세용 은행 고시값으로 표시하지 않는다.
export function snapshotFx(data) {
  if (data?.source !== 'koreaexim' || !Number.isFinite(data.fx_krw_per_usd) || data.fx_krw_per_usd <= 0) return null;
  return {text:new Intl.NumberFormat('ko-KR',{maximumFractionDigits:4}).format(data.fx_krw_per_usd),
    date:data.base_date,source:data.source_label,stale:data.stale};
}
