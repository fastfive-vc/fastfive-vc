# FASTFIVE 물건관리 (leads) — 데이터 수집 & 페이지 안내

서울 전체 건축물대장(표제부)을 미리 받아 `web/leads/` 에 구별 JSON 으로 두고, 정적 페이지 `web/leads.html` 에서
**우리가 관리하는 물건**을 등록·관리하는 화면이다. 건축물대장 검색은 등록할 건물을 찾는 **보조 기능**이고, 주 화면은
**우리 물건** 탭이다(등급·작업모드·담당자·메모·이미지·제안서 연결·활동 타임라인). 우리 물건과 활동 기록은 Google 드라이브에
저장하고, 지도는 **Naver Maps v3**(Client ID `7iuyqyvfur`, `https://fastfive-vc.github.io` 도메인 등록)로 표시한다.

- 페이지: `https://fastfive-vc.github.io/fastfive-vc/leads.html` (대시보드 헤더의 **[물건관리]** 링크로도 이동)
- 함께 바뀐 것: 대시보드 `index.html` 은 `?driveFile=<fileId>&district=<구>&fileName=<파일명>` 으로 열면
  드라이브의 제안서 JSON 을 자동으로 읽어 기존 사업성검토 대시보드에 적용한다(로그인 전이면 로그인 뒤 이어서 연다).

---

## 1. 구성 파일

