# 에이전트 화면 동작 연동 (AI V3 · BE 열린 PR 반영)

<!-- # 2026-12-08 | feat/ai-workspace-be-prs. 화면 모양은 손대지 않고 뒷단만 먼저 만든 상태. UI·UX는 민아님 설계 몫 -->

이 브랜치는 채팅 에이전트가 **지금 보고 있는 화면을 알고(view_context), 화면을 대신 조작하는(workspace)** 뒷단을 담고 있습니다.
- **화면 모양은 정하지 않았습니다.** 버튼, 진행 표시, 추천 질문의 배치는 UI 설계에서 정합니다.
- **임시 진행 표시가 하나 있습니다.** `AgentChat.jsx`의 `WorkspaceRunStatus`(한 줄 표시와 멈추기 버튼)입니다.
- **실제 AI 없이도 데모 모드로 흐름을 돌려 볼 수 있습니다.** 아래 "데모 모드로 UI 설계하기"를 보세요.

기준
- AI: `feat/85-workspace-actions` dfbc877. V3 계약 커밋 8a6de09와 가격표 탭 필드 `list_billing_type`(12-08)이 들어 있음. 그 전 AI(2174bed 등)는 이 필드를 모르는 값으로 보고 요청 전체를 400으로 거절함
  - `app/schemas/workspace.py`
  - `docs/fe-workspace-handoff.md`
  - `docs/workspace-actions.md`
- BE: 열린 PR #114 · #115 · #118 · #120 · #123 · #124가 그대로 병합된다고 보고 맞췄음

## 처음 읽는 순서 (사람과 AI 도구 공통)

UI(진행 표시, 추천 질문, 선택 영역)만 붙일 때는 `docs/agent-workspace-ui.md` 하나로 충분합니다. 아래 순서는 구조를 고치거나 새 동작을 붙일 때 읽습니다.

1. 이 문서
2. `src/utils/workspaceContract.js` 머리 주석과 `buildViewContext`, `parseWorkspaceBatch`: 무엇을 보내고 무엇을 받는지
3. `src/utils/workspaceRegistry.js`의 `createWorkspaceRegistry`: 화면 구역 등록, 캡처, 실행
4. `src/App.jsx`의 `readAppWorkspace`, `appWorkspaceHandlers`: 화면 구역을 등록하는 실제 예
   - 비슷한 예가 `ProviderList.jsx`(offers 구역)와 `CostCalculatorWorkspace.jsx`(cost 구역)에도 있음
5. `src/hooks/useAgentChat.js`의 `send`, `runWorkspace`: 질문 시점 캡처와 완료 뒤 실행
6. `src/components/AgentChat.jsx`의 `WorkspaceRunStatus`, `suggestionsForPage`: UI가 붙을 자리

## 흐름

```
질문 보내기 ─ useAgentChat.send(text, { sector?, selection?, capabilities? })
   │  registry.capture()  → view_context(protocol_version 3) + refs(인덱스 → FE 상품)
   ▼
POST /chat/stream  { message, conversation_id?, view_context }      ← 데모 모드는 services/demoWorkspace.js가 대신 응답
   │  SSE: status → result(answer, suggested_questions, workspace?) → done
   ▼
done.completed 뒤 한 번만 ─ registry.execute({ requestId, batch, snapshot })
   │  ① 같은 request_id면 다시 실행하지 않음(ledger)
   │  ② resolved_offerings는 BE 상품 상세와 맞을 때만 사용
   │  ③ 동작마다: 질문 때와 화면이 같은지(revision) 확인 → 목적지 화면으로 이동 → 처리기 실행 → 화면이 가라앉을 때까지 대기
   ▼
message.workspace = { status, steps[], error }  → WorkspaceRunStatus가 표시
```

실행하지 않는 경우
- 질문 뒤 사용자가 화면을 바꾼 경우. 상태는 `stale`
- 한 단계가 실패한 경우. 남은 단계는 건너뜀
- 사용자가 멈춘 경우. 상태는 `cancelled`
- 대화 이력에서 다시 불러온 답변. 이력은 다시 실행하지 않음

## 파일 위치

