# 가격 데이터 연동 안내

<!-- # 2026-11-09 | FE·BE·AI/Data 담당자 협의용 API 초안. 서버 구현 및 확정 명세는 아님 -->

## 설정과 담당 경계

`.env.example`을 복사해 `.env.local`에 설정한 뒤 개발 서버를 재시작합니다.

```dotenv
VITE_PRICE_DATA_MODE=api
VITE_PRICE_API_BASE_URL=http://localhost:8080/api/v1/prices
```

- 기본값 `demo`: 기존 고정 데이터로 화면 확인. 리전·사업자·범위 필터에 대한 실제 데이터 검색은 하지 않습니다.
- `api`: 아래 3개 GET API만 사용합니다. 오류·미설정 시 데모로 대체하지 않습니다.
- `VITE_` 변수는 공개됩니다. API 키·DB 비밀번호·모델 키를 넣지 않습니다.
- BE는 로컬 `http://127.0.0.1:3000` 및 배포 사이트 origin에 대한 CORS를 허용해야 합니다. HTTPS 배포에서는 HTTPS API를 사용합니다.
- 현재 인증 없는 JSON GET 기준입니다. 쿠키·토큰 인증이 필요하면 팀 합의 후 서비스에서 추가합니다.
- 수집·정규화·환율·집계·데이터 검증은 BE/Data에서 수행합니다. FE는 API 가격을 재환산하지 않습니다.

## 코드 위치

| 파일 | 역할 |
|---|---|
| `src/services/priceApi.js` | 모드 설정, GET 요청, 쿼리 변환, 응답 검증·화면 형태 변환 |
| `src/hooks/usePriceData.js` | 로딩·성공·오류·재시도, 조건 변경 시 요청 취소와 이전 응답 제외 |
| `src/components/PriceDataState.jsx` | 영역별 로딩·오류·빈 데이터 UI |
| `PriceSummary.jsx` | 요약·계약/약정 선택, 성공 응답의 최저가를 계산기에 전달 |
| `MarketPriceHistory.jsx` | 기간·약정 선택, 시계열 표시 |
| `ProviderList.jsx` | 회사 목록·가격 정렬·재고 토글·엑셀 다운로드 |

경로나 응답 필드가 바뀌면 우선 `priceApi.js`의 엔드포인트와 정규화 함수를 수정합니다. UI 컴포넌트에는 서버 URL을 넣지 않습니다.

## Spring 공통 응답 (2026-11-10 반영)

일반 가격 API는 `{ "success": true, "data": ... }` 형식으로 받습니다. 아래 각 API의 JSON 예시는 **data 내부**입니다. 경로와 가격 내부 필드는 아직 FE 제안이며 실제 BE 명세와 확인해야 합니다. `8080`은 Spring, `8000`은 AI 전용입니다.

- `services/apiResponse.js`에서 HTTP 성공 여부와 `success === true`를 모두 검사합니다.
- 실패는 `error.code`, `error.message`, `error.details`와 HTTP 상태를 유지합니다. 필드 검증 오류는 기존 오류 영역에 사유를 표시합니다.
- `data: []`는 사업자·이력에서 정상 빈 목록으로 표시합니다. 요약 값은 아래 명시적 null 계약을 사용하며 추측해서 0으로 채우지 않습니다.
- 네트워크·취소·시간 초과·JSON 파싱 오류는 서버 업무 오류와 구분합니다.
- AI SSE는 이 공통 래퍼로 해석하지 않습니다.

## 공통 쿼리

모든 요청에 `gpu_model`, `region`, `provider` 및 선택 범위가 전달됩니다.

| 필드 | 값/의미 |
|---|---|
| `gpu_model` | `B300`, `GB300 NVL72`, `VR200 NVL72`, `GB200 NVL72`, `H100`, `H200` |
| `region`, `provider` | 현재 UI 값. `all`은 제한 없음. 실제 서버 ID와 매핑 합의 필요 |
| `billing_type` | `on_demand`, `spot`, `reserved`; 목록은 `custom`, `all`도 사용, 추이는 `all` |
| `contract_months` | 선택 기간 12/36. 미선택은 쿼리 생략. 추이에서는 Reserved 선에만 적용 |
| `gpu_count_min/max` | 인스턴스 GPU 수량 범위 |
| `price_min/max` | USD/GPU-hour 가격 범위 |
| `memory_gb_min/max` | H100에서만 전송. 다른 모델은 생략 |

