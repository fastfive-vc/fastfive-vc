# FASTFIVE 건축물대장 물건찾기 (leads) — 데이터 수집 & 페이지 안내

서울 전체 건축물대장(표제부)을 미리 받아 `web/leads/` 에 구별 JSON 으로 두고, 정적 페이지 `web/leads.html` 에서
**규모(연면적·층수)·주소·건물명·동**으로 물건을 찾고, 건물별 **활동 기록(통화·미팅·제안서·메모)** 과 **제안서 발송 표시**를
Google 드라이브에 저장·연결하는 화면이다. 이번 1차 버전은 **지도 영역을 비워 둔 placeholder** 로 두고 Naver 지도는 나중에 붙인다.

- 페이지: `https://fastfive-vc.github.io/fastfive-vc/leads.html` (대시보드 헤더의 **[건축물대장 검색]** 링크로도 이동)
- 함께 바뀐 것: 대시보드 `index.html` 은 `?driveFile=<fileId>&district=<구>&fileName=<파일명>` 으로 열면
  드라이브의 제안서 JSON 을 자동으로 읽어 기존 사업성검토 대시보드에 적용한다(로그인 전이면 로그인 뒤 이어서 연다).

---

## 1. 구성 파일

```
web/
├─ leads.html                    건축물대장 물건찾기 페이지 (Tailwind CDN · fastfive 토큰 · 한국어 UI)
├─ leads.js                      페이지 로직 (구별 lazy load·검색·필터·상세·활동·제안서)
├─ leads-core.js                 공용 순수 로직 (압축 행 풀기·검색/필터/정렬·활동 요약·URL) — Node require 가능
├─ leads-map.js                  지도 플레이스홀더 모듈 (Naver 지도 교체 지점)
├─ leads/
│  ├─ index.json                 구별 파일 요약 (구 이름·파일·건수·용량·법정동·주용도·수집일)
│  └─ 서울_<구>.json             구별 표제부 데이터 25개 (압축 행 배열)
├─ drive.js                      + 영업활동(활동기록.json) 읽기·추가 (readActivities / addActivity)
└─ src/app.jsx                   + ?driveFile= 제안서 자동 열기, 헤더 [건축물대장 검색] 링크
tools/
├─ fetch-bldrgst.mjs             서울 25개 구·법정동 표제부 수집 스크립트 (Node)
├─ data/seoul-bjdong.json        서울 법정동 코드 표 (25개 구 · 467개 동)
├─ test-leads.mjs                leads-core·수집 스크립트 단위 테스트
└─ test-drive.mjs                + 활동기록(영업활동/활동기록.json) 테스트
```

---

## 2. 데이터 수집 — `tools/fetch-bldrgst.mjs`

### 2.1 원천 API

국토교통부 **건축HUB 건축물대장 정보 서비스 — 표제부 조회**(`getBrTitleInfo`)

```
https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo
  ?serviceKey=<건축물대장 인증키>&sigunguCd=<시군구 5>&bjdongCd=<법정동 5>
  &numOfRows=1000&pageNo=<N>&_type=json
```

- 인증키 우선순위: `--key <키>` → 환경변수 `BLDG_API_KEY` → `web/src/app.jsx` 의 `EMBEDDED_SITE_API_KEYS.bldg` 내장 키.
  키 값은 이 문서·저장소 신규 파일·채팅에 남기지 않는다.
- 표제부 항목 중 최소 필드만 저장한다: 관리번호, 건물명, 도로명/지번 주소, 구/법정동, 건물 동명, 주용도,
  연면적(`totArea`), 대지면적(`platArea`), 건축면적(`archArea`), 지상/지하 층수, 사용승인일(`useAprDay`), 높이(`heit`), 가구수(`hhldCnt`).
- **좌표는 이 API 에 없다.** 이번 버전에는 좌표 필드를 두지 않았고, 나중에 지오코딩/좌표 소스를 붙일 수 있게만 해 두었다(§4 지도 교체).

### 2.2 법정동 코드 확보 방법

