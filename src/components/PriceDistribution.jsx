import { useState } from 'react';
import PriceDataState from './PriceDataState.jsx';
import { distributionPrices, priceDistribution, distributionLabel } from '../utils/priceDistribution.js';
import './price-distribution.css';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, CardAction } from './ui/card.jsx';

// # 2026-11-20 | 시안의 상품 수를 복사하지 않고 현재 계약·조건에 맞는 실제 응답으로 표시
export default function PriceDistribution({ state, query, demo, onSelect, children, selectedRange }) {
  const [highlight, setHighlight] = useState(null);
  const values = state.status === 'success' ? distributionPrices(state.data, query, { demo }) : [];
  const bins = priceDistribution(values);
  const largest = Math.max(0, ...bins.map(bin => bin.count));
  const selectedIndex = selectedRange ? bins.findIndex(bin => bin.range?.[0] === selectedRange[0] && bin.range?.[1] === selectedRange[1]) : -1;
  const emphasized = highlight ?? (selectedIndex >= 0 ? selectedIndex : bins.findIndex(bin => bin.count === largest));

  return <Card as="section" className="price-distribution" aria-label="현재 가격 분포">
    <CardHeader>
      <CardTitle>현재 가격 분포</CardTitle><CardDescription>가격대별 상품 수</CardDescription>
      {demo && <CardAction className="price-distribution-preview">예시</CardAction>}
    </CardHeader>
    <CardContent className="price-distribution-body">
    {children}
    <PriceDataState state={state}>
      {bins.length ? <div className="price-distribution-chart" role="group" aria-label="가격대별 상품 수. 막대를 누르면 해당 가격의 상품을 비교합니다.">
        {bins.map((bin, index) => <button key={index} type="button" className="price-distribution-bin" disabled={!bin.count}
          data-highlight={index === emphasized} aria-pressed={index === selectedIndex} style={{ '--bar-height': `${bin.count / largest * 100}%` }}
          aria-label={`${distributionLabel(bin)}, 상품 ${bin.count}개. 가격 비교에 적용`}
          onMouseEnter={() => setHighlight(index)} onMouseLeave={() => setHighlight(null)}
          onFocus={() => setHighlight(index)} onBlur={() => setHighlight(null)}
          onClick={() => onSelect?.(bin.range, query)}>
          <span className="price-distribution-track" aria-hidden="true">
            <span className="price-distribution-bar"><span className="price-distribution-count">{bin.count}</span>
              <span className="price-distribution-tooltip">{distributionLabel(bin)} · 상품 {bin.count}개</span>
            </span>
          </span>
          <span className="price-distribution-label" aria-hidden="true">{distributionLabel(bin)}</span>
        </button>)}
      </div> : <p className="price-distribution-empty" role="status">현재 조건으로 분포를 표시할 상품 가격이 없어요.</p>}
    </PriceDataState>
    </CardContent>
    <CardFooter className="price-distribution-note">{demo ? '데모 상품 구성 기준 · ' : '확정 단일 가격의 상품 구성 기준 · '}USD / GPU 1장 / 1시간</CardFooter>
  </Card>;
}
