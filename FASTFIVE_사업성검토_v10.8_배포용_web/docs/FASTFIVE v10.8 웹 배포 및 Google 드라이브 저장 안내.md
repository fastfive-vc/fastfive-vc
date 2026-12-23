# FASTFIVE 밸류애드 사업성검토 v10.8 — 배포용 웹 구조 & Google 드라이브 JSON 저장 안내

기준 파일: `FASTFIVE_밸류애드_사업성검토_v10.8.html` (단일 HTML, 627KB)
산출물: GitHub Pages 등 정적 호스팅에 그대로 올릴 수 있는 `web/` 폴더 + Apps Script 저장소(`apps-script/`) + 이 문서.

> **저장 규칙(확정) 요약** — 저장 루트 폴더 `1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg` 아래 **서울 25개 자치구 폴더** 중 현재 주소의 구 폴더에
> **`<주소>_<YYMMDD>_v<버전>.json`** 으로 저장한다. 같은 날 같은 주소를 다시 저장하면 덮어쓰지 않고 **`v1.1` → `v1.2`** 로 새 버전 파일을 만들고,
> 날짜가 바뀌면 그 날 **`v1`** 부터 다시 시작한다. 불러오기는 현재 주소의 구 폴더에서 같은 주소의 **가장 최근 날짜·가장 높은 버전** 파일을 읽는다.
> 예: `송파구/서울시_송파구_석촌동_286-1_261223_v1.json` → `..._261223_v1.1.json` → `..._261223_v1.2.json`; 다음 날 `..._261224_v1.json`.

---

## 1. 폴더 구성

```
(저장소 루트)
├─ web/                          ← 정적 사이트 루트 (이 폴더가 배포 대상)
│  ├─ index.html                 셸: CDN 스크립트, tailwind 설정, calc.js·app.js 로드
│  ├─ styles.css                 원본 인라인 <style> 그대로
│  ├─ calc.js                    순수 계산 모델 (computeAltMetrics·COST_UNIT·getFloorLevel·sortFloorsList)
│  │                             브라우저: window.FastFiveCalc / Node: require() 가능
│  ├─ src/app.jsx                React 앱 소스 (JSX, 사람이 읽고 고치는 원본)
│  ├─ app.js                     src/app.jsx 를 Babel 로 미리 변환한 배포용 번들 (직접 수정 금지)
│  ├─ data.json                  기본값 (Data 저장 JSON 과 같은 스키마: projectTitle·address·zoning·legalBcr·legalFar·isDistrictPlan·districtPlanNote·landAreaSqm·alts[4])
│  ├─ img/logo-default.png       표지 로고 (원본 인라인 base64 77KB 분리)
│  ├─ img/logo-white.png         PPT 흰색 로고 (원본 인라인 base64 59KB 분리)
│  └─ .nojekyll                  GitHub Pages Jekyll 처리 생략
├─ .github/workflows/pages.yml   GitHub Pages 자동 배포 (web/ 를 아티팩트로 업로드)
├─ apps-script/
│  ├─ Code.gs                    Google Apps Script 웹 앱 (구 폴더·날짜·버전 파일명 저장소 REST)
│  └─ appsscript.json            매니페스트 (Asia/Seoul, 웹 앱 설정)
├─ tools/build-app.mjs           src/app.jsx → app.js 빌드 스크립트
├─ package.json                  빌드용 devDependencies (@babel/core, @babel/preset-react)
└─ docs/                         이 문서
```

크기: index.html 2.5KB · styles.css 2.3KB · calc.js 10.6KB · data.json 13.9KB · app.js 459KB · img 135KB · Code.gs 20.5KB (원본 단일 HTML 627KB → 첫 로드는 app.js+calc.js+data.json+img ≈ 600KB이고, **Babel Standalone(CDN ~3MB)과 인라인 base64 파싱이 사라짐**).

### 원본과 달라진 점 (요약)
| 항목 | v10.8 단일 HTML | 배포용 web |
|---|---|---|
| JSX 변환 | 브라우저에서 Babel Standalone(CDN)이 런타임 변환 | `app.js` 로 미리 변환 (Babel 런타임 제거) |
| 계산 모델 | `<script>` 안에 혼재 | `calc.js` 로 분리 (DOM·React 무관, Node 테스트 가능) |
| 기본값 | 코드에 하드코딩 | `data.json` 에서 부팅 시 fetch (같은 스키마 = `Data 저장` JSON) |
| 로고 | 인라인 base64 2개(180KB) | `img/*.png` 파일로 분리, 부팅 시 fetch→data URI |
| 드라이브 저장 | 없음 | 헤더 **[드라이브]** → 구 폴더에 날짜·버전 파일로 저장/불러오기 (Apps Script) |
| 아이콘 | lucide UMD 키 불일치(kebab-case 조회 vs PascalCase 키)로 **아이콘이 하나도 렌더되지 않던 문제** | `Icon` 컴포넌트에서 PascalCase 변환 조회를 추가해 아이콘 복구 |
| 저장 JSON | 기본 로고(data URI ≈111KB)가 `coverLogoSrc`로 매번 포함 | 기본 로고는 제외(사용자가 `표지 로고 변경`으로 넣은 로고만 포함) → 11KB |