```
web/
├─ leads.html                    물건관리 페이지 (Tailwind CDN · fastfive 토큰 · 한국어 UI · Naver Maps v3 스크립트)
├─ leads.js                      페이지 로직 (우리 물건·검색·필터·상세·활동·제안서·지오코딩·물건 등록/수정)
├─ leads-core.js                 공용 순수 로직 (압축 행 풀기·검색/필터/정렬·활동 요약·URL·등급/작업모드) — Node require 가능
├─ leads-map.js                  Naver 지도 모듈 (마커·라벨·범례·선택·fit·상태 표시)
├─ leads/
│  ├─ index.json                 구별 파일 요약 (구 이름·파일·건수·용량·법정동·주용도·수집일)
│  ├─ 서울_<구>.json             구별 표제부 데이터 25개 (압축 행 배열)
│  ├─ nrg-deals.json             상업용건물 매매 실거래가(최근 24개월·서울 25개 구·좌표 포함, §7)
│  └─ ff-branches.json           FF지점 79곳 (이름·주소·좌표 일부)
├─ drive.js                      + 영업활동(활동기록.json) · 물건관리(물건목록.json + 이미지) 읽기·저장·삭제
└─ src/app.jsx                   + ?driveFile= 제안서 자동 열기, 헤더 [건축물대장 검색] 링크
tools/
├─ fetch-bldrgst.mjs             서울 25개 구·법정동 표제부 수집 스크립트 (Node)
├─ fetch-nrg.mjs                 상업용건물 매매 실거래 수집·좌표 매핑 (§7)
├─ data/seoul-bjdong.json        서울 법정동 코드 표 (25개 구 · 467개 동)
├─ data/osm-seoul-addr.json      OSM 주소→좌표 인덱스 (Overpass addr:street+housenumber, © OpenStreetMap contributors ODbL)
├─ test-leads.mjs                leads-core·수집 스크립트 단위 테스트
└─ test-drive.mjs                + 활동기록 · 물건관리(물건목록.json·이미지) 테스트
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
  연면적(`totArea`), 대지면적(`platArea`), 건축면적(`archArea`), 지상/지하 층수, 사용승인일(`useAprDay`), 높이(`heit`). (가구수는 2026-12-30 화면에서 제거)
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

### 2.5.1 수리 노트 (2026-12-24 1차 수집 이슈 → 2026-12-25 복구 완료)

- 1차 수집은 위 큰 정수 처리 없이 돌아, `1e+21` 등으로 뭉개진 관리번호가 충돌해 같은 구 안에서 먼저 온 행만 남고
  **10,829행(원 583,434행의 1.85%)이 중복 제거로 누락**됐다(대부분 2022년 이후 신규 건물). 뒤늦게 발견해 파서를 고쳤다.
- 2026-12-24 남은 API 호출 한도(10,000회/일, 응답 헤더 `x-ratelimit-limit`·`x-ratelimit-remaining`) 안에서
  손실이 큰 8개 구(**강남·서초·송파·강동·마포·강서·동대문·금천**)를 새 파서로 재수집해 **5,193행을 복구**했다(중복 제거 0, 행수 = API 총건수).
- 2026-12-25 00:10 KST 일일 한도 초기화 후 예약 작업으로 나머지 17개 구(종로·중구·용산·성동·광진·중랑·성북·강북·도봉·노원·은평·서대문·양천·구로·영등포·동작·관악)를
  같은 스크립트로 재수집해 **5,636행을 복구**했다. 임시 키 977행도 실제 관리번호로 교체됐고, 최종 **583,434건(누락 0)** · 중복 제거 0 · 실패 동 0 · 구 간 관리번호 중복 0으로 검증했다.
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

행 JSON 만 기준으로 라벨 형식 대비 약 35~45% 줄어 **구별 1.4~3.3MB** (서울 25개 구 합계 약 60MB) 수준이 된다.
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

### 2.8 수집 결과 통계 (2026-12-24 1차 · 2026-12-25 00:10 KST 복구 완료)

| 구 | 건수 | 조회 페이지 | 재시도 | 실패 동 | 파일 크기 |
|---|---:|---:|---:|---:|---:|
| 종로구 | 26,709 | 317 | 0 | 0 | 2.49MB |
| 중구 | 19,074 | 229 | 0 | 0 | 1.78MB |
| 용산구 | 23,402 | 254 | 0 | 0 | 2.38MB |
| 성동구 | 18,429 | 193 | 0 | 0 | 1.85MB |
| 광진구 | 24,483 | 248 | 0 | 0 | 2.54MB |
| 동대문구 | 26,994 | 276 | 14 | 0 | 2.69MB |
| 중랑구 | 27,276 | 276 | 0 | 0 | 2.82MB |
| 성북구 | 33,433 | 353 | 0 | 0 | 3.34MB |
| 강북구 | 26,109 | 263 | 0 | 0 | 2.64MB |
| 도봉구 | 15,471 | 158 | 0 | 0 | 1.60MB |
| 노원구 | 12,769 | 130 | 0 | 0 | 1.37MB |
| 은평구 | 30,365 | 309 | 0 | 0 | 3.10MB |
| 서대문구 | 22,595 | 237 | 0 | 0 | 2.25MB |
| 마포구 | 25,334 | 268 | 8 | 0 | 2.60MB |
| 양천구 | 18,030 | 182 | 0 | 0 | 1.91MB |
| 강서구 | 25,308 | 259 | 8 | 0 | 2.79MB |
| 구로구 | 22,641 | 230 | 0 | 0 | 2.31MB |
| 금천구 | 15,190 | 154 | 10 | 0 | 1.60MB |
| 영등포구 | 27,421 | 291 | 0 | 0 | 2.73MB |
| 동작구 | 24,110 | 244 | 0 | 0 | 2.46MB |
| 관악구 | 31,775 | 319 | 0 | 0 | 3.22MB |
| 서초구 | 17,658 | 181 | 4 | 0 | 1.93MB |
| 강남구 | 24,521 | 251 | 8 | 0 | 2.75MB |
| 송파구 | 23,892 | 245 | 10 | 0 | 2.54MB |
| 강동구 | 20,445 | 209 | 5 | 0 | 2.17MB |
| **합계** | **583,434** | **6,076** | **67** | **0** | **59.9MB** |

- 대상: 서울 25개 구 · 467개 법정동 · **최종 저장 583,434건** (구별 파일 25개, 합계 59.9MB, 구별 1.37~3.34MB).
- 1차 수집(2026-12-24)에서 누락 10,829행 → 같은 날 8개 구 재수집으로 5,193행 복구 → 2026-12-25 00:10 KST 예약 작업으로 나머지 17개 구 재수집(5,636행 복구) → **누락 0** (저장 583,434건 = 1차 raw 583,434건과 일치).
- 최종 재수집 25개 구 전부 `failedDongs=0` · `dupRemoved=0` · 재시도 합계 67회. 총 조회 6,076페이지.
- 검증(2026-12-25 00:10 KST): 25개 구 파일 count = index count = 583,434, 빈 관리번호 0, 숫자가 아닌 관리번호 0, 주소 복원 이상 0, 구 간 관리번호 중복 0.


---

## 3. 페이지 — `web/leads.html`

### 3.1 화면 구성

1. **헤더**: FASTFIVE 로고 · `물건관리` · [사업성검토 대시보드 →] · Google 로그인/이메일.
2. **지도(Naver Maps v3)**: `leads-map.js` — 현재 탭의 목록을 마커로 표시. 우리 물건은 작업모드 라벨(작업/설계/건축/보류/완료/입점)·
   색상 마커 + 범례, 검색 목록은 제안서/활동/일반 색상 마커. 마커 클릭 시 해당 물건/건물 상세(또는 연결된 제안서 대시보드) 열기.
   하단에 건물·마커 건수와 주소→좌표 변환 상태, 선택 물건 표시.
3. **탭**: `우리 물건`(기본) / `건축물대장 검색·등록`.
4. **우리 물건 탭**
   - 필터: 검색(물건명·건물명·주소·동·담당자·메모), 구, 등급(A·B·C·N·FF·D), 작업모드(작업중·설계중·건축중·보류·건축완료·입점완료).
   - 카드: 대표(하이라이트) 이미지 · 물건명 · 등급/작업모드/제안서/활동 배지 · 건물명·주소 · 연면적(㎡/평)·층수·사용승인 ·
     담당자·메모 · 이미지 썸네일 스트립(가로 스크롤) · [상세] [수정].
   - 카드 몸통 클릭: 연결된 제안서 JSON이 있으면 대시보드를 새 창으로 열고, 없으면 상세 모달을 연다.
   - [수정]: 물건명·등급·작업모드·담당자·메모·제안서 JSON 연결·이미지(대표 1장 + 추가 여러 장)·삭제.
   - 로그인 전에는 Google 로그인 안내, 로그인 후 공유드라이브의 `물건관리/물건목록.json` 을 불러온다.
5. **건축물대장 검색·등록 탭 — 검색·필터**
   - 검색: 주소(도로명·지번)·건물명·법정동·동명·관리번호·사용승인일 (공백 낱말 AND)
   - 필터: 구(서울 전체/25개 구), 주용도, **연면적 최소~최대(㎡/평 토글 — 전환 시 입력값 환산)**, 대지면적 최소~최대,
     지상 층수 최소~최대, 사용승인 연도 최소~최대, `제안서 발송한 건물만`, `활동 기록이 있는 건물만`
   - 정렬: 연면적 큰/작은 순(기본 큰 순), 지상층 높은 순, 사용승인 최신/오래된 순, 주소/건물명 가나다순
   - 각 행에 **제안서 발송·활동 N·등록된 작업모드 배지**와 `+ 물건 등록`(이미 등록된 건물은 `물건 관리`) 버튼.
6. **활동 연결 안내**: 로그인 전에는 Google 로그인 안내(+ OAuth 클라이언트 ID 입력칸 — 대시보드와 같은 localStorage `fastfive_drive_cfg`),
   로그인 후에는 연결 계정·활동 기록 건수·새로고침.
7. **결과 목록**: 구·주소·건물명·연면적(㎡/평)·층수·사용승인, 페이지당 50건, 페이지네이션.
8. **물건 등록·수정 모달**: 건축물대장 정보 자동 표시(건물명·주소·연면적·층수·주용도·사용승인·관리번호) + 입력
   물건명·등급·작업모드·담당자·메모·제안서 JSON(드라이브 저장 목록에서 선택)·이미지(대표/추가 업로드). 이미 등록된 건물이면 수정 모드.
9. **상세 모달**: 관리 물건이면 상단에 `우리 물건` 패널(등급·작업모드·담당자·메모·이미지·수정/삭제·제안서 열기), 그 아래 건축물대장 정보,
   사업성검토 대시보드 링크, 활동 입력 폼, 날짜별 타임라인. 등록 전 건물이면 `+ 우리 물건으로 등록` 버튼.

### 3.2 데이터 로딩 전략 (lazy load + 캐시)

- `leads/index.json` 만 먼저 받아 요약·구 목록·주용도 목록을 만든다.
- **구를 선택하면 그 구 JSON 하나만** fetch 한다(브라우저 HTTP 캐시 `force-cache`, 메모리 캐시 유지).
- `서울 전체` 선택 시: **조건(검색어·필터)이 있을 때만** 25개 구를 3개씩 병렬로 순차 로드하고 진행률(`N/25 구`)을 표시한다.
  조건이 없으면 "구를 선택하거나 검색어·조건을 입력하세요" 안내 + [서울 전체 불러오기] 버튼을 보여 준다(약 50MB 로드 방지).
- **검색어 자동 구 선택**: `서울 전체` 상태에서 검색어에 구 이름(`강남구`)이나 서울에서 유일한 법정동 이름(`역삼동`, `잠실`, …)이 들어 있으면
  그 구만 불러오도록 구를 자동 전환한다. 여러 구에 같은 동 이름(예: `신사동`)은 구를 추정하지 않는다.
- 결과 계산은 필터·정렬·구 로드 시점·활동 버전을 키로 캐시한다. 대량 구를 불러오는 중에는 렌더를 180ms 간격으로 합친다.

### 3.3 Naver 지도·주소 지오코딩

- `web/leads.html` 에서 `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=7iuyqyvfur&submodules=geocoder` 를 먼저 로드하고,
  `web/leads-map.js` 의 `FastFiveLeadsMap.create(container, { onSelect })` 가 `naver.maps.Map` 을 만든다.
  - `setBuildings(list, { totalMatched })` — 좌표(`lat/lng`)가 있는 건물만 마커로. `mapLabel`/`mapColor` 가 있으면 라벨 마커(우리 물건 작업모드), 없으면 색상 점 마커.
  - `setBadges(byKey)` · `setLegend(items)` · `setGeoStatus({kind,text})` · `focus(building)` · `fitToMarkers()` · `getState()` · `destroy()`.
  - SDK가 없거나 초기화 실패하면 같은 영역에 오류 안내를 그리고 나머지 화면은 그대로 동작한다.
- **좌표**: 건축물대장 표제부 API 에는 좌표가 없어서, 현재 화면 목록(우리 물건 / 검색 1페이지, 최대 50건)의 주소를 브라우저에서 지오코딩한다.
  1. `naver.maps.Service.geocode`(Geocoding 서브모듈)로 주소 검색 → `v2.addresses[0].x/y`(경도/위도).
  2. 실패(Geocoding 서비스가 Application에 없을 때 403/500 포함)하면 **VWorld 주소 API(JSONP)** `api.vworld.kr/req/address?request=getcoord` 로 대체 시도.
  3. 성공 좌표는 `localStorage.fastfive_leads_geo_v1` 에 주소 문자열 기준으로 캐시(같은 주소 건물끼리 1회만 호출). 동시 2건씩 처리.
  4. 둘 다 실패하면 지도 하단에 안내를 표시하고 마커 없이 목록·등록 기능은 계속 동작한다.
  - Naver Geocoding 을 쓰려면 NCP Maps Application 에 **Geocoding** 서비스를 함께 선택해야 한다(현재 키는 Web Dynamic Map 만 등록 → 403 확인).
- **NOTE**: `naver.maps.Service.geocode` 요청은 브라우저의 NCP 도메인 설정(`https://fastfive-vc.github.io`)이 필요하다.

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