| 파일 | 역할 |
|---|---|
| `src/utils/workspaceContract.js` | V3 스키마 규칙을 그대로 옮김: `buildViewContext`(보내기), `parseWorkspaceBatch`(받기, 동작별 검사표 `actionParsers`), revision 계산, 동작 이름 |
| `src/utils/workspaceRegistry.js` | 화면 구역 등록소: `capture`, `execute`, `settleQuietly` |
| `src/utils/workspaceRunner.js` | 동작 묶음 실행기, 중복 실행 방지(ledger), 진행 상태 한 줄 요약(`workspaceRunSummary`) |
| `src/utils/workspaceActions.js` | 필터 범위 맞추기, 원가 입력 고치기, 비교 항목, 청구서 칸 채우기 같은 순수 계산 |
| `src/services/workspaceOfferings.js` | 목록 밖 상품(resolved_offerings)을 BE 상세와 대조 |
| `src/services/demoWorkspace.js` | 데모 모드에서 화면 동작과 추천 질문을 흉내 냄 |
| `src/hooks/useWorkspaceBridge.js` | React 연결: `WorkspaceBridgeProvider`, `useWorkspaceSource`, `useWorkspaceRun` |
| `src/hooks/useAgentChat.js` | 질문 시점 캡처, 완료 뒤 실행(`runWorkspace`), 추천 질문이 나온 화면 기록 |
| `dev/localChatAuth.js` | 로컬 개발 전용 인증 중계: Bearer → BE `/api/v1/me` → `X-User-Id` |

## 화면 구역 등록 방법

화면 구역마다 `useWorkspaceSource(id, source)`로 등록합니다. 등록소는 등록된 모든 구역을 `order` 순서로 읽어 하나의 view_context로 합칩니다.

```js
useWorkspaceSource('cost', { order: 20,
  read: base => base.page === 'cost' ? { costDraft, costRecordId, hasCostResult, calculatedCost, busy: loading } : null,
  handlers: { patch_cost: async (action, { refs, context, signal }) => { /* 기존 화면 함수 호출 */ } },
});
```

- **`read(base)`는 지금 상태만 돌려줍니다.** 이 구역이 화면에 없으면 `null`을 돌려줍니다.
- **`busy: true`는 불러오는 중이라는 뜻입니다.** 실행기는 busy가 풀리고 revision이 더 바뀌지 않을 때까지 기다린 뒤 다음 단계를 진행합니다. 최대 10초입니다. 동작 직후 생기는 비동기 로딩을 사용자의 화면 변경으로 오인하지 않으려는 장치입니다.
- **AI에 알리는 capabilities는 지금 등록된 `handlers`의 키입니다.** 처리기가 없는 동작은 AI가 요청할 수 없습니다.
- **처리기는 실패하면 throw합니다.** 메시지는 진행 표시에 그대로 나옵니다.

지금 등록된 구역

| id | 화면 | 읽는 값 | 실행하는 동작 |
|---|---|---|---|
| `app` (base) | 전체 | page, pages, currency, filters, account, comparison_history, 비교 중 상품·상세 상품 | navigate, apply_filters, compare_offerings, set_favorites |
| `offers:prices` / `offers:picker` | 가격 비교 목록 / 상품 고르기 | 보이는 상품 전체(최대 50개, 넘치면 `offerings_truncated`), 선택·즐겨찾기·고정 단가, 열린 계약 탭(`list_billing_type`, prices 화면만) | focus_offering(prices 화면만) |
| `cost` | 원가 계산 | cost_draft, cost_record_id, has_cost_result, calculated_cost | patch_cost, prepare_invoice, calculate_cost(원가 API가 켜져 있을 때만) |

**새 화면을 붙일 때(예: 보고서)**
1. `App.jsx`의 `agentPages`, `agentPageList`에 화면 이름을 더합니다.
2. 그 화면 컴포넌트에서 `useWorkspaceSource`로 `read`와 처리기를 등록합니다.
3. 등록한 동작은 다음 질문부터 capabilities에 자동으로 실립니다.