표제부 API 는 `sigunguCd`(시도2+시군구3)와 `bjdongCd`(읍면동3+리2)를 **둘 다** 요구한다(비우거나 `*` 로 보내면 0건).
그래서 `tools/data/seoul-bjdong.json` 에 서울 법정동 목록을 미리 만든다.

- 원본: 행정안전부 법정동코드(현행) 공개 자료 — `WooilJeong/code` 저장소 `code/code_dong/code_bdong.json` (2024-8-1 시행 기준, 49,863행)
- 추출 규칙: `시도코드 = 11`(서울특별시) · `말소일자` 없음 · `읍면동명` 있음 · 법정동코드 끝 2자리(리 코드) `00`
- 결과: **25개 구 · 467개 법정동**. 구 순서는 서울 자치구 순, `sigunguCd` 5자리와 `bjdongCd` 5자리를 그대로 API 파라미터로 쓴다.
  (예: 강남구 `11680`, 역삼동 `10100`)
- 새 행정구역 개편이 있으면 위 JSON 을 다시 받아 규칙대로 추출해 `tools/data/seoul-bjdong.json` 을 교체하면 된다.

### 2.3 페이지네이션 — API 가 100행씩만 준다

`numOfRows=1000` 으로 보내도 **응답의 `numOfRows` 는 항상 100** 이다(API 상한).
그래서 첫 페이지 응답의 `totalCount` 와 **응답 `numOfRows`(실제 페이지 크기)** 로 총 페이지 수를 계산해 `pageNo` 를 올린다.
(`numOfRows` 응답을 실제 크기로 쓰므로, 나중에 API 가 1000행을 허용하면 요청 수가 자동으로 줄어든다.)

- 예: 역삼동 `totalCount=4963` → 50페이지(100행 × 50).
- 법정동 하나가 수십 페이지인 경우 페이지를 순차 조회하고, 법정동 여러 개는 `--concurrency`(기본 3, 실행 시 5)로 병렬 조회한다.

### 2.4 재시도(게이트웨이 타임아웃 05 등)

| 응답 | 처리 |
|---|---|
| HTTP 503 / 본문 `OpenAPI_ServiceResponse` `returnReasonCode=05` (게이트웨이 타임아웃), 빈 응답, JSON 파싱 실패, 그 밖의 비정상 `resultCode` | **지수 백오프**(1s → 2s → 4s … 최대 15s, 약간의 지터)로 최대 **8회** 재시도 |
| `returnReasonCode=22` (호출 한도) | 5s × 시도 횟수로 더 길게 대기 후 재시도 |
| `resultCode=03` (NODATA — 표제부 없는 법정동) | 재시도하지 않고 빈 결과로 처리 |
| 네트워크 오류/30초 타임아웃 | 재시도 |

실제 서울 전체 수집에서도 간헐적 05 타임아웃이 자주 발생했고(구당 수십 회), 재시도로 모두 회수했다(실패 동 0).

### 2.5 표제부 중복 정리 규칙

- 표제부 행의 고유번호 `mgmBldrgstPk` 를 **관리번호(key)** 로 쓴다.
- 같은 `mgmBldrgstPk` 가 여러 번 나오면 **처음 나온 행만** 남긴다(페이지 경계에서 데이터가 바뀐 경우 등).
- 관리번호가 빈 행은 `sigunguCd-bjdongCd-bun-ji-dongNm` 조합을 키로 보정한다(조합도 비면 버린다).
- 구별로 정리한 뒤 `(법정동, 주소, 건물명, 관리번호)` 순으로 정렬해 저장한다.
  같은 지번의 주건축물·부속건물처럼 관리번호가 다른 표제부는 각각 남는다.
