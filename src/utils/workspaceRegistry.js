// 2026-12-08 | 화면 구역(source)이 자기 상태와 실행 가능한 동작을 등록하는 곳. 채팅은 화면 모양과 무관하게 이 등록만 읽는다.
// - 기준 구역(base, App): 현재 화면(page), 열 수 있는 화면(pages), 표시 통화, 가격 필터, 계정, 비교에 담은 상품
// - 그 밖의 구역: 가격표(offers)는 표시 중인 상품, 원가 화면(cost)은 입력 초안, 기준 기록, 현재 계산 결과
// 새 화면(견적 미리보기 등)이 handlers에 동작을 등록하면 그 동작이 capabilities에 자동으로 실린다.
import { buildViewContext, workspaceActionPage, workspaceRevision } from './workspaceContract.js';
import { createWorkspaceLedger, haltedRun, pendingRun, runWorkspaceBatch } from './workspaceRunner.js';

// 다음 화면 프레임. 탭이 숨겨져 프레임이 멈춘 경우에도 동작이 멈추지 않게 짧은 타이머로 대신 넘어간다.
const nextFrame = () => new Promise(resolve => {
  const timer = setTimeout(resolve, 50);
  globalThis.requestAnimationFrame?.(() => { clearTimeout(timer); resolve(); });
});
// React가 상태를 반영하고 effect까지 돌 시간을 준다.
const defaultSettle = async () => { await nextFrame(); await nextFrame(); };

const offeringKey = item => JSON.stringify([item.model, item.id]);
// 구역에서 받은 값 중 원가 화면이 정하는 것(나중 구역이 덮어씀).
const costPartKeys = ['costDraft', 'costRecordId', 'calculatedCost', 'visibleSummary'];

// 여러 구역이 알려 준 상품을 [model, id] 기준으로 하나로 모은다. 처음 나온 순서를 지킨다.
// 같은 상품이 두 구역에 있으면 선택, 즐겨찾기는 OR로 합치고 가격, 리전은 먼저 아는 쪽을 쓴다.
function createOfferingMerger() {
  const byKey = new Map();
  return {
    add(entry) {
      const item = entry?.item ?? entry;
      if (!item?.id || !item?.model) return;
      const info = entry?.item ? entry : {};
      const found = byKey.get(offeringKey(item));
      if (!found) {
        byKey.set(offeringKey(item), { item, selected: Boolean(info.selected), favorite: Boolean(info.favorite),
          fixedUsdGpuHour: info.fixedUsdGpuHour ?? null, region: info.region ?? null });
        return;
      }
      found.selected ||= Boolean(info.selected);
      found.favorite ||= Boolean(info.favorite);
      found.fixedUsdGpuHour ??= info.fixedUsdGpuHour ?? null;
      found.region ??= info.region ?? null;
    },
    list: () => [...byKey.values()],
  };
}

/**
 * 화면 구역 등록소를 만든다. 앱마다 하나(App이 WorkspaceBridgeProvider로 내려 준다).
 *
 * 구역(source) 모양: { base?, order?, read(base) => 부분 상태|null, handlers?: { [동작 type]: async fn } }
 * - read()가 busy: true를 돌려주면(가격 목록, 필터 선택지 조회 중 등) 다음 동작 전에 그 조회가 끝나길 기다린다.
 *   앞 동작이 만든 비동기 변경(새 모델의 목록 도착)을 사용자 조작으로 오인해 멈추지 않기 위해서다.
 * - handlers[type](action, { refs, context, batch, signal })는 동작을 실행하고 끝날 때까지 기다린다(실패는 throw).
 *
 * @param {object} options
 * @param {Function} [options.verifyOffering] (row, { signal }) => FE 상품. AI가 목록 밖에서 찾아 덧붙인
 *   상품(resolved_offerings)을 BE 상세와 대조한다. 다르면 throw.
 * @param {number} [options.quietTimeoutMs] 동작 뒤 화면이 가라앉기를 기다리는 최대 시간
 */