다음 동작은 아직 알리지 않습니다.
- `preview_document`: 견적 화면에 고객 조건을 채우는 미저장 초안을 연결했다. 원가 계산 당시 환율을 쓰며 설비 장수와 저장된 견적은 바꾸지 않는다. 보고서는 여전히 미지원이다.
- `open_draft`: 서버 초안 ID를 여는 기능은 미연결이다.
- `report` 화면
- `visible_summary`, `drafts`

## 선택 영역 질문

1. `SelectionAgentMenu`가 드래그로 선택한 영역과 가장 많이 겹치는 `[data-workspace-sector]`를 sector로 고릅니다. 그 영역 안의 `[data-workspace-offering]` 행이 선택한 상품이 됩니다.
2. App의 `askAboutSelection`이 `selectionRequest`를 만들고, AgentChat이 이것을 받아 입력창에 질문 문구를 채웁니다.
3. 보낼 때 `selection: { excerpt, offeringKeys }`가 붙습니다. 이때 view_context의 상품에는 고른 상품만 `selected: true`로 들어갑니다(서버 규칙).
4. **읽기 전용 판단:** 채워진 문구를 고치지 않고 그대로 보내면 설명 요청으로 봅니다. 그래서 `capabilities: []`로 보내고, 가능한 동작은 `followup_capabilities`에만 넣습니다. 문구를 고쳐 보내면 동작도 허용합니다.
5. revision은 선택 범위와 상관없이 전체 화면 기준으로 계산합니다. 그래서 선택 질문이 늘 "화면이 바뀜"으로 처리되는 일은 없습니다.
6. 선택은 질문한 화면에서만 유효합니다. 다른 화면으로 가면 선택 없이 보냅니다.

지금 sector 표시가 있는 곳은 가격 추이(`market`), 시장 추이 그래프(`trend`), 가격 비교(`offers`)입니다.
- **선택 상품 표시.** 펼친 개별 행은 data-workspace-offering, 접힌 사업자 머리 행은 현재 조건의 상품 목록을 data-workspace-offerings로 제공합니다. 선택 범위의 상품 ID를 전달합니다.
- **다른 화면도 바로 지원할 수 있습니다.** 비교·원가·즐겨찾기 화면에 `data-workspace-sector`를 붙이면 그 화면에서도 선택 질문을 할 수 있습니다.

## UI를 붙일 자리

| 연결점 | 내용 |
|---|---|
| `message.workspace` | `{ status: running\|completed\|failed\|stale\|cancelled, steps: [{ type, label, status, error }], error }`. 메시지별 진행 상태 |
| `WorkspaceRunStatus` (`AgentChat.jsx`) | 지금의 임시 표시. 이 컴포넌트만 바꾸면 진행 UI가 바뀜 |
| `useWorkspaceRun()` | 마지막 실행 상태 하나. 채팅 밖(예: 상단 알림)에 표시할 때 사용 |
| `chat.stopWorkspace()` | 실행 중인 동작 멈추기 |
| `message.suggestionsPage` | 추천 질문이 만들어진 화면. 동작이 끝나면 도착한 화면으로 바뀜. 다른 화면에서는 `suggestionsForPage`가 AI 추천을 숨김 |
| `billedHours` | `compare_offerings.billed_hours`. `FavoriteComparisonWorkspace`에 prop으로 전달하며 표시는 아직 없음 |
| 첫 화면 추천 질문 | 명세의 화면별 시작 질문은 아직 만들지 않음. 기존 FAQ 대체 질문을 그대로 사용 |

## 데모 모드로 UI 설계하기

실제 AI와 BE 없이 화면 동작 UI를 설계하고 시연하려면 `.env.local`에 다음을 넣고 `npm run dev`를 다시 시작합니다.

```dotenv
VITE_AGENT_MODE=demo
VITE_AGENT_DEMO_WORKSPACE=true
```

- **실제와 같은 경로로 실행됩니다.** 질문의 낱말로 `services/demoWorkspace.js`가 AI와 같은 모양의 응답을 만듭니다. 그 응답은 실제 응답처럼 `parseWorkspaceBatch` → `registry.execute`를 거칩니다. 그래서 진행 표시, 멈추기, 실패, stale, 추천 질문이 실제와 같은 방식으로 나타납니다.
- **화면별 추천 질문 3개가 붙습니다.** 모두 아래 표의 문장이라 누르면 실제로 동작합니다.
- **기본값은 false입니다.** 공개 데모는 지금처럼 화면 동작 없이 답만 합니다.

