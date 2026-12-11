import { costMarketPosition } from '../utils/costMarketPosition.js';
import { costFxSourceLabel } from '../utils/costFx.js';
import { reportNumber as number, reportPercent as percent, reportDate, reportSelectedPrice,
  reportOpexFields, reportStrategyLabels } from '../utils/costReport.js';

const Table = ({ rows, headings }) => <table className="cost-report-table">{headings && <thead><tr>{headings.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>}
  <tbody>{rows.map(([label, ...values], index) => <tr key={`${label}-${index}`}><th scope="row">{label}</th>{values.map((value, i) => <td key={i}>{value}</td>)}</tr>)}</tbody></table>;
function Section({ title, children }) { return <section className="cost-report-section"><h3>{title}</h3>{children}</section>; }
function ReportHeader({ record, customer }) {
  return <header className="cost-report-sheet-heading">
    <div className="cost-report-letterhead"><p className="cost-report-classification">{customer ? '고객 제출용' : '내부 검토용'}</p><img src="/assets/5PUS-master.svg" width="66" height="27" alt="5PUS" /></div>
    <h2>{customer ? 'GPU 서비스 가격 제안서' : 'GPU 원가 분석 보고서'}</h2>
    {!customer && <p className="cost-report-record-label">{record.label || `계산 기록 #${record.calculation_id}`}</p>}
    <div className="cost-report-meta"><span>GPU 모델 · {record.input.gpu_model}</span>
      {!customer && <><span>계산 기록 #{record.calculation_id}</span><time dateTime={record.created_at}>{reportDate(record.created_at)}</time></>}
      {customer && <span>제안 조건 · 최종 협의 후 확정</span>}</div>
    <p className="cost-report-unit">단위: KRW / GPU 1장 / 1시간</p></header>;
}

// 고객용은 별도 렌더 분기다. 원가·이익률·청구서·경쟁사 값은 문서 DOM에도 넣지 않는다.
function CustomerSheet({ record, selected, customer }) {
  const price = reportSelectedPrice(record);
  return <article className="cost-report-sheet" aria-label="고객 제출용 가격 제안서">
    <ReportHeader record={record} customer />
    <Section title="제안 상품과 가격"><Table rows={[
      ['GPU 모델', record.input.gpu_model], ['고객사', customer.name || '미기재'], ['공급자', customer.supplier || '미기재'],
      ['제안 수량', /^\d+$/.test(customer.quantity || '') && Number(customer.quantity) > 0 ? `${customer.quantity}장` : '미기재'],
      ['가격 단위', 'GPU 1장 / 1시간'],
    ]} /><div className="cost-report-customer-price"><span>제안 단가</span><strong>{number(price, '원')}</strong><small>GPU 1장 / 1시간 · 세금 조건 별도 확인</small></div></Section>
    {selected.includes('billing') && <Section title="과금 기준"><p>GPU 수량 × 이용 시간 × 제안 단가. 최소 이용 시간 및 세금 조건 별도 협의.</p></Section>}
    {selected.includes('service') && <Section title="서비스 조건"><p className="cost-report-multiline">{customer.service || '제공 지역·상세 사양·계약기간·SLA·지원 범위: 미정'}</p></Section>}
    {selected.includes('terms') && <Section title="견적 안내"><p className="cost-report-multiline">{customer.terms || '부가세 포함 여부·유효기간·서비스 개시일: 미정'}</p></Section>}
    <footer className="cost-report-footer">제안 가격 및 계약 조건은 최종 협의 후 확정됩니다.</footer>
  </article>;
}

export default function CostReportSheet({ record, audience = 'internal', selected = [], customerSelected = [], customer = {} }) {
  if (!record) return <article className="cost-report-sheet cost-report-placeholder"><p className="cost-report-classification">보고서 미리보기</p><h2>분석할 원가 기록을 선택해 주세요.</h2>
    <p>저장한 기록의 계산 결과와 당시 시장 스냅샷으로 보고서를 만듭니다.</p><div aria-hidden="true" className="cost-report-skeleton"><i /><i /><i /></div></article>;
  if (audience === 'customer') return <CustomerSheet record={record} selected={customerSelected} customer={customer} />;
  const { input, result } = record, chosen = reportSelectedPrice(record), show = key => selected.includes(key);
  const market = result.market, marketView = costMarketPosition(result, 'custom', chosen === null ? '' : String(chosen));
  const prices = marketView.status === 'ready' ? marketView.values : null;
  const priceRows = prices ? [['시장 최저', prices.min], ['시장 25%', prices.p25], ['시장 중앙값', prices.median], ['시장 75%', prices.p75], ['시장 최고', prices.max]] : [];
  const missing = reportOpexFields.filter(([key]) => input.monthly_opex?.[key] == null).map(([, label]) => label);
  const fxLabel = costFxSourceLabel(record.fx_source, record.fx_base_date);
  return <article className="cost-report-sheet" aria-label="회사 보관용 원가 분석 보고서">
    <ReportHeader record={record} />
    <Section title="원가·판매가 요약">
      <div className="cost-report-metrics">{[
        ['시간당 원가', result.cost_per_gpu_hour_krw], ['최저 판매가 (목표 이익률 유지)', result.recommended_price_krw],
        ['선택 판매가', chosen],
      ].map(([label, value]) => <div key={label}><span>{label}</span><strong>{number(value)}</strong></div>)}</div>
      <p className="cost-report-note">목표 매출총이익률 {percent(result.applied_target_margin_rate)} · 판매가 기준 {reportStrategyLabels[record.selected_strategy] || '미선택'}</p></Section>
    {show('market') && <Section title="시장 가격 비교">{prices ? <>
      <p className="cost-report-note">{input.gpu_model} · On-Demand · {market.snapshot_date || '기준일 미기재'}</p>
      <div className="cost-report-bars">{[...priceRows, ['선택 판매가', chosen]].filter(([, value]) => value != null).map(([label, value]) => {
        const max = Math.max(prices.max, chosen || 0, 1);
        return <div key={label} className={label === '선택 판매가' ? 'is-selected' : ''}><span>{label}</span><div><i style={{ width: `${Math.min(100, Math.max(0, value / max * 100))}%` }} /></div><strong>{number(value, '원')}</strong></div>;
      })}</div>
      <p className="cost-report-note">지역·사업자 필터 미적용 집계. 개별 상품의 계약가와 다를 수 있음.</p>
    </> : <p className="cost-report-note">{marketView.status === 'empty' ? '저장된 시장 스냅샷이 없습니다.' : '저장된 시장 가격을 확인할 수 없습니다.'}</p>}</Section>}
    {show('strategy') && <Section title="판매가 비교"><Table headings={['구분', '원 / GPU 1장 / 1시간']} rows={[
      ...(result.strategies || []).map(item => [`${reportStrategyLabels[item.strategy] || item.strategy}${record.selected_strategy === item.strategy ? ' · 선택됨' : ''}`, number(item.price_krw, '원')]),
      ...(record.selected_strategy === 'custom' ? [['직접 입력 · 선택됨', number(chosen, '원')]] : []),
    ]} /></Section>}
    <div className="cost-report-two-columns">
      {show('cost') && <Section title="월 원가 내역"><Table rows={[
        ...reportOpexFields.map(([key, label]) => [label, number(input.monthly_opex?.[key], '원')]),
        ['월 운영비 합계', number(result.monthly_opex_krw, '원')], ['월 감가상각', number(result.monthly_depreciation_krw, '원')],
        ['월 총원가', number(result.monthly_total_cost_krw, '원')],
      ]} /></Section>}
      {show('assumptions') && <Section title="계산 조건"><Table rows={[
        ['운영 GPU 수량', number(input.gpu_count, '장')], ['GPU 1장 취득가', number(input.unit_price_krw, '원')],
        ['내용연수', number(input.useful_life_months, '개월')], ['서비스 가용률', percent(input.availability_rate)],
        ['유상가동률', percent(input.paid_utilization_rate)], ['월 시간', number(input.billing_hours, '시간')],
        ['적용 환율', number(input.fx_krw_per_usd, '원/USD')], ['환율 기준', fxLabel || '출처·기준일 미기재'],
      ]} /></Section>}
    </div>
    {show('checks') && <Section title="검토 사항"><ul className="cost-report-checks">
      {(result.warnings || []).map((warning, index) => <li key={index}>{warning.message}</li>)}
      {missing.length > 0 && <li>미기재 비용: {missing.join(', ')}. 0원 입력과 구분.</li>}
      <li>시장 가격은 지역·GPU 구성·계약 조건에 따라 상이. 제안 시 동일 조건으로 비교 필요.</li>
    </ul></Section>}
    {show('formula') && <Section title="산출 근거"><Table rows={[
      ['월 총원가 = 월 운영비 + 월 감가상각', number(result.monthly_total_cost_krw, '원')],
      ['월 유상 GPU 시간 = GPU 수량 × 월 시간 × 가용률 × 유상가동률', number(result.paid_gpu_hours, ' GPU 시간')],
      ['시간당 원가 = 월 총원가 ÷ 월 유상 GPU 시간', number(result.cost_per_gpu_hour_krw, '원')],
      ['최저 판매가 = 시간당 원가 ÷ (1 − 적용 이익률)', number(result.recommended_price_krw, '원')],
    ]} /></Section>}
    {show('invoice') && <Section title="청구서 대조">{record.bill ? <Table headings={['항목', '청구서 원본', '최종 입력']} rows={[
      ...reportOpexFields.slice(0, 4).map(([key, label]) => [label, number(record.bill[key], '원'), number(input.monthly_opex?.[key], '원')]),
      ['월 시간', number(record.bill.billing_hours, '시간'), number(input.billing_hours, '시간')],
    ]} /> : <p className="cost-report-note">저장된 청구서 원본값이 없습니다.</p>}</Section>}
    {show('snapshot') && <Section title="시장 집계 내역">{prices ? <>
      <Table headings={['시장 구간', '원 / GPU 1장 / 1시간']} rows={priceRows.map(([label, value]) => [label, number(value, '원')])} />
      <p className="cost-report-note">{market.snapshot_date || '기준일 미기재'} · 상품 {number(market.sample_count, '개')} · 사업자 {number(market.provider_count, '곳')} · On-Demand</p>
      <p className="cost-report-note">출처: 원가 계산 기록 #{record.calculation_id}의 시장 집계</p>
    </> : <p className="cost-report-note">저장된 시장 상세를 확인할 수 없습니다.</p>}</Section>}
    <footer className="cost-report-footer">KRW / GPU 1장 / 1시간 · 계산 기록 #{record.calculation_id}<br />
      내부 원가와 전략 검토용. 확정 견적서·청구서가 아닙니다.</footer>
  </article>;
}