### 4.2.1 우리 물건 — `물건관리/물건목록.json` · `물건관리/이미지/`

- 공유드라이브 저장 루트 아래 **`물건관리/물건목록.json`** 한 파일(없으면 폴더·파일 자동 생성, 초기값 `{ "version": 1, "updatedAt": "...", "properties": [] }`).
- `properties[]` 레코드(buildingKey 기준 upsert, ETag `If-Match` 412 재시도 최대 4회):

```json
{
  "id": "prp_...",
  "buildingKey": "102413230",
  "name": "강남4호점",
  "buildingName": "대치동대우아이빌멤버스",
  "address": "서울특별시 강남구 삼성로85길 42 (대치동)",
  "jibun": "서울특별시 강남구 대치동 891-26번지",
  "district": "강남구",
  "dong": "대치동",
  "grade": "A | B | C | N | FF | D | ''",
  "workMode": "작업중 | 설계중 | 건축중 | 보류 | 건축완료 | 입점완료",
  "manager": "김담당",
  "note": "메모",
  "snapshot": { "use": "공동주택", "totArea": 15297327, "platArea": 0, "archArea": 0, "floorsAbove": 12, "floorsBelow": 4, "approved": "2003-12-04", "height": 34.8, "households": 134 },
  "proposalFile": { "fileId": "1AbC...", "fileName": "..._261224_v1.json", "district": "강남구", "addressLabel": "..." },
  "images": [ { "fileId": "1XyZ...", "name": "render1.png", "role": "highlight" }, { "fileId": "1Qwe...", "name": "render2.png", "role": "extra" } ],
  "createdBy": "kim@fastfive.co.kr", "updatedBy": "kim@fastfive.co.kr",
  "createdAt": "2026-12-28T...", "updatedAt": "2026-12-28T..."
}
```

