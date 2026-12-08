// 2026-12-08 | 데모 모드의 화면 동작 흉내(VITE_AGENT_DEMO_WORKSPACE=true일 때만).
// 실제 AI 없이 화면 동작 UI(진행 표시, 멈추기, 실패, 추천 질문)를 설계하고 시연하기 위한 장치다.
// 질문의 낱말로 AI V3 응답(workspace 묶음, suggested_questions)과 같은 모양을 만든다.
// 묶음은 실제 응답처럼 parseWorkspaceBatch를 거치므로 실행 경로(registry.execute)도 실제와 같다.
// 답변 내용은 예시이며 가격 근거가 아니다. API 실패를 대신하는 용도로 쓰지 않는다.
import { parseWorkspaceBatch, workspaceActionPage } from '../utils/workspaceContract.js';

// 질문에 "열어/이동/보여"와 화면 이름이 함께 있으면 그 화면으로 이동한다. 위에서부터 먼저 맞는 화면 하나.
const pageWords = [
  [/원가/, 'cost'],
  [/즐겨찾기/, 'favorites'],
  [/비교 화면/, 'comparison'],
  [/가격 (화면|대시보드)/, 'prices'],
];

// 화면 상태의 상품 중 쓸 위치(index). 선택된 상품(선택 영역, 비교 중)을 먼저 쓰고, 모자라면 앞에서부터 채운다.
function offeringIndices(viewContext, count, billingType = null) {
  const rows = viewContext.offerings.map((row, index) => ({ row, index }))
    .filter(({ row }) => !billingType || row.billing_type === billingType);
  const ordered = [...rows.filter(({ row }) => row.selected), ...rows.filter(({ row }) => !row.selected)];
  return ordered.length >= count ? ordered.slice(0, count).map(({ index }) => index) : null;
}

// 질문 하나에서 맞는 규칙을 모두 모아 순서대로 실행한다. 예) "약정만 보고 두 개 비교해줘" → 필터 → 비교.
// 각 규칙은 화면 상태로 만들 수 없으면 null을 돌려준다(상품이 모자람 등).
const actionRules = [
  {
    when: /(열어|이동|보여)/,
    build: (_context, message) => {
      const page = pageWords.find(([pattern]) => pattern.test(message))?.[1];
      return page ? { type: 'navigate', page } : null;
    },
  },
  { when: /약정/, build: () => ({ type: 'apply_filters', changes: { billingType: 'reserved' } }) },
  {
    when: /비교(?!.*화면)/,
    build: (context, message) => {
      const indices = offeringIndices(context, 2, /약정/.test(message) ? 'reserved' : null);
      return indices ? { type: 'compare_offerings', indices } : null;
    },
  },
  {
    when: /상세/,
    build: context => {
      const indices = offeringIndices(context, 1);
      return indices ? { type: 'focus_offering', indices } : null;
    },
  },
  {
    when: /즐겨찾기에 (추가|담아)/,
    build: context => {
      const indices = offeringIndices(context, 1);
      return indices ? { type: 'set_favorites', indices, favorite: true } : null;
    },
  },
  {
    when: /GPU\s*\d+\s*장/,
    build: (_context, message) => ({ type: 'patch_cost', changes: { gpuCount: Number(message.match(/GPU\s*(\d+)\s*장/)[1]) } }),
  },
  { when: /다시 계산/, build: () => ({ type: 'calculate_cost' }) },
  { when: /청구서/, build: () => ({ type: 'prepare_invoice', mode: 'empty_only' }) },
];

// 화면별 추천 질문 예시. 모두 위 규칙에 걸리는 문장이라 누르면 실제로 화면 동작이 돈다.
const suggestionsByPage = {
  prices: ['약정 상품만 보여줘.', '앞의 두 상품을 비교해줘.', '첫 상품 상세를 열어줘.'],
  comparison: ['첫 상품을 즐겨찾기에 추가해줘.', '원가 화면으로 이동해줘.', '가격 화면으로 이동해줘.'],
  cost: ['GPU 16장으로 바꿔줘.', '청구서 빈칸만 채워줘.', '가격 화면으로 이동해줘.'],
  favorites: ['비교 화면 열어줘.', '가격 화면으로 이동해줘.'],
};

/**
 * 데모 응답 하나를 만든다. 반환 모양은 agentStream의 성공 결과와 같다.
 * @param {string} message 사용자가 보낸 질문
 * @param {object|null} viewContext registry.capture()가 만든 view_context(없으면 화면 동작 없이 답만)
 */
export function createDemoWorkspaceReply(message, viewContext) {
  const allowed = new Set(viewContext?.capabilities || []);
  const actions = !viewContext ? [] : actionRules
    .filter(rule => rule.when.test(message))
    .map(rule => rule.build(viewContext, message))
    .filter(action => action && allowed.has(action.type))
    .slice(0, 8);

  let workspace = null, workspaceError = null;
  if (actions.length) {
    try { workspace = parseWorkspaceBatch({ revision: viewContext.revision, actions }, viewContext); }
    catch (error) { workspaceError = error.message; }
  }

  const readOnly = Boolean(viewContext?.selection) && allowed.size === 0;
  const answer = readOnly
    ? '### 선택 영역 설명 (데모)\n\n읽기 전용 질문이라 화면은 바꾸지 않아요. 실제 AI 연결에서는 선택한 내용을 설명합니다.'
    : actions.length
      ? `### 화면 동작 요청 (데모)\n\n${actions.length}개 동작을 요청했어요. 실제 AI 답변이 아니라 화면 동작 UI 확인용 예시예요.`
      : null;

  const lastAction = actions.at(-1);
  const destination = lastAction?.page ?? workspaceActionPage[lastAction?.type] ?? viewContext?.page;
  return {
    answer,
    workspace,
    workspaceError,
    suggestedQuestions: suggestionsByPage[destination] || [],
    requestId: crypto.randomUUID(),
  };
}
