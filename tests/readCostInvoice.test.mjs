import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { createHash } from 'node:crypto';
import { readCostInvoice, parseCostInvoiceWorkbook, MAX_INVOICE_BYTES } from '../src/services/readCostInvoice.js';
import { createCostDraft, monthlyCostTotal } from '../src/utils/costDraft.js';

function table(rows, headers = ['항목', '금액', '단위']) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('청구서');
  sheet.addRow(headers);
  sheet.addRows(rows);
  return { book, sheet };
}
async function fileFor(book, name = '청구서.xlsx') {
  const bytes = await book.xlsx.writeBuffer();
  return { name, size: bytes.byteLength, arrayBuffer: async () => bytes };
}

test('실제 XLSX는 구분 4개·월 시간만 채우고 추가 운영비·합계·GPU 취득가는 제외', async () => {
  const { book, sheet } = table([
    ['상면·전력·냉각', 18000000, '원/월'], ['네트워크', 1200000, '원/월'],
    ['운영·부가서비스', 2000000, '원/월'], ['종량·초과 요금', 640000, '원/월'],
    ['운영인건비', 2500000, '원/월'], ['소프트웨어·라이선스', 600000, '원/월'],
    ['유지보수·기술지원', 400000, '원/월'], ['월 운영비 합계', { formula: 'SUM(B2:B8)', result: 25340000 }, '원/월'],
    ['GPU 1장 취득가', 40000000, '원/장'],
  ], ['월 운영비 항목', '금액', '단위']);
  sheet.getCell('B2').numFmt = '#,##0';
  const result = await readCostInvoice(await fileFor(book));
  assert.equal(result.sheetName, '청구서');
  assert.equal(Object.keys(result.values).length, 5);
  assert.equal(monthlyCostTotal({ ...createCostDraft(), ...result.values }), 21840000);
  assert.equal(result.warnings.length, 4);
  assert.equal('labor' in result.values, false);
  assert.equal(result.values.billingHours, '720');
  assert.equal(result.bill.billing_hours_source, 'default_720');
  assert.equal('purchasePrice' in result.values, false);
});

test('열 순서·띄어쓰기·원화 텍스트·0원을 처리하고 같은 분류의 행은 합산', () => {
  const { book } = table([
    ['₩ 1,000.15', '원', '상 면 비'], ['KRW 2,000.25', 'KRW', '전력비'],
    [0, '원/월', '냉각비'], ['0원', '원', '네트워크'],
  ], ['금액 (원)', '단위', '항목']);
  assert.deepEqual(parseCostInvoiceWorkbook(book).values, { facility: '3000.4', network: '0', billingHours: '720' });
});

test('수식은 저장된 계산 결과만 읽고 리치 텍스트 항목을 인식', () => {
  const { book } = table([[{ richText: [{ text: '네트' }, { text: '워크' }] }, { formula: '10+20', result: 30 }, '원']]);
  assert.equal(parseCostInvoiceWorkbook(book).values.network, '30');
});

test('표준 네임스페이스에 접두사가 있는 XLSX도 셀 값과 계산 결과를 그대로 읽음', async () => {
  const { book } = table([['네트워크', { formula: '10+20', result: 30 }, '원'], ['상면비', 100, '원']]);
  const file = await fileFor(book);
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  for (const entry of zip.file(/^xl\/(?:workbook|styles|sharedStrings|worksheets\/[^/]+)\.xml$/)) {
    const original = await entry.async('string');
    const xml = original.replace('xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"')
      .replace(/<(\/?)([A-Za-z][\w.-]*)(?=[\s/>])/g, '<$1x:$2');
    zip.file(entry.name, xml);
  }
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const result = await readCostInvoice({ name: 'prefixed.xlsx', size: bytes.byteLength, arrayBuffer: async () => bytes });
  assert.deepEqual(result.values, { network: '30', facility: '100', billingHours: '720' });
});

test('저장된 0원 수식 결과는 빈칸으로 바꾸지 않음', async () => {
  const { book } = table([['네트워크', { formula: '0+0', result: 0 }, '원']]);
  const result = await readCostInvoice(await fileFor(book));
  assert.equal(result.values.network, '0');
});

test('읽을 수 없는 금액은 일부 합계로 적용하지 않고 파일 전체를 거절', () => {
  for (const value of [null, '', -1, '-1', '(100)', '1,23', '1e3', 'abc', true, new Date(), { formula: '1+1' }, { error: '#REF!' }]) {
    const { book } = table([['상면비', 100, '원'], ['네트워크', value, '원']]);
    assert.throws(() => parseCostInvoiceWorkbook(book), /3행: 금액을 확인/);
  }
});

test('달러·천원 등 다른 통화·단위는 원화로 추정하지 않음', () => {
  for (const [value, unit, format] of [['$100', '원', 'General'], [100, 'USD', 'General'], [100, '천원', 'General'], [100, '', '$#,##0']]) {
    const { book, sheet } = table([['네트워크', value, unit]]);
    sheet.getCell('B2').numFmt = format;
    assert.throws(() => parseCostInvoiceWorkbook(book), /금액을 확인/);
  }
});

test('미확인 분류·부가세·일회성 비용은 경고로 남기고 합계·소계는 제외', () => {
  const { book } = table([
    ['네트워크', 100, '원'], ['네트워크 소계', 100, '원'], ['부가세', 10, '원'],
    ['설치비 NRC', 200, '원'], ['기타 비용', 50, '원'], ['총계', 460, '원'],
  ]);
  const result = parseCostInvoiceWorkbook(book);
  assert.deepEqual(result.values, { network: '100', billingHours: '720' });
  assert.equal(result.warnings.length, 4);
});

