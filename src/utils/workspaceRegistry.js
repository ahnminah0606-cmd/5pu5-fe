// 2026-12-08 | 화면 구역(섹터)이 자기 상태와 실행 가능한 동작을 등록하는 곳. UI 모양과 무관하게 채팅이 이 등록만 읽는다.
// - 기준(app): 현재 화면(page), 열 수 있는 화면(pages), 표시 통화, 가격 필터, 계정, 비교에 담은 상품
// - 구역: 가격표(offers)는 표시 중인 상품, 원가 화면(cost)은 입력 초안·기준 기록·현재 계산 결과
// 새 화면(견적 미리보기 등)을 만들면 그 화면이 동작을 등록하는 순간 capabilities에 자동으로 실린다.
import { buildViewContext, workspaceActionPage } from './workspaceContract.js';
import { createWorkspaceLedger, haltedRun, runWorkspaceBatch } from './workspaceRunner.js';

const nextFrame = () => new Promise(resolve => (globalThis.requestAnimationFrame ? globalThis.requestAnimationFrame(() => resolve()) : setTimeout(resolve, 16)));
// React가 상태를 반영하고 effect까지 돌 시간을 준다.
const defaultSettle = async () => { await nextFrame(); await nextFrame(); };

// sources: Map<id, { current: { order?, read(base) => part|null, handlers?: { [type]: fn } } }>
// read()가 busy: true를 돌려주면(가격 목록·필터 선택지 조회 중 등) 다음 동작 전 그 조회가 끝날 때까지 기다린다.
// 앞 동작이 만든 비동기 변경(새 모델의 목록 도착)을 사용자 조작으로 오인해 멈추지 않기 위해서다.
// verifyOffering(row, { signal }) => FE 상품 객체: AI가 목록 밖에서 찾아 덧붙인 상품(resolved_offerings)을 BE 상세와 대조한다(실패는 throw).
export function createWorkspaceRegistry({ settle = defaultSettle, ledger = createWorkspaceLedger(), quietTimeoutMs = 10000, now = () => Date.now(),
  verifyOffering = async () => { throw new Error('목록 밖 상품을 확인할 수 없어요.'); } } = {}) {
  const sources = new Map();
  const listeners = new Set();
  let run = null;
  const emit = () => listeners.forEach(listener => listener());
  const ordered = () => [...sources.values()].map(ref => ref.current).filter(Boolean).sort((a, b) => (a.order ?? 10) - (b.order ?? 10));

  function collect() {
    const entries = ordered();
    const app = entries.find(entry => entry.base);
    const base = app?.read?.(null);
    if (!base) return null;
    const merged = { ...base, offerings: [], busy: Boolean(base.busy) };
    const byKey = new Map();
    const addOffering = entry => {
      const item = entry?.item ?? entry;
      if (!item?.id || !item?.model) return;
      const info = entry?.item ? entry : {};
      const key = JSON.stringify([item.model, item.id]);
      const found = byKey.get(key);
      if (!found) {
        byKey.set(key, { item, selected: Boolean(info.selected), favorite: Boolean(info.favorite), fixedUsdGpuHour: info.fixedUsdGpuHour ?? null, region: info.region ?? null });
        merged.offerings.push(key);
        return;
      }
      // 같은 상품이 두 구역에 있으면 선택·즐겨찾기는 OR, 가격·리전은 먼저 아는 쪽을 쓴다.
      found.selected ||= Boolean(info.selected);
      found.favorite ||= Boolean(info.favorite);
      found.fixedUsdGpuHour ??= info.fixedUsdGpuHour ?? null;
      found.region ??= info.region ?? null;
    };
    (base.offerings || []).forEach(addOffering);
    const handlers = { ...(app.handlers || {}) };
    for (const entry of entries) {
      if (entry === app) continue;
      const part = entry.read?.(base);
      if (part) {
        (part.offerings || []).forEach(addOffering);
        if (part.offeringsTruncated) merged.offeringsTruncated = true;
        // 원가 화면이 아는 값(입력 초안, 기준 기록, 현재 계산 결과)과 화면 요약은 그 구역이 정한다.
        for (const key of ['costDraft', 'costRecordId', 'calculatedCost', 'visibleSummary']) if (part[key] != null) merged[key] = part[key];
        if (part.hasCostResult) merged.hasCostResult = true;
        if (part.busy) merged.busy = true;
      }
      for (const [type, handler] of Object.entries(entry.handlers || {})) if (typeof handler === 'function' && !handlers[type]) handlers[type] = handler;
    }
    merged.offerings = merged.offerings.map(key => byKey.get(key));
    // 등록된 동작만 광고한다. 목적 화면을 열 수 없는 동작은 buildViewContext가 한 번 더 뺀다.
    merged.capabilities = Object.keys(handlers).filter(type => type === 'navigate' || !workspaceActionPage[type] || handlers.navigate);
    return { input: merged, handlers };
  }

  // 질문 시점의 화면 상태. revision은 항상 선택·허용 동작과 무관한 전체 화면으로 계산해 실행 직전 값과 비교할 수 있게 한다.
  // selection: { excerpt, offeringKeys? } 사용자가 고른 영역. offeringKeys(JSON [model, id])에 든 상품만 selected로 보낸다.
  // capabilities: 이번 턴에 허용할 동작(읽기 전용 질문은 []). 생략하면 등록된 동작 전체. followup은 다음 추천용.
  function capture({ sector = null, selection = null, capabilities = null } = {}) {
    const collected = collect();
    if (!collected) return null;
    const full = buildViewContext(collected.input);
    if (!full) return null;
    const available = collected.input.capabilities;
    const allowed = Array.isArray(capabilities) ? capabilities.filter(name => available.includes(name)) : available;
    const picked = selection && sector ? new Set(selection.offeringKeys || []) : null;
    return buildViewContext({ ...collected.input, sector, revision: full.context.revision,
      capabilities: allowed, ...(Array.isArray(capabilities) ? { followupCapabilities: available } : {}),
      ...(picked ? { selection: selection.excerpt, offerings: collected.input.offerings.filter(entry => picked.has(JSON.stringify([entry.item.model, entry.item.id]))),
        offeringsTruncated: false } : {}) });
  }

  // React 반영(settle) 뒤, 조회 중인 구역이 없고 revision이 두 번 연속 같을 때까지 기다린다. 너무 오래 걸리면 그대로 진행한다.
  async function settleQuietly(signal) {
    const deadline = now() + quietTimeoutMs;
    let last;
    for (;;) {
      await settle();
      if (signal?.aborted) return;
      const collected = collect();
      const revision = collected ? buildViewContext(collected.input)?.context.revision ?? null : null;
      if (collected && !collected.input.busy && revision === last) return;
      last = revision;
      if (now() >= deadline) return;
    }
  }

  // 요청 때 캡처한 snapshot과 응답 batch로 한 번만 실행한다. 진행 상황은 onProgress와 getRun()으로 본다.
  async function execute({ requestId, batch, snapshot, onProgress = () => {}, signal }) {
    if (!ledger.claim(requestId)) {
      const duplicate = { status: 'duplicate', steps: [], error: null };
      onProgress(duplicate);
      return duplicate;
    }
    const handlers = new Proxy({}, { get: (_target, type) => collect()?.handlers[type] });
    const report = value => { run = { requestId, ...value }; emit(); onProgress(value); return value; };
    // 목록 밖 상품은 실행 전에 모두 BE와 대조한다. 하나라도 다르면 아무 동작도 하지 않는다.
    let refs = snapshot.refs;
    if (batch.resolvedOfferings?.length) {
      report({ status: 'running', steps: haltedRun(batch, 'running', null).steps.map(step => ({ ...step, status: 'pending' })), error: null });
      try {
        const verified = [];
        for (const row of batch.resolvedOfferings) verified.push(await verifyOffering(row, { signal }));
        refs = [...snapshot.refs, ...verified];
      } catch (error) {
        if (signal?.aborted || error?.name === 'AbortError') return report(haltedRun(batch, 'cancelled', '화면 동작을 멈췄어요.'));
        return report(haltedRun(batch, 'failed', `추가 상품을 확인하지 못해 실행하지 않았어요. ${error?.message || ''}`.trim()));
      }
    }
    const result = await runWorkspaceBatch({ batch, snapshot, handlers, refs, settle: () => settleQuietly(signal), signal,
      currentRevision: () => capture()?.context.revision ?? null,
      onProgress: report });
    return result;
  }

  return {
    register(id, ref) {
      sources.set(id, ref);
      return () => { if (sources.get(id) === ref) sources.delete(id); };
    },
    capture, execute,
    getRun: () => run,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
