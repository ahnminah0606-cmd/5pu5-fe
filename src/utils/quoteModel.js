// 2026-12-04 | 견적 화면의 요청 본문, 입력 검증, 표시 문구. 금액과 이익률은 BE 응답 값을 그대로 쓰고 다시 계산하지 않는다.
// 2026-12-07 | BE PR #118 계약(QUOTE-001~005)에 맞춘다. 품목은 원가 기록, GPU 수, 기간(개월), 단가 네 칸이다.
// 상태는 초안과 보냄 두 가지다. 보낸 견적은 더 바꾸지 않는다(BE PR #118 19bb461).
export const statusLabels = { draft: '초안', sent: '보냄' };
export const statusActionLabels = { sent: '보냄으로 표시' };
export const limits = { title: 100, customerName: 100, note: 1000, lines: 20, gpuCount: 100000, months: 120 };

const finite = value => typeof value === 'number' && Number.isFinite(value);
export function krw(value, digits = 0) {
  return finite(value) ? `${value.toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: digits })}원` : '—';
}
// 월, 전체 금액처럼 큰 값은 억, 만 단위로 줄여 보여 주고 정확한 값은 title로 남긴다.
export function krwCompact(value) {
  if (!finite(value)) return '—';
  const sign = value < 0 ? '−' : '', abs = Math.abs(value);
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}억원`;
  if (abs >= 1e4) return `${sign}${Math.round(abs / 1e4).toLocaleString('ko-KR')}만원`;
  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}원`;
}
export function rate(value, digits = 1) { return finite(value) ? `${(value * 100).toFixed(digits)}%` : '—'; }
const kstDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
export function todayKst(now = new Date()) { return kstDate.format(now); }
export function dateTimeKst(iso) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return '—';
  return new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
// 유효기간(한국 날짜, 이날까지 유효)이 지난 열린 견적. BE는 보낼 때만 막으므로 화면은 미리 알려 주기만 한다.
export function isExpired(quote, today = todayKst()) {
  return !!quote?.valid_until && quote.valid_until < today && ['draft', 'sent'].includes(quote.status);
}

let lineSeq = 0;
export function emptyLine(patch = {}) {
  lineSeq += 1;
  return { key: `line-${Date.now().toString(36)}-${lineSeq}`, calculationId: '', gpuCount: '', months: '1', unitPrice: '', unitPriceEdited: false, ...patch };
}
export function emptyDraft(patch = {}) {
  return { title: '', customerName: '', validUntil: '', note: '', lines: [], ...patch };
}
export function draftFromQuote(quote) {
  return emptyDraft({ title: quote.title || '', customerName: quote.customer_name || '', validUntil: quote.valid_until || '', note: quote.note || '',
    lines: quote.lines.map(line => emptyLine({ calculationId: String(line.calculation.calculation_id), gpuCount: String(line.gpu_count),
      months: String(line.months), unitPrice: String(line.unit_price_krw), unitPriceEdited: true })) });
}
// 원가 기록의 판매가는 소수가 길 수 있다. 단가 칸은 소수 둘째 자리까지라 올림해서 채운다(권장 판매가 아래로 내려가지 않게).
export function priceInput(value) { return finite(value) ? String(Math.ceil(value * 100 - 1e-9) / 100) : ''; }

export function pickQuoteCalculation(line, calculationId, record) {
  if (line.unitPriceEdited && String(line.unitPrice ?? '').trim()) return { ...line, calculationId };
  return { ...line, calculationId, unitPrice: priceInput(record?.selected_price_krw ?? record?.recommended_price_krw), unitPriceEdited: false };
}


const plain = value => String(value ?? '').replaceAll(',', '').trim();
const decimal = (value, digits) => new RegExp(`^\\d{1,15}(?:\\.\\d{1,${digits}})?$`).test(value);
const wholeIn = (value, min, max) => /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max;

// 품목 하나를 요청 필드로 바꾼다. 기간을 비우면 보내지 않아 BE 기본값(1개월)을 쓴다.
export function buildLine(line) {
  const errors = {}, body = {};
  const id = plain(line.calculationId);
  if (!/^\d+$/.test(id) || Number(id) <= 0) errors.calculation_id = '원가 기록을 골라 주세요.'; else body.calculation_id = Number(id);
  const count = plain(line.gpuCount);
  if (!wholeIn(count, 1, limits.gpuCount)) errors.gpu_count = 'GPU 수는 1에서 100,000 사이 정수로 넣어 주세요.'; else body.gpu_count = Number(count);
  const months = plain(line.months);
  if (months !== '') { if (!wholeIn(months, 1, limits.months)) errors.months = '기간은 1에서 120개월 사이로 넣어 주세요.'; else body.months = Number(months); }
  const price = plain(line.unitPrice);
  if (!decimal(price, 2) || Number(price) <= 0) errors.unit_price_krw = '단가는 0보다 큰 금액(소수 둘째 자리까지)으로 넣어 주세요.'; else body.unit_price_krw = Number(price);
  return { body, errors };
}