test('원화 금액 열이 두 개거나 비용 표가 여러 개면 선택을 추측하지 않음', () => {
  const ambiguous = table([['네트워크', 100, 110]], ['항목', '공급가액', '금액']);
  assert.throws(() => parseCostInvoiceWorkbook(ambiguous.book), /금액 열이 여러 개/);
  const { book } = table([['네트워크', 100, '원']]);
  const second = book.addWorksheet('다른 월');
  second.addRows([['항목', '금액'], ['네트워크', 200]]);
  assert.throws(() => parseCostInvoiceWorkbook(book), /비용 표가 여러 개/);
  second.state = 'hidden';
  assert.deepEqual(parseCostInvoiceWorkbook(book).values, { network: '100', billingHours: '720' });
});

test('금액 셀 병합은 한 번만 합산', () => {
  const { book, sheet } = table([['네트워크', 100, '원'], ['네트워크', null, '원']]);
  sheet.mergeCells('B2:B3');
  assert.deepEqual(parseCostInvoiceWorkbook(book).values, { network: '100', billingHours: '720' });
});

test('파일 형식·크기·손상·항목 없음·범위 초과를 구분', async () => {
  await assert.rejects(readCostInvoice({ name: 'wrong.xls', size: 10 }), /xlsx 엑셀/);
  await assert.rejects(readCostInvoice({ name: 'empty.xlsx', size: 0 }), /5MB 이하/);
  await assert.rejects(readCostInvoice({ name: 'big.xlsx', size: MAX_INVOICE_BYTES + 1 }), /5MB 이하/);
  await assert.rejects(readCostInvoice({ name: 'broken.xlsx', size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]) }), /읽지 못했어요/);
  const { book } = table([['모르는 항목', 100, '원']]);
  assert.throws(() => parseCostInvoiceWorkbook(book), /지원하는 청구서 양식이 아니에요/);
  const tooLarge = table([['네트워크', Number.MAX_SAFE_INTEGER, '원']]);
  assert.throws(() => parseCostInvoiceWorkbook(tooLarge.book), /금액을 확인/);
});


test('명시 월 시간·청구 일수·720 기본값 순서와 합계 아래의 시간도 읽는다', () => {
  for (const [metadata, expected, source] of [
    [[['월 시간', 744, '시간']], '744', 'invoice_hours'],
    [[['청구 일수', 31, '일']], '744', 'days_x24'],
    [[['청구 일수', 30, '일'], ['월 시간', 700.25, '시간']], '700.25', 'invoice_hours'],
    [[], '720', 'default_720'],
  ]) {
    const { book } = table([['네트워크', 0, '원'], ['총계', 0, '원'], ...metadata]);
    const result = parseCostInvoiceWorkbook(book);
    assert.equal(result.values.billingHours, expected);
    assert.equal(result.billingHoursSource, source);
  }
});
test('월 시간은 표 위 메타데이터와 뒤바뀐 열에서도 인식한다', () => {
  const { book, sheet } = table([[744, '시간', '월 시간'], [100, '원', '네트워크']], ['금액', '단위', '항목']);
  assert.equal(parseCostInvoiceWorkbook(book).values.billingHours, '744');
  sheet.spliceRows(1, 0, ['청구 시간', 730.5]);
  assert.throws(() => parseCostInvoiceWorkbook(book), /여러 값/);
});
test('잘못된 시간 형식은 자동 보정하지 않고 원본의 744 초과 시간은 보존한다', () => {
  for (const value of [0, -1, 1000000, 720.001, 'abc', { formula: '1+1' }]) {
    const { book } = table([['네트워크', 100, '원'], ['월 시간', value, '시간']]);
    assert.throws(() => parseCostInvoiceWorkbook(book), /월 시간/);
  }
  const { book } = table([['네트워크', 100, '원'], ['청구 일수', 32, '일']]);
  assert.equal(parseCostInvoiceWorkbook(book).values.billingHours, '768');
  assert.ok(parseCostInvoiceWorkbook(book).warnings.some(text => text.includes('744시간')));
});
test('원본 바이트 SHA-256과 bill 원본값은 이후 직접 수정과 독립적이다', async () => {
  const { book } = table([['네트워크', 0, '원'], ['월 시간', 744, '시간'], ['운영인건비', 999, '원']]);
  const file = await fileFor(book);
  const bytes = await file.arrayBuffer();
  const result = await readCostInvoice(file);
  assert.equal(result.bill.file_sha256, createHash('sha256').update(bytes).digest('hex'));
  const draft = { ...createCostDraft(), labor: '123', ...result.values };
  draft.network = '100'; draft.billingHours = '720';
  assert.equal(draft.labor, '123');
  assert.equal(result.bill.network_krw, 0);
  assert.equal(result.bill.billing_hours, 744);
  assert.equal(result.bill.facility_krw, null);
  assert.equal(result.bill.billing_hours_source, 'invoice_hours');
  assert.equal('labor_krw' in result.bill, false);
  assert.ok(Object.isFrozen(result.bill));
  assert.ok(Object.isFrozen(result.bill.warnings));
  assert.equal('arrayBuffer' in result.bill, false);
});