- **22자리 관리번호(2022년 이후 신축 건물 등)**: API 응답 JSON 에서 `mgmBldrgstPk` 가 22자리 숫자로 내려오는데,
  그냥 `JSON.parse` 하면 IEEE-754 정밀도(2^53)를 넘어 `1e+21` 처럼 뭉개져 **서로 다른 건물의 키가 충돌**한다.
  `parseApiResponse` 는 원문에서 `"mgmBldrgstPk": <16자리 이상 숫자>` 를 문자열로 감싸 정확한 값을 보존하고,
  압축 인코딩도 16자리 이상 키는 문자열 그대로 둔다.

### 2.5.1 수리 노트 (2026-12-24 1차 수집 이슈)

- 1차 수집은 위 큰 정수 처리 없이 돌아, `1e+21` 등으로 뭉개진 관리번호가 충돌해 같은 구 안에서 먼저 온 행만 남고
  **10,829행(원 583,434행의 1.85%)이 중복 제거로 누락**됐다(대부분 2022년 이후 신규 건물). 뒤늦게 발견해 파서를 고쳤다.
- 같은 날 남은 API 호출 한도(10,000회/일, 응답 헤더 `x-ratelimit-limit`·`x-ratelimit-remaining`) 안에서
  손실이 큰 8개 구(**강남·서초·송파·강동·마포·강서·동대문·금천**)를 새 파서로 재수집해 **5,193행을 복구**했다(중복 제거 0, 행수 = API 총건수).
- 나머지 17개 구는 1차 결과를 유지한다: **5,636행 누락**이 남아 있고, 남아 있는 손상 관리번호 977행은 구 간 충돌을 막기 위해
  임시 고유 키 `신규-<구>-<동>-<지번>-<건물명>` 로 대체했다. 일일 한도가 초기화되면 같은 스크립트로 이 17개 구를 재수집
  (`node tools/fetch-bldrgst.mjs --districts ... --force`)하면 실제 관리번호와 누락 행이 모두 채워진다. (2026-12-24 15:10 UTC 예약 작업으로 진행)
- 1차 수집분에서 `서울숲길` 처럼 '서울'로 시작하는 도로명이 주소 조합에서 빠지던 문제도 `leads-core.js` `decodeRow` 를 고쳐 수정했다(1,247행).

### 2.6 저장 형식 — 용량 줄이기(구별 1~3MB)

구마다 같은 접두·접미가 반복되고 주용도·동 이름이 한정적이라, 행을 **배열 + 인덱스** 로 압축한다.
`web/leads/서울_<구>.json`:

```json
{
  "district": "강남구", "sigunguCd": "11680", "generatedAt": "...",
  "source": "국토교통부 건축물대장 표제부 (BldRgstHubService/getBrTitleInfo)",
  "columns": ["key","name","road","jibun","dong","bldDong","use","totArea","platArea","archArea","floorsAbove","floorsBelow","approved","height","households"],
  "count": 24521,
  "dongs": ["역삼동", "개포동", "..."],
  "purposes": ["공동주택", "업무시설", "..."],
  "items": [
    [1024113220, "테스트빌딩", "테헤란로 123", "역삼동 109-16", 1, "A동", 2, 1234.5, 500.25, 300.5, 7, 2, "2003-01-13", 31.2, 12]
  ]
}
```

| 열 | 의미 | 압축 규칙 |
|---|---|---|
| key | 관리번호(`mgmBldrgstPk`) | 숫자면 숫자로 |
| name | 건물명(`bldNm`) | |
| road | 도로명주소(`newPlatPlc`) | `서울특별시 <구> ` 와 끝 ` (<법정동>)` 를 뗀다 → 화면에서 `서울특별시 <구> <road> (<동>)` 로 복원 |
| jibun | 지번주소(`platPlc`) | `서울특별시 <구> ` 와 끝 `번지` 를 뗀다 → 화면에서 `서울특별시 <구> <jibun>번지` 로 복원 |
| dong | 법정동 | `dongs` 배열의 1-based 인덱스 (0=빈 값) |
| bldDong | 건물 동명(`dongNm`) | 건물명과 같으면 빈 값 |
| use | 주용도(`mainPurpsCdNm`) | `purposes` 배열의 1-based 인덱스 (0=빈 값) |
| totArea / platArea / archArea | 연면적 / 대지면적 / 건축면적(㎡) | 소수 2자리 반올림 |
| floorsAbove / floorsBelow | 지상 / 지하 층수 | |
| approved | 사용승인일 | `YYYY-MM-DD` |
| height | 높이(m) | 소수 2자리 반올림 |
| households | 가구수(`hhldCnt`) | |

