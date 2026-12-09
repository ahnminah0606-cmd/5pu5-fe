# 가격 데이터 연동 안내

<!-- # 2026-11-17 | fav 구현과 BE의 v0.2 확정 안내를 기준으로 오래된 설명 정리 -->

기준일: 2026-11-24. 최신 기준은 [API 명세 v0.3](https://app.notion.com/p/API_-v0-3_261119-41d690624d2380bd9e2bfac380c2fc5b)다. v0.1·v0.2는 과거 기록이다. 이번에는 브라우저로 v0.3 변경 요약·PRICE-002·COST-003을 확인하고, 최신 BE `refactor/10-getdeploying-schema-be`의 계약 문서와 실제 응답을 대조했다. 모든 v0.3 항목의 FE 구현 완료를 뜻하지 않는다.

현재 작업은 `codex/ui-evolution`이며 API 모드의 시장·즐겨찾기·선택 상품 이력은 한국 날짜의 일별 관측을 조회한다. 공개 사이트의 기존 데모는 주간 표본이므로 주간·UTC 안내를 유지한다. BE는 소스 편집 없이 최신 커밋을 받아 기존 검증 DB·8082 포트로 다시 실행했다. AI·BE 환경변수와 DB 데이터는 수정하지 않았다.

대조한 팀 안내:

- [v0.2 최신본 전환·삭제 API 안내 (11/13)](https://theskala.slack.com/archives/D0BHLHXLUTW/p1794536856695359)
- [V3·파일 적재·재고·국가·가격 상태 안내 (11/16)](https://theskala.slack.com/archives/D0BHLHXLUTW/p1794791660841449), [상품별 PRICE-002 계약](https://theskala.slack.com/archives/D0BHLHXLUTW/p1794796731205199)
- [공개 API·CORS·인증·데모 유지 안내](https://theskala.slack.com/archives/D0BHLHXLUTW/p1794804189171599), [VALID 통계·무료 주간 표본 사용 보류 안내](https://theskala.slack.com/archives/D0BHLHXLUTW/p1794808519775669)
- [목록 상태 확장](https://theskala.slack.com/archives/D0BHLHXLUTW/p1794810841064189), [fav 주말 점검·출처 링크 안내](https://theskala.slack.com/archives/D0BHLHXLUTW/p1794813819326129)
- [정식 첫 수집 DB 및 자동 수집 설정 계획 (11/16 밤)](https://theskala.slack.com/archives/C0CBM2LGZ9V/p1794836048815759)

## 연동 범위와 검증 상태

| 코드 | GET 경로 | FE 사용처 |
|---|---|---|
| PRICE-001 | `/api/v1/prices/summary` | 가격 현황, 예상 이용요금의 기준 단가 |
| PRICE-002 | `/api/v1/prices/history` | 시장·즐겨찾기·선택 상품의 가격 추이 |
| PRICE-003 | `/api/v1/prices/providers` | 사업자 가격 비교, 필터 결과 미리보기, 개발 환경의 엑셀 |
| PRICE-004 | `/api/v1/prices/offerings/{offering_id}` | 상품 상세 사양·가격, 즐겨찾기 상품의 목록 상태 |
| PRICE-005 | `/api/v1/prices/filters` | 모델별 선택지와 범위 |
| PRICE-006 | `/api/v1/prices/models` | 상단·푸터 모델 목록 |
| PRICE-007 | `/api/v1/prices/changes` | 클라이언트·응답 검증 유지. 현재 화면에서는 호출하지 않음 |
| OPS-002 | `/api/v1/ops/collection-status` | 데이터 출처 안내의 최근 수집 시각 |

- PRICE-001~007의 시험 데이터 연동과 당시 dev의 6개 모델 정상 동작을 확인한 이력이 있다. BE팀은 11/16에 주말 수집 데이터를 넣은 로컬 BE와 당시 fav 화면의 요청이 모두 200이며 콘솔 오류가 없었다고 별도로 공유했다. 이후 FE 변경이나 공개 환경까지 검증했다는 뜻은 아니다.
- 공개 사이트는 BE 안내에 따라 데모 모드를 유지한다. 제공된 대화에는 공개 HTTPS API 주소가 없으며, 실제 전환에는 서버 버전·데이터·CORS·공개 범위 확인이 필요하다. 로컬 API 모드와 공개 사이트 모드는 별개다.
- v0.3 PRICE-008은 11/23 BE에 구현됐다. 현재 FE는 아직 호출하지 않는다. PRICE-004의 추가 `evidence`도 이번 날짜·정렬 수정에서 새로 표시하지 않는다.
- MST 내부 API와 운영 쓰기 API를 공개 FE에 연결하지 않는다. v0.2에서 MST-003·004·013·014와 OPS-005는 삭제됐다. 호출하거나 복구를 요구하지 않는다. 수집 현황과 내부 API의 범위는 [운영 API 검토](ops-api-review.md), [MST 검토](master-api-review.md)를 참고한다.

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
- 공개 연결에는 실제 HTTPS API 주소 또는 배포 환경의 프록시가 필요하다. BE가 안내한 공개 CORS 대상은 `https://opus-5pus.amina258066.chatgpt.site`(끝 슬래시 없음), 메서드 GET, 경로 `/api/**`이며 배포 서버에서 설정한다. 로컬 허용 origin은 `http://127.0.0.1:3000`, `http://localhost:3000`이다. 실제 배포 후 허용 여부는 별도 확인한다.
- BE 가격 API는 로그인·인증 없이 조회한다는 확정 답변을 받았다. FE는 토큰·API 키·인증 헤더를 보내지 않는 JSON GET 클라이언트를 유지한다.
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
| `src/components/MarketPriceHistory.jsx` | 조회 기간·약정 선택과 일별 그래프(API)·주간 그래프(데모) |
| `src/utils/historyPeriod.js`, `src/utils/historySeries.js` | UTC 달력 개월·주간 경계, 약정별 시계열 분리 |
| `src/components/ProviderList.jsx`, `src/components/ProviderDetails.jsx` | 순위·상품 구성·상세 조회 |
| `src/components/GpuFilterPanel.jsx` | 필터 초안, 결과 개수 미리보기, 적용 |
| `src/hooks/useFavoriteHistory.js` | PRICE-002 offering_id로 상품별 이력 조회 |
| `src/hooks/useFavoriteDetails.js`, `src/utils/favoriteListingStatus.js` | PRICE-004로 목록 상태 확인. 필터 누락과 delisted 구분 |
| `src/components/ProviderLogo.jsx`, `src/utils/providerLogo.js` | API 로고 → 보유 로고 파일 → 이니셜 대체 |
| `src/services/exportProviders.js` | 현재 조건의 전체 사업자 목록 XLSX 생성 |
| `src/components/Footer.jsx`, `src/components/CollectionStatus.jsx` | 공개용 출처 안내와 최근 수집 시각 |

## 공통 응답과 오류

```json
{"success": true, "data": {"min_price": 7.1, "median_price": 9.07, "max_price": 11.24, "unit": "USD/GPU-hour"}, "error": null}
```

```json
{"success": false, "data": null, "error": {"code": "INVALID_INPUT", "message": "입력값을 확인해 주세요.", "details": [{"field": "contract_months", "reason": "1 이상의 정수여야 합니다."}]}}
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
- V3 기준 요약은 현재 목록에 있는 상품의 최신 가격 중 `price_status=VALID`인 단일 가격만 집계한다. 시작가·범위가·협의가·미공개 가격은 제외되며, 품절 상품은 통계에 포함된다. 이 집계는 BE가 수행한다.
- 정상 빈 응답은 세 가격 모두 null이다. 일부만 null이거나 `min_price ≤ median_price ≤ max_price`를 만족하지 않으면 형식 오류다. 실제 0원은 0.00으로 표시한다.
- 빈 요약은 세 칸과 계산기 배치를 유지하고 ‘—’ 및 선택 조건에 집계할 가격이 없다는 안내를 표시한다. 특정 계약 유형의 빈 결과만으로 모델 전체의 공개 여부를 판정하지 않는다.
- 화면만 소수 둘째 자리로 표시한다. 숫자 애니메이션·반올림과 관계없이 예상 이용요금 계산에는 최종 원본 최저가를 전달한다.
- 예상 이용요금은 GPU 1장 기준 최저 단가 × 사용 시간이다. 선납·실제 청구액·원가·권장 판매가 계산이 아니다.
- 현재 FE가 사용하는 요약 필드는 위 4개다. `offering_count`, `fetched_at`, `data_status`를 필수 필드로 요구하지 않는다.

### 새 브랜치 시안 · 회사 순위 전환과 전일 변동 (2026-11-17)

- `codex/price-daily-change-preview`에서는 세 숫자의 크기·기준선을 유지하고 공통 단위를 영역 오른쪽 아래에 한 번만 표시한다. 영역 하단 왼쪽에는 같은 조건의 회사별 최저 단가 상위 최대 3곳을 4초마다 전환한다. 각 행은 순위·로고·회사명·그 회사의 GPU 1장·1시간 단가다. 2·3위 회사가 위의 전체 최저가를 제공하는 것으로 표시하지 않는다.
- 실제 API 모드에서는 PRICE-001과 같은 모델·계약·약정·국가·사업자·수량·가격·메모리 조건으로 PRICE-003을 조회한다. 재고 미확인 숨김은 보내지 않는다. `configurations[].price_status`가 valid(구버전 VALID·confirmed도 허용)인 숫자 가격만 회사별로 묶고 가장 낮은 단가 한 번만 사용한다. 동률은 공동 순위다. `price_status`가 없거나 시작가·범위가·협의가·미공개면 확정 가격이라고 추정하지 않는다.
- 순위 조회 실패·빈 배열은 요약을 숨기거나 데모 회사로 대체하지 않는다. 재시도나 순위 데이터 없음으로 안내한다. 1곳이면 자동 전환하지 않으며, 호버·키보드 포커스·화면 이탈·비활성 브라우저 탭 중에는 멈춘다. 멈춤·다음 아이콘은 표시하지 않는다. 동작 줄이기 설정에서는 첫 순위를 정적으로 표시한다. 로고 대체는 기존 ProviderLogo를 사용하며 회사 링크는 제공된 가격 수집 출처를 연다.
- 최저가·중앙값·최고가의 변동 표시 UI를 추가했지만 **이전 v0.2에는 직전 집계값이 없었다. v0.3에는 `previous`가 추가됐지만 현재 화면의 변동 표시에는 아직 연결하지 않았다.** 실제 API 모드에서는 세 칸 모두 대시를 표시하고 툴팁으로 비교 자료가 없음을 안내한다. 자료가 없는 상태를 ‘변동 없음’으로 표시하지 않는다. PRICE-002 주간 값, PRICE-007 개별 상품 변경, 브라우저에 저장한 어제 숫자로 전일 시장 통계를 추정하지 않는다. 이 시안은 새 API 필드를 요구하거나 기존 응답 검증을 바꾸지 않는다.
- 데모 모드의 회사 순위는 기존 가격 요약에 쓰인 표본과 같다. `summaryPreview.js`의 이전 최저·중앙·최고는 디자인 확인용 고정 예시이며 실제 관측이 아니다. 동일 값은 회색 ‘— 0.0’으로 표시한다. 하단의 전일 대비 예시 문구는 제거하고 변동값 툴팁·접근성 설명에 예시 데이터임을 남긴다. API 모드에는 사용하지 않는다. 표본이 없는 모델·계약과 조건을 바꾼 조회에는 다른 조건의 전일 예시를 재사용하지 않는다.
- 실제 전일 비교 연결 전 BE와 확인할 내용: 동일 조건의 전일 최저·중앙·최고 집계값, 현재·비교 기준일과 UTC 경계, 전일 자료가 없을 때의 null 처리, 현재 통계와 같은 VALID·목록 상태·품절 포함 기준. v0.3의 `previous`는 달력상 어제가 아니라 직전 수집일이며 향후 연결 시 이 의미를 유지한다. BE·AI·DB 변경은 이 FE 작업 범위에 포함하지 않는다.

## PRICE-002 · 가격 추이

API 요청: `period_months=1|3|6|12`, `interval=daily`, `tz=Asia/Seoul`, `statistic=median`. 기본 조회 기간은 달력 3개월이다. 서버 기본값 weekly·UTC에 의존하지 않고 시장·즐겨찾기·선택 상품에 같은 조건을 전송한다.

```json
{"unit":"USD/GPU-hour","snapshot_date":"2026-11-16","rows":[{"date":"2026-11-16","billing_type":"spot","contract_months":null,"min_price":4.08,"median_price":4.08,"max_price":4.08,"provider_count":1,"offering_count":1}]}
```

- 한 행은 한국 날짜·계약 유형·약정기간 조합이다. 일 안에 같은 상품을 여러 번 관측하면 마지막 VALID 관측 하나를 쓴다. 날짜는 서버의 `YYYY-MM-DD`를 그대로 표시한다. FE가 다시 9시간을 더하거나 빼지 않는다.
- 축 끝은 `snapshot_date`이며 각 상품의 기준일로 달력 개월을 계산하고 월말을 보정한다. 일별 시작 경계는 그 날짜이고 월요일로 넓히지 않는다. 조회 기간 자체는 서버가 최신 관측 시각을 기준으로 계산한다.
- Reserved 약정기간은 null 또는 양의 정수다. 전체 약정은 기간별·미확인별 선으로 분리한다.
- 관측하지 않은 날은 행·점·값을 만들지 않는다. 1일을 넘는 간격에서 선을 끊고, 같은 가격이라도 실제 관측한 날의 점은 유지한다. 날짜가 하루뿐이면 점 하나가 정상이다.
- 데모 시장 표본과 명시적 비교 시연 곡선은 기존 주간·UTC 기준이다. 일별 값으로 보간하거나 한국 날짜로 재명명하지 않는다. 주간 표본의 시작 월요일 보존·8일 초과 선 끊김은 그대로 유지한다.
- 정상 빈 조회는 `snapshot_date: null, rows: []`다. 실패를 데모로 대체하지 않는다.

### 즐겨찾기·선택 상품별 이력 (v0.3)

`GET /api/v1/prices/history?gpu_model=B300&billing_type=all&period_months=3&interval=daily&tz=Asia%2FSeoul&statistic=median&offering_id=<상품ID>`

- 선택 필드 `offering_id`는 PRICE-003 `configurations[].id`다. 상품 하나씩 최대 4개 동시 조회한다. 다른 공통 필터와 AND로 적용하며, `gpu_model`은 저장한 상품의 모델을 사용한다. PRICE-007 전용 `limit`, `min_change_pct`는 보내지 않는다.
- 응답 형식은 위와 같으며 상품 ID가 없으므로 요청한 `(model, id)`로 연결한다. 상품 행은 최저·중앙·최고가가 같고 사업자·상품 수는 각각 1이다. 단가를 FE에서 재환산하지 않는다.
- VALID 관측(기존 confirmed)만 집계한다. 같은 한국 날짜의 마지막 VALID 관측을 사용하며 같은 가격인 관측일도 유지한다. 없는 날짜는 채우거나 보간하지 않는다. 각 상품의 `snapshot_date`로 기간을 자르고 공통 축에 포함한다.
- `snapshot_date: null, rows: []`는 정상이다. 없는 ID는 404 RESOURCE_NOT_FOUND, 다른 모델 ID는 400 INVALID_INPUT(`details[].field=offering_id`)다. 한 상품의 오류는 그 상품 선만 제외하며 시장 그래프·다른 상품은 유지한다.
- PRICE-003 현재가 점은 이력과 독립적이다. 시작가·범위가·협의가·비공개 상품은 VALID 이력이 없어 현재가만 표시될 수 있다. 현재 목록/현재 가격이 없어도 저장한 상품 ID의 과거 이력 조회는 수행한다.
- BE PR #22가 들어간 `refactor/10-getdeploying-schema-be` 버전이 필요하다(main 미반영, 2026-11-16 공유 기준). 기존 11/12 시험 데이터와 11/14~15 주말 점검 데이터는 한 주 안의 관측이므로 점 하나가 정상이다. 11/16 밤에는 정식 수집 첫 분량(KST 11/16, UTC 관측일 11/15)의 DB 백업과 11/17 일일 자동 수집 설정 계획이 공유됐다. 이 공지만으로 FE 로컬 DB 반영이나 정기 실행 완료를 간주하지 않는다. 상세 흐름은 [상품 즐겨찾기](favorites.md)를 참고한다.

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

- `providers[].id`와 구성의 `id`는 각각 고유해야 한다. 회사 이름은 필수, 구성의 `name`은 null 허용이다. 상품 표·상세에서 이름이 없으면 모델과 GPU 수량(예: `B300 · 8 GPU`)으로 구분하고, 메모리는 GPU 1장당 별도 열에 유지한다. 원래 상품명은 그대로 사용한다. 행 키와 상세 요청에는 이름이 아닌 구성 ID를 사용한다.
- `gpu_count`는 1 이상 정수다. 수량을 모르는 상품은 BE가 구성 배열에서 제외한다. 메모리는 GPU 1장당 GB이며 서버 RAM·총 GPU 메모리와 구분한다.
- `normalized_price_usd_per_gpu_hour`는 GPU 1장·1시간, `node_price_usd_per_hour`는 상품 전체·1시간이다. FE가 나누거나 약정 할인율을 추정하지 않는다.
- 표와 상세의 CPU 수량 라벨은 `CPU`다. 사업자마다 vCPU·OCPU·코어 단위가 달라 단위 중립적인 라벨을 사용하며, API의 `vcpu` 키·숫자·null 처리는 바꾸지 않는다.
- `prices`의 해당 유형 키 생략은 ‘해당 요금 없음’, 명시적 null은 ‘견적 문의’다. 구성 표와 상세의 GPU당 null 가격도 현재 ‘견적 문의’로 표시한다. PRICE-008 공개 상태 구분을 이 null만으로 추정하지 않는다.
- `configurations` 생략·null은 빈 배열로 처리한다. 상세 사양을 합성하지 않는다. 원본 상품명이 있으면 그대로 사용한다.
- 계약 선택지는 목록의 All/On-Demand/Spot/Reserved/Custom이다. All은 사업자별 공개 가격 중 최저값으로 정렬한다. 같은 값은 동률이며 견적·해당 요금 없음은 하단에 순위 없이 표시한다.
- 사업자 수는 배열 길이, 상품 구성 수는 각 configurations 길이의 합이다. 10개씩 더보기와 무관한 전체 응답 기준이며 현재 계약 탭·적용 필터 기준이다.
- 기본 API 조회는 `include_unknown_stock=true`로 전체 재고를 받아 알려진 재고가 있을 때만 ‘재고 미확인 숨기기’를 노출한다. 켜면 `include_unknown_stock=false`로 다시 조회하여 서버가 상품 단위로 필터링한 목록·구성 개수·회사 시작가를 함께 사용한다. 전체 응답을 기준으로 토글 표시 여부를 유지하므로 필터 결과가 비어도 해제할 수 있다. 모두 unknown이면 버튼을 표시하지 않는다. 이 조건은 요약·시장 추이에는 전달하지 않는다. 데모 모드만 동일 조건을 데모 구성에 적용한다.
- v0.2에서 안내한 실제 재고 값은 `in_stock/out_of_stock/waitlist/unknown`이다. FE는 기존 `preorder`도 호환 처리한다. 각각 초록·빨강·노랑·회색 점으로 표시하며 예약 판매도 노랑이다. 상태 문구는 title과 접근성 이름으로 제공한다. 재고 숨기기는 목록에만 적용하며 요약·추이를 재고 기준으로 재집계하지 않는다.
- 로고는 유효한 API `logo_url`을 우선하고, 없거나 로딩에 실패하면 실제 보유한 `/assets/providers/{id}.png`를 사용한다. 보유 파일은 39개이며, 파일이 없거나 대체 이미지도 실패하면 회사 첫 글자를 표시한다. 없는 로고 파일의 경로를 임의 요청하지 않는다.
- `source_url`은 가격 수집 출처의 HTTP/HTTPS URL 또는 null이다. BE PR #29 안내 기준 사업자별 GetDeploying 페이지(`https://getdeploying.com/{사업자 id}`)를 반환한다. FE는 서버의 유효한 웹 링크를 그대로 사용하고 접근성 이름을 ‘가격 수집 출처’로 안내한다. 상품 링크나 공식 사업자 홈페이지로 임의 교체하지 않는다.
- 사업자당 출처·재고가 하나이므로 대표가격과 어떤 구성을 기준으로 대응하는지는 BE 확인 사항이다. 계약별 출처·재고를 FE에서 임의 생성하지 않는다.
- 빈 결과는 providers 빈 배열이다. 현재 응답은 페이지네이션 없이 전체 목록이다.

### 엑셀 다운로드

2026-11-17: 공개 배포 빌드에서는 버튼을 비활성화하고 `exportExcel` 진입부에서도 실행을 막는다. 표시 문구는 화살표 없는 ‘엑셀 다운로드’다. XLSX 생성·다운로드 코드는 보관하며 Vite 개발 서버(`import.meta.env.DEV`)에서만 기존 동작을 유지한다. 이는 공개 화면의 기능 중단이며 데이터 이용 허가를 뜻하지 않는다.

`사업자 가격` 시트에는 순위·회사·모델·계약·시작 단가·가격 상태·재고·출처·출처 확인 시각이 들어간다. `조회 조건` 시트에는 모델·탭·사업자 국가·사업자·약정·범위·재고 숨김·전체 내보낸 행 수·생성 시각을 기록한다.

현재 정렬·필터·재고 숨김이 적용된 **전체 사업자 목록**을 내보낸다. 더보기로 펼친 10개에 제한하지 않으며 상품 상세 구성 전체를 내보내는 기능은 아니다. 기본 경계가 생략된 쿼리는 ‘제한 없음’으로 기록한다. 로딩·오류·빈 목록 중에는 다운로드를 비활성화한다.

## PRICE-004 · 상품 상세

- 구성의 상품명 버튼을 누르면 `GET /offerings/{encodeURIComponent(offering_id)}`로 상세를 조회한다. 즐겨찾기 상품은 목록 상태 확인을 위해 상세를 열지 않아도 같은 API를 조회한다. 모델·범위 쿼리는 붙이지 않으며 응답 ID가 요청 ID와 일치하는지 검사한다.
- 사용 필드: `id`, `name`, `memory_gb_per_gpu`, `vcpu`, `ram_gb`, `billing_type`, `contract_months`, `normalized_price_usd_per_gpu_hour`, `node_price_usd_per_hour`, `availability`, `listing_status`, `fetched_at`.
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
- 국가 선택지는 사업자 본사 국가 기준이다. 현재 목록에 있는 상품을 기준으로 선택지·범위가 달라질 수 있으며, 가격 범위는 최신 VALID 가격만으로 BE가 계산한다. FE는 API 응답 경계를 사용한다.
- label null이면 `Intl.DisplayNames(['ko'])`로 국가명을 만든다. 실패하면 국가 코드를 표시하며 요청용 원문 code를 변경하지 않는다.
- ranges의 세 값은 각각 null 또는 `{min,max}`다. `min ≤ max`; 수량은 1 이상 정수다. null 범위는 해당 입력을 비활성화하고 `min=max`는 고정값으로 표시한다.
- 기본 필터는 계약 → 약정기간 → 사업자와 GPU 수량·가격 범위다. 데스크톱은 같은 4열 격자에서 계약·약정을 각각 1칸, 사업자를 2칸으로 배치하고, 아래 수량·가격은 각각 2칸으로 동일한 너비를 사용한다. 국가·메모리는 ‘추가 조건’에 넣으며 토글을 상단 초기화 옆에 고정하고 선택된 부가 조건 수도 표시한다. 접어도 선택값을 지우지 않는다. 하단은 검색 결과·적용만 같은 줄에 둔다. 비활성 범위는 빈 입력칸·슬라이더 대신 안내 하나를 표시하고, 고정값도 조작할 수 없는 값으로 안내한다. 모델별 항목 위치와 영역 높이는 유지한다. 화면 600px 이하에서는 선택칸 2열·범위 1열의 세로 배치를 유지한다. API 요청·초기화·적용 규칙은 그대로다.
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

- Runpod B300 3개 구성은 제공 스크린샷 기반이다. 다른 회사의 데모 구성·수량·CPU·RAM·3년 할인 예시는 UI 확인용 합성 데이터다.
- 현재 데모 시장 이력은 B300의 `b300History.json`과 H100·H200의 `modelHistories.json`에 보관한 GetDeploying 무료 주간 표본(기준 2026-11-08)을 사용한다. 상품별 이력은 빈 배열이며 시장 선을 복사하지 않는다. 관측 근거 없는 변경 이력·최근 수집 시각은 생성하지 않는다. API 오류를 데모로 감추지 않는다.
- BE는 무료 주간 데이터셋이 품절 상품을 제외해 자체 집계와 차이가 있으므로 사용 여부를 팀 결정 전까지 보류하라고 안내했다. 현재 데모에 기존 표본이 남아 있는 사실과 별개로, 계속 노출할지 확인이 필요하다. 정식 수집 이력으로 소개하거나 API 모드의 빈 기간을 이 표본으로 채우지 않는다. 이번 문서 작업에서 데이터나 화면은 변경하지 않았다.
- 시험 ZIP의 로컬 조회, BE팀의 주말 데이터 점검, 정식 수집 첫 DB 백업 공유, 자동 수집 가동, 공개 배포 검증은 서로 구분한다. `ARCHIVE_IMPORTED`의 파일 적재 시각을 실제 웹 수집·상품 관측 시각으로 바꾸지 않는다.

## 남은 합의와 검증

이미 확정된 내용: v0.2를 최신 기준으로 사용, 단일 가격의 상태명 VALID(이전 confirmed), 통계에 품절 포함, 본사 국가 필터, 파일 적재 상태 ARCHIVE_IMPORTED, 인증 없는 가격 GET, PRICE-002 offering_id와 PRICE-004 listing_status/fetched_at 지원. 이 항목을 다시 미정 요구사항으로 두지 않는다.

남은 확인은 다음과 같다.

- 공개 HTTPS 주소, V3 및 상품별 추이·목록 상태를 포함한 배포 버전, 사용할 정식 데이터, 실제 CORS 동작과 공개 허용 범위.
- 공유된 정식 첫 수집 DB의 로컬 반영 여부와 6개 모델 재검증. 자동 수집 최초 완료 시각·적재 건수와 이후 주차 기록은 실제 실행 결과로 확인한다.
- 기존 무료 주간 표본의 데모 노출 유지 여부. BE의 집계와 같은 데이터라고 안내하지 않는다.
- 모든 화면의 약정 기본값을 ‘전체’로 통일할지, 대표가격과 사업자 단위 출처·재고를 어떤 구성에 대응시킬지, PRICE-008 공개 상태의 응답·일정.
- 원가·권장 판매가의 확정 명세와 사용 가능 시점. BE 안내에 따라 현재 화면은 유지하며, 별도 확정 전까지 연결하지 않는다. [원가 API 검토](cost-api-review.md)를 참고한다.

```sh
node --test tests/*.test.mjs
npm run build
```

자동 테스트는 쿼리·응답 검증·null·범위·날짜·엑셀·SSE 동작을 확인하며 운영 데이터나 공개 API의 정상 동작을 보장하지 않는다. 정식 데이터 연동 시 6개 모델, 빈 결과, 견적, 다른 약정기간, 상세 404, 출처·단위·수집 시각과 모바일 화면을 함께 확인한다.

## 2026-11-16 · v0.2 표시 반영

- OPS-002의 ARCHIVE_IMPORTED는 파일 적재로 표시한다. 성공 횟수와 last_success_at은 서버 응답을 유지하며 FE에서 별도로 재계산하지 않는다.
- 재고 in_stock·out_of_stock·waitlist·unknown의 점 색상과 접근성 문구를 지원한다.
- 상품 표·상세는 CPU 라벨을 사용하며 API vcpu 키·숫자·null 처리는 그대로다.
- PRICE-003·004의 price_status 표시는 선택 사항으로 별도 화면 표기는 추가하지 않았다. 단일 가격 상태는 V3에서 VALID(이전 confirmed)로 명칭이 바뀌었다. 현재 PRICE-003 구성은 추가 필드를 보존하지만 표시하지 않으며, PRICE-004 화면용 변환은 price_status를 사용하지 않는다. FE는 이 필드를 필수 검증하거나 자체 통계 조건으로 쓰지 않는다.


## v0.4 추가 필드

가격 요약의 nullable p25_price/p75_price를 p25/p75로 정규화한다. 수집 현황의 last_data_at을 실제 가격 저장 시각으로 표시하고 바닥글은 한국 시간으로 표기한다. null이면 저장 이력이 없다고 표시하며 last_success_at으로 대체하지 않는다. daily.no_new_data는 success에 포함된 부분집합으로 검증하고 success에서 빼지 않는다.

## 외부 주간 시장 추이 (BE #140, V19) · 기능 함수만

2026-12-09: 우리 가격 수집은 2026-11-24부터라 그래프(PRICE-002)는 그 전을 그릴 수 없다. infra가 GetDeploying 주간 CSV(CC BY 4.0)를 BE V19 `market_weekly_prices`에 한 번 넣었고, BE는 이것을 `GET /api/v1/prices/market-history`로만 준다. PRICE-002(`price_observations`)와 표본이 달라 서로 섞지 않는다. 이번 작업은 화면 없이 요청·응답·선 변환 함수만 연결했다.

| 함수 | 하는 일 |
|---|---|
| `marketHistoryQuery(model, { periodMonths, contractMonths })` | `gpu_model`, `billing_type=all`, `contract_months`(유효할 때만), `period_months`만 만든다 |
| `hooks/useMarketHistory.js` | 위 쿼리로 `usePriceData('marketHistory')`를 부른다. 데모 모드는 빈 목록 |
| `normalizePriceResponse('marketHistory')` | USD만 받는다. 최저·중앙·최고는 숫자 필수, 사업자 중앙값·사업자 수·상품 수는 null 허용 |
| `marketHistorySeries(kinds, data, contractMonths)` | 그래프 선으로 바꾼다. `id`는 `external:` 접두사, `external: true`, `interval: 'weekly'`, `currency`, `source`를 싣는다 |

- 서버가 받는 쿼리는 `gpu_model`, `billing_type`, `contract_months`, `period_months`(1·3·6·12·24, 생략 시 6), `from`, `to`뿐이다. 그 밖의 키는 400 INVALID_INPUT이다. 특히 `currency`를 보내면 400이므로 화면 통화를 붙이지 않는다(`currencyQuery`·`allowedQuery`·`currencylessPriceResources`에서 모두 뺐다). 2026-12-09 운영에서 `currency=USD`를 붙인 요청이 400인 것을 확인했다.
- 원화 화면에서 이 선을 숨길지, USD로 따로 표시할지는 화면 담당이 정한다. 지난 주의 환율이 없어 FE가 원화로 환산하지 않는다.
- 출처 표기(이름·라이선스·데이터셋 링크·표본 설명)는 라이선스 조건이므로 선을 그릴 때 함께 보여 준다. `source.note`의 문구를 그대로 쓴다.
- 서버는 넣은 날 기준으로 끝난 주만 준다. 2026-12-08에 넣은 파일은 2026-11-30 주까지다. 기간은 오늘 한국 날짜에서 거꾸로 센다.
- 2026-12-09 운영 응답(`period_months=24`) 기준 행 수: H100 477, H200 468, B300 292, GB200 NVL72 151, GB300 NVL72 55, VR200 NVL72 14. 여섯 모델 모두 새 응답 검사를 통과했다. VR200은 Reserved 24·36·48·60개월과 미확인 약정만 있어 12개월 약정을 고르면 선이 없다.
- 화면 연결 예시(로컬 브랜치 `feat/v11-maximal-web`의 `MarketPriceHistory.jsx`가 같은 방식): `useMarketHistory(model, { periodMonths: months, contractMonths: selectedTerm })`의 성공 데이터를 `marketHistorySeries(kinds, data, selectedTerm)`로 바꿔 시장 선 뒤에 붙이고, 범례 표시 여부로 거른다. 그 브랜치는 `currency`를 보내므로 그대로 가져오면 400이 난다.