계산 로직·화면 구성·PPT/A4/엑셀 생성·주소/대지정보 조회·규모도는 원본 v10.8 그대로이다(검증 §7).

---

## 2. 로컬에서 열기 / 다시 빌드

```bash
cd web
python3 -m http.server 8080      # 또는 npx serve .
# 브라우저에서 http://localhost:8080/ 열기
```

- `index.html` 을 더블클릭(file://)해서 열면 `data.json`·이미지 fetch가 막혀 "이 페이지는 http(s) 주소로 열어야 합니다" 안내문이 나옵니다. **http 서버나 배포 주소로 열어야 합니다.**
- 소스를 고쳤을 때:

```bash
npm install        # 최초 1회
npm run build      # node tools/build-app.mjs . → web/app.js 재생성
```

`web/src/app.jsx` 를 고치지 않는 한 다시 빌드할 필요 없습니다. `web/data.json`·`img/`·`styles.css` 는 빌드 없이 바로 반영됩니다.

---

## 3. GitHub Pages 배포

1. 저장소(새 저장소 권장) 루트에 이 폴더 구조를 그대로 올립니다. **`web/` 가 저장소 루트 바로 아래**여야 합니다(workflow 의 `path: web`).
2. GitHub 저장소 → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. `main` 브랜치에 push하면 `.github/workflows/pages.yml` 이 실행되어 `web/` 를 배포합니다.
   주소: `https://<조직 또는 계정>.github.io/<저장소>/`
   (기본 브랜치가 `master` 면 workflow 의 `branches: [main]` 을 바꿉니다. 파일을 올리지 않고 수동 실행은 Actions 탭 → **Run workflow**.)
4. 배포 후 확인: 대시보드가 뜨고, PPT/엑셀/A4가 동작하고, [드라이브] 모달이 열리면 정상.

**호스팅 대안**: `web/` 폴더는 파일만으로 동작하는 정적 사이트이므로 사내 웹서버, GitHub Enterprise, Cloudflare Pages, Netlify 등에 그대로 올려도 됩니다. 사이트 주소는 상대경로만 씁니다(`data.json`, `img/…`).

> ⚠️ 공개 범위는 §5를 반드시 먼저 읽어 주세요. GitHub Pages 무료 플랜은 공개 저장소/공개 사이트이며, 사이트를 아는 누구나 열 수 있습니다.

---

## 4. Google 드라이브 JSON 저장 (기본안: Apps Script 웹 앱)

### 4.1 구조 — 새 서버가 필요 없는 이유
브라우저는 Google 드라이브에 직접 쓸 수 없습니다(권한·CORS). 대신 **Google Apps Script로 만든 웹 앱**을 데이터 입출구로 두면, Apps Script가 배포한 Google 계정 권한으로 드라이브 폴더에 JSON 파일을 읽고 씁니다.

```
[사용자 브라우저: web 사이트]
      │  GET  ?action=load&token=…&address=서울시 송파구 석촌동 286-1   ← 불러오기
      │  POST {action:"save", token, data:{… address …}}               ← 저장 (Content-Type: text/plain, CORS preflight 없음)
      ▼
[Google Apps Script 웹 앱  https://script.google.com/macros/s/…/exec]
      │  DriveApp (배포자 = 사용자 계정)
      ▼
[Google 드라이브 — 저장 루트 폴더 1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg  (공유드라이브 0AE74UKX7RvtVUk9PVA)]
      ├─ 강남구/  강동구/  …  송파구/  중구/  중랑구/      ← 서울 25개 자치구 폴더 (이미 생성; 없는 구는 자동 생성)
      │     ├─ 서울시_송파구_석촌동_286-1_261223_v1.json      ← 첫 저장 (261223)
      │     ├─ 서울시_송파구_석촌동_286-1_261223_v1.1.json    ← 같은 날 다시 저장 → 새 버전
      │     ├─ 서울시_송파구_석촌동_286-1_261223_v1.2.json    ← 또 저장 → v1.2
      │     └─ 서울시_송파구_석촌동_286-1_261224_v1.json      ← 다음 날 → 그 날의 v1 부터
      └─ (구 폴더에 없는 이름이면 자동 생성. 구를 못 찾는 주소는 '구미지정' 폴더)
```

- 서버 운영·비용 없음. 배포만 하면 끝.
- 페이지의 드라이브 설정(웹 앱 주소·토큰)은 **해당 브라우저의 localStorage(`fastfive_drive_cfg`)에만** 저장되고 사이트에는 없습니다. (다른 PC·브라우저에서는 각자 한 번 입력)
- 기존 **Data 저장**(JSON 파일 다운로드)/**Data 열기**(JSON 파일 업로드)는 그대로 남아 있습니다.

### 4.2 저장 규칙 (구 폴더 · 파일명 · 버전 · 불러오기)

**구 폴더 자동 선택**
- 데이터의 `address`(예 `서울시 송파구 석촌동 286-1`)에서 구를 뽑아 저장 루트 아래 같은 이름의 구 폴더에 저장합니다.
- 구 추출 순서: ① 서울 25개 자치구 이름이 주소에 있으면 그것(공백 유무 무관, `중구` 포함) ② 서울 외 주소는 `○○구` 패턴(예 `경기도 성남시 분당구` → `분당구`) ③ 그래도 없으면 공백/빈 주소는 **`구미지정`** 폴더.
- 그 구 폴더가 없으면 **Apps Script가 루트 아래에 자동 생성**합니다.

**파일명 규칙** — `<주소슬러그>_<YYMMDD>_v<버전>.json`
| 부분 | 규칙 | 예 |
|---|---|---|
| 주소슬러그 | `address` (비어 있으면 `projectTitle`). 파일명 금지 문자(`\ / : * ? " < > \|`) 제거, 공백은 `_`, 연속 `_` 축약, 앞뒤 `_` 제거, 최대 60자. 둘 다 비면 `제목없음` | `서울시_송파구_석촌동_286-1` |
| YYMMDD | 저장 시점의 **한국 시간(Asia/Seoul)** 날짜, 두 자리 연+월+일 | 2026-12-23 → `261223` |
| 버전 | 그 구·그 슬러그·그 날짜의 첫 파일은 `v1`. 다시 저장할 때마다 `v1.1` → `v1.2` → … (가장 높은 기존 버전의 정수부 유지, 소수부 +1) | `v1`, `v1.1`, `v1.2` |

- **예**: `송파구/서울시_송파구_석촌동_286-1_261223_v1.json` → 다시 저장 → `..._261223_v1.1.json` → `..._261223_v1.2.json`
- **날짜가 바뀌면** 그 날은 **v1부터 다시 시작**합니다: `..._261224_v1.json`.
- **같은 날 같은 주소를 다시 저장하면 기존 파일을 덮어쓰지 않고 새 버전 파일을 만듭니다**(v1 → v1.1 → v1.2). 이전 버전 파일은 그대로 남아 이력이 됩니다. 자동 삭제·백업 폴더는 없습니다(필요하면 드라이브에서 직접 정리; Drive 파일 자체 버전 기록도 확인 가능).
- 같은 구·같은 날이라도 **주소가 다르면 슬러그가 달라 별도 파일**로 저장됩니다(서로 덮어쓰지 않음).
- 기존 파일이 `v1.1`만 있고 `v1`이 없으면 다음은 `v1.2`; 수동으로 올린 `v2`가 있으면 그 정수부를 유지해 `v2.1`이 됩니다.

**불러오기(load) — 가장 최근 날짜·가장 높은 버전**
1. 페이지는 **현재 화면의 주소**를 서버에 보냅니다(`address=…`).
2. 서버는 그 주소의 구 폴더에서:
   - ① 같은 주소(같은 슬러그) 파일이 있으면 → 그중 **가장 날짜가 큰 파일**, 같은 날짜면 **가장 높은 버전** 파일 (`matched: "address"`),
   - ② 같은 주소 파일이 없으면 → 그 구 폴더 전체에서 가장 최근 날짜·가장 높은 버전 파일 (`matched: "district"`),
   - 둘 다 없으면 "`○구` 폴더에 저장된 데이터가 없습니다" 안내.
3. 주소를 비우고 호출하면(또는 주소가 없으면) 루트 아래 **모든 구 폴더를 훑어** 가장 최근 날짜·가장 높은 버전 파일을 읽습니다(`matched: "scan"`).
4. 예전 고정 파일명 `fastfive_project.json` 이 그 구 폴더에 있는 경우, 날짜 파일이 하나도 없을 때만 그것을 읽습니다(호환).
- 같은 날짜에 여러 파일이 있으면 버전(`v1.2` > `v1.1` > `v1`)을 먼저 보고, 같은 버전이 중복이면 최근 수정 파일을 고릅니다.

### 4.3 Apps Script 배포 (10분, 1회)

1. <https://script.google.com> → **새 프로젝트** (이름 예: `FASTFIVE 사업성검토 저장소`).
2. 기본 코드를 지우고 `apps-script/Code.gs` 전체 내용을 붙여넣습니다.
   (매니페스트까지 맞추려면 프로젝트 설정 → **`appsscript.json` 매니페스트 표시** 후 `appsscript.json` 내용으로 교체.)
3. 프로젝트 설정 → **스크립트 속성** → **스크립트 속성 추가**:
   | 속성 | 값 | 비고 |
   |---|---|---|
   | `TOKEN` | 길고 무작위한 문자열(32자 이상) | **필수**. 페이지에서 입력할 액세스 토큰 |
   | `ROOT_FOLDER_ID` | 다른 루트 폴더 ID | 선택. **기본값은 Code.gs에 내장된 `1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg`** (서울 25개 구 폴더 상위 폴더) — 바꿀 때만 넣습니다 |
   | `FALLBACK_DISTRICT` | `구미지정` | 선택 |
   *(이전 안내의 `FOLDER_ID`·`KEEP_BACKUPS` 속성은 이제 쓰지 않습니다. 넣어 두었다면 지워도 됩니다.)*
4. **배포 → 새 배포**:
   - 유형: **웹 앱**
   - 실행 계정: **나**
   - 액세스 권한: **모든 사용자(Anyone)**
   - → **배포** → 표시되는 **웹 앱 URL**(`https://script.google.com/macros/s/…/exec`) 복사.
   - 처음 배포 시 Google 승인 화면이 나오면: 계정 선택 → "앱이 확인되지 않음" → **고급** → "안전하지 않은 페이지로 이동" → **허용** (Drive 파일 접근 권한 승인).
   - 코드를 고쳤을 때는 **배포 → 배포 관리 → 편집 → 버전: 새 버전 → 배포**. URL은 그대로 유지됩니다.
5. 연결 확인(선택) — 브라우저 주소창에
   `https://…/exec?action=ping&token=<TOKEN>&address=서울시 송파구 석촌동 286-1`
   → `{"ok":true,"district":"송파구","folderExists":true,"exists":true,"fileName":"서울시_송파구_석촌동_286-1_261223_v1.json",…}` 가 보이면 정상.

> 루트 폴더는 **공유드라이브(0AE74UKX7RvtVUk9PVA)** 소속이므로, Apps Script를 배포하는 Google 계정에 그 공유드라이브/루트 폴더 접근 권한이 있어야 합니다(읽기·편집). 폴더를 못 열면 응답에 "저장 루트 폴더에 접근할 수 없습니다" 오류가 나고, 이때 배포 계정 또는 `ROOT_FOLDER_ID`를 확인합니다.

### 4.4 웹 페이지에서 사용

1. 사이트를 엽니다 → 헤더 **드라이브** 버튼 클릭.
2. **웹 앱 주소**(…/exec 끝까지)와 **액세스 토큰**(스크립트 속성 `TOKEN` 값)을 입력해 둡니다(자동 저장).
3. **드라이브에 저장** → 현재 대지 위치(address)의 구 폴더에 `<주소>_<오늘 YYMMDD>_v1.json` 첫 파일을 만듭니다.
   - 다시 누르면 `v1.1`, `v1.2` … 새 버전 파일이 생깁니다(같은 날 같은 주소). 모달과 알림에 `송파구 / 파일명 (새 버전 v1.1)` 이 표시됩니다.
   - 저장 대상: 현재 화면의 **대지 조건**(프로젝트명·주소·용도지역·법정 건폐율/용적률·지구단위·대지면적) + **ALT 4개**(층별·잔존 기능·사업비·대출·임대료·의견) — `Data 저장` JSON과 같은 스키마.
   - 저장하지 않는 값(브라우저 localStorage 전용): API 키 3종, 위치도 이미지(`fastfive_sale_map_img`), 규모도 입력(도로 폭·전면·층고·도로 접촉면·규모도 ON/OFF), 매수자 운영비율(`fastfive_sale_opex_rate`), 파트 선택·지도 종류 등 화면 설정, 사용자가 바꾼 표지 로고(이건 저장 JSON의 `coverLogoSrc`에 포함). 기본 로고는 저장 JSON에서 빠집니다.
4. **드라이브에서 불러오기** → 현재 화면 주소의 구 폴더에서 **같은 주소의 가장 최근 날짜·가장 높은 버전** 파일을 읽어 반영합니다(같은 주소 파일이 없으면 그 구 폴더의 가장 최근 파일). 모달에 `구 / 파일명 (버전) · 수정 시각`이 표시됩니다.
   - 다른 주소의 자료를 열려면 먼저 대지 위치를 그 주소로 바꾼 뒤 불러오기.
5. 다른 PC·브라우저에서 이어서 작업할 때: 같은 주소·토큰을 입력 → 불러오기.
6. 동시 편집은 지원하지 않습니다. 같은 날 같은 주소를 두 사람이 각각 저장하면 버전 파일이 각각 생기며(둘 다 남음), 불러오기는 가장 높은 버전(같은 버전이면 최근 수정)을 읽습니다.

### 4.5 API 요약 (모두 JSON 응답 `{ ok: true|false, … }`)
| 호출 | 설명 |
|---|---|
| `GET ?action=ping&token=T[&address=…]` | 루트 접근·구 폴더·저장 파일 존재 확인 |
| `GET ?action=info&token=T[&address=…]` | 구·파일명·버전·날짜·수정 시각·크기·Drive 링크 |
| `GET ?action=load&token=T[&address=…]` | 최신(날짜→버전) 파일: `{ ok, exists, data, district, fileName, version, date, matched, updatedAt, fileUrl }` |
| `POST /exec` 본문 `{"action":"save","token":"T","data":{…}}` | `data.address` 의 구 폴더에 새 버전 파일 저장 → `{ ok, district, fileName, version, date, fileId, fileUrl, updatedAt, size, created:true, message }` |

- `POST`는 `Content-Type: text/plain` 으로 보내 브라우저 CORS preflight를 피합니다(페이지 코드가 이미 그렇게 호출).
- 토큰이 없거나 틀리면 `{ ok:false, error:"…토큰…" }`. 데이터가 5MB를 넘으면 거부합니다.
- 응답의 `matched`는 불러오기 대상이 `address`(같은 주소 파일) / `district`(구 폴더 최신) / `scan`(전체 구 폴더 최신) 중 무엇인지 알려줍니다.

### 4.6 실제 Google 드라이브 반영 결과 (이 작업에서 직접 확인)
Google Drive 커넥터(`gsk google_drive`)로 확인한 내용:

| 확인 항목 | 결과 |
|---|---|
| 저장 루트 폴더 `1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg` 접근 | ✅ 조회 가능. 하위에 서울 25개 자치구 폴더(강남구·강동구·…·중구·중랑구) 확인(빈 폴더) |
| 구 폴더 내용 조회(송파구 `1D3h_3iaWoqPHDhl8mla_TJ6SePdwI_oC`) | ✅ 가능 |
| 송파구 폴더에 초기 JSON 업로드 | ✅ 성공 (새 파일명 규칙으로 저장) |
| 폴더 생성 | ❌ 커넥터 액션에 폴더 생성이 없음(list·search·read·get_readable_url·upload·share·trash만). 없는 구 폴더는 **Apps Script가 자동 생성**하거나 드라이브 화면에서 수동 생성 |
| 이전 프로토타입 업로드(내 드라이브 루트의 `FASTFIVE_사업성검토_v10.8_초기데이터.json`) | ✅ 성공했지만 새 저장소 규칙 이전의 임시 파일 — 저장에는 쓰지 않음(정리해도 됨) |

**실제 올린 초기 JSON (송파구 폴더 1개)**
- 위치: 저장 루트 ▸ `송파구` ▸ `서울시_송파구_석촌동_286-1_261223_v1.json` (= `web/data.json`, 13,932 bytes, 비공개)
- 파일 ID: `1kOS8laUKQ76vZ4gOwU4XSOZjmW0TqCwF`
- 링크: <https://drive.google.com/file/d/1kOS8laUKQ76vZ4gOwU4XSOZjmW0TqCwF/view?usp=drivesdk>
- (첫 시도에서 규칙 전 임시 이름 `261223_서울시_송파구_석촌동_286-1.json` 으로 올린 파일 `14Jxh9...` 은 위 새 파일로 교체하며 Google 드라이브 휴지통으로 옮김)
- Apps Script를 배포해 [드라이브에서 불러오기]를 누르면(기본 주소 송파구) 이 파일이 그대로 불러와집니다.

### 4.7 대안 방식 비교
| 방식 | 서버/설정 | 장점 | 단점 | 이 작업에서 |
|---|---|---|---|---|
| **A. Apps Script 웹 앱 (기본안)** | 서버 없음 · Apps Script 1개 배포 + TOKEN 속성 (10분) | 구 폴더 자동 분류, 날짜·버전 파일 자동 생성, 페이지에서 바로 저장/불러오기, 서버·비용 없음, 파일은 회사 드라이브 | Apps Script 배포 필요, 토큰을 브라우저에 입력, 동시 편집 없음, Workspace가 "모든 사용자" 액세스를 막으면 배포 설정 변경 필요, 버전 파일은 자동 정리 안 함 | 저장·불러오기·구 폴더·버전 규칙 구현, 로컬 목 서버·Node 스텁으로 검증. 실배포 호출은 NOT TESTED |
| **B. 수동 드라이브 파일 import/export** | 설정 0 | 지금 바로 가능: `Data 저장` → 받은 JSON을 드라이브의 해당 구 폴더에 올림, 다른 사람 JSON은 드라이브에서 다운로드 → `Data 열기` | 자동 아님, 파일명 규칙·버전 자동화 없음(사람이 이름 붙임), 동시편집 약함 | 기존 기능 그대로 유지(검증됨) |
| **C. 브라우저에서 Google Drive API 직접 호출(OAuth)** | Google Cloud 프로젝트 + OAuth 동의화면 + 클라이언트 ID | 사용자 로그인 그대로, Apps Script 배포 불필요 | 설정 많음(`drive.file` 스코프, 승인된 JavaScript origin, 사용자마다 최초 동의), 토큰 갱신·실패 처리 코드 필요 | 미구현(대안) |
| **D. 자체 서버(DB)** | 서버·DB 필요 | 동시편집·이력·권한 세밀 | 신규 서버 운영 필요 — 요청(새 서버 없이)과 반대 | 해당 없음 |

권장: **A**를 기본으로 쓰고, 배포 전 임시로는 **B**로도 바로 공유할 수 있습니다.

---

## 5. 보안·공개 범위 주의 (꼭 확인)

이 사이트는 **정적 파일만으로 동작**하므로, 배포 주소를 아는 사람은 소스·기본값을 모두 볼 수 있습니다.

1. **API 키가 앱 코드에 내장되어 있습니다** — `web/src/app.jsx` 의 `EMBEDDED_SITE_API_KEYS`(v8.2부터): 도로명주소 승인키, VWorld 인증키, 건축물대장(건축HUB) 키. 지금은 키를 `app.js` 에서 그대로 읽을 수 있습니다. 공개 사이트에 올리면 **키도 공개**됩니다 → 공개 전에 키를 제거(모달에서 사용자가 입력)하거나, 각 포털의 활용 도메인 제한·키 재발급을 검토하세요.
2. **기본 data.json 에 사업 가정이 들어 있습니다** — `석촌역 신축 및 패스트파이브 입점 프로젝트`의 매입가·공사비·임대료·수익률·검토의견(ALT 4개)이 기본값입니다. 실제 검토 중 물건의 가정이므로 공개 배포 전에 **더미 값으로 바꾸거나 접근 제한 호스팅**을 쓰세요. (드라이브에 저장한 실제 프로젝트 JSON은 드라이브 폴더·파일 권한을 따르며, 사이트에는 실리지 않습니다.)
3. **드라이브 액세스 토큰**은 사이트 파일에 없고 각 브라우저 localStorage에만 있습니다. 다만 웹 앱을 "모든 사용자"로 배포하면 토큰만 알면 그 저장소에 읽기/쓰기가 가능하므로, TOKEN은 공유 문서/채팅에 그대로 적지 말고 길게 무작위로 만들고, 필요 시 스크립트 속성에서 바꿉니다(웹 앱 URL 유지).
4. Apps Script 웹 앱을 "조직 내 사용자(Google 계정 필요)"로 제한하면 외부인 차단은 되지만, 정적 페이지에서의 교차 출처 호출은 브라우저의 서드파티 쿠키/리다이렉트 정책에 따라 실패할 수 있습니다. 사내 Workspace 정책상 "모든 사용자"가 막히면 접근 제한이 가능한 사내 호스팅 + "조직 내" 배포 조합을 검토하세요.
5. 저장 루트는 회사 공유드라이브 소속입니다. Apps Script 배포 계정에 그 루트(및 구 폴더) 편집 권한이 있어야 하며, 그 계정으로 만든 파일은 공유드라이브 권한 설정을 따릅니다.

---

## 6. 문제가 생기면
| 증상 | 확인 |
|---|---|
| "페이지를 열지 못했습니다 / http(s) 주소로 열어야" | file:// 로 열었거나 `data.json`·`img/` 누락. http 서버(또는 배포 URL)로 열고 파일 4종(`data.json`, `calc.js`, `app.js`, `img/*`)이 함께 있는지 확인 |
| `data.json` 을 수정했는데 안 바뀜 | 브라우저 캐시 — 강력 새로고침(Ctrl+Shift+R). 배포 후엔 Pages 재배포 잠시 대기 |
| 드라이브 저장 시 "연결하지 못했습니다" | 웹 앱 URL이 `/exec` 인지, 배포 액세스가 "모든 사용자"인지, 브라우저가 그 주소를 열 수 있는지 확인. `/exec?action=ping&token=…` 를 주소창에 넣어 확인 |
| "저장 루트 폴더에 접근할 수 없습니다" | 배포 계정이 루트 폴더(공유드라이브)에 접근 권한이 있는지, 스크립트 속성 `ROOT_FOLDER_ID` 값 확인 |
| "액세스 토큰이 올바르지 않습니다" | 드라이브 모달의 토큰 ≠ 스크립트 속성 `TOKEN` |
| "스크립트 속성 TOKEN 이 없습니다" | Apps Script 프로젝트 설정 → 스크립트 속성에 `TOKEN` 추가 |
| 불러오기에서 "'○구' 폴더에 저장된 데이터가 없습니다" | 그 구 폴더에 해당 주소의 저장 파일이 아직 없음. 먼저 [드라이브에 저장]을 실행하거나, 주소를 저장된 주소로 바꾸거나, 구 폴더에 파일이 있는지 확인 |
| 저장한 파일이 안 보임 | 루트 폴더 ▸ `주소의 구` 폴더 ▸ `<주소>_<YYMMDD>_v<버전>.json`. 구 폴더는 실제 주소에서 뽑은 이름(서울 25개 구 외 주소는 예: `분당구`)이며, 구를 못 찾으면 `구미지정` |
| 같은 날 다시 저장했는데 v1만 보임 | 같은 구·같은 주소(같은 슬러그)면 v1.1이 새로 생깁니다. 파일 이름을 정렬해 확인. 주소가 다르면 다른 슬러그 파일 |
| PPT/엑셀 버튼 오류 | 외부 CDN(pptxgenjs·ExcelJS·SheetJS 등) 로드 차단 여부 확인(네트워크/사내 프록시) |

---

## 7. 검증 결과 (실행한 명령·결과)

실행 환경: Linux 샌드박스, Node 22, Chrome headless(Playwright), Python 3.12.

1. **계산 동등성** — `node work/t_v109_calc.js` → `checks=38 fails=0`
   원본 v10.8 HTML 인라인 `computeAltMetrics`(+상수·헬퍼)와 `web/calc.js` 를 같은 입력으로 비교. ALT 4개 × 7조건(기본/기존건물면적/대출 없음/매입 없음/용적률 제외/시나리오 0개/0 금리) 전부 동일. 기본값 요약:
   - ALT 1 총사업비 196.0억 · 대표수익률 5.85% · 예상매각가 254.8억
   - ALT 2 39.0억 · 20.46% · 177.3억 / ALT 3 77.9억 · 14.02% · 242.7억 / ALT 4 68.5억 · 12.96% · 201.8억
2. **Apps Script 저장소 로직** — `node work/t_v109_gas.js` → `GAS logic checks: pass=59 fail=0`
   DriveApp/PropertiesService/ContentService/Utilities를 Node 스텁으로 대체해 실제 `Code.gs` 를 실행. 검증 항목:
   - 규칙 파싱: `<슬러그>_<YYMMDD>_v<버전>.json` 파싱(밑줄 여러 개·v1.12·v2·규칙 외 파일 제외), 구 추출(서울 25구·`중구`·분당구/해운대구·구 없음→`구미지정`), 슬러그 정리(금지 문자·60자·빈 값)
   - 기본 루트 상수 `1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg`, 덮어쓰기 경로(`setContent`) 없음
   - 인증(TOKEN 미설정·오류 토큰), ping/info/load/save, 구 폴더 기존 사용·없는 구 폴더 자동 생성(분당구·해운대구·구미지정)
   - 첫 저장 `서울시_송파구_석촌동_286-1_261223_v1.json` → 같은 날 2번째 `v1.1`(기존 v1 내용 보존·2파일 공존) → 3번째 `v1.2`, 불러오기는 가장 높은 버전
   - 버전 증가 예외: `v1` 없이 `v1.1`만 있으면 다음 `v1.2`; 수동 `v2`가 있으면 `v2.1`
   - 날짜 변경: 2026-12-24 → `261224_v1` → `261224_v1.1`, 불러오기는 날짜 우선으로 261224
   - 같은 구 다른 주소: `잠실동` 별도 파일, 잠실 주소 조회는 주소 우선(최신 수정이 아닌 잠실 파일), 저장 안 된 주소는 구 폴더 최신으로 폴백
   - 같은 구 폴더 최신 비교(날짜→버전→수정 시각), 주소 없이 불러오기(전체 스캔: 261224 → 261225 최신), `fastfive_project.json` 레거시 폴백과 날짜 파일이 생기면 날짜 파일 우선
   - 오류 처리: JSON 아님·배열/문자열 data·알 수 없는 action·5MB 초과 거부·잘못된 ROOT_FOLDER_ID
3. **브라우저 종합 검증** — `python3 work/t_v109_web.py` → `TOTAL=54 PASS=54 FAIL=0`
   `web/` 를 로컬 http(127.0.0.1:8787)로 서빙하고, **Code.gs와 같은 규칙을 구현한 Apps Script 목 서버**(127.0.0.1:8788)를 띄워 Chrome으로 실행:
   - 로드: data.json 기본값(프로젝트명·주소·활성 ALT 2개), calc.js·app.js·styles.css·img 2개 모두 200, Babel 스크립트 태그 없음, 로컬 4xx·pageerror 0
   - 파트 6개 전환 + 전체 보기, **Data 저장** JSON(ALT 4·대지면적), **엑셀**(18,285 bytes xlsx), **PPT 제안서**(1,204,240 bytes · 9 slides), **A4 6페이지**(기본 2 + 활성 2×2) · 넘침 0 · 표지 로고(data URI) 표시
   - 드라이브(구·날짜·버전): 모달 규칙 문구 → URL 미입력 안내 → 저장 전 불러오기 "'송파구' 폴더 데이터 없음" → **첫 저장: 송파구 / `서울시_송파구_석촌동_286-1_<오늘>_v1.json` (새 버전 v1)** → **같은 날 다시 저장: `v1.1` 새 파일, v1 내용은 그대로(덮어쓰기 아님), 두 파일 공존** → 제목 변경 후 불러오기로 **v1.1 복원** → 주소를 강남구로 바꿔 저장하면 **강남구 폴더에 별도 v1 파일**(송파구 폴더 영향 없음) → 강남 주소 불러오기 복원 → 송파구 미등록 주소(문정동)로 불러오면 **구 폴더 최신(v1.1)으로 폴백** → load GET 쿼리에 매번 현재 주소 전달 확인 → 잘못된 토큰 오류 → 새로고침 후 설정 유지·기본값은 data.json → 기존 **Data 열기**(로컬 JSON) 계속 동작
   - `file://` 로 직접 열면 http 안내문 표시
   - 스크린샷: `work/out109/ui_dashboard.png`, `ui_drive_modal.png`, `ui_drive_saved.png`, `ui_drive_loaded.png`, `ui_a4.png`
4. **YAML** — `.github/workflows/pages.yml` `yaml.safe_load` OK (job `deploy`, 4 steps).
5. **실제 드라이브** — 커넥터로 루트 폴더(25개 구 폴더) 조회, 송파구 폴더에 `서울시_송파구_석촌동_286-1_261223_v1.json` 업로드 성공(§4.6). Apps Script 첫 저장이 만들 파일과 같은 이름 규칙의 초기 파일.

### NOT TESTED (검증하지 못한 것)
- **실제 Apps Script 웹 앱 배포 후 호출**: Google 계정 승인·배포가 필요해 시도하지 않았습니다. 로컬 목 서버와 Node 스텁으로 같은 프로토콜·규칙을 검증했지만, 실제 `script.google.com` 의 CORS·리다이렉트·공유드라이브 접근·Workspace 정책은 첫 배포 후 페이지에서 한 번 확인해야 합니다(§6).
- **GitHub Actions 실제 배포**: 저장소 생성·push가 필요해 yaml 문법만 확인했습니다.
- **VWorld·도로명주소·건축물대장 실 API 호출**: 원본 v10.8과 동일 코드이며 샌드박스 네트워크 제한으로 실호출은 NOT TESTED.
- **드라이브에 실제 업로드한 초기 JSON의 Apps Script 불러오기**: 스크립트 배포 전이라 실제로 읽어보지는 못했습니다(같은 파일명·같은 JSON 구조임을 확인).

---

## 8. 참고: 원본 v10.8 대비 소스 수정 지점 (유지보수용)
`work/build109.py` 가 `deliver/FASTFIVE_밸류애드_사업성검토_v10.8.html` 에서 아래를 옮겨 `web/` 을 생성합니다:
- `<style>` → `styles.css`, 인라인 base64 2개 → `img/*.png`
- `SQM_TO_PYUNG`, `getFloorLevel`, `sortFloorsList`, `roundManwon`, `COST_UNIT`, `computeAltMetrics` → `calc.js` (앱 쪽에서는 `window.FastFiveCalc` 구조 분해)
- `INITIAL_ALTS` + App 초기 상태 8개 → `data.json` (`defaultSite()`·bootstrap 로 주입), `DEFAULTS`·`INITIAL_ALTS` 변수
- `Icon` 컴포넌트 lucide 아이콘 키 조회 보완(PascalCase)
- `generateDataToSave`: 기본 로고 제외
- 헤더 [드라이브] 버튼, 드라이브 모달, `handleDriveLoad`(현재 `address` 를 `address` 쿼리로 전달)/`handleDriveSave`, `fastfive_drive_cfg` 저장 — 응답의 `district`·`fileName`·`version` 을 상태 메시지에 표시
- 끝부분 `bootstrap()`: `data.json`·로고 로드 후 `ReactDOM.createRoot(...).render(...)`, 실패 시 안내문
- `index.html`: CDN 의존성 유지(tailwind·react·react-dom·lucide·prop-types·recharts·pptxgenjs·xlsx·exceljs·leaflet), **Babel Standalone만 제거**(미리 변환된 `app.js` 로드)
- `apps-script/Code.gs`: 루트 상수 `ROOT_FOLDER_ID`, `districtOf_`(서울 25구→`○○구`→`구미지정`), `slugOfData_`, `dateStamp_`(Asia/Seoul `yyMMdd`), `parseVersionFile_`/`nextVersion_`(v1→v1.1→…), `resolveInFolder_`(주소 우선→구 폴더 최신), `resolveAcrossDistricts_`(주소 없을 때 스캔), legacy `fastfive_project.json` 폴백

이후 수정은 `web/src/app.jsx` 를 직접 고치고 `npm run build` 하는 것이 기준입니다. 단일 HTML(v10.8)은 기존 파일로 보존되어 있습니다.