- 이미지 파일은 같은 공유드라이브의 **`물건관리/이미지/`** 폴더에 multipart/related 로 업로드하고(`uploadManagedImage`), 표시할 때는
  `files/{id}?alt=media` 로 Blob 을 받아 `URL.createObjectURL` 로 그린다(`fetchFileBlob`). 물건 삭제 시 이미지 파일은 지우지 않는다.
- **가상 조감도**(2026-12-30): 표지사진이 없는 VC매물(제안서 자동 등록 6건)에 제안서의 건축규모(층수·면적·용도·대지면적)를 바탕으로 AI 생성한 실사형 조감도를 대표사진으로 붙인다. 이미지는 `물건관리/이미지/`에 `가상조감도_*.png` 로 업로드했고, `web/leads/virtual-covers.json`(buildingKey→fileId 매핑)을 `loadVirtualCovers` 가 읽어(캐시 없이 `no-store`) `applyVirtualCovers` 로 화면 목록에만 합쳐 보여준다(물건목록.json 은 변경하지 않음 — 물건을 수정·저장하면 images 에 함께 저장됨).
- **가상 조감도 유지 수정**(2026-12-31): 물건 수정 저장(`saveManagedForm`)·제안서 일괄 등록(`runProposalImport`)·물건 삭제(`deleteManagedById`)는 Drive 응답의 원본 `properties` 로 목록을 다시 만들면서 가상 조감도 매핑(`applyVirtualCovers`)과 화면 합침(`mergeManagedExtras`)을 거치지 않아 화면에서 가상 조감도가 모두 사라졌다(사용자 보고: "드라이브를 불러오니 전체가 삭제되었어"). 이제 네 경로 모두 `decorateManagedList(props)`(추가 물건 합침 → 담당자 보정 → 가상 조감도 적용)를 거친다.
- **신규 물건 가상 조감도 — 수동 버튼**(2026-12-31): 물건 수정 모달 이미지 영역의 **[가상 조감도 만들기]** 버튼을 누르면 연결된 제안서 JSON 을 읽어 `leads-core.virtualCoverPrompt` 로 실사형 4:3 프롬프트(대지·건축면적·연면적·층수·용도지역·주요도·층별 구성)를 만들고, Drive `물건관리/가상조감도요청/가상조감도요청_<주소슬러그>_<YYMMDD>_<HHmm>.json`(status `pending`, buildingKey·proposalFile·summary·prompt·requestedBy)을 새 파일로 기록한다(`drive.js` `saveVirtualCoverRequest`). 웹 페이지는 정적 사이트라 AI 이미지 생성 백엔드가 없어 버튼만으로 그림이 만들어지지는 않는다 — 화면에 그 사실과 함께 요청 파일명·프롬프트 복사 버튼을 보여 준다. **처리 절차(에이전트)**: `gsk google_drive list --folder_id <물건관리 폴더>` 로 `가상조감도요청` 폴더를 찾고 → `gsk google_drive list`(요청 폴더) / `read --raw_content` 로 pending 요청을 읽어 `virtual-covers.json` 에 아직 없는 buildingKey 만 골라 → 요청의 `prompt` 로 `de image --task photo -r 4:3 -q hd` 생성 → `gsk google_drive upload --folder_id 1tvfoHF2iNJ0vWTsFujghGtdntMwk81f4 --file_path <png> --file_name 가상조감도_<이름>.png` 로 `물건관리/이미지/` 에 업로드 → `web/leads/virtual-covers.json` 에 `{buildingKey, fileId(새 파일 id), name, category:'조감도', isCover:true}` 추가 → 커밋·푸시 → GitHub Actions 배포 확인(`?v=` 갱신 필요 시).
- **드라이브 제안서 목록 — 검색 먼저**(2026-12-31): `[드라이브 제안서로 등록]` 모달은 열기만 하면 목록을 자동으로 읽지 않는다. 검색어(주소·구·파일명, Enter/`제안서 검색`)로 찾은 제안서만 JSON 을 읽고, 필요할 때만 **[전체 불러오기]** 로 전체 목록을 읽으며 진행률(`N / M`)을 표시한다. `drive.js` `searchSavedProjects(query, districtHint)` 는 검색어에 구 이름(`강남구`)이 있거나 페이지가 법정동으로 구를 추정할 수 있으면 그 구 폴더만 조회한다(폴더 목록 1~2회 + 일치 JSON 만 읽기). 같은 주소 최신 버전만·중복 비활성·일괄 등록·PATCH 1회 규칙은 그대로다.
- 제안서 JSON 연결은 `proposalFile`(물건) 또는 최신 `proposal` 활동의 `proposalFile` 중 하나라도 있으면 카드 클릭 시 대시보드로 열린다.
- **화면 합침 물건 목록**(2026-12-31): Google Drive 커넥터는 `물건목록.json` 덮어쓰기가 403(앱에 파일 쓰기 권한 없음)이라, 커넥터가 새로 만든 제안서 JSON과 함께 물건 기록을 `web/leads/extra-properties.json` 에 둔다. `loadExtraProperties` 가 읽고 `loadManagedProperties` 에서 `leads-core.mergeManagedExtras(properties, extras)` 로 **같은 buildingKey·id 가 없을 때만** 덧붙여 화면에 보여준다(Drive `물건목록.json` 에 같은 기록이 생기면 그쪽이 우선). 이 물건을 웹에서 수정해 저장하면 `saveManagedProperty` 가 Drive 파일에 올려 파일에 합쳐지고, 그 뒤부터는 합침에서 중복으로 빠진다. (논현동 66-3: buildingKey 102413707, 제안서 `서울시_강남구_논현동_66-3_261231_v1.json`)
- 등급·작업모드 목록·색은 `web/leads-core.js` 의 `GRADES`/`WORK_MODES` 에서 바꿀 수 있다.

