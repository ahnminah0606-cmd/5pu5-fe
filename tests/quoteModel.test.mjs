// 2026-12-04 | 견적 요청 본문, 칸 오류 매핑, 시장 띠 축.
// 2026-12-07 | BE PR #118 계약(품목 네 칸, Merge Patch 수정) 기준으로 다시 썼다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aiTargetIndex, applyQuoteLineEdit, bandScale, buildLine, buildPatch, buildQuote, draftFromQuote, emptyDraft, emptyLine, isExpired, krwCompact, mapQuoteErrors, pickQuoteCalculation,
  priceInput, quoteLineForAgent } from '../src/utils/quoteModel.js';

const line = patch => emptyLine({ calculationId: '12', gpuCount: '16', unitPrice: '14,000', ...patch });
const saved = {
  quote_id: 4, title: 'A사 견적', customer_name: 'A사', status: 'draft', valid_until: '2026-12-01', note: null, next_statuses: ['sent'],
  lines: [{ line_no: 1, gpu_model: 'B300', gpu_count: 16, months: 1, unit_price_krw: 14000, calculation: { calculation_id: 12 } }],
};

test('만들기 본문은 품목 네 칸을 숫자로 바꾸고 비운 선택 칸은 보내지 않는다', () => {
  const built = buildQuote(emptyDraft({ title: '  ', customerName: ' A사 ', lines: [line(), line({ months: '' })] }), '2026-12-07');
  assert.equal(built.valid, true);
  assert.deepEqual(built.body, { customer_name: 'A사', lines: [{ calculation_id: 12, gpu_count: 16, months: 1, unit_price_krw: 14000 }, { calculation_id: 12, gpu_count: 16, unit_price_krw: 14000 }] });
});

test('범위를 벗어난 품목 칸과 지난 유효기간은 칸별 오류로 막는다', () => {
  const built = buildQuote(emptyDraft({ validUntil: '2026-12-06', lines: [line({ calculationId: '', gpuCount: '100001', months: '121', unitPrice: '0.001' })] }), '2026-12-07');
  assert.equal(built.valid, false);
  assert.ok(built.errors.valid_until);
  assert.deepEqual(Object.keys(built.lineErrors[0]).sort(), ['calculation_id', 'gpu_count', 'months', 'unit_price_krw']);
  assert.ok(buildQuote(emptyDraft({ lines: Array.from({ length: 21 }, () => line()) })).errors.lines);
});

test('수정은 바뀐 칸만 보내고, 비운 칸은 null, 그대로인 품목은 빼고 보낸다', () => {
  const draft = draftFromQuote(saved);
  assert.equal(buildPatch(saved, draft, { today: '2026-12-07' }).empty, true);
  const patch = buildPatch(saved, { ...draft, customerName: '', note: ' 월말 정산 ' }, { today: '2026-12-07' });
  assert.deepEqual(patch.body, { customer_name: null, note: '월말 정산' });
  const withLine = buildPatch(saved, { ...draft, lines: [{ ...draft.lines[0], unitPrice: '15000' }] }, { today: '2026-12-07' });
  assert.deepEqual(withLine.body, { lines: [{ calculation_id: 12, gpu_count: 16, months: 1, unit_price_krw: 15000 }] });
});

test('지난 유효기간을 그대로 두면 통과하고, 고친 값만 오늘 이후인지 본다', () => {
  const draft = draftFromQuote(saved);
  assert.equal(buildPatch(saved, draft, { today: '2026-12-07' }).valid, true);
  assert.equal(buildPatch(saved, { ...draft, validUntil: '2026-12-05' }, { today: '2026-12-07' }).valid, false);
  assert.deepEqual(buildPatch(saved, { ...draft, validUntil: '' }, { today: '2026-12-07' }).body, { valid_until: null });
});


test('BE 칸 오류 경로를 입력 칸과 품목 칸으로 나눈다', () => {
  const mapped = mapQuoteErrors([{ field: 'lines[1].unit_price_krw', reason: '0보다 커야 합니다.' }, { field: 'valid_until', reason: '지났습니다.' }, { reason: '견적을 보낼 수 없습니다.' }, null]);
  assert.deepEqual(mapped, { errors: { valid_until: '지났습니다.' }, lineErrors: { 1: { unit_price_krw: '0보다 커야 합니다.' } }, general: ['견적을 보낼 수 없습니다.'] });
});

test('단가 칸 채우기는 둘째 자리 올림, 기한 지남은 열린 견적만', () => {
  assert.equal(priceInput(14000.123), '14000.13');
  assert.equal(priceInput(14000), '14000');
  assert.equal(priceInput(null), '');
  assert.equal(isExpired({ status: 'sent', valid_until: '2026-12-06' }, '2026-12-07'), true);
  assert.equal(isExpired({ status: 'draft', valid_until: '2026-12-07' }, '2026-12-07'), false);
});

test('큰 금액 줄임과 시장 띠 축', () => {
  assert.equal(krwCompact(123456789), '1.23억원');
  assert.equal(krwCompact(-25000), '−3만원');
  assert.equal(bandScale(null), null);
  const scale = bandScale({ min: 10000, p25: 11000, median: 12000, p75: 13000, max: 14000 }, [9000]);
  assert.ok(scale.at(9000) > 0 && scale.at(14000) < 100);
  assert.equal(scale.at(null), null);
});