숫자와 boolean은 URL 쿼리 문자열로 전달됩니다. 고정 UI 경계값(수량 1~72, 가격 0~50)은 데이터팀과 조정해야 합니다. 서버는 범위를 무시하지 말고 적용하거나 지원 불가 오류를 반환해야 합니다.

**모델 범위:** `GB300 NVL72`에 일반 GB300을 섞지 않습니다. 환산 가능한 가격이라고 해서 GPU 1장만 대여 가능한 상품이라는 뜻은 아닙니다.

## 1. 가격 요약: GET /summary

예: `/summary?gpu_model=B300&billing_type=reserved&contract_months=12&region=all&provider=all`

```json
{
  "min_price": 5.51,
  "median_price": 6.5,
  "max_price": 7.94,
  "unit": "USD/GPU-hour"
}
```

위 값은 응답 형식 설명용입니다. 실제 통계는 서버에서 계산합니다.

- 조건에 맞는 전체 비교 표본의 통계입니다. 중앙값은 서버에서 산출하며 FE에서 회사 대표가격으로 다시 계산하지 않습니다.
- 데이터가 없으면 세 가격을 모두 `null`로 반환합니다. 일부만 null이거나 최저 > 중앙 > 최고 순서가 깨지면 오류 처리합니다.
- 가격은 숫자여야 합니다. `"5.51"`, `"$5.51"`은 허용하지 않습니다.
- Reserved 12개월·36개월·기간 미확인은 혼합하지 않습니다. 화면에서 기간 미선택 Reserved는 12개월로 조회합니다.
- 계산기는 성공 응답의 최저가 × 사용자 입력 시간의 단순 추정입니다. 실제 선납·약정 청구액/TCO 계산이 아니며 별도 합의가 필요합니다.

빈 데이터 예:

```json
{"min_price": null, "median_price": null, "max_price": null, "unit": "USD/GPU-hour"}
```

## 2. 시장 가격 추이: GET /history

추가 쿼리: `period_months=1|3|6|12`, `interval=weekly`, `statistic=median`, `billing_type=all`, `contract_months=12|36`.

```json
{
  "unit": "USD/GPU-hour",
  "snapshot_date": "2026-11-09",
  "rows": [
    {
      "date": "2026-11-02",
      "billing_type": "on_demand",
      "contract_months": null,
      "min_price": 5.57,
      "median_price": 9.15,
      "max_price": 17.802,
      "provider_count": 14,
      "offering_count": 21
    },
    {
      "date": "2026-11-02",
      "billing_type": "reserved",
      "contract_months": 12,
      "min_price": 4.74,
      "median_price": 5.5,
      "max_price": 7.94,
      "provider_count": 4,
      "offering_count": 8
    }
  ]
}
```

- 한 행 = 한 주·계약 유형·약정기간입니다. 키 조합은 중복될 수 없습니다. 날짜는 UTC 기준 주간 시작일 `YYYY-MM-DD`입니다.
- 서버는 선택 기간과 필터에 해당하는 행을 반환합니다. FE는 snapshot_date 기준 달력 개월로 표시 범위를 계산하며 월말은 대상 월의 말일로 보정합니다. 시작일이 속한 UTC 월요일 행은 주간 집계이므로 유지하고 축에 포함합니다. 기준일 없는 기존 데모는 마지막 주간 날짜를 사용합니다.
- 빠진 주는 행 생략 또는 중앙값 null. 0원으로 채우거나 과거 값을 자동 복제하지 않습니다.
- 중앙값 null인 행은 선에서 제외합니다. 8일 넘는 관측 공백은 선을 끊습니다.
- 리전별 이력이 없다면 리전 조건을 적용한 것처럼 응답하지 않습니다. 422 등 오류로 명시하거나 별도 지원범위 계약을 합의해야 합니다.
- 응답이 `{"unit": "USD/GPU-hour", "rows": []}`이면 빈 상태로 표시합니다.
- 이력은 시장 집계입니다. 현재 가격 요약·사업자 목록과 시점/표본 차이가 있을 수 있습니다.

