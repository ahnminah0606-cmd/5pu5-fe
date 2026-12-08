# 에이전트 화면 동작 연동 (AI V3 · BE 열린 PR 반영)

<!-- # 2026-12-08 | feat/ai-workspace-be-prs. 화면 모양은 손대지 않고 뒷단만 먼저 만든 상태. UI·UX는 민아님 설계 몫 -->

기준
- AI: `feat/85-workspace-actions` 2174bed. V3 계약 커밋 8a6de09가 들어 있음
  - `app/schemas/workspace.py`
  - `docs/fe-workspace-handoff.md`
  - `docs/workspace-actions.md`
- BE: 열린 PR #114 · #115 · #118 · #120 · #123 · #124가 그대로 병합된다고 보고 맞췄음

이 브랜치는 **데이터 흐름과 동작 실행만** 만들었습니다. 버튼·진행 표시·추천 질문의 배치 같은 화면 모양은 일부러 정하지 않았습니다. 지금 보이는 `<small role="status">` 한 줄 진행 표시는 확인용 임시 표시입니다.

## 한눈에 보는 흐름

```
질문 보내기 ─ useAgentChat.send(text, { sector?, selection?, capabilities? })
   │  registry.capture()  → view_context(protocol_version 3) + refs(인덱스 → FE 상품)
   ▼
POST /chat/stream  { message, conversation_id?, view_context }
   │  SSE: status → result(answer, suggested_questions, workspace?) → done
   ▼
done.completed 뒤 한 번만 ─ registry.execute({ requestId, batch, snapshot })
   │  ① 같은 request_id면 다시 실행하지 않음(ledger)
   │  ② resolved_offerings는 BE 상품 상세와 맞을 때만 사용
   │  ③ 동작마다: 질문 때와 화면이 같은지(revision) 확인 → 목적지 화면으로 이동 → 핸들러 실행 → 화면이 가라앉을 때까지 대기
   ▼
message.workspace = { status, steps[], error }  (진행 상황을 화면에 표시)
```

실행하지 않는 경우
- 질문 뒤 사용자가 화면을 바꾼 경우. 상태는 `stale`
- 한 단계가 실패한 경우. 남은 단계는 건너뜀
- 사용자가 멈춘 경우. 상태는 `cancelled`
- 대화 이력에서 다시 불러온 답변. 이력은 다시 실행하지 않음

## 파일 위치

| 파일 | 역할 |
|---|---|
| `src/utils/workspaceContract.js` | V3 스키마 규칙을 그대로 옮김: `buildViewContext`, `parseWorkspaceBatch`, revision 계산, 동작 이름(`workspaceActionLabel`) |
| `src/utils/workspaceRegistry.js` | 화면 구역 등록소: `capture`, `execute`, `settleQuietly` |
| `src/utils/workspaceRunner.js` | 동작 묶음 실행기, 중복 실행 방지(ledger), 한 줄 요약(`workspaceRunSummary`) |
| `src/utils/workspaceActions.js` | 필터 범위 맞추기, 원가 입력 고치기, 비교 항목, 청구서 칸 채우기 같은 순수 계산 |
| `src/services/workspaceOfferings.js` | 목록 밖 상품(resolved_offerings)을 BE 상세와 대조 |
| `src/hooks/useWorkspaceBridge.js` | React 연결: `WorkspaceBridgeProvider`, `useWorkspaceSource`, `useWorkspaceRun` |
| `src/hooks/useAgentChat.js` | 질문 시점 캡처, 완료 뒤 실행, 추천 질문이 나온 화면 기록 |
| `dev/localChatAuth.js` | 로컬 개발 전용 인증 중계: Bearer → BE `/api/v1/me` → `X-User-Id` |

## 화면 구역 등록 방법

화면 구역마다 `useWorkspaceSource(id, source)`로 등록합니다. 등록소는 등록된 모든 구역을 `order` 순서로 읽어 하나의 view_context로 합칩니다.

```js
useWorkspaceSource('cost', { order: 20,
  read: base => base.page === 'cost' ? { costDraft, costRecordId, hasCostResult, calculatedCost, busy: loading } : null,
  handlers: { patch_cost: async ({ action, refs, context, signal }) => { /* … */ } },
});
```