행 JSON 만 기준으로 라벨 형식 대비 약 35~45% 줄어 **구별 1.8~2.8MB** (서울 25개 구 합계 약 50MB) 수준이 된다.
`web/leads/index.json`:

```json
{ "generatedAt": "...", "source": "...", "columns": [...], "totalCount": ..., "totalBytes": ..., "districtCount": 25,
  "districts": [ { "name": "강남구", "sigunguCd": "11680", "file": "서울_강남구.json", "count": 24521, "bytes": 2500000,
                   "generatedAt": "...", "dongs": [...], "purposes": [...] } ] }
```

### 2.7 실행 방법

```bash
npm run fetch:leads                                          # 서울 25개 구 전체 (이미 받은 구는 건너뜀)
node tools/fetch-bldrgst.mjs --districts 강남구,송파구 --force   # 일부 구 다시 받기
node tools/fetch-bldrgst.mjs --reencode                      # 기존 파일 압축 형식으로 재작성 + index.json 재생성
node tools/fetch-bldrgst.mjs --concurrency 5 --max-pages 0 --retries 8
```

| 옵션 | 기본 | 의미 |
|---|---|---|
| `--out <dir>` | `web/leads` | 출력 폴더 |
| `--districts a,b` | 전체 25개 구 | 일부 구만 수집 |
| `--force` | 꺼짐 | 이미 있는 구 파일도 다시 받기 |
| `--concurrency <n>` | 3 | 동시에 조회할 법정동 수 |
| `--max-pages <n>` | 0(무제한) | 법정동당 최대 페이지 수(디버그용) |
| `--retries <n>` | 8 | 페이지 요청 최대 시도 횟수 |
| `--key <serviceKey>` | 내장 키/`BLDG_API_KEY` | 인증키 직접 지정 |
| `--reencode` | | 재수집 없이 압축 재작성 + index 재생성 |

### 2.8 수집 결과 통계 (2026-12-24)

| 구 | 건수 | 조회 페이지 | 중복 제거(복구 전) | 재시도 | 실패 동 | 파일 크기 | 재수집 |
|---|---:|---:|---:|---:|---:|---:|---|
| 종로구 | 26,230 | 317 | 479 | 53 | 0 | 2.43MB | 1차 |
| 중구 | 18,914 | 229 | 160 | 25 | 0 | 1.76MB | 1차 |
| 용산구 | 23,024 | 254 | 378 | 39 | 0 | 2.32MB | 1차 |
| 성동구 | 18,119 | 193 | 310 | 32 | 0 | 1.81MB | 1차 |
| 광진구 | 24,101 | 248 | 382 | 48 | 0 | 2.47MB | 1차 |
| 동대문구 | 26,994 | 276 | 0 | 14 | 0 | 2.69MB | 재수집(복구) |
| 중랑구 | 26,878 | 276 | 398 | 28 | 0 | 2.76MB | 1차 |
| 성북구 | 33,016 | 353 | 417 | 39 | 0 | 3.27MB | 1차 |
| 강북구 | 25,866 | 263 | 243 | 59 | 0 | 2.61MB | 1차 |
| 도봉구 | 15,318 | 158 | 153 | 39 | 0 | 1.58MB | 1차 |
| 노원구 | 12,616 | 130 | 153 | 19 | 0 | 1.35MB | 1차 |
| 은평구 | 29,826 | 309 | 539 | 67 | 0 | 3.03MB | 1차 |
| 서대문구 | 22,258 | 237 | 337 | 52 | 0 | 2.21MB | 1차 |
| 마포구 | 25,334 | 268 | 0 | 8 | 0 | 2.60MB | 재수집(복구) |
| 양천구 | 17,876 | 182 | 154 | 43 | 0 | 1.90MB | 1차 |
| 강서구 | 25,308 | 259 | 0 | 8 | 0 | 2.79MB | 재수집(복구) |
| 구로구 | 22,374 | 230 | 267 | 59 | 0 | 2.27MB | 1차 |
| 금천구 | 15,190 | 154 | 0 | 10 | 0 | 1.60MB | 재수집(복구) |
| 영등포구 | 27,042 | 291 | 379 | 80 | 0 | 2.67MB | 1차 |
| 동작구 | 23,728 | 244 | 382 | 51 | 0 | 2.41MB | 1차 |
| 관악구 | 31,270 | 319 | 505 | 101 | 0 | 3.16MB | 1차 |
| 서초구 | 17,658 | 181 | 0 | 4 | 0 | 1.93MB | 재수집(복구) |
| 강남구 | 24,521 | 251 | 0 | 8 | 0 | 2.75MB | 재수집(복구) |
| 송파구 | 23,892 | 245 | 0 | 10 | 0 | 2.54MB | 재수집(복구) |
| 강동구 | 20,445 | 209 | 0 | 5 | 0 | 2.17MB | 재수집(복구) |
| **합계** | **577,798** | **6,076** | **5,636** | **901** | **0** | **59.1MB** |  |

