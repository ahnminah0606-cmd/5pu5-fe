// # 2026-11-24 | 브라우저 전용 입력 보조. 파일 전송·COST/OFFER 호출·원가 계산은 하지 않는다.
export const MAX_INVOICE_BYTES = 5 * 1024 * 1024;
export const INVOICE_PARSER_VERSION = '5pus-browser-invoice/2.1.0';
const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[\s·ㆍ/()（）_\-:]/g, '');
const labelHeaders = ['과금분류', '구분', '비용구분', '분류', '월운영비항목', '비용항목', '항목', '내역', '서비스명'];
const amountHeaders = new Set(['금액', '금액원', '금액krw', '청구금액', '청구금액원', '공급가액', '공급가액원', '월비용', '월요금']);
const unitHeaders = new Set(['단위', '통화', '화폐']);
const aliases = {
  facility: ['상면·전력·냉각', '상면/전력/냉각', '상면', '상면비', '전력', '전력비', '냉각', '냉각비'],
  network: ['네트워크·상호연결', '네트워크', '네트워크비', '네트워크 요금', '회선비'],
  operations: ['운영·부가서비스', '운영/부가서비스', '운영비', '부가서비스', '부가서비스비'],
  usage: ['종량제·초과사용', '종량·초과 요금', '종량/초과', '종량 요금', '초과 요금', '종량', '초과'],
};
const manualLabels = new Set(['운영인건비', '인건비', '소프트웨어·라이선스', '소프트웨어', '라이선스', '라이선스비', '유지보수·기술지원', '유지보수', '유지보수비', '기술지원', '기술지원비'].map(normalize));
const hoursLabels = new Set(['월 시간', '청구 시간', '월 청구 시간', '월 사용 시간', 'billing_hours'].map(normalize));
const daysLabels = new Set(['청구 일수', '청구일', '이용 일수', '과금 일수', 'billing_days'].map(normalize));
const fieldByLabel = new Map(Object.entries(aliases).flatMap(([key, labels]) => labels.map(label => [normalize(label), key])));
const excluded = /부가세|부가가치세|vat|nrc|sla|크레딧|일회성|설치비|보증금/;
const totals = /합계|소계|총계|총청구금액|공급가액|정기월비용/;

export class CostInvoiceError extends Error {
  constructor(message) { super(message); this.name = 'CostInvoiceError'; }
}

// 수식은 실행하지 않는다. 엑셀에 저장된 계산 결과만 읽는다.
function scalar(value) {
  if (!value || typeof value !== 'object') return value;
  if ('formula' in value || 'sharedFormula' in value) return value.result;
  if (Array.isArray(value.richText)) return value.richText.map(part => part.text).join('');
  return undefined;
}

function cellValue(cell) {
  const raw = cell.value;
  return raw && typeof raw === 'object' && ('formula' in raw || 'sharedFormula' in raw) ? cell.result : scalar(raw);
}

function invoiceHours(sheet) {
  const hours = [], days = [];
  let header;
  sheet.eachRow(row => {
    header = headerFor(row) || header;
    row.eachCell(cell => {
      const label = normalize(scalar(cell.value));
      const isHours = hoursLabels.has(label);
      if (!isHours && !daysLabels.has(label)) return;
      const valueCell = header && header.label === cell.col ? row.getCell(header.amount) : row.getCell(cell.col + 1);
      if ((valueCell.value === null || valueCell.value === undefined || valueCell.value === '') && !valueCell.formula) return;
      const raw = cellValue(valueCell);
      const text = typeof raw === 'string' ? raw.trim().replace(isHours ? /\s*(시간|hours?|h)$/i : /\s*(일|days?)$/i, '').trim() : raw;
      const value = typeof text === 'number' || (typeof text === 'string' && /^\d+(?:\.\d{1,2})?$/.test(text)) ? Number(text) : NaN;
      const unit = header && header.label === cell.col && header.unit ? normalize(scalar(row.getCell(header.unit).value)) : '';
      const units = isHours ? ['', '시간', '시간월', 'h', 'hour', 'hours'] : ['', '일', 'day', 'days'];
      const originalHours = isHours ? value : value * 24;
      if (!units.includes(unit) || !Number.isFinite(originalHours) || originalHours <= 0 || originalHours >= 1000000
        || Math.abs(originalHours * 100 - Math.round(originalHours * 100)) > 1e-7 || (!isHours && !Number.isInteger(value))) {
        throw new CostInvoiceError(`${sheet.name} ${row.number}행: ${isHours ? '월 시간은 0보다 큰 숫자로, 소수 둘째 자리까지' : '청구 일수는 0보다 큰 정수로'} 입력해 주세요.`);
      }
      (isHours ? hours : days).push(value);
    });
  });
  const chosen = hours.length ? hours : days;
  if (new Set(chosen).size > 1) throw new CostInvoiceError('청구서의 월 시간 또는 청구 일수가 여러 값이에요. 한 청구 기간만 남겨 주세요.');
  return hours.length ? { hours: hours[0], source: 'invoice_hours' }
    : days.length ? { hours: days[0] * 24, source: 'days_x24' }
      : { hours: 720, source: 'default_720' };
}

