// # 2026-11-16 | 시장 선과 상품의 주간 관측·현재 단가를 구분. 툴팁은 화면 위에 띄워 정렬 유지
import { useEffect, useId, useRef, useState } from 'react';
import { chartPriceSeries, chartPriceOffer, formatChartPrice, chartDisplayCeiling } from '../utils/chartCurrency.js';
import { historyPlotWindow } from '../utils/historyPeriod.js';
import PriceHistoryTooltip from './PriceHistoryTooltip.jsx';
import { historyLabelPositions } from '../utils/historyLabels.js';
import { historyPath, historyGaps } from '../utils/historyCadence.js';
import { historyPlotLayout } from '../utils/historyPlotLayout.js';
import { historyLineDash } from '../utils/historyLineStyle.js';
const timestamp = date => Date.parse(`${date}T00:00:00Z`);
const dateLabel = time => `${new Date(time).getUTCMonth() + 1}/${new Date(time).getUTCDate()}`;

// 키가 유지되는 사업자는 같은 클립을 유지하고 새 사업자만 처음부터 그린다.
function HistorySeriesReveal({ entered, width, height, children }) {
  const id = useId().replace(/:/g, '');
  return <g data-series-reveal="" clipPath={`url(#${id})`}>
    <defs><clipPath id={id}><rect className={`history-reveal favorite-current-reveal${entered ? ' is-visible' : ''}`}
      style={{ '--history-reveal-width': `${width - 44}px` }} x="44" y="0" width={width - 44} height={height - 40} /></clipPath></defs>
    {children}
  </g>;
}