- 대상: 서울 25개 구 · 467개 법정동 · 현재 저장 **577,798건** (구별 파일 25개, 합계 59.1MB, 구별 1.35~3.27MB).
- 원 수집(2026-12-24, 동시 5)에서 467개 동 실패 0 · 조회 6,076페이지 · 재시도 1,082회 → raw 583,434행. 이 중 10,829행이 **22자리 관리번호 정밀도 충돌**로 중복 제거됨(아래 수리 노트).
- 같은 날 재수집으로 **8개 구(강남·서초·송파·강동·마포·강서·동대문·금천) 완전 복구** — 이 8개 구는 중복 제거 0·현재 행수 = API 총건수. 나머지 17개 구는 1차 결과 유지(중복 제거 5,636행 = 미복구 누락, 손상 관리번호 977행은 임시 고유 키 `신규-<구>-<동>-<지번>-<건물명>` 로 대체).
- 구별 페이지 수: 1차+재수집 합계 6,076페이지, 재시도 901회. 파일 크기는 압축 형식 사용 후 구별 1.35~3.27MB(관악구 3.27MB가 최대).
- 검증(2026-12-24): 25개 구 파일 count = index count = 577,798, 빈 관리번호 0, 주소 복원 이상 0, 구 간 관리번호 중복 0.

---

## 3. 페이지 — `web/leads.html`

### 3.1 화면 구성

1. **헤더**: FASTFIVE 로고 · `건축물대장 물건찾기` · [사업성검토 대시보드 →] · Google 로그인/이메일.
2. **지도 자리**: `leads-map.js` 플레이스홀더(점선 컨테이너 + 현재 목록 건수·좌표 보유 건수·선택 건물).
3. **검색·필터**
   - 검색: 주소(도로명·지번)·건물명·법정동·동명·관리번호·사용승인일 (공백 낱말 AND)
   - 필터: 구(서울 전체/25개 구), 주용도, **연면적 최소~최대(㎡/평 토글 — 전환 시 입력값 환산)**, 대지면적 최소~최대,
     지상 층수 최소~최대, 사용승인 연도 최소~최대, `제안서 발송한 건물만`, `활동 기록이 있는 건물만`
   - 정렬: 연면적 큰/작은 순(기본 큰 순), 지상층 높은 순, 사용승인 최신/오래된 순, 주소/건물명 가나다순
4. **활동 연결 안내**: 로그인 전에는 Google 로그인 안내(+ OAuth 클라이언트 ID 입력칸 — 대시보드와 같은 localStorage `fastfive_drive_cfg`),
   로그인 후에는 연결 계정·활동 기록 건수·새로고침.