export function createWorkspaceRegistry({ settle = defaultSettle, ledger = createWorkspaceLedger(), quietTimeoutMs = 10000,
  now = () => Date.now(), verifyOffering = async () => { throw new Error('목록 밖 상품을 확인할 수 없어요.'); } } = {}) {
  const sources = new Map();
  const listeners = new Set();
  let run = null;
  const emit = () => listeners.forEach(listener => listener());
  const orderedSources = () => [...sources.values()].map(ref => ref.current).filter(Boolean)
    .sort((a, b) => (a.order ?? 10) - (b.order ?? 10));

  // 등록된 구역을 모두 읽어 buildViewContext 입력과 동작 처리기 목록을 만든다. 기준 구역이 없거나 null이면 null.
  function collect() {
    const entries = orderedSources();
    const app = entries.find(entry => entry.base);
    const base = app?.read?.(null);
    if (!base) return null;
    const input = { ...base, busy: Boolean(base.busy) };
    const offerings = createOfferingMerger();
    (base.offerings || []).forEach(offerings.add);
    const handlers = { ...(app.handlers || {}) };
    for (const entry of entries) {
      if (entry === app) continue;
      const part = entry.read?.(base);
      if (part) {
        (part.offerings || []).forEach(offerings.add);
        if (part.filters) input.filters = { ...input.filters, ...part.filters };
        if (part.offeringsTruncated) input.offeringsTruncated = true;
        for (const key of costPartKeys) if (part[key] != null) input[key] = part[key];
        if (part.hasCostResult) input.hasCostResult = true;
        if (part.busy) input.busy = true;
      }
      // 같은 동작을 두 구역이 등록하면 먼저(order가 작은) 구역 것을 쓴다.
      for (const [type, handler] of Object.entries(entry.handlers || {})) {
        if (typeof handler === 'function' && !handlers[type]) handlers[type] = handler;
      }
    }
    input.offerings = offerings.list();
    // 등록된 동작만 알린다. 목적 화면이 있는 동작은 navigate가 있어야 실행할 수 있다.
    input.capabilities = Object.keys(handlers).filter(type => type === 'navigate' || !workspaceActionPage[type] || handlers.navigate);
    return { input, handlers, baseFilters: base.filters };
  }

  /**
   * 질문 시점의 화면 상태({ context, refs })를 만든다. 등록된 기준 구역이 없으면 null.
   * revision은 선택, 허용 동작과 무관하게 항상 전체 화면으로 계산해 실행 직전 값과 비교할 수 있게 한다.
   * @param {object} [options]
   * @param {string} [options.sector] 사용자가 가리킨 화면 구역(market, offers, trend 등)
   * @param {{ excerpt: string, offeringKeys?: string[] }} [options.selection] 고른 영역. offeringKeys(JSON [model, id])에 든 상품만 보낸다.
   * @param {string[]} [options.capabilities] 이번 턴에 허용할 동작(읽기 전용 질문은 []). 생략하면 등록된 동작 전체.
   *   지정하면 전체 목록은 followup_capabilities로 보내 다음 추천 질문에 쓰게 한다.
   */
  function capture({ sector = null, selection = null, capabilities = null } = {}) {
    const collected = collect();
    if (!collected) return null;
    const full = buildViewContext(collected.input);
    if (!full) return null;
    const available = collected.input.capabilities;
    const limited = Array.isArray(capabilities);
    const picked = selection && sector ? new Set(selection.offeringKeys || []) : null;
    return buildViewContext({
      ...collected.input,
      sector,
      filters: sector && sector !== 'offers' ? collected.baseFilters : collected.input.filters,
      revision: workspaceRevision([full.context.revision, collected.baseFilters]),
      capabilities: limited ? capabilities.filter(name => available.includes(name)) : available,
      ...(limited ? { followupCapabilities: available } : {}),
      ...(picked ? {
        selection: selection.excerpt,
        offerings: collected.input.offerings.filter(entry => picked.has(offeringKey(entry.item))),
        offeringsTruncated: false,
      } : {}),
    });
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

  // 목록 밖 상품을 모두 BE와 대조해 refs 뒤에 붙인다. 하나라도 다르면 throw.
  async function verifiedRefs(batch, snapshot, signal) {
    const verified = [];
    for (const row of batch.resolvedOfferings) verified.push(await verifyOffering(row, { signal }));
    return [...snapshot.refs, ...verified];
  }

  /**
   * 질문 때 캡처한 snapshot과 응답 batch로 화면 동작을 한 번만 실행한다.
   * 진행 상태는 onProgress와 getRun()/subscribe로 본다. 같은 requestId는 다시 실행하지 않는다(status: duplicate).
   */
  async function execute({ requestId, batch, snapshot, onProgress = () => {}, signal }) {
    if (!ledger.claim(requestId)) {
      const duplicate = { status: 'duplicate', steps: [], error: null };
      onProgress(duplicate);
      return duplicate;
    }
    const report = value => {
      run = { requestId, ...value };
      emit();
      onProgress(value);
      return value;
    };
    let refs = snapshot.refs;
    if (batch.resolvedOfferings?.length) {
      report(pendingRun(batch));
      try {
        refs = await verifiedRefs(batch, snapshot, signal);
      } catch (error) {
        if (signal?.aborted || error?.name === 'AbortError') return report(haltedRun(batch, 'cancelled', '화면 동작을 멈췄어요.'));
        return report(haltedRun(batch, 'failed', `추가 상품을 확인하지 못해 실행하지 않았어요. ${error?.message || ''}`.trim()));
      }
    }
    // 처리기는 실행 시점에 다시 찾는다(앞 동작이 화면을 바꿔 새 구역이 등록될 수 있음).
    const handlers = new Proxy({}, { get: (_target, type) => collect()?.handlers[type] });
    return runWorkspaceBatch({ batch, snapshot, handlers, refs, signal,
      settle: () => settleQuietly(signal),
      currentRevision: () => capture()?.context.revision ?? null,
      onProgress: report });
  }

  return {
    // 구역 등록. ref.current가 최신 source를 가리킨다(useWorkspaceSource). 반환 함수로 해제한다.
    register(id, ref) {
      sources.set(id, ref);
      return () => { if (sources.get(id) === ref) sources.delete(id); };
    },
    capture,
    execute,
    getRun: () => run,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
