# 가격 데이터 연동 안내

<!-- # 2026-11-13 | 과거 제안·누적 정정 내용을 현재 FE 코드와 확정 계약 기준으로 통합 -->

기준일: 2026-11-13. [API 명세 v0.1_261112](https://app.notion.com/p/API_-v0-1_261112-416690624d2380d1bf94d4db059d07bd)와 해당 명세에 대한 BE 확정 답변을 반영한다. 이 문서는 현재 FE 구현을 설명하며 서버 구현을 대신 정의하지 않는다. 회의에서 언급된 v0.2는 확정본과 변경 목록을 받은 뒤 대조한다.

## 연동 범위와 검증 상태

| 코드 | GET 경로 | FE 사용처 |
|---|---|---|
| PRICE-001 | `/api/v1/prices/summary` | 가격 현황, 예상 이용요금의 기준 단가 |
| PRICE-002 | `/api/v1/prices/history` | 주간 가격 추이 |
| PRICE-003 | `/api/v1/prices/providers` | 사업자 가격 비교, 필터 결과 미리보기, 엑셀 |
| PRICE-004 | `/api/v1/prices/offerings/{offering_id}` | 선택한 상품의 상세 사양·가격 |
| PRICE-005 | `/api/v1/prices/filters` | 모델별 선택지와 범위 |
| PRICE-006 | `/api/v1/prices/models` | 상단·푸터 모델 목록 |
| PRICE-007 | `/api/v1/prices/changes` | 가격 변경 이력 |
| OPS-002 | `/api/v1/ops/collection-status` | 데이터 출처 안내의 최근 수집 시각 |

- PRICE-001~007은 제공된 시험 데이터 기준으로 연동을 확인했다. BE팀도 당시 dev의 6개 모델에서 정상 동작을 확인했다. 이는 정식 V3 데이터·공개 배포 환경 검증을 의미하지 않는다.
- 공개 사이트는 배포용 HTTPS API·CORS와 정식 데이터 검증이 준비되기 전까지 데모 모드를 유지한다. 로컬 API 모드와 공개 사이트 모드는 별개다.
- PRICE-008은 제안·BE 미구현 상태로 확인했다. 공개 상태·대상 사업자·응답 확정 전 호출하지 않는다.
- MST 내부 API와 운영 쓰기 API를 공개 FE에 연결하지 않는다. 수집 현황과 내부 API의 범위는 [운영 API 검토](ops-api-review.md), [MST 검토](master-api-review.md)를 참고한다.

## 설정과 담당 경계

직접 연결하는 로컬 예시:

```dotenv
VITE_PRICE_DATA_MODE=api
VITE_PRICE_API_BASE_URL=http://localhost:8080/api/v1/prices
```

Vite 개발 프록시를 사용하는 예시:

```dotenv
VITE_PRICE_DATA_MODE=api
VITE_PRICE_API_BASE_URL=/price-api/api/v1/prices
VITE_PRICE_PROXY_TARGET=http://127.0.0.1:8080
```

- 설정은 FE의 `.env.local`에 저장하고 개발 서버를 재시작한다. 별도 검증 서버가 8081이면 `VITE_PRICE_PROXY_TARGET`만 해당 주소로 맞춘다. 8081은 프로젝트 공통 BE 포트가 아니다.
- `/price-api` 접두사는 Vite가 제거한다. 기본 프록시 대상은 8080이며 AI용 `/ai-api` → 8000과 구분한다. Vite 개발 프록시는 정적 배포에 포함되지 않는다.
- `demo`가 기본값이다. 시연용 표본·합성 구성을 사용하며 필터 결과가 실제 DB 검색을 보장하지 않는다. `api`에서 설정·요청·응답 오류가 나도 데모로 대체하지 않는다.
- 공개 연결에는 실제 HTTPS API 주소 또는 배포 환경의 프록시가 필요하다. 직접 호출 시 FE origin에 대한 CORS 허용이 필요하다. 로컬 허용 origin은 `http://127.0.0.1:3000`, `http://localhost:3000`이다.
- 현재 FE 클라이언트는 인증 헤더 없이 JSON GET을 보낸다. 배포 인증 방식은 별도 확정 사항이다.
- `VITE_` 값은 공개 빌드에 포함된다. 서버 API 키·DB 비밀번호를 넣지 않는다. FE 연결에 DB 직접 접근은 필요하지 않다.
- 수집·가격 정규화·통화 환산·집계는 BE/Data 영역이다. FE는 API의 **USD / GPU 1장 / 1시간** 값을 재환산하지 않는다. GPU당 단가 비교가 1장만 대여 가능한 상품임을 뜻하지는 않는다.

## 코드 위치

| 파일 | 역할 |
|---|---|
| `src/services/priceApi.js` | 경로·쿼리 생성, 모드 선택, 응답 검증과 화면 형식 변환 |
| `src/services/apiResponse.js` | Spring 공통 응답과 HTTP 오류 처리 |
| `src/hooks/usePriceData.js` | 조건별 로딩·성공·오류·재시도, 요청 지연·취소 |
| `src/utils/filterMetadata.js` | PRICE-005 기준 선택값·범위 복원 |
| `src/utils/contractTerms.js` | 약정기간 유효성·선택·표시 |
| `src/components/PriceSummary.jsx` | 요약 및 계산기에 원본 최저 단가 전달 |
| `src/components/MarketPriceHistory.jsx` | 조회 기간·약정 선택과 주간 그래프 |
| `src/utils/historyPeriod.js`, `src/utils/historySeries.js` | UTC 달력 개월·주간 경계, 약정별 시계열 분리 |
| `src/components/ProviderList.jsx`, `src/components/ProviderDetails.jsx` | 순위·상품 구성·상세 조회 |
| `src/components/GpuFilterPanel.jsx` | 필터 초안, 결과 개수 미리보기, 적용 |
| `src/hooks/useFavoriteHistory.js` | PRICE-002 offering_id로 상품별 주간 이력 조회 |
| `src/services/exportProviders.js` | 현재 조건의 전체 사업자 목록 XLSX 생성 |
| `src/components/Footer.jsx`, `src/components/CollectionStatus.jsx` | 공개용 출처 안내와 최근 수집 시각 |

## 공통 응답과 오류

```json
{"success": true, "data": {"min_price": 7.1, "median_price": 9.07, "max_price": 11.24, "unit": "USD/GPU-hour"}, "error": null}
```

```json
{"success": false, "data": null, "error": {"code": "INVALID_REQUEST", "message": "입력값을 확인해 주세요.", "details": [{"field": "contract_months", "reason": "1 이상의 정수여야 합니다."}]}}
```

위 숫자와 오류 문구는 형식 설명용이며 실제 응답을 의미하지 않는다. 아래 응답 예시는 별도 표시가 없으면 `data` 내부다.

- HTTP 성공과 `success === true`를 함께 확인한다. 오류의 HTTP 상태·`error.code`·`message`·`details`를 보존한다.
- 대상이 아닌 GPU 모델은 404 `RESOURCE_NOT_FOUND`, 잘못된 입력은 400이며 `details`에서 필드·사유를 확인한다. 상품 상세 404는 결측값과 구분한다.
- `data: []`는 사업자·추이의 기존 빈 응답 호환 처리다. 정상 응답 구조는 각 API의 객체·배열 계약을 따른다.
- 가격은 유한한 0 이상 숫자 또는 계약상 null이다. 숫자 문자열을 환산하지 않으며 가격 미확인을 0원으로 바꾸지 않는다.
- 가격 요청 제한은 15초다. 조건 변경·닫기·해제 시 이전 요청을 취소하고 늦은 응답을 제외한다. 영역별 오류·재시도를 제공한다.
- AI SSE는 이 JSON 래퍼로 해석하지 않는다. [Agent 안내](agent-api.md)를 따른다.

## 공통 조회 조건

모델·필터 조건은 `/summary`, `/history`, `/providers`, `/changes`에 전달한다. `/models`와 상품 상세는 쿼리를 붙이지 않는다. `/filters`는 `gpu_model`만 사용한다.

| 필드 | 현재 계약과 FE 처리 |
|---|---|
| `gpu_model` | PRICE-006의 `model_name`. 지원 범위는 B300, GB300 NVL72, VR200 NVL72, GB200 NVL72, H100, H200 |
| `region` | PRICE-005 `regions[].code` 또는 `all`. 현재 의미는 사업자 본사 국가이며 실제 판매 리전이 아님 |
| `provider` | PRICE-005 `providers[].id` 또는 `all` |
| `billing_type` | 요약: `on_demand/spot/reserved`; 목록: `all/on_demand/spot/reserved/custom`; 추이·변경 이력: `all` |
| `contract_months` | 선택한 1 이상 정수. 전체·선택지 없음이면 생략. 목록은 All/Reserved에서만 전송하며 요약은 Reserved에서만 전송 |
| `gpu_count_min/max` | 상품의 GPU 수량. PRICE-005 기본 경계와 같은 쪽은 생략 |
| `price_min/max` | USD/GPU-hour 범위. PRICE-005 기본 경계와 같은 쪽은 생략 |
| `memory_gb_min/max` | 현재 FE는 H100에서만 사용. PRICE-005 기본 경계와 같은 쪽은 생략 |

- `contract_months` 생략은 전체 약정기간이다. 기간 미확인 값은 null로 보존하며 12개월로 추정하지 않는다.
- 범위 초기화는 서버 `ranges` 기준이다. 1~72장·0~50달러를 모든 요청에 고정 전송하지 않는다. 초기 조회도 PRICE-005의 범위를 확인한 뒤 요청한다.
- 전체 기간 선택과 기본 UI 선택은 구분한다. 요약은 명시적 `all`이면 기간을 생략하지만 선택이 유효하지 않으면 첫 서버 기간을 선택할 수 있다. 그래프는 초기 12개월 값이 선택지에 있으면 사용하고, 없으면 첫 서버 기간을 사용한다. 선택지가 비면 기간을 생략한다. 모든 화면의 ‘전체 기본값’ 통일은 정책 확정 후 별도 작업이다.
- 필터의 계약 ‘전체’는 사업자 비교에 적용한다. 전체 계약을 지원하지 않는 요약에는 `billing_type=all`을 보내지 않고 마지막 개별 계약 유형을 유지한다. 그래프 범례는 조회 계약 필터가 아닌 선 표시 전용이다.
- GB300 NVL72에 일반 GB300을 섞지 않는다. 다른 모델·계약의 가격을 복사해 빈 값을 채우지 않는다.

## PRICE-001 · 가격 요약

```json
{"min_price": 7.1, "median_price": 9.07, "max_price": 11.24, "unit": "USD/GPU-hour"}
```

- BE가 계산한 최저·중앙·최고를 그대로 사용한다. FE는 사업자 대표가격으로 중앙값을 다시 계산하지 않는다.
- 정상 빈 응답은 세 가격 모두 null이다. 일부만 null이거나 `min_price ≤ median_price ≤ max_price`를 만족하지 않으면 형식 오류다. 실제 0원은 0.00으로 표시한다.
- 화면만 소수 둘째 자리로 표시한다. 숫자 애니메이션·반올림과 관계없이 예상 이용요금 계산에는 최종 원본 최저가를 전달한다.
- 예상 이용요금은 GPU 1장 기준 최저 단가 × 사용 시간이다. 선납·실제 청구액·원가·권장 판매가 계산이 아니다.
- 현재 FE가 사용하는 요약 필드는 위 4개다. `offering_count`, `fetched_at`, `data_status`를 필수 필드로 요구하지 않는다.

## PRICE-002 · 주간 추이

추가 조건: `period_months=1|3|6|12`, `interval=weekly`, `statistic=median`. 기본 조회 기간은 **달력 3개월**이다.

```json
{"unit": "USD/GPU-hour", "snapshot_date": "2026-11-12", "rows": [{"date": "2026-11-09", "billing_type": "reserved", "contract_months": null, "min_price": 4.25, "median_price": 6.32, "max_price": 12.05, "provider_count": 13, "offering_count": 118}]}
```

- 한 행은 UTC 주간 시작일·계약 유형·약정기간 조합이다. 날짜는 `YYYY-MM-DD`, 두 count는 0 이상 정수이며 키 조합은 중복되지 않는다.
- 축 끝은 `snapshot_date`다. 달력 개월을 빼고 월말을 보정하며 시작일이 속한 UTC 월요일의 집계 행을 유지한다. 기준일 없는 기존 데모는 마지막 행 날짜로 보완한다.
- Reserved `contract_months`는 null 또는 양의 정수다. 전체 기간 조회는 기간별·미확인별 선으로 분리하여 같은 주차의 다른 기간을 연결하지 않는다.
- 중앙값 null 행은 제외하며 빠진 값을 0원·복제값·추정값으로 채우지 않는다. 8일을 넘는 공백은 선을 끊는다.
- 매일 수집해도 주간 행으로 집계되므로 5일 데이터가 점 5개가 되는 것은 아니다. 일별 API 지원은 확정되지 않았다.
- 요약·목록과 관측 시점·표본이 다를 수 있다. 정상 빈 결과는 rows 빈 배열이다.

### 즐겨찾기 상품별 주간 이력 (2026-11-16 PRICE-002 확장)

`GET /api/v1/prices/history?gpu_model=B300&billing_type=all&period_months=3&interval=weekly&statistic=median&offering_id=<상품ID>`

- 선택 필드 `offering_id`는 PRICE-003 `configurations[].id`다. 상품 하나씩 최대 4개 동시 조회한다. 다른 공통 필터와 AND로 적용하며, `gpu_model`은 저장한 상품의 모델을 사용한다. PRICE-007 전용 `limit`, `min_change_pct`는 보내지 않는다.
- 응답 형식은 위와 같으며 상품 ID가 없으므로 요청한 `(model, id)`로 연결한다. 상품 행은 최저·중앙·최고가가 같고 사업자·상품 수는 각각 1이다. 단가를 FE에서 재환산하지 않는다.
- VALID 관측(기존 confirmed)만 집계한다. 같은 주의 마지막 VALID 관측을 사용하며 같은 가격인 관측 주도 유지한다. 없는 주는 채우거나 보간하지 않는다. 각 상품의 `snapshot_date`로 기간을 자르고 공통 축에 포함한다.
- `snapshot_date: null, rows: []`는 정상이다. 없는 ID는 404 RESOURCE_NOT_FOUND, 다른 모델 ID는 400 INVALID_INPUT(`details[].field=offering_id`)다. 한 상품의 오류는 그 상품 선만 제외하며 시장 그래프·다른 상품은 유지한다.
- PRICE-003 현재가 점은 이력과 독립적이다. 시작가·범위가·협의가·비공개 상품은 VALID 이력이 없어 현재가만 표시될 수 있다. 현재 목록/현재 가격이 없어도 저장한 상품 ID의 과거 이력 조회는 수행한다.
- BE PR #22가 들어간 `refactor/10-getdeploying-schema-be` 버전이 필요하다(main 미반영, 2026-11-16 공유 기준). 현재 DB는 상품별 관측 1개이므로 점 하나가 정상이다. 정기 수집 시작 일정은 별도 확인한다. 상세 흐름은 [상품 즐겨찾기](favorites.md)를 참고한다.

## PRICE-003 · 사업자별 가격과 상품 구성

```json
{
  "unit": "USD/GPU-hour",
  "providers": [{
    "id": "example-provider", "name": "예시 사업자", "logo_url": null,
    "prices": {"on_demand": 8.99, "reserved": null}, "availability": "unknown",
    "source_url": null, "fetched_at": null,
    "configurations": [{
      "id": "example-offering", "name": null, "gpu_count": 2,
      "memory_gb_per_gpu": 288, "vcpu": 52, "ram_gb": 240,
      "billing_type": "on_demand", "contract_months": null,
      "normalized_price_usd_per_gpu_hour": 8.99, "node_price_usd_per_hour": 17.98,
      "availability": "unknown"
    }]
  }]
}
```

- `providers[].id`와 구성의 `id`는 각각 고유해야 한다. 회사 이름은 필수, 구성의 `name`은 null 허용이다. 이름이 없으면 모델명만 표시하고 수량·메모리는 별도 열에 유지한다. 행 키와 상세 요청에는 이름이 아닌 구성 ID를 사용한다.
- `gpu_count`는 1 이상 정수다. 수량을 모르는 상품은 BE가 구성 배열에서 제외한다. 메모리는 GPU 1장당 GB이며 서버 RAM·총 GPU 메모리와 구분한다.
- `normalized_price_usd_per_gpu_hour`는 GPU 1장·1시간, `node_price_usd_per_hour`는 상품 전체·1시간이다. FE가 나누거나 약정 할인율을 추정하지 않는다.
- `prices`의 해당 유형 키 생략은 ‘해당 요금 없음’, 명시적 null은 ‘견적 문의’다. 구성 표와 상세의 GPU당 null 가격도 현재 ‘견적 문의’로 표시한다. PRICE-008 공개 상태 구분을 이 null만으로 추정하지 않는다.
- `configurations` 생략·null은 빈 배열로 처리한다. 상세 사양을 합성하지 않는다. 원본 상품명이 있으면 그대로 사용한다.
- 계약 선택지는 목록의 All/On-Demand/Spot/Reserved/Custom이다. All은 사업자별 공개 가격 중 최저값으로 정렬한다. 같은 값은 동률이며 견적·해당 요금 없음은 하단에 순위 없이 표시한다.
- 사업자 수는 배열 길이, 상품 구성 수는 각 configurations 길이의 합이다. 10개씩 더보기와 무관한 전체 응답 기준이며 현재 계약 탭·적용 필터 기준이다.
- API 조회는 `include_unknown_stock=true`로 전체 재고를 받는다. 알려진 재고가 있을 때만 ‘재고 미확인 숨기기’를 노출하고 FE에서 사업자·구성을 숨긴다. 모두 unknown이면 버튼을 표시하지 않는다.
- 재고 값은 `in_stock/out_of_stock/preorder/waitlist/unknown`이다. 로고 null이면 회사 첫 글자로 대체한다.
- `source_url`은 가격 수집 출처의 웹 URL 또는 null이다. HTTP/HTTPS만 링크로 사용하며 ‘가격 수집 출처’로 안내한다. GetDeploying 등 실제 수집 페이지를 공식 사업자 페이지로 바꿔 쓰지 않는다. 사업자 홈페이지는 가격 근거와 구분한다.
- 사업자당 출처·재고가 하나이므로 대표가격과 어떤 구성을 기준으로 대응하는지는 BE 확인 사항이다. 계약별 출처·재고를 FE에서 임의 생성하지 않는다.
- 빈 결과는 providers 빈 배열이다. 현재 응답은 페이지네이션 없이 전체 목록이다.

### 엑셀 다운로드

2026-11-17: 공개 배포 빌드에서는 버튼을 비활성화하고 `exportExcel` 진입부에서도 실행을 막는다. 표시 문구는 화살표 없는 ‘엑셀 다운로드’다. XLSX 생성·다운로드 코드는 보관하며 Vite 개발 서버(`import.meta.env.DEV`)에서만 기존 동작을 유지한다. 이는 공개 화면의 기능 중단이며 데이터 이용 허가를 뜻하지 않는다.

`사업자 가격` 시트에는 순위·회사·모델·계약·시작 단가·가격 상태·재고·출처·출처 확인 시각이 들어간다. `조회 조건` 시트에는 모델·탭·사업자 국가·사업자·약정·범위·재고 숨김·전체 내보낸 행 수·생성 시각을 기록한다.

현재 정렬·필터·재고 숨김이 적용된 **전체 사업자 목록**을 내보낸다. 더보기로 펼친 10개에 제한하지 않으며 상품 상세 구성 전체를 내보내는 기능은 아니다. 기본 경계가 생략된 쿼리는 ‘제한 없음’으로 기록한다. 로딩·오류·빈 목록 중에는 다운로드를 비활성화한다.

## PRICE-004 · 상품 상세

- 구성의 상품명 버튼을 누를 때만 `GET /offerings/{encodeURIComponent(offering_id)}`를 조회한다. 모델·범위 쿼리는 붙이지 않으며 응답 ID가 요청 ID와 일치하는지 검사한다.
- 사용 필드: `id`, `name`, `memory_gb_per_gpu`, `vcpu`, `ram_gb`, `billing_type`, `contract_months`, `normalized_price_usd_per_gpu_hour`, `node_price_usd_per_hour`, `availability`.
- GPU 수량은 PRICE-003에서 선택한 구성의 필수 `gpu_count`를 사용한다. PRICE-004에 `gpu_count`를 기대하지 않는다.
- 원본 가격·통화·환산식·환율·관측 이력·`verification`·`checks`는 현 계약의 필수 항목이 아니다.
- null 사양과 상품 전체 가격은 —, GPU당 null 가격은 견적 문의다. 실제 숫자 0은 유지한다. 약정은 null 또는 양의 정수다.
- 같은 상품 다시 클릭·닫기·상품 변경·외부 구성 접기·조회 조건 변경 시 상세 선택과 이전 요청을 정리한다. 404는 상품을 찾을 수 없다는 안내와 재시도를 제공한다.

### PRICE-004 목록 상태 확장 (BE 4703bbf)

- 추가 필드: `listing_status: listed | delisted | null`, `fetched_at: ISO 8601 UTC | null`. 기존 서버에서 필드를 생략하면 미확인(null)으로 유지한다.
- 상태는 상품 상세가 기준이다. PRICE-003 필터 결과에 없거나 재고가 out_of_stock인 것을 delisted로 해석하지 않는다.
- delisted도 PRICE-004와 PRICE-002 offering_id를 계속 조회할 수 있다. FE는 저장을 유지하고 ‘목록에서 내려감’과 해당 fetched_at의 UTC 날짜를 안내한다. 과거 가격은 현재 순위와 구분한다.
- 새로고침 시 listed로 돌아오면 보관 안내가 제거된다. 404·null 상태는 목록에서 내려감으로 표시하지 않는다. 구현 흐름과 테스트 범위는 [상품 즐겨찾기](favorites.md)를 참고한다.

## PRICE-005 · 필터 선택지

- 모델별 `regions[{code,label}]`, `providers[{id,name}]`, `billing_types[{code,contract_months}]`, `ranges{gpu_count,price,memory_gb}`를 사용한다. 계약 메타데이터는 현재 On-Demand/Spot/Reserved이며 ‘전체’는 FE가 추가한다. Custom은 비교 목록 탭에서 선택할 수 있다.
- label null이면 `Intl.DisplayNames(['ko'])`로 국가명을 만든다. 실패하면 국가 코드를 표시하며 요청용 원문 code를 변경하지 않는다.
- ranges의 세 값은 각각 null 또는 `{min,max}`다. `min ≤ max`; 수량은 1 이상 정수다. null 범위는 해당 입력을 비활성화하고 `min=max`는 고정값으로 표시한다.
- 모든 선택지가 비고 ranges 값이 모두 null이면 ‘데이터 준비 중’과 함께 필터·초기화·적용을 비활성화한다.
- 현재 모델 응답에 없는 국가·사업자·계약·기간은 기본 선택으로, 벗어난 범위는 서버 전체 범위로 복원한다. 초기화 버튼도 서버 응답 기준이다.
- 패널의 초안 변경은 적용 전 목록을 바꾸지 않는다. 350ms 대기 후 PRICE-003을 초안 조건으로 조회해 상품 구성 개수만 미리 표시한다. 이전 타이머·요청은 취소한다.
- 선택지용 API는 PRICE-005이고 개수 미리보기용 API는 PRICE-003이다. 범위를 움직일 때마다 선택지를 재조회하거나 추가 집계 API를 호출하지 않는다.
- 적용하면 목록 계약 탭을 동기화하고 처음 10개로 복원한다. 이후 목록 탭은 독립적으로 바꿀 수 있다.

## PRICE-006 · 모델 목록

- 쿼리 없는 GET. `data`는 `[{"gpu_model_id":"nvidia-b300","model_name":"B300"}]` 형태의 배열이다.
- FE 고정 순서 B300 → GB300 NVL72 → VR200 NVL72 → GB200 NVL72 → H100 → H200 중 응답에 있는 모델만 표시한다. 첫 모델을 선택하며 기존 유효한 선택은 유지한다.
- 로딩·빈 배열·오류이면 고정 6개를 유지한다. 모델 추가는 FE 지원 범위도 함께 갱신해야 한다.
- 상단·푸터가 같은 목록을 사용한다. 다른 가격 API에는 ID가 아닌 `model_name`을 전달한다. 표시 순서·가격 공개 여부 필드를 요구하지 않는다.

## PRICE-007 · 가격 변경 이력

- 공개 화면에는 그래프 아래의 별도 가격 변경 이력 표를 표시하지 않는다. 즐겨찾기 그래프도 PRICE-002 offering_id로 전환하여 PRICE-007을 호출하지 않는다. 변경 이력 응답 검증과 미사용 `PriceChanges` 컴포넌트는 추후 사용을 위해 유지한다.
- `data`는 `unit: USD/GPU-hour`와 `changes` 배열이다. 각 행은 `changed_at`, `offering_id`, nullable `offering_name`, `provider{id,name}`, `billing_type`, nullable `contract_months`, `previous_price`, `current_price`, `change_amount`, nullable `change_pct`를 사용한다.
- PRICE-007은 바뀐 가격만 제공하므로 같은 가격으로 관측된 주는 나타나지 않는다. 전체 관측 이력으로 해석하거나 이전 가격의 날짜를 추정하지 않는다. 변경이 없거나 한 번만 수집된 경우 빈 배열은 정상이다.

## 데모와 실데이터 구분

- Runpod B300 3개 구성은 제공 스크린샷 기반이다. 다른 회사의 데모 구성·수량·vCPU·RAM·3년 할인 예시는 UI 확인용 합성 데이터다.
- 데모 시장 이력은 모델별로 준비된 표본을 사용한다. 상품별 이력은 빈 배열이며 시장 선을 복사하지 않는다. 또한 관측 근거 없는 변경 이력·최근 수집 시각은 생성하지 않는다. API 오류를 데모로 감추지 않는다.
- 시험 ZIP 데이터의 별도 로컬 조회와 정식 V3·자동 수집·운영 API 검증은 구분한다. 수집·적재 시각 의미와 가격 집계 정책이 미확정이면 확정된 것처럼 안내하지 않는다.

## 남은 합의와 검증

정식 V3 반영 서버·HTTPS 주소·CORS, v0.2 변경 목록, 가격 상태별 집계·품절 포함 정책, 약정 기본 선택, 대표가격과 출처·재고의 대응, 파일 적재/웹 수집 시각 구분, PRICE-008 상태 기준은 확정 답변 후 반영한다. 원가·권장 판매가는 BE 안내에 따라 별도 확정 전까지 연결하지 않는다. [원가 API 검토](cost-api-review.md)를 참고한다.

```sh
node --test tests/*.test.mjs
npm run build
```

자동 테스트는 쿼리·응답 검증·null·범위·날짜·엑셀·SSE 동작을 확인하며 운영 데이터나 공개 API의 정상 동작을 보장하지 않는다. 정식 데이터 연동 시 6개 모델, 빈 결과, 견적, 다른 약정기간, 상세 404, 출처·단위·수집 시각과 모바일 화면을 함께 확인한다.

## 2026-11-16 · v0.2 표시 반영

- OPS-002의 ARCHIVE_IMPORTED는 파일 적재로 표시한다. 성공 횟수와 last_success_at은 서버 응답을 유지하며 FE에서 별도로 재계산하지 않는다.
- 재고 in_stock·out_of_stock·waitlist·unknown의 점 색상과 접근성 문구를 지원한다.
- 상품 표·상세는 CPU 라벨을 사용하며 API vcpu 키·숫자·null 처리는 그대로다.
- PRICE-003·004의 price_status 표시는 선택 사항으로 별도 화면 표기는 추가하지 않았다. 가격 집계는 서버의 확정 가격 기준을 따른다.