### 4.3 동시성·오류 처리

- 추가는 항상 **최신 파일을 다시 읽어 → 내 기록만 덧붙여 → 저장** 한다. 저장 요청에는 메타데이터에서 받은 **ETag 를 `If-Match`** 로 보내,
  다른 사람이 먼저 저장해 HTTP 412(선행 수정)가 오면 최신 내용을 다시 읽고 내 기록만 다시 덧붙인다(최대 4회).
- 같은 `id` 가 이미 있으면 중복 추가하지 않는다.
- `활동기록.json` 이 깨진 JSON 이면 **덮어쓰지 않고** 형식 오류를 안내한다.
- 401(로그인 만료) → 로그인 해제 후 재로그인 안내, 403 → Drive 권한·공유드라이브 접근 안내, 로그인 전 입력 시도 → 로그인 안내.
- 한계: ETag 가 `If-Match` 로 전달되지 않는 환경(API 가 ETag 헤더를 생략하는 경우)에서는 최선노력(마지막 쓰기 우선)이 된다. 팀 규모가 크지 않아 실용상 충분한 수준으로 둔다.

### 4.4 화면 동작

- **물건 등록**: 건축물대장 검색 목록의 `+ 물건 등록`(또는 상세의 `+ 우리 물건으로 등록`) → 물건명·등급·작업모드·담당자·메모·제안서·이미지 입력 → 저장.
  이미 등록된 건물은 `물건 관리`/`수정`으로 같은 폼에서 수정·삭제한다.