test('원가 기록 A에서 B로 바꾸면 자동 단가도 B로 갱신한다', () => {
 const a = pickQuoteCalculation(emptyLine(), '1', {selected_price_krw:100});
 const b = pickQuoteCalculation(a, '2', {selected_price_krw:200,recommended_price_krw:300});
 assert.equal(b.calculationId,'2'); assert.equal(b.unitPrice,'200'); assert.equal(b.unitPriceEdited,false);
 assert.equal(buildQuote(emptyDraft({lines:[{...b,gpuCount:'1'}]})).body.lines[0].unit_price_krw,200);
});
test('기록 변경은 직접 수정한 단가를 유지하고 빈칸은 새 권장 단가로 채운다', () => {
 const manual = emptyLine({unitPrice:'150',unitPriceEdited:true});
 assert.equal(pickQuoteCalculation(manual,'2',{recommended_price_krw:300}).unitPrice,'150');
 const blank = pickQuoteCalculation({...manual,unitPrice:''},'2',{selected_price_krw:null,recommended_price_krw:300.123});
 assert.equal(blank.unitPrice,'300.13'); assert.equal(blank.unitPriceEdited,false);
});
test('품목별 직접 수정 상태가 독립적이고 저장 견적의 단가는 보존한다', () => {
 const restored=draftFromQuote(saved).lines[0];
 assert.equal(restored.unitPriceEdited,true);
 assert.equal(pickQuoteCalculation(restored,'2',{selected_price_krw:200}).unitPrice,'14000');
 assert.equal(pickQuoteCalculation(emptyLine({unitPrice:'100'}),'2',{selected_price_krw:200}).unitPrice,'200');
});
test('새 기록에 단가가 없거나 기록 선택을 해제하면 이전 자동 단가는 지운다', () => {
 const a=emptyLine({calculationId:'1',unitPrice:'100'});
 assert.equal(pickQuoteCalculation(a,'2',{}).unitPrice,'');
 assert.equal(pickQuoteCalculation(a,'',undefined).unitPrice,'');
 assert.equal(pickQuoteCalculation(a,'2',{selected_price_krw:0,recommended_price_krw:300}).unitPrice,'0');
});

// 2026-12-11 | AI #115 견적 품목 단가 수정 연결.
const record = { calculation_id: 12, gpu_model: 'B300', cost_per_gpu_hour_krw: 5500.25 };

test('고른 품목 → quote_line 입력: 쉼표·빈 기간을 정리하고, 원가 기록과 안 맞거나 입력이 틀리면 보내지 않는다', () => {
  assert.deepEqual(quoteLineForAgent({ draftId: 4, lineNo: 1, line: line({ months: '' }), record }),
    { draft_id: '4', line_no: 1, model: 'B300', gpu_count: 16, contract_months: 1, unit_price_krw: 14000, unit_cost_krw: 5500.25 });
  assert.equal(quoteLineForAgent({ draftId: 4, lineNo: 1, line: line({ calculationId: '13' }), record }), null);
  assert.equal(quoteLineForAgent({ draftId: 4, lineNo: 1, line: line({ unitPrice: '14000.555' }), record }), null);
  assert.equal(quoteLineForAgent({ draftId: null, lineNo: 1, line: line(), record }), null);
  assert.equal(Object.hasOwn(quoteLineForAgent({ draftId: 'create-1', lineNo: 1, line: line(), record: { ...record, cost_per_gpu_hour_krw: null } }), 'unit_cost_krw'), false);
});

test('AI 편집 명령은 원화 단가만 저장 전 품목에 넣고, USD·소수 셋째 자리는 거절한다', () => {
  const next = applyQuoteLineEdit(line({ unitPriceEdited: false }), { unitPrice: { amount: 7761.5, currency: 'KRW' } });
  assert.equal(next.unitPrice, '7761.5');
  assert.equal(next.unitPriceEdited, true);
  assert.equal(next.gpuCount, '16', '보내지 않은 칸은 그대로');
  assert.deepEqual(buildLine(next).errors, {});
  assert.throws(() => applyQuoteLineEdit(line(), { unitPrice: { amount: 3.39, currency: 'USD' } }), /원화/);
  assert.throws(() => applyQuoteLineEdit(line(), { unitPrice: { amount: 7761.555, currency: 'KRW' } }), /둘째 자리/);
});

test('지금과 다른 GPU 수·기간이 오면 단가도 넣지 않고 직접 고치도록 안내한다', () => {
  const price = { amount: 7000, currency: 'KRW' };
  assert.equal(applyQuoteLineEdit(line({ months: '' }), { gpuCount: 16, contractMonths: 1, unitPrice: price }).unitPrice, '7000', '지금과 같은 값은 그대로 받는다');
  assert.throws(() => applyQuoteLineEdit(line(), { gpuCount: 8, unitPrice: price }), /단가만/);
  assert.throws(() => applyQuoteLineEdit(line(), { contractMonths: 12, unitPrice: price }), /단가만/);
  assert.throws(() => applyQuoteLineEdit(line(), { gpuCount: 8, contractMonths: 12 }), /단가만/);
  assert.throws(() => applyQuoteLineEdit(line(), { gpuCount: 16 }), /바꿀 단가가 없어/);
});

test('AI 수정 대상: 품목이 하나면 자동으로 고르고, 여럿이면 사용자가 고른 품목만 쓴다', () => {
  const first = line(), second = line({ calculationId: '13' });
  assert.equal(aiTargetIndex([first], null), 0);
  assert.equal(aiTargetIndex([first], 'gone'), 0, '하나 남으면 예전 선택과 상관없이 그 품목');
  assert.equal(aiTargetIndex([first, second], null), -1, '여럿인데 고르지 않았으면 대상 없음');
  assert.equal(aiTargetIndex([first, second], second.key), 1);
  assert.equal(aiTargetIndex([first, second], 'gone'), -1, '고른 품목을 뺐으면 대상 없음');
  assert.equal(aiTargetIndex([], null), -1);
});