5. **결과 목록**: 구·주소·건물명·연면적(㎡/평)·층수·사용승인, **제안서 발송·활동 N 배지**. 페이지당 50건, 페이지네이션.
6. **상세 모달**: 규모·주소·관리번호 등 전체 항목, 사업성검토 대시보드 새 창 링크, 활동 입력 폼, 날짜별 타임라인.

### 3.2 데이터 로딩 전략 (lazy load + 캐시)

- `leads/index.json` 만 먼저 받아 요약·구 목록·주용도 목록을 만든다.
- **구를 선택하면 그 구 JSON 하나만** fetch 한다(브라우저 HTTP 캐시 `force-cache`, 메모리 캐시 유지).
- `서울 전체` 선택 시: **조건(검색어·필터)이 있을 때만** 25개 구를 3개씩 병렬로 순차 로드하고 진행률(`N/25 구`)을 표시한다.
  조건이 없으면 "구를 선택하거나 검색어·조건을 입력하세요" 안내 + [서울 전체 불러오기] 버튼을 보여 준다(약 50MB 로드 방지).
- **검색어 자동 구 선택**: `서울 전체` 상태에서 검색어에 구 이름(`강남구`)이나 서울에서 유일한 법정동 이름(`역삼동`, `잠실`, …)이 들어 있으면
  그 구만 불러오도록 구를 자동 전환한다. 여러 구에 같은 동 이름(예: `신사동`)은 구를 추정하지 않는다.
- 결과 계산은 필터·정렬·구 로드 시점·활동 버전을 키로 캐시한다. 대량 구를 불러오는 중에는 렌더를 180ms 간격으로 합친다.

### 3.3 Naver 지도 붙이기 (추후)

- 지도 영역은 `leads-map.js` 의 `FastFiveLeadsMap.create(container, { onSelect })` 가 그리는 플레이스홀더다.
  `leads.js` 는 이 모듈의 인터페이스만 호출한다:
  - `setBuildings(list)` — 현재 검색 결과 (Naver 지도에서는 `b.lat && b.lng` 가 있는 건물만 마커로)
  - `setBadges(byKey)` — 제안서/활동 배지(마커 색·라벨용)
  - `focus(building)` — 선택 건물로 이동(`map.setCenter`), 마커 클릭 시 `onSelect(building)` 호출
  - `getState()` / `destroy()`
- 교체 방법: `leads-map.js` 의 `create()` 에서 `naver.maps.Map` 을 만들고 위 함수들을 그대로 구현한다.
  `leads.html` 에 Naver Maps v3 스크립트(`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=...`)와 키를 추가하면 된다.
- **좌표 데이터가 아직 없다.** 나중에 좌표를 넣을 때:
  1. 수집 스크립트 또는 별도 지오코딩 단계에서 `web/leads/서울_<구>.json` 행 끝에 좌표 두 열(위도·경도)을 추가하고 `columns` 를 늘린다.
  2. `leads-core.js` `decodeRow` 에서 `b.lat`, `b.lng` 를 읽는다.
  3. `leads-map.js` 를 Naver 지도로 교체 — 페이지 쪽 수정은 없다.

---

## 4. 활동·제안서 — Google 드라이브 저장

### 4.1 로그인

- 대시보드와 **같은 Google OAuth 클라이언트 ID**(`localStorage.fastfive_drive_cfg.clientId`, [드라이브] 모달에서 입력한 값)와
  같은 GIS Token Client 스코프(`drive openid email`)를 쓴다.
- 로그인한 이메일이 `@fastfive.co.kr` 도메인인지, 토큰에 Drive 스코프가 실제 부여됐는지 확인한다(대시보드와 동일한 검사).
- 액세스 토큰은 탭의 `sessionStorage.fastfive_drive_auth` 에만 둔다(새 탭에서는 다시 로그인).

### 4.2 저장 위치·형식