## 3. 회사별 대표 가격: GET /providers

추가 쿼리: `billing_type=all|on_demand|spot|reserved|custom`, `include_unknown_stock=true|false`.

```json
{
  "unit": "USD/GPU-hour",
  "providers": [
    {
      "id": "daytona",
      "name": "Daytona",
      "logo_url": "https://example.com/assets/daytona.png",
      "prices": {"on_demand": 7.1, "spot": 4.08},
      "availability": "in_stock",
      "source_url": "https://www.daytona.io/pricing",
      "fetched_at": "2026-11-09T03:45:00Z"
    },
    {
      "id": "quote-company",
      "name": "견적 회사",
      "logo_url": null,
      "prices": {"reserved": null},
      "availability": "unknown",
      "source_url": null,
      "fetched_at": null
    }
  ]
}
```

- 회사 ID는 응답 안에서 고유해야 합니다. `prices`는 조건에 맞는 회사별 계약 유형의 대표 시작 가격입니다.
- 해당 유형의 요금이 없으면 키 생략, 견적 문의는 명시적 null, 확인된 0원만 숫자 0. 가격 미공개를 0으로 보내지 않습니다.
- `availability`: `in_stock`, `out_of_stock`, `preorder`, `waitlist`, `unknown`.
- `source_url`은 GetDeploying 앵커가 아니라 공식 사업자의 가격 근거 페이지여야 합니다. 집계 출처는 별도 필드로 관리합니다. HTTP/HTTPS 외 URL은 링크로 표시하지 않습니다.
- 현재 UI는 한 회사당 하나의 재고·출처를 표시합니다. All에서 여러 유형의 대표 상품이 서로 다르면 이 출처와 상태가 최저가 대표 상품에 대응하도록 응답해야 합니다. 계약별 출처·재고를 모두 보여주려면 응답/UI 확장이 필요합니다.
- FE는 응답에서 선택 유형 가격 오름차순으로 정렬합니다. 동률은 같은 순위. 견적/해당 요금 없음은 하단, 순위 없음.
- All은 서로 다른 계약 유형 중 최저 시작 가격을 고릅니다. 동일 계약조건의 공정 비교 순위라는 의미는 아닙니다.
- 엑셀에는 화면의 현재 목록·순서와 조건이 그대로 전달됩니다. 로딩/오류/빈 목록일 때 다운로드를 비활성화합니다.
- `{"unit": "USD/GPU-hour", "providers": []}`은 빈 상태입니다. 페이지네이션은 현재 없으므로 서버는 조회 범위 전체를 반환합니다. 전체 규모 증가 시 페이지네이션과 전체 내보내기를 함께 협의합니다.

## 상태와 실패 처리

- 영역별 독립 조회: 회사 목록 오류가 그래프까지 막지 않습니다.
- 조건 변경 시 이전 데이터는 즉시 제외하고 새 로딩 상태를 표시합니다. 이전 요청을 취소하고 늦게 도착한 응답은 무시합니다.
- 15초 초과는 시간제한 오류, HTTP 비정상 응답은 오류 상태, 잘못된 JSON/가격 형태는 형식 오류입니다.
- 200의 빈 배열/명시적 null은 정상적인 빈 상태이며 404/500과 구분합니다.
- '다시 시도'는 그 영역의 현재 조건으로 재조회합니다. 자동 무한 재시도는 하지 않습니다.
- 서버 내부 오류/키/스택을 사용자에게 그대로 노출하지 않습니다.

## 연결 전 팀 합의 체크

1. 실제 경로와 필드명, 모델·리전·사업자 ID
2. 중앙값의 표본 단위, 품절/미확인/이상치 포함 정책
3. Reserved 기간과 선납금 환산 기준
4. 이력 기간 기준과 리전·사업자 필터 지원 범위
5. 원본 가격·GPU 수량·환산식·환율 기준일을 전달할 상세 API (현재 목록 계약에는 미포함)
6. 출처·수집 시각·표본 수를 요약 및 그래프 어디에 노출할지 (현재 요약에는 별도 노출 없음)
7. 필터 선택지/최소·최대 범위를 제공할 메타데이터 API (현재 UI 고정값)

