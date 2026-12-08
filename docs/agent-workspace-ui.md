# AI 화면 동작 · UI 작업용 요약

<!-- 2026-12-08 | UI를 붙이는 사람과 AI 도구용. 이 문서만 읽고 시작한다. 구조·계약 세부가 필요할 때만 agent-workspace.md -->

채팅 답변이 끝나면 AI가 고른 화면 동작(비교 열기, 필터 바꾸기, 원가 입력 고치기 등)이 자동으로 실행됩니다. 요청, 검사, 실행은 이미 연결돼 있습니다. **UI 작업은 진행 상태, 추천 질문, 선택 영역을 어떻게 보여 줄지 정하는 일**입니다.

## 열지 않아도 되는 파일

계약 검사와 실행 순서를 맡는 내부 코드입니다. UI만 바꿀 때는 읽거나 고칠 필요가 없습니다.

- `src/utils/workspaceContract.js`, `workspaceRegistry.js`, `workspaceRunner.js`, `workspaceActions.js`
- `src/services/demoWorkspace.js`, `workspaceOfferings.js`, `priceApi.js`
- `dev/localChatAuth.js`, `tests/workspace*.test.mjs`

## UI에서 쓰는 값과 함수

`chat`은 `AgentChat.jsx` 안의 `useAgentChat(...)` 반환값입니다.

| 쓰는 것 | 위치 | 모양 |
|---|---|---|
| `message.workspace` | 채팅 메시지 | `{ status, steps, error }`. 메시지마다 하나 |
| `WorkspaceRunStatus({ run, onStop })` | `src/components/AgentChat.jsx` | 지금의 임시 한 줄 표시. 진행 UI는 이 컴포넌트만 바꾸면 됨 |
| `workspaceRunSummary(run)` | `src/utils/workspaceRunner.js` | 한 줄 문구. 예: `화면 동작 1/2 · 가격 대시보드 필터 변경` |
| `chat.stopWorkspace()` | `useAgentChat` | 실행 중인 동작을 멈춤. 끝난 단계는 화면에 남음 |
| `useWorkspaceRun()` | `src/hooks/useWorkspaceBridge.js` | 마지막 실행 `{ requestId, status, steps, error }` 또는 `null`. 채팅 밖(상단 알림 등)에 보여 줄 때 |
| `message.suggestedQuestions` | 채팅 메시지 | AI 추천 질문 문자열 배열. 누르면 `chat.send(문구)` |
| `suggestionsForPage(message, page)` | `src/components/AgentChat.jsx` | 추천이 만들어진 화면(`message.suggestionsPage`)과 지금 화면이 다르면 AI 추천을 비움 |
| `chat.send(text, options?)` | `useAgentChat` | 보통은 `send(text)`만 씀. 선택 영역 질문은 아래 참고 |

상태 값
- `status`: `running`, `completed`, `failed`, `stale`(질문 뒤 사용자가 화면을 바꿔 실행하지 않음), `cancelled`(멈춤), `duplicate`(같은 요청 재실행 방지, 표시하지 않음)
- `steps[]`: `{ type, label, status, error }`. `label`은 "상품 2개 비교 화면 열기" 같은 완성 문구이고, 단계 `status`는 `pending`, `running`, `done`, `failed`, `skipped`

## 선택 영역 질문

- 가격 화면에서 드래그하고 우클릭해 메뉴를 누르면 질문 칸에 영역 문구가 채워집니다. 흐름은 `SelectionAgentMenu.jsx` → `App.jsx`의 `askAboutSelection` → `AgentChat`의 `selectionRequest`입니다.
- 채워진 문구를 고치지 않고 보내면 설명만 받는 질문이라 화면이 바뀌지 않습니다. 고쳐 보내면 동작도 허용합니다.
- 화면 요소의 표시 속성
  - `data-workspace-sector`: 구역 이름(`market`, `offers`, `trend` 등). 선택 영역과 가장 많이 겹치는 구역이 질문 대상이 됩니다.
  - `data-workspace-offering`: 상품 행. 값은 `["H100","상품 id"]` 형태의 JSON. 지금은 펼친 사업자 행에만 있습니다.

## 데모로 확인하기 (AI·BE 없이)