- **`read(base)`는 지금 상태만 돌려줍니다.** 이 구역이 화면에 없으면 `null`을 돌려줍니다.
- **`busy: true`는 불러오는 중이라는 뜻입니다.** 실행기는 busy가 풀리고 revision이 더 바뀌지 않을 때까지 기다린 뒤 다음 단계를 진행합니다. 최대 10초입니다. 동작 직후 생기는 비동기 로딩을 사용자의 화면 변경으로 오인하지 않으려는 장치입니다.
- **AI에 알리는 capabilities는 지금 등록된 `handlers`의 키입니다.** 핸들러가 없는 동작은 AI가 요청할 수 없습니다.

지금 등록된 구역

| id | 화면 | 읽는 값 | 실행하는 동작 |
|---|---|---|---|
| `app` (base) | 전체 | page, pages, currency, filters, account, comparison_history, 비교 중 상품·상세 상품 | navigate, apply_filters, compare_offerings, set_favorites |
| `offers:prices` / `offers:picker` | 가격 비교 목록 / 상품 고르기 | 보이는 상품 전체(최대 50개, 넘치면 `offerings_truncated`), 선택·즐겨찾기·고정 단가 | focus_offering(prices 화면만) |
| `cost` | 원가 계산 | cost_draft, cost_record_id, has_cost_result, calculated_cost | patch_cost, prepare_invoice, calculate_cost(원가 API가 켜져 있을 때만) |

다음 동작은 아직 알리지 않습니다.
- `preview_document`, `open_draft`: 보고서·초안 화면이 없음
- `report` 화면
- `visible_summary`, `drafts`

화면이 생기면 그 화면 구역에 handler와 read를 추가하면 됩니다.

## 선택 영역 질문

1. `SelectionAgentMenu`가 드래그로 선택한 영역과 가장 많이 겹치는 `[data-workspace-sector]`를 sector로 고릅니다. 그 영역 안의 `[data-workspace-offering]` 행이 선택한 상품이 됩니다.
2. App의 `askAboutSelection`이 `selectionRequest`를 만들고, AgentChat이 이것을 받아 입력창에 질문 문구를 채웁니다.
3. 보낼 때 `selection: { excerpt, offeringKeys }`가 붙습니다. 이때 view_context의 상품에는 고른 상품만 `selected: true`로 들어갑니다(서버 규칙).
4. **읽기 전용 판단:** 채워진 문구를 고치지 않고 그대로 보내면 설명 요청으로 봅니다. 그래서 `capabilities: []`로 보내고, 가능한 동작은 `followup_capabilities`에만 넣습니다. 문구를 고쳐 보내면 동작도 허용합니다.
5. revision은 선택 범위와 상관없이 전체 화면 기준으로 계산합니다. 그래서 선택 질문이 늘 "화면이 바뀜"으로 처리되는 일은 없습니다.
6. 선택은 질문한 화면에서만 유효합니다. 다른 화면으로 가면 선택 없이 보냅니다.

지금 sector 표시가 있는 곳은 가격 추이(`market`), 시장 추이 그래프(`trend`), 가격 비교(`offers`)입니다. 비교·원가·즐겨찾기 화면에도 `data-workspace-sector`를 붙이면 바로 선택 질문을 할 수 있습니다.

## UI를 붙일 자리

| 연결점 | 내용 |
|---|---|
| `message.workspace` | `{ status: running\|completed\|failed\|stale\|cancelled, steps: [{ type, label, status, error }], error }`. 메시지별 진행 상태 |
| `useWorkspaceRun()` | 마지막 실행 상태 하나. 채팅 밖(예: 상단 알림)에 표시할 때 사용 |
| `chat.stopWorkspace()` | 실행 중인 동작 멈추기 |
| `message.suggestionsPage` | 추천 질문이 만들어진 화면. 동작이 끝나면 도착한 화면으로 바뀜. 다른 화면에서는 추천을 숨기도록 `staleSuggestions`가 이미 처리함 |
| `billedHours` | `compare_offerings.billed_hours`. `FavoriteComparisonWorkspace`에 prop으로 전달하며 표시는 아직 없음 |
| 첫 화면 추천 질문 | 명세의 화면별 시작 질문은 아직 만들지 않음. 기존 FAQ 대체 질문을 그대로 사용 |

