import { createContext, useContext, useState } from 'react';
import './chart-currency.css';
const ChartCurrencyContext = createContext({ currency:'USD', factor:1, available:false, setCurrency:()=>{} });
export function ChartCurrencyProvider({ children }) {
  const [currency, setCurrency] = useState('USD');
  // Prices are read in the requested currency; never multiply by a current FX rate.
  return <ChartCurrencyContext.Provider value={{ currency, setCurrency, available:true, storedKrwAvailable:true,
    factor:1 }}>{children}</ChartCurrencyContext.Provider>;
}
export function useChartCurrency() { return useContext(ChartCurrencyContext); }
export default function ChartCurrencyToggle({ currency, setCurrency, available, label = '가격 추이 표시 통화' }) {
  return <div className="chart-currency-toggle" role="group" aria-label={label}>
    <button type="button" aria-pressed={currency === 'KRW'} disabled={!available}
      title="수집 당시 저장된 원화 기준 · 값이 없으면 미제공"
      onClick={() => setCurrency('KRW')}>₩ 원화</button>
    <button type="button" aria-pressed={currency === 'USD'} onClick={() => setCurrency('USD')}>$ 달러</button>
  </div>;
}
export function StoredKrwNotice() {
  return <p className="stored-krw-notice" role="status">원화 미제공<span>현재 가격 응답에 수집 원화가 제공되지 않았어요. 현재 환율로 대신 계산하지 않습니다.</span></p>;
}