`.env.local`에 아래 두 줄을 넣고 `npm run dev`를 다시 시작합니다. 실제 응답과 같은 경로로 실행되므로 진행 표시와 추천 질문도 실제와 같은 모양으로 나옵니다.

```dotenv
VITE_AGENT_MODE=demo
VITE_AGENT_DEMO_WORKSPACE=true
```

질문에 아래 낱말을 넣으면 해당 동작이 실행됩니다. 한 질문에 여러 개를 넣으면 순서대로 실행합니다.

| 낱말 | 동작 |
|---|---|
| "원가 화면 열어줘", "즐겨찾기 보여줘", "비교 화면으로 이동" | 화면 이동 |
| 약정 | 필터를 Reserved로 |
| 비교("비교 화면" 제외) | 앞의 두 상품(선택한 상품 먼저) 비교 |
| 상세 | 가격표에서 상품 상세 열기 |
| 즐겨찾기에 추가 | 즐겨찾기 저장 |
| GPU 16장(숫자는 아무거나) | 원가 입력의 GPU 수 고치기 |
| 다시 계산 | 원가 재계산(원가 API가 켜졌을 때만) |
| 청구서 | 청구서 빈칸 채우기 설정 |

## UI에서 정할 것

1. 진행 표시 모양. AI 답변은 이제 고른 상품·조건만 보냅니다(예: "비교 대상 · A사 B300 8장 36개월, …", AI 96d2f1b). 적용 중·완료·실패는 FE 진행 표시가 보여 줍니다.
2. 접힌 사업자 머리 행만 고르면 상품이 0개로 갑니다. 머리 행에도 `data-workspace-offering`을 붙일지

## 지킬 것

- `src/utils/workspace*.js`의 키 이름과 검사는 AI 서버 스키마와 1:1입니다. 바꿔야 하면 AI 담당에게 요청합니다.
- 공개 사이트는 데모 모드를 유지합니다. `VITE_AGENT_DEMO_WORKSPACE` 기본값은 `false`입니다.
- 대화 이력에서 불러온 답변은 동작을 다시 실행하지 않습니다(표시만).
- 새 화면에 동작을 붙이는 경우에만 `useWorkspaceSource`를 씁니다. 방법은 `agent-workspace.md`의 "화면 구역 등록 방법"에 있습니다.
- 가격표 계약 탭을 새로 만들면, 그 구역의 `read()`가 열린 탭을 `listBillingType`으로 돌려줘야 합니다.
  - 값은 `all`, `on_demand`, `reserved`, `spot`, `custom` 중 하나입니다.
  - 위쪽 필터와 달라도 그대로 둡니다.
  - 지금은 `ProviderList`가 돌려줍니다.
  - AI에는 `list_billing_type`으로 갑니다. 이 필드는 AI `feat/85` dfbc877 이후에서만 받습니다.
- 가격표 탭은 계약을 고를 때와 가격 분포를 고를 때만 위쪽 필터에 맞춥니다(민아님 A안 구현). 다른 필터만 바꾸면 사용자가 고른 탭을 둡니다.
  - 탭을 맞출 값은 필터의 `comparisonBillingType`이고, `billingSelectionRevision`이 오를 때만 `ProviderList`의 탭이 돌아갑니다.
  - 필터를 적용하는 새 경로는 `App.jsx`의 `applyGpuFilters(model, filters, { contractChosen })`를 거칩니다. 계약 방식이나 약정 기간이 바뀌면 탭을 맞춥니다.
  - AI처럼 계약 방식·약정 기간을 직접 지정한 경우는 `contractChosen: true`입니다. 값이 지금과 같아도 탭을 맞춥니다. AI는 다른 필터만 바꿀 때 이 값을 보내지 않기로 했습니다(AI dfbc877).
  - 가격 분포를 고르거나 풀 때는 `synchronizeListContract`로 탭만 맞춥니다.

## 더 필요할 때 (`docs/agent-workspace.md`)

| 궁금한 것 | 절 |
|---|---|
| 요청부터 실행까지 전체 흐름 | 흐름 |
| 새 화면에 동작 붙이기 | 화면 구역 등록 방법 |
| 실제 AI에 연결하기 | 로컬에서 실제 AI에 연결하기 |
| 확인한 범위, 남은 차이 | 확인한 범위, 남은 차이 |