// 2026-12-11 | AI #115(ai #118 배포) 견적 품목 단가 수정 연결. AI docs/fe-workspace-handoff.md "열린 견적의 특정 품목 수정".
// 편집기에서 고른 품목 하나 → 채팅 view_context.quote_line 입력. 형식이 아직 틀린 칸이 있거나 원가 기록을 모르면 null(보내지 않음).
// 원가 기록 목록(COST 요약)에는 목표 이익률이 없어 target_margin_percent는 싣지 않는다. AI는 이때 BE에 저장된 적용 목표를 쓴다.
export function quoteLineForAgent({ draftId, lineNo, line, record }) {
  if (!draftId || !line || !record || String(record.calculation_id) !== plain(line.calculationId)) return null;
  const count = plain(line.gpuCount), months = plain(line.months) || '1', price = plain(line.unitPrice);
  if (!wholeIn(count, 1, limits.gpuCount) || !wholeIn(months, 1, limits.months) || !decimal(price, 2) || Number(price) <= 0) return null;
  return { draft_id: String(draftId), line_no: lineNo, model: record.gpu_model, gpu_count: Number(count), contract_months: Number(months),
    unit_price_krw: Number(price), ...(finite(record.cost_per_gpu_hour_krw) && record.cost_per_gpu_hour_krw >= 0 ? { unit_cost_krw: record.cost_per_gpu_hour_krw } : {}) };
}

// AI edit_quote_draft(정리된 동작)의 단가만 품목 입력에 넣는다. 저장은 하지 않는다(저장과 발송은 사용자가 정한다).
// 2026-12-11 | FE 리뷰: AI는 단가만 바꾼다. 지금과 다른 GPU 수·기간이 오면 아무것도 넣지 않고 직접 고치도록 안내한다.
// 폼 단가는 원화 소수 둘째 자리까지라 KRW만 받는다. USD는 원가 기록 요약에 환율이 없어 환산하지 않고 거절한다.
export function applyQuoteLineEdit(line, { gpuCount, contractMonths, unitPrice } = {}) {
  const count = Number(plain(line.gpuCount)), months = Number(plain(line.months) || '1');
  if ((gpuCount != null && gpuCount !== count) || (contractMonths != null && contractMonths !== months)) {
    throw new Error('AI는 단가만 바꿀 수 있어요. GPU 수와 기간은 직접 고쳐 주세요.');
  }
  if (!unitPrice) throw new Error('바꿀 단가가 없어 그대로 두었어요.');
  if (unitPrice.currency !== 'KRW') throw new Error('견적 폼 단가는 원화로만 바꿀 수 있어요.');
  const cents = Math.round(unitPrice.amount * 100);
  if (cents <= 0 || Math.abs(unitPrice.amount * 100 - cents) > 1e-6) throw new Error('견적 단가는 소수 둘째 자리까지만 넣을 수 있어요.');
  return { ...line, unitPrice: String(cents / 100), unitPriceEdited: true };
}

// 2026-12-11 | AI 수정 대상 품목의 위치. 품목이 하나면 그 품목을 자동으로 고르고, 여럿이면 사용자가 고른 품목만 쓴다(없으면 -1).
export function aiTargetIndex(lines, targetKey) {
  if (lines.length === 1) return 0;
  return targetKey == null ? -1 : lines.findIndex(line => line.key === targetKey);
}

function textField(value, limit, label, errors, field) {
  const text = String(value ?? '').trim();
  if (text.length > limit) errors[field] = `${label}은 ${limit.toLocaleString('ko-KR')}자 이하로 넣어 주세요.`;
  return text;
}