// 비용 표에 시간이 없을 때만 다른 보이는 시트를 순서대로 확인한다.
function invoiceHoursInWorkbook(workbook, costSheetName) {
  const own = invoiceHours(workbook.getWorksheet(costSheetName));
  if (own.source !== 'default_720') return own;
  for (const sheet of workbook.worksheets) {
    if (sheet.state !== 'visible' || sheet.name === costSheetName) continue;
    const found = invoiceHours(sheet);
    if (found.source !== 'default_720') return found;
  }
  return own;
}

function amountInCents(cell, unit) {
  const raw = cell.value;
  // ExcelJS의 value 복사본은 수식 결과 0을 생략할 수 있어 공식 result getter로 읽는다.
  const value = raw && typeof raw === 'object' && ('formula' in raw || 'sharedFormula' in raw) ? cell.result : scalar(raw);
  if (unit && !['원', '원월', 'krw', 'krw월'].includes(normalize(unit))) return null;
  if (/\$|€|£|¥|usd|eur|천원|만원/i.test(String(cell.numFmt || ''))) return null;
  let amount = value;
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/^(?:₩|KRW)\s*/i, '').replace(/\s*원$/, '').trim();
    if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(cleaned)) return null;
    amount = Number(cleaned.replaceAll(',', ''));
  }
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return null;
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || Math.abs(cents / 100 - amount) > 1e-7) return null;
  return cents;
}

function headerFor(row) {
  const cells = [];
  row.eachCell(cell => cells.push({ column: cell.col, text: normalize(scalar(cell.value)) }));
  const label = labelHeaders.map(text => cells.find(cell => cell.text === text)).find(Boolean);
  const amounts = cells.filter(cell => amountHeaders.has(cell.text));
  if (!label || !amounts.length) return null;
  if (amounts.length !== 1) throw new CostInvoiceError('금액 열이 여러 개예요. 가져올 원화 금액 열 하나만 남겨 주세요.');
  return { label: label.column, amount: amounts[0].column, unit: cells.find(cell => unitHeaders.has(cell.text))?.column };
}

export function parseCostInvoiceWorkbook(workbook) {
  const tables = [];
  for (const sheet of workbook.worksheets) {
    if (sheet.state !== 'visible') continue;
    if (sheet.rowCount > 10000 || sheet.columnCount > 100) throw new CostInvoiceError('표가 너무 커요. 비용 항목과 금액만 남겨 다시 선택해 주세요.');
    let table;
    sheet.eachRow(row => {
      const header = headerFor(row);
      if (header) {
        table = { header, sums: new Map(), warnings: [], sheetName: sheet.name };
        tables.push(table);
        return;
      }
      if (!table) return;
      const label = normalize(scalar(row.getCell(table.header.label).value));
      if (!label) return;
      if (hoursLabels.has(label) || daysLabels.has(label)) return;
      // 소계·총계를 다시 더하지 않는다. 전체 합계 뒤의 GPU 조건 등은 비용 표가 아니다.
      if (totals.test(label)) {
        if (['합계', '총계', '총합계', '월운영비합계', '청구합계', '총청구금액'].includes(label)) table = undefined;
        return;
      }
      const cell = row.getCell(table.header.amount);
      if (cell.isMerged && cell.master.address !== cell.address) return;
      const location = `${sheet.name} ${row.number}행`;
      if (excluded.test(label)) {
        table.warnings.push(`${location}: ${scalar(row.getCell(table.header.label).value)} 항목은 자동 입력에서 제외했어요.`);
        return;
      }
      const key = fieldByLabel.get(label);
      if (!key) {
        if (cell.value !== null && cell.value !== undefined && cell.value !== '') table.warnings.push(manualLabels.has(label)
          ? `${location}: 추가 운영비는 자동 입력하지 않아요. 직접 입력해 주세요.`
          : `${location}: 구분하지 못한 항목을 직접 확인해 주세요.`);
        return;
      }
      const unit = table.header.unit ? scalar(row.getCell(table.header.unit).value) : undefined;
      const amount = amountInCents(cell, unit);
      if (amount === null) throw new CostInvoiceError(`${location}: 금액을 확인해 주세요. 원화 숫자나 계산 결과가 저장된 수식만 읽을 수 있어요.`);
      const sum = (table.sums.get(key) ?? 0) + amount;
      if (!Number.isSafeInteger(sum)) throw new CostInvoiceError(`${location}: 금액이 너무 커요. 단위와 숫자를 확인해 주세요.`);
      table.sums.set(key, sum);
    });
  }
  const recognized = tables.filter(table => table.sums.size);
  if (recognized.length > 1) throw new CostInvoiceError('비용 표가 여러 개예요. 사용할 표 하나만 남겨 다시 선택해 주세요.');
  if (!recognized.length) throw new CostInvoiceError('비용 항목을 찾지 못했어요. ‘항목’과 ‘금액’ 열이 있는 원화 비용 표를 선택해 주세요.');
  const table = recognized[0];
  const billing = invoiceHoursInWorkbook(workbook, table.sheetName);
  if (billing.source === 'default_720') table.warnings.push('엑셀에 월 시간·청구 일수가 없어 720시간을 넣었어요. 청구 기간에 맞게 확인해 주세요.');
  if (billing.hours > 744) table.warnings.push('엑셀의 월 시간이 744시간을 넘어요. 원본은 보관하며, 계산에 쓸 월 시간은 청구 기간에 맞게 수정해 주세요.');
  const warnings = table.warnings.slice(0, 499).map(text => text.length > 300 ? `${text.slice(0, 299)}…` : text);
  if (table.warnings.length > 499) warnings.push(`경고가 많아 앞의 499개만 표시해요. 남은 ${table.warnings.length - 499}개 항목도 원본 파일에서 확인해 주세요.`);
  return {
    values: { ...Object.fromEntries([...table.sums].map(([key, cents]) => [key, String(cents / 100)])), billingHours: String(billing.hours) },
    warnings,
    sheetName: table.sheetName,
    billingHoursSource: billing.source,
  };
}