export default function PriceHistoryPlot({ priceTickStep = null, priceRangePadding = null, minPlotHeight = 0, currency = 'USD', conversionFactor = 1, series, snapshotDate, months, description, overlayKey, interval = 'weekly', timeZone = 'UTC', compact = false, keepEmptyFrame = false, fillContainer = false, independentReveal = false, showExtrema = true, lineStyleBoundary = null, dividerDate = null, joinExternal = false, balancedInsets = false, connectGaps = false, emptyMessage = '', currentOffers = [], axisSeries = series, axisCurrentOffers = currentOffers }) {
  const format = value => formatChartPrice(value, currency);
  const rawAxisWindow = historyPlotWindow(axisSeries, snapshotDate, months, interval);
  const rawAxisOffers = axisCurrentOffers;
  series = chartPriceSeries(series, conversionFactor);
  axisSeries = chartPriceSeries(axisSeries, conversionFactor);
  currentOffers = currentOffers.map(offer => chartPriceOffer(offer, conversionFactor));
  axisCurrentOffers = axisCurrentOffers.map(offer => chartPriceOffer(offer, conversionFactor));
  const [entered, setEntered] = useState(false);
  const [hoverDate, setHoverDate] = useState(null);
  const [tooltip, setTooltip] = useState(null);
  const [size, setSize] = useState({ width: 760, height: 0, stacked: false });
  useEffect(() => { setTooltip(null); setHoverDate(null); }, [currency]);
  const root = useRef(null);
  const clipId = useId().replace(/:/g, '');
  const plotWindow = historyPlotWindow(axisSeries, snapshotDate, months, interval);
  const { start, end, rows: axisRows } = plotWindow;
  const filtered = series.map(line => ({ ...line, rows: plotWindow.lines.find(item => item.id === line.id)?.rows || [] }));
  const rows = filtered.flatMap(line => line.rows);
  const hasRows = rows.length > 0 || currentOffers.length > 0;
  const hasFrame = keepEmptyFrame || hasRows || axisRows.length > 0 || axisCurrentOffers.length > 0;
  useEffect(() => {
    if (!hasFrame || !root.current) return;
    const element = root.current;
    const container = element.closest('.gpu-section-stack');
    const measure = () => {
      // 탭을 숨기거나 모델을 바꾼 뒤 도착한 ResizeObserver 알림은 이전 차트를 갱신하지 않는다.
      if (!element.isConnected) return;
      const bounds = element.getBoundingClientRect();
      const width = bounds.width;
      if (width <= 0) return;
      const stacked = container ? container.getBoundingClientRect().width <= 880 : width < 600;
      const height = fillContainer && !stacked ? bounds.height : 0;
      setSize(previous => previous.width === width && previous.height === height && previous.stacked === stacked ? previous : { width, height, stacked });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (container) observer.observe(container);
    return () => observer.disconnect();
  }, [hasFrame, fillContainer]);
  useEffect(() => {
    setEntered(false);
    if (!hasRows) return;
    // 첫 진입에서만 재생해 스크롤 경계에서 선이 사라지거나 다시 그려지지 않게 한다.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setEntered(true);
      observer.disconnect();
    }, { threshold: .2 });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, [hasRows]);
  // 선을 전부 숨겨도 전체 표본으로 계산한 눈금·날짜·높이는 유지한다.
  if (currency === 'KRW' && conversionFactor === null) return <div className="price-data-state" role="status">원화 미제공 · 수집 당시 저장된 원화 값이 없어 추이를 표시하지 않습니다.</div>;
  if (!keepEmptyFrame && !hasRows && !axisRows.length && !axisCurrentOffers.length) return <div className="price-data-state">{emptyMessage || (currency === 'KRW' ? '원화 없음 · 수집 당시 저장된 원화 이력이 없어요.' : '표시할 가격 이력이 없어요. 계약 유형이나 즐겨찾기 표시를 확인해 주세요.')}</div>;
  // 나란히 배치할 때도 SVG 좌표·포인터·클립 영역을 함께 줄여 글자와 선을 왜곡하지 않는다.
  const { plot: basePlot, viewWidth, viewHeight, fontScale, dateTicks, priceTicks } = historyPlotLayout(size.width, minPlotHeight ? false : size.stacked, compact, Math.max(size.height, minPlotHeight));
  const inset = 30 * fontScale;
  const balancedTop = 24 * fontScale;
  const balancedLeft = (currency === 'KRW' ? 96 : 64) * fontScale;
  const plot = balancedInsets
    ? { ...basePlot, left: balancedLeft, width: viewWidth - balancedLeft - 24 * fontScale,
      top: balancedTop, height: viewHeight - balancedTop - 44 * fontScale }
    : { ...basePlot, left: basePlot.left + inset, width: basePlot.width - inset };
  const plotBottom = plot.top + plot.height;
  const plotRight = plot.left + plot.width;
  const axisValues = [...axisRows.map(row => row.median_price), ...axisCurrentOffers.map(offer => offer.price)].filter(Number.isFinite);
  const fitPriceRange = Number.isFinite(priceRangePadding) && priceRangePadding > 0 && axisValues.length > 0;
  const floor = fitPriceRange ? Math.max(0, Math.floor((Math.min(...axisValues) - priceRangePadding) / (priceTickStep || 0.5)) * (priceTickStep || 0.5)) : 0;
  const ceiling = fitPriceRange ? Math.ceil((Math.max(...axisValues) + priceRangePadding) / (priceTickStep || 0.5)) * (priceTickStep || 0.5)
    : keepEmptyFrame && !axisRows.length && !axisCurrentOffers.length ? 10 * conversionFactor : chartDisplayCeiling(rawAxisWindow.rows, rawAxisOffers, conversionFactor);
  const range = ceiling - floor;
  const step = fitPriceRange && range < 3 ? 0.5 : priceTickStep;
  const tickValues = axisValues.length > 0 && Number.isFinite(step) && step > 0 && range / step <= 100
    ? [...new Set([floor, ...Array.from({ length: Math.max(0, Math.ceil(ceiling / step) - Math.floor(floor / step) - 1) }, (_, index) => (Math.floor(floor / step) + index + 1) * step), ceiling])]
    : priceTicks.map(tick => floor + range * tick / 4);
  const x = date => plot.left + (timestamp(date) - start) / Math.max(1, end - start) * plot.width;
  const y = value => plot.top + plot.height * (1 - (value - floor) / range);
  const currentX = offer => viewWidth - 10 - currentOffers.filter(item => item.price === offer.price).findIndex(item => item.id === offer.id) % 3 * 8;
  const boundaryTime = lineStyleBoundary ? timestamp(lineStyleBoundary) : NaN;
  const boundaryX = Number.isFinite(boundaryTime) ? Math.max(0, Math.min(viewWidth, x(lineStyleBoundary))) : null;
  const path = line => historyPath(line.rows, x, y, line.interval || interval);
  const market = filtered.filter(line => !line.favorite);
  const favorites = filtered.filter(line => line.favorite);
  const marketDates = [...new Set(market.flatMap(line => line.rows.map(row => row.date)))].sort();
  const focused = market.map(line => ({ ...line, row: line.rows.find(row => row.date === hoverDate), external: line.rows.find(row => row.date === hoverDate)?.external ?? line.external })).filter(line => line.row);
  const showOffer = (offer, row, position, anchor) => {
    setHoverDate(row?.date || null);
    setTooltip({ offer, row, position, anchor });
  };
  const focusPosition = event => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top };
  };
  const extrema = line => {
    if (!line.rows.length) return [];
    const low = line.rows.reduce((best, row) => row.median_price < best.median_price ? row : best);
    const high = line.rows.reduce((best, row) => row.median_price > best.median_price ? row : best);
    return line.favorite ? line.rows.map(row => ({ row, label: '관측', offset: -12 }))
      : low.median_price === high.median_price ? [{ row: low, label: '최고·최저', offset: -12 * fontScale }]
        : [{ row: low, label: '최저', offset: 22 * fontScale }, { row: high, label: '최고', offset: -12 * fontScale }];
  };
  const anchorFor = row => x(row.date) > plotRight - 90 ? 'end' : x(row.date) < plot.left + 80 ? 'start' : 'middle';
  const labelId = (line, label, row) => JSON.stringify([line.id, label, row.date]);
  const labelPositions = historyLabelPositions(market.flatMap(line => extrema(line).map(({ row, label, offset }) => ({
    id: labelId(line, label, row), text: `${label} ${format(row.median_price)}`, x: x(row.date), y: y(row.median_price) + offset, anchor: anchorFor(row),
  }))), { scale: fontScale * 1.2, bottom: Math.min(plotBottom + 22, viewHeight - 40) });
  const sourceJoins = joinExternal ? filtered.filter(line => line.external).flatMap(past => {
    const recent = filtered.find(line => !line.external && !line.favorite && line.id === past.id.replace(/^external:/, ''));
    const before = past.rows.at(-1), after = recent?.rows[0];
    return before && after && before.date < after.date ? [{ id: past.id, color: past.color, before, after }] : [];
  }) : [];
  const renderLayer = lines => <>
    {lines === market && sourceJoins.map(join => <path key={`join:${join.id}`} data-source-join={join.id}
      d={`M${x(join.before.date)},${y(join.before.median_price)} L${x(join.after.date)},${y(join.after.median_price)}`}
      fill="none" stroke={join.color} strokeWidth="2.6" strokeDasharray="3 5" strokeLinecap="round" opacity=".55" pointerEvents="none" />)}
    {lines.map(line => <g key={line.id} opacity={line.external ? .55 : undefined} data-favorite-key={line.offer?.id} data-favorite-line={line.favorite ? line.id : undefined}>
      {connectGaps && historyGaps(line.rows,interval).map((gap,index) => <g key={`${gap.before.date}:${gap.after.date}`} data-history-gap={index}
        role="img" tabIndex="0" aria-label={`${line.label} · ${gap.firstMissing}~${gap.lastMissing} 관측 없음 · 점선 연결`}
        onFocus={event=>setTooltip({offer:line.offer,gap,position:focusPosition(event),anchor:event.currentTarget})} onBlur={()=>setTooltip(null)}>
        <path d={`M${x(gap.before.date)},${y(gap.before.median_price)} L${x(gap.after.date)},${y(gap.after.median_price)}`} fill="none" stroke={line.color} strokeWidth="1.6" strokeDasharray="3 5" strokeLinecap="round" opacity=".55" pointerEvents="none" />
        <path d={`M${x(gap.before.date)},${y(gap.before.median_price)} L${x(gap.after.date)},${y(gap.after.median_price)}`} fill="none" stroke="transparent" strokeWidth="14" pointerEvents="stroke" />
      </g>)}
      {lineStyleBoundary ? <>
        <path data-series-before={line.id} d={path(line)} clipPath={`url(#${clipId}-before)`} fill="none" stroke={line.color} strokeWidth={line.favorite ? '2.2' : '2.6'} strokeLinejoin="round" strokeLinecap="round" strokeDasharray="3 5" />
        <path data-series-id={line.id} aria-label={line.label} d={path(line)} clipPath={`url(#${clipId}-after)`} fill="none" stroke={line.color} strokeWidth={line.favorite ? '2.2' : '2.6'} strokeLinejoin="round" strokeLinecap="round" />
      </> : <path data-series-id={line.id} aria-label={line.label} d={path(line)} fill="none" stroke={line.color} strokeWidth={line.favorite ? '2.2' : '2.6'} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={historyLineDash(line)} />}
      {line.favorite && <path d={path(line)} fill="none" stroke="transparent" strokeWidth="14" pointerEvents="stroke" />}
    </g>)}
    {entered && <g className="market-history-annotations">
      {lines.filter(line => line.rows.length && (showExtrema || line.favorite)).map(line => {
        const points = extrema(line);
        return <g key={line.id} className="market-history-extrema" opacity={line.external ? .55 : undefined} data-favorite-key={line.offer?.id} data-favorite-line={line.favorite ? line.id : undefined}>
          {points.map(({ row, label, offset }) => <g key={`${label}:${row.date}`}>
            <circle cx={x(row.date)} cy={y(row.median_price)} r={line.favorite ? '3' : '4'} fill={line.color} stroke={line.solid ? line.color : '#fff'} strokeWidth={line.solid ? '0' : '2'}><title>{line.label} · {label} {format(row.median_price)}</title></circle>

          </g>)}
        </g>;
      })}
    </g>}
  </>;
  return <div className={`market-history-plot${fillContainer ? ' fills-container' : ''}`} ref={root} style={{
    // # 2026-11-24 | SVG가 좁아져도 화면에서 눈금 13px·극값 12px이 읽히도록 보정한다.
    minHeight: minPlotHeight || undefined,
    '--history-axis-font-size': `${13 * fontScale}px`, '--history-extrema-font-size': `${12 * fontScale}px`,
    '--history-current-font-size': `${12 * fontScale}px`,
  }}>
    <svg className="market-history-svg" viewBox={`0 0 ${viewWidth} ${viewHeight}`} data-agent-chart={JSON.stringify({ type:'history',title:description,currency,interval,timeZone,months,
      series:filtered.map(line=>({label:line.label,...(line.external ? { external:true, interval:line.interval, source:line.source } : {}),rows:line.rows.map(row=>({date:row.date,median_price:row.median_price,x:x(row.date)/viewWidth})),
        ...(connectGaps?{gaps:historyGaps(line.rows,interval).map(gap=>({from:gap.firstMissing,to:gap.lastMissing,x1:x(gap.before.date)/viewWidth,x2:x(gap.after.date)/viewWidth}))}:{})})),
      currentOffers:currentOffers.map(offer=>({label:offer.aggregate==='provider'?`${offer.providerName} 현재 중앙값`:`${offer.providerName} ${offer.productName}`,price:offer.price,x:currentX(offer)/viewWidth})) })} role={currentOffers.length ? 'group' : 'img'} aria-label={description} aria-description="좌우 방향키로 날짜 탐색" tabIndex={marketDates.length ? 0 : undefined}
      onKeyDown={event => {
        if (!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key) || !marketDates.length) return;
        event.preventDefault();
        if (event.key === 'Escape') { setHoverDate(null);setTooltip(null);return; }
        const index = Math.max(0,marketDates.indexOf(hoverDate));
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? marketDates.length-1 : Math.max(0,Math.min(marketDates.length-1,index+(event.key === 'ArrowRight' ? 1 : -1)));
        const date = marketDates[next],bounds = event.currentTarget.getBoundingClientRect();
        setHoverDate(date);setTooltip({ date,position:{ x:bounds.left + (x(date)/viewWidth)*bounds.width,y:bounds.top + bounds.height/2 } });
      }} onBlur={() => {setHoverDate(null);setTooltip(null);}}
      onPointerMove={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const px = (event.clientX - bounds.left) / bounds.width * viewWidth;
        const py = (event.clientY - bounds.top) / bounds.height * viewHeight;
        const position = { x: event.clientX, y: event.clientY };
        const nearby = currentOffers.map(offer => ({ offer, distance: Math.hypot(currentX(offer) - px, y(offer.price) - py) })).sort((a, b) => a.distance - b.distance)[0];
        if (nearby && nearby.distance <= 13) { showOffer(nearby.offer, null, position); return; }
        const target = event.target.closest?.('[data-favorite-line]')?.getAttribute('data-favorite-line');
        const line = favorites.find(item => item.id === target && item.rows.length);
        if (line) {
          const gapElement=event.target.closest?.('[data-history-gap]');
          const gap=connectGaps && gapElement ? historyGaps(line.rows,interval)[Number(gapElement.getAttribute('data-history-gap'))] : null;
          if(gap){setTooltip({offer:line.offer,gap,position});setHoverDate(null);return;}
          const row = line.rows.reduce((best, item) => Math.abs(x(item.date) - px) < Math.abs(x(best.date) - px) ? item : best, line.rows[0]);
          showOffer(line.offer, row, position); return;
        }
        if (!marketDates.length || px < plot.left || px > plotRight || py < plot.top || py > plotBottom) { setTooltip(null); setHoverDate(null); return; }
        const date = marketDates.reduce((best, item) => Math.abs(x(item) - px) < Math.abs(x(best) - px) ? item : best, marketDates[0]);
        setHoverDate(date); setTooltip({ date, position });
      }} onPointerLeave={() => { setTooltip(null); setHoverDate(null); }}>
      <defs>
        {lineStyleBoundary && <>
          <clipPath id={`${clipId}-before`}><rect x="0" y="0" width={boundaryX} height={viewHeight} /></clipPath>
          <clipPath id={`${clipId}-after`}><rect x={boundaryX} y="0" width={viewWidth - boundaryX} height={viewHeight} /></clipPath>
        </>}
        <clipPath id={clipId}><rect className={`history-reveal${entered ? ' is-visible' : ''}`} style={{ '--history-reveal-width': `${viewWidth - 56}px` }} x="44" y="0" width={viewWidth - 56} height={viewHeight - 40} /></clipPath>
        {!independentReveal && (favorites.length > 0 || currentOffers.length > 0) && <clipPath id={`${clipId}-favorites`}><rect key={overlayKey} className={`history-reveal favorite-current-reveal${entered ? ' is-visible' : ''}`} style={{ '--history-reveal-width': `${viewWidth - 44}px` }} x="44" y="0" width={viewWidth - 44} height={viewHeight - 40} /></clipPath>}
      </defs>
      {tickValues.map(tick => <g key={tick}>
        <line x1={plot.left} x2={plotRight} y1={y(tick)} y2={y(tick)} stroke="#e9e9ed" strokeDasharray="3 5" />
        <text className="history-axis-label" x={plot.left - 14 * fontScale} y={y(tick) + 4 * fontScale} textAnchor="end">{formatChartPrice(tick, currency, true)}</text>
      </g>)}
      {dateTicks.map(tick => <text className="history-axis-label" key={tick} x={plot.left + plot.width * tick / 4} y={viewHeight - (balancedInsets ? 20.5 * fontScale : 20)} textAnchor={tick === 0 ? 'start' : tick === 4 ? 'end' : 'middle'}>{dateLabel(start + (end - start) * tick / 4)}</text>)}
      {dividerDate && timestamp(dividerDate) >= start && timestamp(dividerDate) <= end && <g pointerEvents="none">
        <line data-history-divider={dividerDate} x1={x(dividerDate)} x2={x(dividerDate)} y1={plot.top} y2={plotBottom} stroke="#b5bdca" strokeWidth="1" />
        <text x={Math.min(x(dividerDate) + 5 * fontScale, plotRight - 85 * fontScale)} y={plot.top + 12 * fontScale} fontSize={10 * fontScale} fill="#59677a">수집 시작 {Number(dividerDate.slice(5, 7))}/{Number(dividerDate.slice(8, 10))}</text>
      </g>}
      <g data-history-layer="market" clipPath={`url(#${clipId})`}>{renderLayer(market)}</g>
      {favorites.length > 0 && <g data-history-layer="favorites" clipPath={independentReveal ? undefined : `url(#${clipId}-favorites)`}>
        {independentReveal ? favorites.map(line => <HistorySeriesReveal key={line.id} entered={entered} width={viewWidth} height={viewHeight}>{renderLayer([line])}</HistorySeriesReveal>) : renderLayer(favorites)}
      </g>}
      {currentOffers.length > 0 && <g data-history-layer="favorites-current" clipPath={independentReveal ? undefined : `url(#${clipId}-favorites)`}>
        <text x={viewWidth - 10} y="12" textAnchor="end" className="favorite-current-label">현재가</text>
        {currentOffers.map(offer => {
          const point = <g key={offer.id} className="favorite-current-point" data-favorite-key={offer.id} role="button" tabIndex="0"
          aria-label={offer.aggregate === 'provider' ? `${offer.providerName} 현재 중앙값 ${format(offer.price)}` : `${offer.providerName} ${offer.productName} ${offer.gpuCount}장 현재 단가 ${format(offer.price)}`}
          onFocus={event => showOffer(offer, null, focusPosition(event), event.currentTarget)} onBlur={() => setTooltip(null)}
          onPointerDown={event => showOffer(offer, null, { x: event.clientX, y: event.clientY })}
          onKeyDown={event => { if (event.key === 'Escape') setTooltip(null); if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); showOffer(offer, null, focusPosition(event), event.currentTarget); } }}>
          <circle cx={currentX(offer)} cy={y(offer.price)} r="11" fill="transparent" />
          <circle cx={currentX(offer)} cy={y(offer.price)} r="4.5" fill={offer.color} stroke="#fff" strokeWidth="2" />
        </g>;
          return independentReveal ? <HistorySeriesReveal key={offer.id} entered={entered} width={viewWidth} height={viewHeight}>{point}</HistorySeriesReveal> : point;
        })}
      </g>}
      {entered && hoverDate && focused.length > 0 && <g pointerEvents="none"><line x1={x(hoverDate)} x2={x(hoverDate)} y1={plot.top} y2={plotBottom} stroke="#aaaab3" strokeDasharray="3 4" />{focused.map(line => <circle key={line.id} cx={x(hoverDate)} cy={y(line.row.median_price)} r="4" fill={line.color} />)}</g>}
    </svg>
    {/* 선택 전 안내만 겹쳐 표시해 기존 그래프 높이·축 위치를 유지한다. */}
    {emptyMessage && !hasRows && <p className="history-empty-message" role="status" style={{ left: `${(plot.left + plot.width / 2) / viewWidth * 100}%`, top: `${(plot.top + plot.height / 2) / viewHeight * 100}%` }}><span>{emptyMessage}</span></p>}
    {tooltip && (!tooltip.offer || (currentOffers.some(offer => offer.id === tooltip.offer.id) || favorites.some(line => line.offer.id === tooltip.offer.id))) && (tooltip.offer || focused.length > 0) && <PriceHistoryTooltip currency={currency} key={tooltip.offer?.id || 'market'} {...tooltip} interval={interval} timeZone={timeZone} marketRows={focused} />}
  </div>;
}
