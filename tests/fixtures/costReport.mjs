// 원가 보고서 테스트 전용 데이터. 앱의 API 실패 대체값으로 사용하지 않는다.
export function costReportFixture(id = 41) {
  return {
    calculation_id: id, label: `원가 기록 ${id}`, gpu_model: 'B300', created_at: '2026-12-09T02:30:00Z',
    selected_strategy: 'balanced', selected_price_krw: 5490, fx_source: 'koreaexim', fx_base_date: '2026-12-08',
    input: { gpu_model: 'B300', gpu_count: 24, unit_price_krw: 40000000, useful_life_months: 48,
      availability_rate: 0.98, paid_utilization_rate: 0.7, billing_hours: 744, target_margin_rate: 0.3, fx_krw_per_usd: 1316.8,
      monthly_opex: { facility_krw: 18000000, network_krw: 2500000, operations_krw: 3840000, usage_krw: 1000000, labor_krw: 0 } },
    result: { monthly_opex_krw: 25340000, monthly_depreciation_krw: 20000000, monthly_total_cost_krw: 45340000,
      paid_gpu_hours: 12249.216, cost_per_gpu_hour_krw: 3701.46, recommended_price_krw: 5287.8, recommended_price_usd: 4.02,
      applied_target_margin_rate: 0.3, warnings: [{ code: 'MARKET_NOTICE', field: null, message: '지역과 GPU 구성이 같은지 확인해 주세요.' }],
      strategies: [{ strategy: 'aggressive', price_krw: 4800 }, { strategy: 'balanced', price_krw: 5500 }, { strategy: 'premium', price_krw: 6400 }],
      market: { billing_type: 'on_demand', snapshot_date: '2026-12-08', sample_count: 58, provider_count: 27,
        prices_krw: { min: 4000, p25: 5000, median: 6000, p75: 8000, max: 11000 } } },
    bill: { file_name: 'local-test.xlsx', facility_krw: 20000000, network_krw: 4260000, operations_krw: 800000, usage_krw: 280000, billing_hours: 744 },
  };
}