이 문서는 프런트 연결 지점을 준비한 것이며, 위 항목과 실제 BE 서버 구현까지 완료했다는 뜻은 아닙니다.

## 검증

```bash
node --test tests/priceApi.test.mjs
npm run build
```

테스트는 실제 서버 없이 성공 응답·빈 데이터·오류·형식 오류·취소·시간제한과 쿼리 전달을 검증합니다.

## 상품 구성 펼치기와 가격 단위

사업자 응답의 `configurations`는 선택 배열입니다. 없으면 상세 사양을 임의 생성하지 않습니다.

```json
{
  "id": "secure-2gpu",
  "name": "Secure Cloud",
  "gpu_count": 2,
  "memory_gb_per_gpu": 288,
  "vcpu": 52,
  "ram_gb": 240,
  "billing_type": "on_demand",
  "contract_months": null,
  "normalized_price_usd_per_gpu_hour": 8.99,
  "node_price_usd_per_hour": 17.98,
  "availability": "in_stock"
}
```

- 대표 가격과 비교 가격은 항상 **USD / GPU 1장 / 1시간**입니다. 노드 전체 가격을 대표 가격으로 보내면 안 됩니다.
- `node_price_usd_per_hour`는 상품 전체의 시간당 가격이며 상세 표의 별도 열에 표시합니다. 미공개 가격은 `null`입니다.
- 환산은 BE가 검증하여 제공합니다. FE는 원본 요금을 임의로 나누거나 약정 가격을 추정하지 않습니다.
- `memory_gb_per_gpu`는 GPU 1장의 메모리이며 서버 RAM 또는 전체 GPU 메모리 합계가 아닙니다.
- GPU 수량·메모리 선택 버튼은 실제 상세 데이터에 선택값이 여러 개일 때만 표시합니다.
- Runpod B300은 제공받은 3개 구성을 사용합니다. 나머지 회사의 상세 구성은 UI 확인용 합성 데이터입니다. GPU 수량·vCPU·RAM 및 3년 할인율(예시 15%)은 실제 상품 조건이 아닙니다. API 모드에서는 이 합성 데이터를 사용하지 않습니다. 가격 미공개 상품은 null을 유지합니다.

## PRICE-001 최신 명세 대조 (2026-11-11)