| 질문에 들어간 말 | 데모가 요청하는 동작 |
|---|---|
| "열어/이동/보여" + 원가·즐겨찾기·비교 화면·가격 화면 | navigate |
| "약정" | apply_filters (Reserved) |
| "비교" | compare_offerings (선택한 상품 먼저, 앞의 두 개) |
| "상세" | focus_offering (가격 화면) |
| "즐겨찾기에 추가" | set_favorites |
| "GPU 16장" | patch_cost (GPU 수) |
| "다시 계산" | calculate_cost (원가 API가 켜진 경우만) |
| "청구서" | prepare_invoice (빈칸만) |

한 질문에 여러 말이 있으면 위에서부터 순서대로 실행합니다. 예를 들어 "약정 상품만 보고 앞의 두 상품을 비교해줘"는 필터를 바꾼 뒤 비교합니다. 지금 화면에서 할 수 없는 동작은 빼고, 남는 동작이 없으면 기존 데모 답변을 보여 줍니다.

## BE 열린 PR 반영

| PR | FE 반영 |
|---|---|
| #115 | 상품 상세의 `price_source`, 근거의 `official_price`를 보존. 상세 상단의 출처 버튼은 `price_source.url`을 먼저 사용(`offeringSourceUrl`) |
| #123 | 변경 이력의 `cause` 필터와 원인·세 가지 몫·원래 통화 가격. `currencyChecks`(`/prices/currency-checks?days`)와 `fxHistory`(`/fx/usd-krw/history?days&tz`)는 통화 쿼리를 붙이지 않음 |
| #124 | `marketHistory`(`/prices/market-history`). 가격이 없는 주는 공백으로 둠. CC BY 4.0 출처(`source`)는 반드시 함께 표시해야 함. 기존 FE 추이와는 **별도 선**으로 그려야 함 |
| #114 | 수집기 쪽 표만 추가됨. BE API 변화 없음 |
| #118 · #120 | 견적 API와 갱신 토큰은 기준 브랜치에 이미 반영됨. #118의 "정수 칸에 소수가 오면 400" 규칙도 이미 지킴: 원가 입력은 `costDraft`에서, AI 동작은 `costFieldRules`·`filterRules`에서 GPU 수·개월을 정수로 검사 |

새 조회는 데모 모드에서 빈 데이터를 돌려줍니다. 공개 사이트는 데모 모드를 유지합니다. 그래프·경고 표시는 아직 만들지 않았고, 정규화된 데이터만 `getPriceData(resource, query)`로 받을 수 있습니다.

## 로컬에서 실제 AI에 연결하기

1. AI 저장소를 `feat/85-workspace-actions`(dfbc877 이후)로 바꾸고 8000번에서 실행합니다. 모델은 `.env`의 `OPENAI_MODEL`, `OPENAI_REASONING_EFFORT=low`(AI 담당자 요청)를 씁니다. DB 주소(`DATABASE_URL`)와 BE 주소(`BACKEND_BASE_URL`)는 아래 BE와 같은 곳을 가리켜야 합니다.
2. BE를 실행하거나 포트 포워딩합니다. 기본값은 `127.0.0.1:8080`이고 `VITE_API_PROXY_TARGET`으로 바꿀 수 있습니다.
3. FE의 `.env.local`에 다음을 넣습니다. 값 설명은 `.env.example`에 있습니다.
   ```dotenv
   VITE_AGENT_MODE=api
   VITE_AGENT_ENDPOINT=/ai-api/api/v1/chat/stream
   VITE_AI_PROXY_TARGET=http://127.0.0.1:8000
   ```
4. `npm run dev`로 실행한 뒤 로그인하고 질문합니다. Vite의 `localChatAuth`가 브라우저에서 보낸 `X-User-Id`를 지우고, BE `/api/v1/me`로 확인한 사용자 ID만 AI에 붙입니다.