- 공유드라이브 `0AE74UKX7RvtVUk9PVA` → 저장 루트 `1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg` 아래 **`영업활동/활동기록.json`** 한 파일.
  (없으면 폴더·파일을 자동 생성하고 초기값 `{ "version": 1, "updatedAt": "...", "activities": [] }` 을 쓴다.)
- `activities[]` 레코드:

```json
{
  "id": "act_m..._ab12cd",
  "buildingKey": "1024113220",
  "address": "서울특별시 강남구 역삼동 109-16번지",
  "buildingName": "테스트빌딩",
  "district": "강남구",
  "type": "call | meeting | proposal | note",
  "content": "임대 조건 통화",
  "date": "2026-12-24",
  "userEmail": "kim@fastfive.co.kr",
  "userName": "kim",
  "createdAt": "2026-12-24T06:00:00.000Z",
  "proposalFile": { "fileId": "1AbC...", "fileName": "서울시_강남구_역삼동_109-16_261224_v1.json", "district": "강남구", "addressLabel": "서울시 강남구 역삼동 109-16" }
}
```

- `proposalFile` 은 제안서(`type='proposal'`)에만 들어간다. 페이지에서 드라이브 저장 프로젝트 목록(`listSavedProjects`)에서 JSON 을 골라 연결한다.

### 4.3 동시성·오류 처리

- 추가는 항상 **최신 파일을 다시 읽어 → 내 기록만 덧붙여 → 저장** 한다. 저장 요청에는 메타데이터에서 받은 **ETag 를 `If-Match`** 로 보내,
  다른 사람이 먼저 저장해 HTTP 412(선행 수정)가 오면 최신 내용을 다시 읽고 내 기록만 다시 덧붙인다(최대 4회).
- 같은 `id` 가 이미 있으면 중복 추가하지 않는다.
- `활동기록.json` 이 깨진 JSON 이면 **덮어쓰지 않고** 형식 오류를 안내한다.
- 401(로그인 만료) → 로그인 해제 후 재로그인 안내, 403 → Drive 권한·공유드라이브 접근 안내, 로그인 전 입력 시도 → 로그인 안내.
- 한계: ETag 가 `If-Match` 로 전달되지 않는 환경(API 가 ETag 헤더를 생략하는 경우)에서는 최선노력(마지막 쓰기 우선)이 된다. 팀 규모가 크지 않아 실용상 충분한 수준으로 둔다.

### 4.4 화면 동작

- 건물 상세 → 활동 종류(통화/미팅/제안서/메모) · 날짜(기본 오늘) · 내용(제안서는 연결 파일이 필수, 내용은 선택) → **[기록 저장]**.
- 타임라인은 **날짜 내림차순**으로, 각 항목에 `YYYY-MM-DD` 날짜 배지 · 종류 배지 · 작성자 · 작성 시각 · 내용을 보여 준다.
- 목록 행과 상세 헤더에 **제안서 발송**(제안서 기록이 있을 때, 여러 건이면 숫자) · **활동 N** 배지가 표시된다.
  - `제안서 발송` 배지를 누르면 최신 제안서 JSON 으로 대시보드를 새 창에서 연다.
  - 타임라인 각 제안서 항목의 **[제안서 열기 →]** 도 같은 주소를 연다.
- 필터 `제안서 발송한 건물만` / `활동 기록이 있는 건물만` 으로 좁힐 수 있다.

### 4.5 제안서 클릭 → 대시보드 자동 열기

1. 링크: `index.html?driveFile=<fileId>&district=<구>&fileName=<파일명>` (새 창).
2. `web/src/app.jsx` 가 페이지를 열 때 URL 파라미터를 읽는다.
   - 저장된 로그인 토큰이 유효하면: `loadSavedProject({fileId, fileName, district})` → `applyLoadedData(data)` →
     주소에서 `driveFile·district·fileName` 파라미터를 `history.replaceState` 로 정리하고 드라이브 모달을 닫는다.
   - 토큰이 없거나 만료면: 드라이브 모달을 열고 "로그인하면 이 제안서를 이어서 엽니다" 안내(pending)를 남긴다.
     [Google 로그인] → 토큰 발급 → 자동으로 같은 파일을 불러온다.
   - 사용자가 모달을 닫으면 대기와 URL 파라미터를 정리한다.
