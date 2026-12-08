# 견적 API 연동

2026-12-07 / `feat/quote-api`

BE PR #118(`feat/117-v11-quotes-news-images`, `19bb461`)의 견적 API 5개와 V11 표 2개에 맞춘 화면이다. 계약 원문은 아래에 있다.

- [견적 API 계약](https://github.com/5PU5/backend/blob/19bb46123816f02b90367066e72ced0954646c98/docs/quote-api-contract.md)
- [V11 표와 칸을 둔 근거](https://github.com/5PU5/backend/blob/19bb46123816f02b90367066e72ced0954646c98/docs/database-v11.md)

PR #118은 아직 병합 전이고 #114(V10) 다음에 병합한다. 계약이 바뀌면 이 문서와 `quoteApi.js`, `quoteModel.js`를 함께 고친다. 목록, 상세, 편집기의 배치와 문구는 API를 확인하려고 붙인 최소 화면이라 FE에서 자유롭게 바꿔도 된다. 바꾸지 말아야 할 것은 아래의 요청 규칙과 "응답 값을 그대로 보이기"다.

## 바뀐 표 (V11)

```mermaid
erDiagram
  users ||--o{ cost_calculations : "원가 기록"
  users ||--o{ quotes : "견적"
  quotes ||--o{ quote_lines : "품목 0개에서 20개"
  cost_calculations ||--o{ quote_lines : "품목이 바탕으로 삼는 원가"
```

| 표 | 칸 | 화면에서 쓰는 곳 |
|---|---|---|
| `quotes` | `quote_id`, `title`, `customer_name`, `status`(`DRAFT`, `SENT`), `valid_until`, `note`, `created_at`, `updated_at` | 목록 줄, 상세 머리, 편집기의 견적 정보 |
| `quote_lines` | `line_no`, `calculation_id`, `gpu_count`, `months`, `unit_price_krw` | 편집기의 품목 칸 4개 |
| `cost_calculations` | `UNIQUE (calculation_id, user_id)`만 더함 | 남의 원가 기록을 품목에 붙이지 못하게 하는 묶음 FK용 |

금액, 이익률, 합계는 표에 없다. BE가 읽을 때마다 품목이 가리키는 원가 기록의 원가와 월 과금 시간으로 계산한다. 그래서 FE는 금액을 계산하지 않고 응답 값을 그대로 보인다. 고객 표, 판(버전), 변경 이력, 수락과 거절 상태, 미리 계산 API는 없다.

## API와 FE 처리

| ID | 메서드 | 경로 | FE 처리 |
|---|---|---|---|
| QUOTE-001 | POST | `/api/v1/me/quotes` | 새 견적 저장. 언제나 초안. 비운 선택 칸은 보내지 않는다(`buildQuote`) |
| QUOTE-002 | GET | `/api/v1/me/quotes?page=0&size=20` | 왼쪽 목록. 최근에 고친 순이고 이전, 다음 쪽만 있다(조건 검색 없음) |
| QUOTE-003 | GET | `/api/v1/me/quotes/{quote_id}` | 상세. 합계, 품목, 확인할 점, 시장 위치 |
| QUOTE-004 | PATCH | `/api/v1/me/quotes/{quote_id}` | 고치기는 바뀐 칸만 보내고 비운 칸은 `null`(`buildPatch`). 상태 버튼은 `{"status": "sent"}`만 보낸다 |
| QUOTE-005 | DELETE | `/api/v1/me/quotes/{quote_id}` | 삭제 확인 뒤 요청. 원가 기록은 남는다 |

원가 기록 API와 원가 화면에 붙인 것:

| 대상 | 동작 | FE 처리 |
|---|---|---|
| `GET /api/v1/me/cost-calculations`, `GET .../{calculation_id}` | `quote_count` | 기록 목록에 "견적 n건" 표식, 상세에 "견적 n건 보기" |
| `DELETE /api/v1/me/cost-calculations/{calculation_id}` | 견적이 쓰면 `409 RESOURCE_IN_USE`, `details`에 `field: quotes` | 삭제 버튼을 미리 막는다. 그사이 견적이 생겨 409가 오면 쓰는 견적 목록과 "견적 화면 열기"를 보인다 |
| 원가 기록 상세 | "이 원가로 견적 만들기" | 그 기록 하나를 품목으로 넣은 새 견적 편집기를 연다. 단가는 고른 판매가, 없으면 권장 판매가로 채운다 |

## 요청 전에 FE가 막는 것

| 칸 | 규칙 |
|---|---|
| `title`, `customer_name` | 100자 이하. 제목을 비우면 BE가 만든 시각으로 붙인다 |
| `note` | 1,000자 이하 |
| `valid_until` | 오늘(한국 날짜)부터. 고칠 때 지난 날짜를 그대로 두면 막지 않는다 |
| `lines` | 20개까지. 0개도 초안으로 저장할 수 있다 |
| `lines[].calculation_id` | 필수. 내 원가 기록에서 고른다(50개씩 세 쪽까지 읽음) |
| `lines[].gpu_count` | 1 이상 100,000 이하 정수 |
| `lines[].months` | 1 이상 120 이하 정수. 비우면 보내지 않아 BE 기본값 1개월 |
| `lines[].unit_price_krw` | 0보다 크고 소수 둘째 자리까지 |

BE는 정수 칸에 소수(예: `1.9`)를 받으면 잘라 쓰지 않고 `400 INVALID_INPUT`을 준다. 서버 오류의 `details[].field`(`lines[0].gpu_count` 등)는 `mapQuoteErrors`가 같은 입력 칸 아래에 다시 붙인다.

## 상태 규칙

| 지금 | `next_statuses` | 화면 |
|---|---|---|
| `draft` | `["sent"]` | 내용 고치기, 보냄으로 표시, 견적 지우기 |
| `sent` | `[]` | 고치기 버튼 없음. "조건을 바꾸려면 새 견적을 만들어 주세요" 안내. 지우기만 남음 |

- 상태 버튼은 응답의 `next_statuses`로만 그린다. FE에 상태 전이표를 따로 두지 않는다.
- 품목이 없거나 유효기간이 지난 견적을 보내면 BE가 `409 INVALID_STATUS_TRANSITION`을 준다. 화면은 "기한 지남" 표식과 안내로 미리 알리고, 서버의 `details[].reason`을 버튼 아래에 그대로 보인다.
- BE는 같은 PATCH로 고치면서 보내기도 받지만, 화면은 고치기와 보내기를 따로 보낸다.

## 오류와 화면

| 응답 | 화면 |
|---|---|
| `400 INVALID_INPUT`과 `field` | 그 칸 아래 빨간 글, 저장 버튼 옆에 "표시한 칸을 확인해 주세요." |
| `401` | 원가와 같이 `authSession.renew`로 재발급을 한 번 받고 같은 요청을 한 번만 다시 보낸다. 또 401이거나 재발급이 안 되면 `authSession`을 지우고 로그인을 안내한다 |
| `404` | "이 견적을 찾을 수 없어요. 지워졌거나 다른 계정의 견적이에요." 다른 사용자의 견적도 404다 |
| `409 INVALID_STATUS_TRANSITION` | 서버 `message`와 `reason`을 그대로 보인다 |
| 시간 초과(20초) | 요청 키가 없어 다시 누르면 초안이 하나 더 생길 수 있다. "목록에서 저장됐는지 확인한 뒤 다시 시도" 안내 |

## 응답 값을 그대로 보이기

- 금액과 이익률은 `totals`, `lines[].monthly_krw`, `lines[].total_krw`, `lines[].margin_rate`를 그대로 쓴다. 화면은 원 단위 자릿수만 정한다.
- `warnings`는 `code`로 분기하고 `message`를 그대로 보인다. `UNIT_PRICE_BELOW_COST`만 빨간 글이다. 저장과 상태 변경을 막지 않는다.
- 권장 판매가는 `calculation.recommended_price_krw`다. 이익률 막대의 목표선은 `calculation.applied_target_margin_rate`(0.9 상한을 적용한 값)를 쓰고, 이 칸이 없는 응답에서만 `target_margin_rate`로 대신한다.
- 시장 위치는 `calculation.market.prices_krw`, 즉 원가 기록을 저장할 때의 시장이다. 견적을 읽는 날의 시장이 아니다. `market`이 `null`이면 그림 대신 안내 문구를 보인다.

## 코드 위치

| 파일 | 하는 일 |
|---|---|
| `src/services/quoteApi.js` | API 5개, 응답 모양 검사, 401과 시간 초과 처리 |
| `src/utils/quoteModel.js` | 요청 본문 만들기, 입력 검사, 서버 오류를 칸에 붙이기, 표시 문구 |
| `src/hooks/useQuoteSession.js` | 원가와 같은 로그인으로 견적 API와 원가 API를 만든다 |
| `src/hooks/useApiResource.js` | 읽기 요청의 로딩, 오류, 다시 시도, 취소 |
| `src/components/QuoteWorkspace.jsx` | 견적 화면(목록, 상세, 편집기 전환)과 원가 화면에서 온 요청 |
| `src/components/quote/QuoteDetail.jsx` | 상세, 상태 버튼, 삭제 |
| `src/components/quote/QuoteEditor.jsx` | 만들기와 고치기 |
| `src/components/quote/QuoteParts.jsx` | 상태 표식, 합계, 품목, 이익률 막대, 시장 위치 |
| `src/components/quote-workspace.css` | 견적에만 있는 스타일. 나머지는 원가 화면의 `cost-*` 규칙을 쓴다 |
| `src/components/CostRecords.jsx`, `CostCalculatorWorkspace.jsx` | `quote_count`, 409 처리, 견적으로 잇는 버튼 |
| `src/components/AgentChat.jsx`, `agent-panel.css`, `src/App.jsx` | 오른쪽 탭의 견적 아이콘과 `#quotes` 주소 |
| `tests/quoteApi.test.mjs`, `tests/quoteModel.test.mjs` | 요청 경로와 본문, 응답 검사, 입력 규칙, 오류 붙이기 |

화면 양식은 원가계산 화면과 같다. 머리말, 카드, 입력 칸, 버튼, 결과 숫자는 `cost-*` 클래스와 [원가 화면 글꼴과 문구](cost-typography.md)의 크기를 쓴다. 견적에만 있는 목록 줄, 상태 표식, 상태 단계, 이익률 막대만 `quote-*` 클래스로 둔다. 상단바와 가격 화면은 main 그대로다.

같은 브랜치에 들어간 가격 화면 변경이 하나 있다. BE dev 계약대로 가격 변경은 원래 통화로 판단하므로, 요청 통화 칸이 빈 관측은 변동 표의 금액이 `null`이다. 원화 보기에서는 "원화 없음", 달러 보기에서는 "달러 없음"으로 적는다(`priceApi.js`, `PriceChanges.jsx`).

## 로컬 확인

1. BE는 PR #118 브랜치를 새 로컬 PostgreSQL 18.6 컨테이너로 띄운다. 공용 DB에 붙이면 병합 전 V11이 공용 DB에 적용되므로 쓰지 않는다.
2. FE `.env.local`에 아래 값을 넣고 `npm run dev`로 띄운다.

```sh
VITE_COST_API_ENABLED=true
VITE_COST_API_BASE_URL=/api/v1
VITE_AUTH_ENABLED=true
VITE_AUTH_API_BASE_URL=/api/v1
VITE_API_PROXY_TARGET=http://127.0.0.1:<BE 포트>
```

3. 로그인 → 원가계산에서 계산하고 저장 → 계산 히스토리의 기록 상세에서 "이 원가로 견적 만들기" → 초안으로 저장 → 상세에서 합계와 품목 확인 → 보냄으로 표시.
4. 원가 기록 목록에서 그 기록의 삭제가 막혔는지, 보낸 견적에 고치기 버튼이 없는지 본다.

공개 Sites 빌드는 `VITE_COST_API_ENABLED=false`라 견적 화면도 "공개 데모에서는 꺼져 있어요" 안내만 보인다.

## 확인한 것

- `node --test tests/*.test.mjs` 343개 통과, `vite build` 성공(500kB 청크 경고는 main부터 있던 것).
- BE `19bb461`을 새 로컬 PostgreSQL 18.6과 시연 가격 데이터, 합성 계정으로 띄워 헤드리스 Chrome으로 눌러 봤다. 목록, 품목 2개 견적의 합계와 확인할 점, 시장 위치, 입력 검사 오류, 만들기, 고치기, 보냄으로 표시한 뒤 고치기 버튼이 사라짐, 지우기, 품목 없는 견적과 기한 지난 견적을 보낼 때의 409 이유, 원가 기록의 "견적 n건"과 삭제 막힘, 원가 기록에서 견적 편집기 열기.
- 1440px, 375px, 다크 모드에서 가로 넘침과 콘솔 오류가 없다.

## 제안 (이 브랜치에 넣지 않음)

| 제안 | 넣지 않은 이유와 조건 |
|---|---|
| GPU 모델 메뉴 하나로 모으기. 모델 목록(사진, 메모리, 최저가)과 필터를 메뉴 하나에 두고 원가계산, 견적을 같은 줄에 둔다 | 상단바 위치를 고정하는 규칙과 부딪친다. 하려면 상단바 규칙부터 FE에서 정한다 |
| 가격을 달러와 원화로 함께 보이기(예: `$3.20 (4,608원)`) | [수집 원화 표시 규칙](dashboard-krw-policy.md)은 FE가 환율로 원화를 채우지 않는다. BE 가격 응답에 수집 원화 칸이 생기면 그 값만 쓴다 |
| 가격 범위 필터의 끝 값을 `step` 자릿수로 보이기(최소는 내림, 최대는 올림) | 서버 소수(예: `3.8718`)가 입력칸에 그대로 보일 수 있다. 서버 값은 두고 보이는 값만 맞추는 작은 수정이라 별도로 한다 |
| 저장 전에 견적 금액 미리 보기 | 미리 계산 API가 없어 금액과 이익률은 저장한 뒤 상세에서 보인다. FE에 계산식을 두지 않으므로, 필요하면 BE에 미리 계산 API를 요청한다 |