// 일부 엑셀 생성기는 SpreadsheetML 태그에 x: 같은 접두사를 붙인다.
// ExcelJS가 읽지 못할 때만 같은 네임스페이스의 태그 표기를 메모리에서 정규화한다.
// 셀 값·수식·통화는 바꾸지 않으며 원본 파일도 수정하지 않는다.
async function compatibleWorkbookBytes(bytes) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(bytes);
  let changed = false;
  const entries = zip.file(/^xl\/(?:workbook|styles|sharedStrings|worksheets\/[^/]+)\.xml$/);
  const namespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  for (const entry of entries) {
    let xml = await entry.async('string');
    if (xml.length > 5 * 1024 * 1024) throw new Error('oversized xml');
    const declarations = [...xml.matchAll(/xmlns:([A-Za-z_][\w.-]*)=(["'])http:\/\/schemas\.openxmlformats\.org\/spreadsheetml\/2006\/main\2/g)];
    if (!declarations.length) continue;
    for (const [declaration, prefix] of declarations) {
      const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      xml = xml.replace(new RegExp(`(<\\/?)${escaped}:([\\w.-]+)(?=[\\s/>])`, 'g'), '$1$2');
      xml = xml.replace(declaration, `xmlns="${namespace}"`);
    }
    zip.file(entry.name, xml);
    changed = true;
  }
  if (!changed) throw new Error('unsupported workbook');
  return zip.generateAsync({ type: 'uint8array' });
}

export async function readCostInvoice(file) {
  if (!file || !/\.xlsx$/i.test(file.name)) throw new CostInvoiceError('.xlsx 엑셀 파일을 선택해 주세요.');
  if (!file.size || file.size > MAX_INVOICE_BYTES) throw new CostInvoiceError('비어 있지 않은 5MB 이하의 엑셀 파일을 선택해 주세요.');
  const { default: ExcelJS } = await import('exceljs');
  let workbook = new ExcelJS.Workbook();
  let bytes;
  try {
    bytes = await file.arrayBuffer();
    try { await workbook.xlsx.load(bytes); }
    catch {
      const compatible = await compatibleWorkbookBytes(bytes);
      workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(compatible);
    }
  } catch { throw new CostInvoiceError('엑셀 파일을 읽지 못했어요. 암호를 해제하고 .xlsx로 다시 저장해 주세요.'); }
  const result = parseCostInvoiceWorkbook(workbook);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const file_sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const bill = Object.freeze({
    file_name: file.name, file_sha256, parser_version: INVOICE_PARSER_VERSION,
    ...Object.fromEntries(['facility', 'network', 'operations', 'usage'].map(key => [`${key}_krw`, key in result.values ? Number(result.values[key]) : null])),
    billing_hours: Number(result.values.billingHours), billing_hours_source: result.billingHoursSource,
    warnings: Object.freeze([...result.warnings]),
    parsed_json: Object.freeze({ sheet_name: result.sheetName }),
  });
  return { ...result, bill };
}