- **우리 물건 카드**: 대표 이미지·물건명·배지·이미지 스트립을 보여주고, 카드 클릭 시 연결된 제안서 JSON 으로 대시보드를 연다(없으면 상세 모달).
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
  - `test-drive.mjs`: 기존 저장·불러오기·목록·검색·정렬(137 checks) + 활동기록 24 checks + 물건관리 11 checks → **172 checks**
  - `test-leads.mjs`: 압축 행 복원·주소 조합·평 환산·검색/필터/정렬/페이지네이션·활동 요약·대시보드 URL·구 자동 추정·수집 스크립트·실데이터 표본 + 작업모드/등급/물건 입력 검증/지오코딩 검색어 (**110 checks**)
- Chrome headless(Playwright + `/usr/bin/google-chrome`) 목 테스트: `~/agent-state/work/test_leads_web.py` — **56/56 PASS, pageerror 0** (2026-12-28, Naver SDK·Drive 목) + `~/agent-state/work/test_manage_web.py` — **32/32 PASS, pageerror 0** (물건 등록·등급/작업모드·이미지 2장·대표 변경·지도 라벨 마커·활동·제안서 연결·카드→대시보드 새 창·삭제).
  GIS(`window.google.accounts.oauth2`)와 `googleapis.com` Drive API·userinfo 를 목 라우트로 대체하고, `web/` 를 로컬 http 로 서빙해 실행한다.
  검색·필터(㎡/평·층수·연도·주용도)·정렬·페이지네이션·구 자동 선택·상세·로그인·활동 3종 타임라인·제안서 피커/배지/필터·새 창 대시보드 자동 열기(pending→로그인)·새로고침 유지·index.html [드라이브] 모달 회귀를 확인.
- 라이브 스모크(2026-12-25 00:10 KST 복구분, 커밋 219c49b, Actions run 51614612259 재실행 success — 첫 실행은 업로드 산출물을 못 찾아 실패해 재실행): `leads.html` 200, 요약 583,434건·25개 구·59.9MB, 강남구 24,521건 로드, 상세·검색, `index.html` 링크, pageerror 0. 라이브 `leads/index.json` totalCount=583,434 확인.
- 실제 배포(GitHub Pages) 반영은 `main` 푸시 → Actions 성공 → 라이브 URL `leads.html`·`leads/index.json`·`leads/서울_강남구.json` 200 확인으로 검증한다.

### NOT TESTED
- 실제 회사 Google 계정 로그인, 실제 공유드라이브의 `영업활동/활동기록.json`·`물건관리/물건목록.json`·`물건관리/이미지` 읽기·저장 (샌드박스에 실계정 권한 없음 — 목 테스트만).
- 실제 Naver 지도 타일 렌더링(키 `7iuyqyvfur` 로 SDK 로드·Map 생성은 `https://fastfive-vc.github.io` 오리진 목 테스트에서 확인). 실제 Naver Geocoding 은 이 키에 Geocoding 서비스가 없어 403(대체: VWorld JSONP, 샌드박스 네트워크에서 VWorld 직접 호출 불가 → 실제 응답 미확인).
- 데이터 이후 갱신분(이번 데이터는 2026-12-25 00:10 KST 복구분까지 583,434건 기준).

---

## 6. 유지보수 지점

