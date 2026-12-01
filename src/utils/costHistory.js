import { createCostDraft } from './costDraft.js';
import { costCalculateRequest, costOpexKeys } from './costRequest.js';
import { costFxSourceLabel } from './costFx.js';
import { validateCostResult } from '../services/costApi.js';

const fields = { gpuCount:'gpu_count', purchasePrice:'unit_price_krw', lifetimeMonths:'useful_life_months', billingHours:'billing_hours', exchangeRate:'fx_krw_per_usd' };
const rates = { availability:'availability_rate', utilization:'paid_utilization_rate', margin:'target_margin_rate' };
// 저장된 비율은 화면의 %로 되돌린다. 미기재와 0원은 구분해서 복원한다.
export function restoreCostRecord(record, models) {
  const input = record?.input;
  if (!input || !models.includes(input.gpu_model)) throw new Error('이 기록의 입력값을 불러올 수 없어요.');
  const draft = { ...createCostDraft(), model:input.gpu_model };
  for (const [key, apiKey] of Object.entries(fields)) draft[key] = input[apiKey] == null ? '' : String(input[apiKey]);
  for (const [key, apiKey] of Object.entries(rates)) draft[key] = input[apiKey] == null ? '' : String(Number((input[apiKey] * 100).toFixed(6)));
  for (const [key, apiKey] of Object.entries(costOpexKeys)) draft[key] = input.monthly_opex?.[apiKey] == null ? '' : String(input.monthly_opex[apiKey]);
  const parsed = costCalculateRequest(draft);
  if (!parsed.valid) throw new Error('기록의 입력값을 확인할 수 없어요.');
  return { draft, input:parsed.input, result:validateCostResult(record.result), label:record.label || '',
    strategy:['aggressive','balanced','premium','custom'].includes(record.selected_strategy) ? record.selected_strategy : 'balanced',
    customPrice:record.selected_strategy === 'custom' && record.selected_price_krw != null ? String(record.selected_price_krw) : '',
    bill:record.bill || null, fxLabel:costFxSourceLabel(record.fx_source,record.fx_base_date), createdAt:record.created_at };
}
// 상세 응답에는 파일 지문이 없을 수 있다. 원본을 추측하거나 상세 전용 필드를 저장 요청에 섞지 않는다.
export function costBillForSave(bill) {
  if (!bill || !/^[a-f0-9]{64}$/i.test(bill.file_sha256 || '')) return null;
  const keys = ['file_name','file_sha256','parser_version','facility_krw','network_krw','operations_krw','usage_krw','billing_hours','billing_hours_source','warnings','parsed_json'];
  return Object.fromEntries(keys.filter(key => Object.hasOwn(bill,key)).map(key => [key,bill[key]]));
}