기준: [가격 요약 명세](https://app.notion.com/p/415513613318806eb3d3e9beedcfc889).
아래 내용은 위 초안 중 PRICE-001에 대한 최신 정정입니다. PRICE-002/003은 별도 대조가 필요합니다.

- 실제 경로는 `GET /api/v1/prices/summary`입니다. 설정 예시는 위 주소를 사용합니다.
- 수량·가격 슬라이더는 기본 경계에서 변경한 쪽만 전송합니다. 예: 가격 0~20이면 `price_max=20`만 전송합니다. 기본값으로 복원하면 해당 경계를 다시 생략합니다.
- H100 메모리 필터 전송 방식은 이번 수정에서 유지합니다. 기본 메모리 경계 생략 여부는 후속 검토 대상입니다.
- Reserved에서만 `contract_months=12|36`을 보내고, 다른 계약 유형에서는 생략합니다.
- 세 가격이 모두 null이면 기존 세 칸과 계산기의 금액을 `—`로 표시합니다. 실제 0원은 `0.00`으로 표시합니다. 오류 시 데모로 대체하지 않습니다.
- 명세의 `offering_count`, `fetched_at`은 추가 예정이며, 받아온 백엔드 DTO에는 아직 없습니다. `data_status`도 명세 표와 응답 예시가 불일치합니다. 제공 시점·빈 응답 예시와 표시 위치를 협의한 뒤 반영합니다.
- 가격 모드는 이번 수정으로 전환하지 않습니다. 실연결은 서버 응답 확인 후 `VITE_PRICE_DATA_MODE=api`와 BASE URL을 설정합니다.

## PRICE-003 v0.4 대조 (2026-11-11)

기준: https://app.notion.com/p/8b951361331883bab40a01c0f17282e5

- All/Reserved에서만 선택한 12·36개월을 전송합니다. 전체 기간이면 생략합니다. On-Demand·Spot·Custom에는 보내지 않습니다.
- Reserved 기간 생략은 문서에 FE 요구 계약으로 명시되었지만 대표가격 선정은 BE 합의·구현 확정 전입니다. 현재 받아온 BE는 기간 없는 Reserved 요청을 거부하므로, 이 조건은 실연결 완료로 간주하지 않습니다. 임의로 12개월을 넣거나 FE에서 기간별 가격을 합산하지 않습니다.
- `include_unknown_stock=false`는 미확인 항목만 제외해야 합니다. 현재 받아온 BE의 전체 빈 배열 반환은 서버 측 확인 대상입니다. FE에서 빈 응답을 임의 복원하지 않습니다.
- configurations는 생략·null·빈 배열을 허용하며, 그 외에는 배열이어야 합니다. source_url은 HTTP/HTTPS 원문 URL 또는 null입니다. 기존 응답 변환이 이 계약을 지원합니다.
- All에서도 빈 prices는 해당 요금 없음, 명시적 null은 견적 문의로 구분합니다.
- 엑셀 조회 조건 시트에 실제 전송한 지역·사업자·약정기간·수량·가격·메모리 범위를 기록합니다. 기본 경계 생략은 제한 없음으로 기록합니다. 더보기로 펼친 수와 무관하게 현재 필터의 전체 목록을 내보냅니다.

## PRICE-004 확정 계약 반영 (2026-11-11)

- 상품 구성 표의 상품명 버튼을 누르면 기존 표 아래에 상세 영역이 열립니다. 동일 상품을 다시 누르거나 닫기를 누르면 닫힙니다. 키보드 Enter/Space로도 조작할 수 있습니다.
- API 모드에서는 `GET {VITE_PRICE_API_BASE_URL}/offerings/{encodeURIComponent(offering_id)}`를 호출합니다. ID는 PRICE-003 `configurations[].id`이며 모델·범위 필터를 쿼리로 보내지 않습니다.
- 응답은 공통 success/data 래퍼 안의 `id`, `name`, `memory_gb_per_gpu`, `vcpu`, `ram_gb`, `billing_type`, `contract_months`, `normalized_price_usd_per_gpu_hour`, `node_price_usd_per_hour`, `availability`를 사용합니다.
- GPU 수량은 004 응답에서 기대하지 않고 클릭한 003 구성의 필수 `gpu_count`를 사용합니다. 원본 가격·통화·환산식·환율·이력·verification·checks는 기대하지 않습니다.
- null 사양·가격은 —, 확인된 숫자 0은 0으로 유지합니다. GPU 1장·1시간 USD 가격과 상품 전체·1시간 USD 가격을 구분합니다.
- 상세 영역에서 로딩·오류·재시도를 처리합니다. 다른 상품 선택·닫기·외부 구성 접기 시 이전 요청을 취소합니다. 잘못된 상품 ID의 응답도 거부합니다. API 오류는 데모로 대체하지 않습니다.
- demo 모드는 이미 존재하는 demoConfigurations 상품만 조회하며, 실제 API 연결 완료를 의미하지 않습니다. 서버 구현 후 API 모드로 200/null/404/오류·취소 응답을 최종 확인해야 합니다.

## PRICE-005 확정 계약 반영 (2026-11-11)

- `GET /api/v1/prices/filters?gpu_model=...`로 필터 패널의 모델별 선택지와 범위를 조회합니다. 초안 필터를 움직일 때 재조회하지 않습니다. PRICE-003 전체 목록을 필터 선택지용으로 호출하지 않습니다.
- regions(code/label), providers(id/name), billing_types(code/contract_months), ranges(gpu_count/price/memory_gb)를 사용합니다. 범위는 각각 null 또는 {min,max}이며 min≤max입니다. GPU 수량 범위도 null을 허용합니다.
- 목록이 모두 비고 세 범위가 모두 null이면 모든 필터·초기화·적용을 비활성화하고 ‘데이터 준비 중’을 표시합니다. 개별 null 범위는 해당 입력을 비활성화합니다.
- min=max는 비활성 고정값으로 표시합니다. 슬라이더 나눗셈을 수행하지 않습니다.
- 새 응답에 없는 리전·사업자·계약·기간은 기본 선택으로, 벗어난 범위는 서버 전체 범위로 초기화합니다. 초기화 버튼도 서버 범위를 사용합니다. 부모 조건은 기존대로 적용 버튼을 누를 때만 바꿉니다.
- 적용한 조건의 ranges를 함께 보관하여, 요청 시 서버의 기본 min/max와 같은 경계는 전송하지 않습니다. 005를 거친 H100의 메모리도 동일한 원칙을 적용하며 H100 전용 제한은 유지합니다.
- 데모의 메타데이터는 기존 데모 구성과 시안 리전에서 생성합니다. 실제 재고·범위 검증 자료가 아니며 API 모드 실패를 이 값으로 대체하지 않습니다. 실제 서버 응답 확인은 서버 구현 후 필요합니다.

## PRICE-006 확정 계약 반영 (2026-11-11)

- `GET /api/v1/prices/models`를 파라미터 없이 App에서 조회하여 상단·푸터에 동일 목록을 전달합니다. 계약은 `data: [{gpu_model_id,model_name}]`입니다.
- 기존 표시 순서 B300, GB300 NVL72, VR200 NVL72, GB200 NVL72, H100, H200 중 응답에 존재하는 모델만 표시합니다. 첫 선택은 해당 목록의 첫 모델이며 이후 유효한 사용자 선택은 유지합니다.
- 로딩·빈 응답·요청 실패·형식 오류는 고정 6개 목록을 유지합니다. 현재 지원하지 않는 모델은 응답 형식 오류로 처리하므로 새 모델 추가 시 FE 지원 범위도 함께 갱신해야 합니다.
- gpu_model_id는 식별 정보이며 다른 가격 API의 gpu_model은 model_name을 사용합니다. 순서·가격 공개 여부 필드는 기대하지 않습니다. 기존 가격 미공개/빈 가격 표시는 이번 수정에서 변경하지 않습니다.
- 모델 탭·푸터 디자인은 변경하지 않습니다. 실제 006 서버 구현 후 목록 일부 응답·빈 목록·오류를 통합 검증해야 합니다.

## 2026-11-13 최신 PRICE-006~008 확인

- 기준 명세: https://app.notion.com/p/API_-v0-1_261112-416690624d2380d1bf94d4db059d07bd
- PRICE-006: `/models`는 쿼리 없이 호출. 상단·푸터는 같은 응답을 사용하고 표시명 `model_name`으로 가격 API 조회. 서버의 현재 계약은 고정 6개 모델이며 기존 빈 응답·실패 시 6개 탭 복구는 유지.
- PRICE-007: 그래프 하단 ‘가격 변경 이력’을 펼칠 때 `/changes` 호출. 그래프의 모델·국가·사업자·수량·가격·메모리·조회 기간·약정 조건을 공유. `billing_type=all`, `min_change_pct=0`, `limit=50`. 그래프 범례는 선 표시 전용이며 변경 이력은 전체 계약 조회. 서버가 반환한 변동액·변동률을 표시하고 주간 그래프로 변동률을 재계산하지 않음. 이전 가격이 0인 경우 변동률 `null`은 `—`. 최신 최대 50건으로 안내하며 전체 변경 건수나 누락 여부를 추정하지 않음. 한 번만 수집된 상품은 정상적으로 변경 목록이 비어 있음.
- PRICE-008: 2026-11-13 조회 문서상 **제안·BE 미구현**. 공개 상태 판단 기준과 추적 사업자 확정 전 실제 요청·가상 공개 시각·가상 가격을 추가하지 않음. 현 UI 유지.
- PRICE-001~005: 전체 약정 선택 생략, 주간 약정별 시계열 분리, 상품명 null·ID 키, 004 GPU 수량은 003 값 사용, 005 사업자 국가 명칭 및 서버 범위 경계 유지 반영.
- 백엔드·AI 코드와 실행 설정은 수정하지 않음. 공개 사이트의 실 API 전환은 별도 HTTPS 백엔드 주소·CORS 준비 후 수행.