인증 중계는 `serve`에서만 동작하고 빌드 결과물에는 들어가지 않습니다. 배포 환경에서는 게이트웨이(ingress)가 같은 일을 해야 합니다. API 키·DB·토큰은 `VITE_*`에 넣지 않습니다.

## 확인한 범위 (2026-12-08)

- **자동 테스트:** `node --test tests/*.test.mjs` 400개 통과(`list_billing_type` 2개 포함). 새로 추가한 파일은 다음과 같습니다.
  - `workspaceContract`
  - `workspaceRunner`
  - `agentWorkspaceStream`(명세 요청 예시 A의 SSE 재생 포함)
  - `demoWorkspace`
  - `priceApiBePrs`
- **목록 탭 화면 확인(12-08, 데모 가격 데이터·데모 AI, 로그인 끔):** 아래 다섯 경우를 화면에서 확인했습니다.
  - All 탭에서 AI에 "약정 상품만 보여줘" → 위쪽 필터와 탭이 모두 Reserved
  - 탭을 All로 바꾼 뒤 같은 질문을 다시 보냄(위쪽 필터는 이미 Reserved) → 탭이 Reserved로 맞춰짐
  - All 탭에서 위쪽 필터의 GPU 수량만 바꿔 적용 → 탭이 All로 남음
  - 요약 카드의 On-Demand 버튼 → 탭도 On-Demand
  - Spot 탭에서 가격 분포 막대($5–10)를 고름 → 탭이 그 막대의 계약(On-Demand)으로 맞춰짐
- **서버 스키마 대조:** AI 가상환경의 pydantic으로 FE가 만든 view_context가 통과하는 것을 확인했습니다. 반대로 서버가 만든 동작 묶음을 FE가 읽는 것도 확인했습니다.
  - `list_billing_type`(12-08 추가): dfbc877 스키마에서 탭 있음(`reserved`, `all`), 탭 모름, 원가 화면 네 경우가 통과했습니다. 2174bed 스키마는 이 필드를 거절합니다. 이 필드로 실제 모델 질문은 보내지 않았습니다.
- **로컬 실제 연동(모델 호출 없음):** FE 3000 → AI 8000(feat/85) → BE 18080을 띄워 확인했습니다. BE는 V13 jar로 #123만 들어 있고, DB는 점검용 복사본입니다.
  - 인증 중계: 토큰 없음 401, `X-User-Id` 위조 401, 로그인 후 대화 이력 200
  - 실제 화면에서 만든 view_context(가격, 원가 결과, 비교, 필터 후, 상세·즐겨찾기, 선택 질문, 그래프 선택)가 실행 중인 AI의 입력 검증을 통과함. 질문을 비워 보내 모델 호출 전에 확인함
  - 동작 실행: 원가 입력 고치기와 로컬 BE 원가 계산, 필터, 비교, 상세, 즐겨찾기 서버 저장이 모두 완료됨
  - #123 조회(변경 원인, 통화 점검, 환율 추이)를 실제 BE 응답으로 읽음. #124와 #115는 jar에 없어 404와 출처 기본값으로 처리됨
- **데모 화면:** `VITE_AGENT_DEMO_WORKSPACE=true`로 채팅 질문 → 동작 실행 → 완료 표시 → 도착 화면 추천까지 확인했습니다.
- **로컬 실제 연동(모델 호출 4회):** 같은 구성에서 질문 4개만 보냈습니다.

| 질문 | 결과 |
|---|---|
| "앞의 두 상품을 비교 화면에 열어줘." | compare_offerings 실행 완료. 비교 화면 추천 질문이 붙음 |
| "H100 1년 약정 상품만 보여줘." | apply_filters(H100, Reserved, 12개월) 실행 완료 |
| (원가 화면) "GPU 16장으로 바꾸고 다시 계산해줘." | 동작 없이 "환율"을 되물음. 로컬 BE에 은행 키가 없어 환율이 비어 있었기 때문(아래 '남은 차이' 1번) |
| 가격표 영역을 선택해 그대로 보냄 | `capabilities: []`라 동작 없이 설명만 옴. 고른 상품의 정확한 단가($1.755)를 근거로 답하고, 추천 질문은 `followup_capabilities`의 동작(상세 열기 등)으로 옴 |