- 데이터 갱신: `npm run fetch:leads -- --force` (또는 구별 `--districts`) → `web/leads/` 변경분을 커밋 → Pages 자동 배포.
- 페이지 로직: `web/leads-core.js`(순수 함수, Node 테스트 대상) / `web/leads.js`(DOM·상태) / `web/leads-map.js`(Naver 지도·마커·상태 표시).
- 활동기록 API: `web/drive.js` `createApi()` 의 `readActivities` / `addActivity` / `ensureActivityFile`.
- 물건관리 API: `web/drive.js` `createApi()` 의 `readManagedProperties` / `saveManagedProperty` / `deleteManagedProperty` / `uploadManagedImage` / `fetchFileBlob`, 상수 `CFG.MANAGED_FOLDER_NAME`·`MANAGED_FILE_NAME`·`MANAGED_IMAGE_FOLDER_NAME`.
- Naver 지도 키·도메인: `web/leads.html` 의 `maps.js?ncpKeyId=7iuyqyvfur` (NCP 콘솔 Maps Application 에 `https://fastfive-vc.github.io` 도메인 등록).
- 대시보드 자동 열기: `web/src/app.jsx` `readDriveFileParam` / `clearDriveFileParams` / `runDriveOpenFile` / `closeDriveModal` / mount 시 `useEffect`.
- 배포 캐시: `web/leads.html`·`web/index.html` 의 `?v=` 버전을 함께 올린다.

---

## 7. 상업용건물 매매 실거래 레이어 — `tools/fetch-nrg.mjs`

물건관리 지도에 **국토교통부 상업업무용(근린생활) 매매 실거래가**를 표시한다. 지도 줌 레벨에 따라 거래를 격자로 묶어
**묶음 평균 평당가(만원/평)와 건수**를 마커로 보여 주고, 줌인할수록 잘게 나뉘며 최대(줌 17)에서는 거래별 마커가 된다.

### 7.1 데이터 수집

```
https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade
  ?serviceKey=<인증키>&LAWD_CD=<시군구 5>&DEAL_YMD=<YYYYMM>&numOfRows=1000&pageNo=1
```

- 실행: `npm run fetch:nrg` (기본: 현재 KST 월 포함 최근 24개월 × 서울 25개 구) 또는 `node tools/fetch-nrg.mjs --to 202612 --months 24`.
- 인증키: `NRG_API_KEY`/`BLDG_API_KEY` 환경변수 → `--key` → `web/src/app.jsx` 내장 키(건축물대장 키와 같은 공공데이터포털 키).
- 응답은 XML — `parseNrgXml` 로 `<item>` 을 읽는다. `cdealType=O`(계약 해제)는 평균에서 빼고, `shareDealingType=지분` 거래는 가격·면적이 비례해 보고되므로 함께 쓴다.
- 마지막 달이 아직 진행 중이면 `note` 에 부분 집계임을 남긴다(예: `2026.12은 월 진행 중 부분 집계(2026.12.30 기준)`).

### 7.2 좌표 매핑 — 실거래 응답에 좌표가 없다

1. **지번 → 도로명주소**: 거래의 `구·동·지번`을 건축물대장 표제부(`web/leads/서울_<구>.json`)와 맞춘다.
   지번이 `4**` 처럼 **마스킹**된 거래는 같은 동의 후보 건물을 대지면적·연면적·건축면적·주용도·층수·사용승인연도로 점수화해 고르고,
   근거가 약거나 동점이면 단정하지 않는다(§상업용건물_모니터 bestJibun 로직 계열, `pickCandidate`/`rescueFromDong`).
2. **도로명주소 → 좌표**: `tools/data/osm-seoul-addr.json` (OpenStreetMap `addr:street`+`addr:housenumber`, Overpass 로 구별 수집)에서
   도로명+건물번호가 정확히 있으면 그 좌표(`prec=1`), 없으면 같은 도로의 같은 본번 인접·인접 번지 보간(`prec=2`).
3. **동 중심 폴백**: 도로를 못 찾으면 OSM `addr:subdistrict` 평균 좌표(동 중심)로 둔다(`prec=3`). 그래도 없으면 구 중심.

- 실제 결과(2025-01~2026-12, 21,250건): `prec=1` 55.5% · `prec=2` 32.2% · `prec=3` 12.2%.
- OSM 인덱스 갱신: `node tools/fetch-nrg.mjs --refresh-osm` → `tools/data/osm-seoul-addr.json` 재생성 (Overpass 미러 3곳 순환, 실패 시 재시도).
  Overpass 공개 미러는 예전에 `overpass-api.de` 가 406 을 돌려줬으니 `OVERPASS_ENDPOINTS` 순서(현재 `maps.mail.ru` 우선)를 그대로 둔다.

### 7.3 저장 형식 (`web/leads/nrg-deals.json`)

`{ generatedAt, source, attribution, months, monthCounts, note, count, districts, dongs, uses, columns, stats, items }`
- `columns`: `lat, lng, prec, amt(만원), ar(건물면적㎡), land(대지면적㎡), date(YYYYMMDD), gu(구 idx), dong(동 idx), jibun, use(용도 idx), btype(0 일반/1 집합), floor, deal(0 중개/1 직거래/2 기타), name(건물명), road(매칭 도로명주소)`
- 현재 파일: **21,250건 · 1.83MB** (2025-01~2026-12, 12월은 월 진행 중 369건).
- 매월 갱신: 이 대화의 예약 작업(매월 16일 09:00 KST)이 `node tools/fetch-nrg.mjs --months 24` → `npm test` → 커밋·푸시(GitHub Pages 자동 배포)를 실행한다.