## BE 열린 PR 반영

| PR | FE 반영 |
|---|---|
| #115 | 상품 상세의 `price_source`, 근거의 `official_price`를 보존. 상세 상단의 출처 버튼은 `price_source.url`을 먼저 사용(`offeringSourceUrl`) |
| #123 | 변경 이력의 `cause` 필터와 원인·세 가지 몫·원래 통화 가격. `currencyChecks`(`/prices/currency-checks?days`)와 `fxHistory`(`/fx/usd-krw/history?days&tz`)는 통화 쿼리를 붙이지 않음 |
| #124 | `marketHistory`(`/prices/market-history`). 가격이 없는 주는 공백으로 둠. CC BY 4.0 출처(`source`)는 반드시 함께 표시해야 함. 기존 FE 추이와는 **별도 선**으로 그려야 함 |
| #114 | 수집기 쪽 표만 추가됨. BE API 변화 없음 |
| #118 · #120 | 견적 API와 갱신 토큰은 기준 브랜치에 이미 반영됨. #118의 "정수 칸에 소수가 오면 400" 규칙도 이미 지킴: 원가 입력은 `costDraft`에서, AI 동작은 `costFieldRules`·`filterRules`에서 GPU 수·개월을 정수로 검사 |

새 조회는 데모 모드에서 빈 데이터를 돌려줍니다. 공개 사이트는 데모 모드를 유지합니다. 그래프·경고 표시는 아직 만들지 않았고, 정규화된 데이터만 `getPriceData(resource, query)`로 받을 수 있습니다.

## 로컬 실행

1. AI 저장소를 `feat/85-workspace-actions`(2174bed 이후)로 바꾸고 8000번에서 실행합니다. `.env`의 `OPENAI_MODEL`과 `OPENAI_REASONING_EFFORT=low`는 AI 담당자 요청대로 맞춰 두었습니다.
2. BE를 실행하거나 포트 포워딩합니다. 기본값은 `127.0.0.1:8080`이고 `VITE_API_PROXY_TARGET`으로 바꿀 수 있습니다.
3. FE의 `.env.local`에 다음을 넣습니다. 값 설명은 `.env.example`에 있습니다.
   ```dotenv
   VITE_AGENT_MODE=api
   VITE_AGENT_ENDPOINT=/ai-api/api/v1/chat/stream
   VITE_AI_PROXY_TARGET=http://127.0.0.1:8000
   ```
4. `npm run dev`로 실행한 뒤 로그인하고 질문합니다. Vite의 `localChatAuth`가 브라우저에서 보낸 `X-User-Id`를 지우고, BE `/api/v1/me`로 확인한 사용자 ID만 AI에 붙입니다.

인증 중계는 `serve`에서만 동작하고 빌드 결과물에는 들어가지 않습니다. 배포 환경에서는 게이트웨이(ingress)가 같은 일을 해야 합니다. API 키·DB·토큰은 `VITE_*`에 넣지 않습니다.

## 확인한 범위

- **자동 테스트:** `node --test tests/*.test.mjs`. 새로 추가한 파일은 다음과 같습니다.
  - `workspaceContract`
  - `workspaceRunner`
  - `agentWorkspaceStream`(명세 요청 예시 A의 SSE 재생 포함)
  - `priceApiBePrs`
- **서버 스키마 대조:** AI 가상환경의 pydantic으로 FE가 만든 view_context 다섯 종류가 통과하는 것을 확인했습니다. 반대로 서버가 만든 동작 묶음을 FE가 읽는 것도 확인했습니다.
- **데모 화면 스모크:** 실제 앱에서 등록소로 동작을 직접 실행했습니다.
  - navigate, apply_filters + compare_offerings, focus_offering, set_favorites, patch_cost, prepare_invoice가 모두 완료됐습니다.
  - 같은 요청은 다시 실행되지 않았고, 화면을 바꾼 뒤에는 stale로 멈췄습니다.
  - 선택 질문의 캡처가 맞았습니다(revision 같음, 고른 상품만 전송, capabilities []).
- **아직 하지 않은 것:**
  - 실제 AI(모델 호출)와 BE를 함께 띄운 종단 연동
  - calculate_cost 실제 호출. 데모에서는 원가 API가 꺼져 있음