## 남은 차이 (2026-12-08 실제 연동에서 발견)

1. **환율은 BE 값만 씁니다(고침).** 설계는 "BE가 은행 고시 환율을 저장해 두고, 조회가 실패하면 마지막(전날) 값을 준다"입니다. FE는 그 값을 환율 칸에 실제 입력으로 채우므로 `cost_draft`에도 환율이 실리고, AI가 그대로 계산까지 진행합니다.
   - 예전에는 BE가 기본값(`source: default`)을 주거나 호출이 실패하면 칸을 비운 채 계산에만 1,440원을 썼습니다. 이 대체값과 회색 예시 1,440을 없앴습니다(`src/utils/costFx.js`의 `costFxNotice`).
   - 지금은 쓸 환율이 없으면 칸을 비우고 "적용할 환율을 직접 입력해 주세요"를 보여 줍니다. 빈 환율은 계산 요청 검사에서 막히고, AI는 환율을 되묻습니다(설계대로).
   - BE도 고쳤습니다(BE #131, 12-08 dev 병합, main 반영 전). 예전 `/fx/usd-krw`는 받은 값을 메모리에만 둬서, 서버를 다시 켠 뒤 은행 조회가 실패하면 기본값 1,440을 줬습니다.
     - 이제는 저장해 둔 마지막 고시 값을 `source: koreaexim`으로 주고, 값이 하나도 없으면 503을 줍니다.
     - FE는 503을 호출 실패로 받아 직접 입력을 안내하므로 고칠 것이 없습니다.
2. **가격표의 계약 탭을 AI에 따로 보냅니다(고침).** 화면 값마다 이렇게 보냅니다.
   - 가격표(`ProviderList`)의 자체 탭(`selectedTab`): `list_billing_type`
   - 위쪽 필터: `filters.billingType`
   - 이 형식은 AI와 정했습니다(AI dfbc877). AI는 "지금 보는 목록" 질문에 탭 기준으로 답합니다.
   - 목록 탭은 계약을 고를 때와 가격 분포를 고를 때만 위쪽 필터에 맞춥니다. 예전에는 필터를 적용할 때마다 탭이 되돌아갔습니다.
     - 구현은 민아님 A안(`feat/opunyang-preview-integration` 60a1e8b)을 그대로 따릅니다. 필터의 `comparisonBillingType`과 `billingSelectionRevision`이 바뀔 때만 `ProviderList`의 탭이 돌아갑니다.
     - 여기에 AI와 정한 규칙 하나를 더했습니다. AI가 `apply_filters`에 계약 방식이나 약정 기간을 넣으면(`contractChosen`) 값이 지금과 같아도 탭을 맞춥니다. 민아님 브랜치와 합칠 때 `App.jsx`의 `contractChanged` 한 줄이 부딪히는데, 이 줄은 `contractChosen ||`가 붙은 쪽을 남깁니다.
     - 탭을 맞추는 경우
       - 위쪽 필터 패널이나 요약 카드 버튼으로 계약 방식이나 약정 기간이 바뀜
       - AI가 계약 방식이나 약정 기간을 지정함(같은 값이어도)
       - 가격 분포 막대를 고름(그 막대의 계약으로), 분포 선택을 풂(위쪽 필터의 계약으로)
     - 탭을 두는 경우: 사업자·수량·가격·지역 같은 다른 필터만 바꿈. AI도 이때는 탭 값을 `billingType`에 넣지 않으므로(AI dfbc877), Reserved 탭에서 "AWS만 보여 줘"라고 해도 Reserved가 남습니다.
     - GPU를 바꾸면 그 GPU에서 마지막으로 맞춘 계약의 탭으로 돌아갑니다. 맞춘 적이 없으면 All입니다.
3. **답변의 물결표 표기(고침).** AI가 화면 문구의 `$1.75~`를 그대로 옮기면, remark-gfm 기본 설정이 물결표 하나를 취소선으로 바꿔 문장이 지워진 것처럼 보였습니다. `AgentChat.jsx`에서 `singleTilde: false`로 바꿔 `~~두 개~~`일 때만 취소선이 되게 했습니다.