### 7.4 지도 표시 (`leads-core.js` · `leads-map.js` · `leads.js`)

- 집계(순수 함수, Node 테스트 대상): `nrgGridSizeForZoom(z)` — z11 ≈ 0.05°, 한 단계마다 절반, **z≥18 개별 거래** (2026-12-30 한 단계 더 묶음: 기본 화면 z11 묶음 102 → 34개).
  `aggregateNrgDeals(deals, zoom, { bounds })` — 격자 묶음별 `count`, **평균 평당가 = Σ거래금액 ÷ Σ(면적×0.3025)**(면적 가중 평균, 만원/평), 최소/최대, 거래 목록.
  `parseNrgFile(json)`, `filterNrgDeals(deals, { from, to, uses })`(기간·용도 필터), `nrgPricePerPyung`, `nrgFormatPrice`, `nrgAmountLabel`, `nrgDateLabel`.
- 마커: 묶음은 청록색(`#0E7490`) 2줄 라벨(`평균가` + `N건`), 개별 거래는 1줄 작은 라벨(동 중심 근사 `prec=3` 은 점선). 클릭하면
  묶음은 두 단계 확대해 분할하고, 개별 거래는 하단 상세 카드(평당가·금액·면적·지번·건물명·용도·층·거래유형·날짜·도로명·위치 정밀도)를 연다.
- 레이어 on/off: 범례 오른쪽 **`실거래 ON/OFF`** 스위치(`data-map-nrg-toggle`), 기본 ON, 설정은 `localStorage.fastfive_nrg_hidden`.
  기존 VC매물·FF지점 마커/칩/FF지점 스위치와 독립적으로 함께 표시된다(모든 탭 공통).
- 기간·용도·규모 필터: 범례의 **`필터`** 버튼(`data-map-nrg-filter`) → 패널에서 기간(시작 월~끝 월 셀렉트, `data-map-nrg-from`/`data-map-nrg-to`), 용도 칩(`data-map-nrg-use`, 여러 개 고르면 OR로 합쳐 평균), 연면적 규모 칩(`data-map-nrg-size`: 전체/100평 미만/100~300/300~1,000/1,000평 이상, `leads-core.js` `NRG_SIZE_BANDS` — `filterNrgDeals(deals,{size})`, 연면적 ㎡→평 반올림 비교)을 고른다. 필터는 묶음·평균·상태 문구를 다시 계산하고 `localStorage.fastfive_nrg_filter`에 `{from,to,uses,size}` 로 저장된다(초기화 `data-map-nrg-filter-reset`).
- 하단 상태: `상업 실거래 N건 · 2025.01~2026.12 · 평균 X만원/평 · 묶음 M개` (`data-map-nrg-status`). 필터를 쓰면 `(전체 M건 중)`이 붙고 기간은 고른 범위로 바뀐다. 지도 영역이 일부만 보이면 `보이는 평균`으로 표시(보이는 거래의 면적 가중 평균).
- 주의: 실거래 레이어 마커는 `data-marker-kind="nrg"` 이며 기존 하단 `마커 N개` 에는 포함되지 않는다.

### 7.5 테스트

- `tools/test-leads.mjs`: XML 파싱·최근 N개월·지번/도로명 파싱·마스킹 점수 매칭·OSM 보간·좌표 확정·집계(줌 경계·면적 가중 평균)·기간·용도 필터·표시 포맷·실데이터 파일 검증 (총 **220 checks**).
- `~/agent-state/work/test_nrg_filter_web.py`: 합성 데이터로 z11 3묶음(격자 0.05°)·z17 묶음/z18 개별·필터 패널(기간·용도·여러 용도·저장·초기화)·실데이터 21,250건/34묶음/기간 필터 10,044건 — **28/28 PASS, pageerror 0**.

### 7.6 NOT TESTED

- 실제 Naver 지도 SDK 에서의 마커 렌더링·확대 클릭 동작(목 스텁으로만 검증).
- 좌표 정밀도: `prec=1` 은 OSM 도로명주소 포인트와 일치하지만, `prec=2`(인접 번지 보간)·`prec=3`(동 중심)은 근사값이다. 실제 VWorld/현장 좌표와의 오차 왕복 검증은 하지 않았다.
- 상업용건물_모니터(v1.2)와 같은 건축물대장 API 기반 지번 역추정이므로, 마스킹 거래 중 근거가 약한 건은 동 중심으로 남는다.
