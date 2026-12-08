import { costCustomPrice, costRecordPatch } from './costRequest.js';
import { costErrorFeedback } from './costErrors.js';

const valuesFrom = record => ({ label: record?.label || '', strategy: record?.selected_strategy || 'balanced',
  customPrice: record?.selected_strategy === 'custom' && record.selected_price_krw != null ? String(record.selected_price_krw) : '' });
const priceError = '직접 고른 판매가는 0보다 큰 원화 금액으로, 소수 둘째 자리까지 입력해 주세요.';

// 한 기록의 PATCH를 직렬화하고, 요청 중 바뀐 값은 마지막 선택만 이어 보낸다.
// 기록 교체/로그아웃 뒤 도착한 응답은 새 화면에 반영하지 않는다.
export function createCostRecordEditor({ patch, onChange = () => {}, onSaved = () => {} }) {
  let savedRecord = null, values = valuesFrom(null), errors = {}, message = '';
  let pending = {}, pendingRevisions = {}, busy = false, generation = 0, controller = null;
  let revisions = { label: 0, strategy: 0, customPrice: 0 };
  const snapshot = () => ({ savedRecord, values: { ...values }, errors: { ...errors }, message, status: busy ? 'loading' : message ? 'error' : 'idle' });
  const publish = () => onChange(snapshot());

  async function flush() {
    if (busy || !savedRecord) return;
    const body = costRecordPatch(savedRecord, pending);
    const sentRevisions = pendingRevisions;
    pending = {}; pendingRevisions = {};
    if (!Object.keys(body).length) return;
    busy = true; errors = {}; message = '';
    const version = generation;
    controller = new AbortController();
    const request = controller;
    publish();
    try {
      const record = await patch(savedRecord.calculation_id, body, request.signal);
      if (version !== generation || request.signal.aborted) return;
      savedRecord = record;
      const confirmed = valuesFrom(record);
      const fields = [...(Object.hasOwn(body, 'label') ? ['label'] : []),
        ...(Object.hasOwn(body, 'selected_strategy') ? ['strategy', 'customPrice'] : [])];
      for (const field of fields) {
        if (revisions[field] === sentRevisions[field]
          && (field !== 'customPrice' || revisions.strategy === sentRevisions.strategy)) values[field] = confirmed[field];
      }
      onSaved(record);
    } catch (error) {
      if (version !== generation || request.signal.aborted) return;
      pending = {}; pendingRevisions = {}; values = valuesFrom(savedRecord);
      ({ errors, message } = costErrorFeedback(error));
    } finally {
      if (version === generation) {
        busy = false; controller = null;
        publish();
        if (Object.keys(pending).length) void flush();
      }
    }
  }

  return {
    snapshot,
    reset(record = null) {
      generation++; controller?.abort(); controller = null; busy = false; pending = {}; pendingRevisions = {};
      savedRecord = record; values = valuesFrom(record); errors = {}; message = '';
      revisions = { label: 0, strategy: 0, customPrice: 0 };
      publish();
    },
    dispose() { generation++; controller?.abort(); pending = {}; },
    edit(field, value) {
      values = { ...values, [field]: value }; revisions[field]++;
      errors = { ...errors, [field]: undefined }; message = '';
      if (field === 'strategy') errors.customPrice = undefined;
      publish();
    },
    commit(field) {
      if (!savedRecord) return;
      if (field === 'label') {
        if (values.label.length > 100 || values.label.includes('\0')) {
          errors = { ...errors, label: '기록 이름은 100자 이하로 입력해 주세요.' }; publish(); return;
        }
        pending.label = values.label.trim();
        pendingRevisions.label = revisions.label;
      } else {
        const strategy = values.strategy;
        if (!['aggressive', 'balanced', 'premium', 'custom'].includes(strategy)) return;
        const price = strategy === 'custom' ? costCustomPrice(values.customPrice) : null;
        if (strategy === 'custom' && price === null) {
          errors = { ...errors, customPrice: priceError }; publish(); return;
        }
        pending.selected_strategy = strategy;
        pendingRevisions.strategy = revisions.strategy; pendingRevisions.customPrice = revisions.customPrice;
        delete pending.selected_price_krw;
        if (strategy === 'custom') pending.selected_price_krw = price;
      }
      void flush();
    },
  };
}
