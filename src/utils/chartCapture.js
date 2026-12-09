import { formatChartPrice } from './chartCurrency.js';

function selectRows(rows, limit) {
  if(rows.length<=limit)return rows;
  const chosen=new Set([0,rows.length-1]);
  const valid=rows.map((r,i)=>({i,value:r.median_price})).filter(r=>Number.isFinite(r.value));
  if(valid.length){chosen.add(valid.reduce((a,b)=>a.value<b.value?a:b).i);chosen.add(valid.reduce((a,b)=>a.value>b.value?a:b).i);}
  for(let i=0;chosen.size<limit&&i<limit*2;i++)chosen.add(Math.round(i*(rows.length-1)/(limit*2-1)));
  return [...chosen].sort((a,b)=>a-b).slice(0,limit).map(i=>rows[i]);
}
export function chartCaptureText(data, { from=0, to=1 }={}) {
  const format=value=>Number.isFinite(value)?formatChartPrice(value,data.currency):'미제공';
  const lines=[data.title,`단위: ${data.currency} / GPU 1장 / 1시간`];
  if(data.type==='summary') {
    lines.push('On-Demand');
    if(data.status !== 'success') lines.push(data.status === 'loading' ? '가격 조회 중' : '가격을 확인하지 못했어요');
    else {
      lines.push(`최저가: ${format(data.min)}`, `중앙값: ${format(data.median)}`, `최고가: ${format(data.max)}`);
      if(data.providerCount != null) lines.push(`사업자 ${data.providerCount}곳`);
      if(data.snapshotDate) lines.push(`가격 기준일: ${data.snapshotDate}`);
    }
    return lines.join('\n');
  }
  if(data.type==='distribution') {
    lines.push('가격대별 상품 구성 수');
    const bins=data.bins.filter((bin,i)=> (i+1)/data.bins.length>=from && i/data.bins.length<=to);
    lines.push(...bins.map(bin=>`${bin.label}: ${bin.count}개`));
    return lines.join('\n');
  }
  lines.push(`${data.interval==='daily'?'일별':'주간'} 관측 · ${data.timeZone} · 조회 ${data.months}개월`);
  if(from>0||to<1)lines.push('선택한 가로 범위의 관측값(계약 유형별)');
  const inSelection = row => row.x>=from-0.00001&&row.x<=to+0.00001;
  const inGapSelection = gap => gap.x2>=from&&gap.x1<=to;
  const selectedSeries=data.series.filter(line=>line.rows.some(inSelection)||(line.gaps||[]).some(inGapSelection));
  const series=selectedSeries.slice(0,6);
  if(selectedSeries.length>series.length)lines.push(`선택 범위 계열 ${selectedSeries.length}개 중 ${series.length}개 표시`);
  for(const line of series) {
    const rows=line.rows.filter(inSelection);
    const gaps=(line.gaps||[]).filter(inGapSelection);
    if(!rows.length&&!gaps.length)continue;
    lines.push('',line.label.replace(/^시장 · /,''));
    if (line.external) lines.push(`외부 주간 집계 · ${line.source?.name || '출처 미확인'} · ${line.source?.license || ''}`, line.source?.dataset_url || '', line.source?.note || '');
    const values=rows.filter(row=>Number.isFinite(row.median_price));
    if(values.length) {
      const low=values.reduce((a,b)=>a.median_price<b.median_price?a:b),high=values.reduce((a,b)=>a.median_price>b.median_price?a:b);
      lines.push(`최저 ${format(low.median_price)}(${low.date}), 최고 ${format(high.median_price)}(${high.date})`);
    }
    const sampled=selectRows(rows,8);
    if(sampled.length<rows.length)lines.push(`관측 ${rows.length}개 중 ${sampled.length}개 발췌(처음·마지막·최저·최고 포함)`);
    if(sampled.length)lines.push(sampled.map(row=>`${row.date}: ${format(row.median_price)}`).join('  /  '));
    if(gaps.length)lines.push(...gaps.map(gap=>`${gap.from}~${gap.to}: 관측 없음(점선은 앞뒤 관측 연결)`));
  }
  const offers=(data.currentOffers||[]).filter(offer=>offer.x>=from&&offer.x<=to);
  if(offers.length)lines.push('현재 단가(추이 관측과 구분)',...offers.slice(0,6).map(offer=>`${offer.label}: ${format(offer.price)}`));
  if(!selectedSeries.length&&!offers.length)lines.push('선택 범위에 관측값 없음');
  return lines.join('\n');
}