// 만들기 요청(QUOTE-001). 비운 선택 칸은 보내지 않는다(제목은 BE가 만든 시각으로 붙임).
export function buildQuote(draft, today = todayKst()) {
  const errors = {}, lineErrors = {}, body = {};
  const title = textField(draft.title, limits.title, '제목', errors, 'title'); if (title) body.title = title;
  const customer = textField(draft.customerName, limits.customerName, '고객 이름', errors, 'customer_name'); if (customer) body.customer_name = customer;
  if (draft.validUntil) { if (draft.validUntil < today) errors.valid_until = '유효기간은 오늘(한국 날짜)부터 고를 수 있어요.'; else body.valid_until = draft.validUntil; }
  const note = textField(draft.note, limits.note, '조건과 메모', errors, 'note'); if (note) body.note = note;
  const lines = draft.lines || [];
  if (lines.length > limits.lines) errors.lines = '품목은 20개까지 넣을 수 있어요.';
  body.lines = lines.map((line, index) => {
    const built = buildLine(line);
    if (Object.keys(built.errors).length) lineErrors[index] = built.errors;
    return built.body;
  });
  return { body, errors, lineErrors, valid: !Object.keys(errors).length && !Object.keys(lineErrors).length };
}

// 저장된 품목과 입력을 같은 칸 순서로 맞춰 비교한다. 기간을 비운 입력은 BE 기본값 1개월로 본다.
const lineKey = line => [line.calculation_id, line.gpu_count, line.months ?? 1, line.unit_price_krw];
const savedLines = quote => quote.lines.map(line => lineKey({ ...line, calculation_id: line.calculation.calculation_id }));

// 수정 요청(QUOTE-004, JSON Merge Patch). 바뀐 칸만 보내고 비운 칸은 null로 지운다(제목은 null이면 BE가 다시 붙임).
// 내용은 초안일 때만 고칠 수 있어서 상태는 싣지 않는다. 상태 변경은 상세의 상태 버튼이 따로 보낸다.
export function buildPatch(quote, draft, { today = todayKst() } = {}) {
  const built = buildQuote(draft, today);
  const errors = { ...built.errors }, body = {};
  const changed = (next, previous) => (next || null) !== (previous ?? null);
  if (changed(String(draft.title ?? '').trim(), quote.title)) body.title = String(draft.title ?? '').trim() || null;
  if (changed(String(draft.customerName ?? '').trim(), quote.customer_name)) body.customer_name = String(draft.customerName ?? '').trim() || null;
  if (changed(draft.validUntil, quote.valid_until)) body.valid_until = draft.validUntil || null;
  // 지난 유효기간을 그대로 두면 오류로 보지 않는다. 고친 값만 오늘 이후인지 확인한다.
  else delete errors.valid_until;
  if (changed(String(draft.note ?? '').trim(), quote.note)) body.note = String(draft.note ?? '').trim() || null;
  if (JSON.stringify(built.body.lines.map(lineKey)) !== JSON.stringify(savedLines(quote))) body.lines = built.body.lines;
  const valid = !Object.keys(errors).length && !Object.keys(built.lineErrors).length;
  return { body, errors, lineErrors: built.lineErrors, valid, empty: !Object.keys(body).length };
}

// BE의 error.details[].field 경로(lines[0].gpu_count 등)를 입력 칸에 다시 붙인다.
export function mapQuoteErrors(details = []) {
  const errors = {}, lineErrors = {}, general = [];
  for (const item of details) {
    if (!item || typeof item.reason !== 'string') continue;
    const field = String(item.field || '');
    const line = field.match(/^lines\[(\d+)\]\.([a-z_]+)/);
    if (line) { const index = Number(line[1]); lineErrors[index] = { ...lineErrors[index], [line[2]]: lineErrors[index]?.[line[2]] ? `${lineErrors[index][line[2]]} ${item.reason}` : item.reason }; }
    else if (field) errors[field] = errors[field] ? `${errors[field]} ${item.reason}` : item.reason;
    else general.push(item.reason);
  }
  return { errors, lineErrors, general };
}

// 시장 띠: 원가 기록 저장 때의 원화 시장 다섯 값과 표식이 모두 들어가도록 축을 잡는다.
export function bandScale(prices, markers = []) {
  if (!prices || ![prices.min, prices.max].every(finite)) return null;
  const values = [prices.min, prices.p25, prices.median, prices.p75, prices.max, ...markers].filter(finite);
  const low = Math.min(...values), high = Math.max(...values);
  const pad = (high - low) * .08 || Math.max(high * .1, 1);
  const start = Math.max(0, low - pad), end = high + pad;
  return { start, end, at: value => finite(value) ? Math.max(0, Math.min(100, (value - start) / (end - start) * 100)) : null };
}