3. 파일을 찾지 못하거나 JSON 이 잘못된 경우 모달 안에 오류 메시지를 보여 준다.

---

## 5. 테스트·검증

- `npm test` = `node tools/test-drive.mjs && node tools/test-leads.mjs`
- 단위 테스트(목/스텁, 실제 Google/실제 Drive/실제 배포 사이트 미호출):
  - `test-drive.mjs`: 기존 저장·불러오기·목록·검색·정렬(137 checks) + **활동기록(영업활동/활동기록.json)** 생성·읽기·추가·proposalFile 보존·중복 id 방지·412 충돌 재시도·깨진 JSON 보호·401·기존 파일 재사용 (24 checks 추가 → **161 checks**)
  - `test-leads.mjs`: 압축 행 복원·주소 조합(서울숲길 포함), 평 환산·숫자·날짜, 검색(낱말 AND)·주용도·연면적(㎡/평)·대지면적·층수·연도·제안서/활동 필터, 정렬, 페이지네이션, 활동 요약·검증·레코드, 대시보드 URL, 구 자동 추정, 수집 스크립트(compactRow·dedupe·응답 파싱·22자리 관리번호 보존·05 재시도·페이지네이션·축약 인코딩·index 생성), 실데이터 표본 (**101 checks**)
- Chrome headless(Playwright + `/usr/bin/google-chrome`) 목 테스트: `~/agent-state/work/test_leads_web.py` — **55/55 PASS, pageerror 0** (2026-12-24).
  GIS(`window.google.accounts.oauth2`)와 `googleapis.com` Drive API·userinfo 를 목 라우트로 대체하고, `web/` 를 로컬 http 로 서빙해 실행한다.
  검색·필터(㎡/평·층수·연도·주용도)·정렬·페이지네이션·구 자동 선택·상세·로그인·활동 3종 타임라인·제안서 피커/배지/필터·새 창 대시보드 자동 열기(pending→로그인)·새로고침 유지·index.html [드라이브] 모달 회귀를 확인.
- 라이브 스모크(2026-12-24, Actions run 51538469256 success): `leads.html` 200, 요약 577,798건·25개 구, 강남구 24,521건 로드, 상세·검색, `index.html` 링크, pageerror 0.
- 실제 배포(GitHub Pages) 반영은 `main` 푸시 → Actions 성공 → 라이브 URL `leads.html`·`leads/index.json`·`leads/서울_강남구.json` 200 확인으로 검증한다.

### NOT TESTED
- 실제 회사 Google 계정 로그인, 실제 공유드라이브의 `영업활동/활동기록.json` 읽기·추가 (샌드박스에 실계정 권한 없음 — 목 테스트만).
- 실제 Naver 지도(키 발급 전, 플레이스홀더만 존재), 좌표 데이터.
- 수집 스크립트의 향후 실행(이번 데이터는 2026-12-24 1회 수집 기준).

---

## 6. 유지보수 지점

- 데이터 갱신: `npm run fetch:leads -- --force` (또는 구별 `--districts`) → `web/leads/` 변경분을 커밋 → Pages 자동 배포.
- 페이지 로직: `web/leads-core.js`(순수 함수, Node 테스트 대상) / `web/leads.js`(DOM·상태) / `web/leads-map.js`(지도 교체 지점).
- 활동기록 API: `web/drive.js` `createApi()` 의 `readActivities` / `addActivity` / `ensureActivityFile`, 상수 `CFG.ACTIVITY_FOLDER_NAME`·`ACTIVITY_FILE_NAME`.
- 대시보드 자동 열기: `web/src/app.jsx` `readDriveFileParam` / `clearDriveFileParams` / `runDriveOpenFile` / `closeDriveModal` / mount 시 `useEffect`.
- 배포 캐시: `web/leads.html`·`web/index.html` 의 `?v=` 버전을 함께 올린다.
