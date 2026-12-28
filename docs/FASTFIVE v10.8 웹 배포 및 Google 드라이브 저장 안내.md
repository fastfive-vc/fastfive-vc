# FASTFIVE 밸류애드 사업성검토 v10.8 — 웹 배포 & Google 드라이브 직접 저장 안내

기준 파일: `FASTFIVE_밸류애드_사업성검토_v10.8.html` (단일 HTML, 627KB)
산출물: GitHub Pages 등 정적 호스팅에 그대로 올릴 수 있는 `web/` 폴더 + 이 문서.

> **바뀐 점 (2026-12-23)** — 기존 Apps Script 웹 앱(`/exec`)을 `fetch` 로 부르는 방식은 **회사 워크스페이스 계정에서
> 배포 액세스 권한이 "패스트파이브의 모든 사용자"뿐**이라, 외부 사이트(`https://fastfive-vc.github.io`)에서 호출하면
> Google 로그인으로 리다이렉트(302 → accounts.google.com)되어 동작하지 않는다.
> 이제 사이트가 **Google Identity Services(OAuth)로 회사 계정 로그인**을 받아 **Google Drive API v3 로 직접 저장·불러오기**를 한다.
> 사이트 설정은 **Google OAuth 클라이언트 ID** 하나이고, 로그인 계정은 **@fastfive.co.kr 회사 계정만** 허용한다.

> **저장 규칙(확정) 요약** — 저장 루트 폴더 `1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg` (공유드라이브 `0AE74UKX7RvtVUk9PVA`) 아래
> **서울 25개 자치구 폴더** 중 현재 주소의 구 폴더에 **`<주소>_<YYMMDD>_v<버전>.json`** 으로 저장한다.
> 같은 날 같은 주소를 다시 저장하면 덮어쓰지 않고 **`v1.1` → `v1.2`** 로 새 버전 파일을 만들고, 날짜가 바뀌면 그 날 **`v1`** 부터 다시 시작한다.
> 불러오기는 현재 주소의 구 폴더에서 같은 주소의 **가장 최근 날짜·가장 높은 버전** 파일을 읽는다.
> 예: `송파구/서울시_송파구_석촌동_286-1_261223_v1.json` → `..._261223_v1.1.json` → `..._261223_v1.2.json`; 다음 날 `..._261224_v1.json`.

---

## 1. 폴더 구성

```
(저장소 루트)
├─ web/                          ← 정적 사이트 루트 (이 폴더가 GitHub Pages 배포 대상)
│  ├─ index.html                 셸: CDN 스크립트, GIS(client), tailwind 설정, calc.js·drive.js·app.js 로드
│  ├─ styles.css                 원본 인라인 <style> 그대로
│  ├─ calc.js                    순수 계산 모델 (computeAltMetrics·COST_UNIT·getFloorLevel·sortFloorsList)
│  ├─ drive.js                   Google 드라이브 직접 저장소 (저장 규칙·버전 파일명·Drive API v3 호출·JWT 이메일 검사)
│  │                             브라우저: window.FastFiveDrive / Node 테스트: require() 가능
│  ├─ src/app.jsx                React 앱 소스 (JSX, 사람이 읽고 고치는 원본 — 드라이브 로그인·모달 포함)
│  ├─ app.js                     src/app.jsx 를 Babel 로 미리 변환한 배포용 번들 (직접 수정 금지)
│  ├─ data.json                  기본값 (Data 저장 JSON 과 같은 스키마)
│  ├─ img/logo-default.png       표지 로고
│  ├─ img/logo-white.png         PPT 흰색 로고
│  ├─ leads.html                 물건관리 페이지 (우리 물건 등록·등급·작업모드·이미지·활동·제안서, Naver 지도)
│  ├─ leads.js / leads-core.js / leads-map.js   물건관리 로직·공용 순수 함수·Naver 지도 모듈
│  ├─ leads/index.json           구별 데이터 요약 (구·건수·용량·주요도)
│  ├─ leads/서울_<구>.json        서울 25개 구 건축물대장 표제부 (압축 행, 구별 1.8~2.8MB)
│  └─ .nojekyll                  GitHub Pages Jekyll 처리 생략
├─ .github/workflows/pages.yml   GitHub Pages 자동 배포 (web/ 를 아티팩트로 업로드)
├─ apps-script/                  (참고용, 더 이상 사이트에서 쓰지 않음) 예전 Apps Script Code.gs — 규칙 원본으로만 보관
├─ tools/build-app.mjs           src/app.jsx → app.js 빌드 스크립트
├─ tools/fetch-bldrgst.mjs       서울 건축물대장 표제부 수집 (구별 JSON + index.json) — 상세 docs/FASTFIVE 건축물대장 물건찾기 안내.md
├─ tools/data/seoul-bjdong.json  서울 법정동 코드 표 (25개 구·467개 동)
├─ tools/test-drive.mjs          drive.js 로직 Node 목/스텁 테스트 (저장·불러오기·목록·버전·도메인 검사·활동기록)
├─ tools/test-leads.mjs          leads-core·수집 스크립트 Node 테스트
├─ package.json                  build / test / fetch:leads 스크립트, devDependencies (@babel/core, @babel/preset-react)
└─ docs/                         이 문서 + FASTFIVE 건축물대장 물건찾기 안내.md
```

### 원본과 달라진 점 (요약)
| 항목 | v10.8 단일 HTML | 배포용 web |
|---|---|---|
| JSX 변환 | 브라우저에서 Babel Standalone(CDN)이 런타임 변환 | `app.js` 로 미리 변환 (Babel 런타임 제거) |
| 계산 모델 | `<script>` 안에 혼재 | `calc.js` 로 분리 (DOM·React 무관, Node 테스트 가능) |
| 기본값 | 코드에 하드코딩 | `data.json` 에서 부팅 시 fetch (같은 스키마 = `Data 저장` JSON) |
| 로고 | 인라인 base64 2개(180KB) | `img/*.png` 파일로 분리, 부팅 시 fetch→data URI |
| 드라이브 저장 | 없음 | 헤더 **[드라이브]** → 회사 계정 Google 로그인 → Drive API 로 구 폴더에 날짜·버전 파일 저장/불러오기 + **저장된 프로젝트 목록에서 클릭해 바로 열기** |
| 물건관리 | 없음 | 헤더 **[물건관리]** → `leads.html` (우리 물건 등록·등급·작업모드·이미지·활동기록·제안서 연결 + 건축물대장 검색·등록, Naver 지도). 우리 물건은 공유드라이브 `물건관리/물건목록.json`·`물건관리/이미지`, 활동기록은 `영업활동/활동기록.json` 에 저장, `index.html?driveFile=…` 로 제안서 자동 열기 — 상세 `docs/FASTFIVE 건축물대장 물건찾기 안내.md` |
| 아이콘 | lucide UMD 키 불일치로 아이콘이 렌더되지 않던 문제 | `Icon` 컴포넌트에서 PascalCase 변환 조회를 추가해 복구 |
| 저장 JSON | 기본 로고(data URI ≈111KB)가 `coverLogoSrc`로 매번 포함 | 기본 로고는 제외(사용자가 바꾼 로고만 포함) → 11KB |

계산 로직·화면 구성·PPT/A4/엑셀 생성·주소/대지정보 조회·규모도는 원본 v10.8 그대로이다.

---

## 2. 로컬에서 열기 / 다시 빌드

```bash
cd web
python3 -m http.server 8080      # 또는 npx serve .
# 브라우저에서 http://localhost:8080/ 열기
```

파일을 고친 뒤 배포용 번들을 다시 만들려면(저장소 루트에서):

```bash
npm install
npm run build        # node tools/build-app.mjs .  → web/app.js 재생성
npm test             # node tools/test-drive.mjs  → 드라이브 저장·불러오기 로직 목 테스트
```

`web/src/app.jsx` 를 고치면 `npm run build` 로 `web/app.js` 를 다시 만들어야 사이트에 반영된다.
`web/drive.js` 는 빌드 없이 바로 배포된다.

---

## 3. GitHub Pages 배포

- 저장소: `https://github.com/fastfive-vc/fastfive-vc` (공개)
- 사이트: `https://fastfive-vc.github.io/fastfive-vc/`
- `.github/workflows/pages.yml` 이 `main` 브랜치의 `web/**` 변경이 푸시되면 `web/` 폴더를 그대로 Pages 아티팩트로 올린다.
- 저장소 Settings → Pages 에서 Source 가 **GitHub Actions** 인지 확인한다.
- 배포 후 사이트 첫 화면(http:// 또는 https://)에서 헤더 **[드라이브]** 버튼이 보이고, 브라우저 개발자도구 콘솔 오류가 없으면 반영된 것이다.

---

## 4. Google Cloud 콘솔 설정 (회사 계정, 1회)

회사 Google Workspace 관리자(또는 권한 있는 담당자)가 `fastfive.co.kr` 계정으로
[Google Cloud 콘솔](https://console.cloud.google.com/)에서 아래를 준비한다.

1. **프로젝트 생성** — 새 프로젝트(예: `FASTFIVE 사업성검토 웹`)를 만들고 선택한다.
2. **Google Drive API 사용 설정** — `API 및 서비스 → 라이브러리` 에서 `Google Drive API` 를 검색해 **사용 설정**한다.
3. **OAuth 동의 화면 설정** — `API 및 서비스 → OAuth 동의 화면` (새 UI 에서는 왼쪽 **`Google 인증 플랫폼 → 브랜딩 / 대상`**) →
   - 사용자 유형: **내부(Internal)** — `fastfive.co.kr` Workspace 조직 안의 사용자만 로그인할 수 있다(외부 개인 계정 차단).
   - 앱 이름·지원 이메일 등 필수 항목 입력 후 저장.
   - 데이터 액세스 범위(scopes): 왼쪽 **`데이터 액세스` → `범위 추가`** 에서 `https://www.googleapis.com/auth/drive` 를 **반드시 추가**한다. 이 범위를 등록하지 않으면 Google 이 요청 스코프를 빼고 토큰을 발급해 저장 시 403(`Request had insufficient authentication scopes`)이 난다. 추가 후 사이트에서 [로그아웃] → [Google 로그인] 을 다시 해야 새 토큰이 드라이브 권한을 받는다.
   - 게시 상태는 내부(Internal)이므로 Google 검증 절차 없이 조직 내 사용 가능하다. (`인증 센터` 에 "앱이 내부 사용자 유형으로 구성되어 있으므로 인증이 필요하지 않습니다" 로 표시된다.)
4. **OAuth 클라이언트 ID 생성** — `API 및 서비스 → 사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID` (새 UI: 왼쪽 **`Google 인증 플랫폼 → 클라이언트` → `클라이언트 만들기`**) →
   - 애플리케이션 유형: **웹 애플리케이션**
   - **승인된 자바스크립트 원본** 에 `https://fastfive-vc.github.io` 를 추가한다. (로컬 테스트도 하려면 `http://localhost:8080` 추가)
     - 원본은 스킴+호스트까지 적는다. 경로(`/fastfive-vc/`)는 넣지 않는다. `https://fastfive-vc.github.io` 하나면 그 호스트의 모든 경로를 허용한다.
   - 승인된 리디렉션 URI 는 필요 없다(GIS 토큰 클라이언트는 브라우저에서 팝업/리다이렉트 없이 토큰을 받는다).
   - 생성 후 표시되는 클라이언트 ID(`1234…-….apps.googleusercontent.com`)를 복사한다.
5. **사이트 [드라이브] 에 클라이언트 ID 입력** — 사이트 상단 **[드라이브]** 모달의
   `Google OAuth 클라이언트 ID` 에 붙여넣는다. 값은 그 브라우저의 localStorage(`fastfive_drive_cfg`)에만 저장된다.

> **공유드라이브 접근 권한** — 로그인한 회사 계정이 **저장 공유드라이브(`0AE74UKX7RvtVUk9PVA`)와
> 저장 루트 폴더(`1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg`)에 접근 권한(구성원 이상)**이 있어야 저장·불러오기가 된다.
> 권한이 없으면 Drive API 403 오류로 안내 메시지가 표시된다. 새로 입사한 사용자에게는 공유드라이브 구성원 권한을 부여해야 한다.
> 구 폴더(`강남구` 등 25개)는 이미 만들어져 있고, 없는 구는 저장 시 사이트가 자동으로 폴더를 만든다(공유드라이브 편집 권한 필요).

---

## 5. 사이트 사용법 (드라이브 저장·불러오기)

1. 사이트 상단 **[드라이브]** 버튼을 누른다.
2. `Google OAuth 클라이언트 ID` 를 입력한다(최초 1회, 이후 유지).
3. **[Google 로그인]** 을 누르고 회사 계정(`@fastfive.co.kr`)으로 로그인한다.
   - 로그인 창에서 고른 계정의 ID 토큰(JWT, `openid email` 스코프)에서 이메일을 꺼내 검사한다.
   - **`@fastfive.co.kr` 이 아닌 계정이면 토큰을 즉시 취소(revoke)하고 "회사 계정만 사용할 수 있습니다" 를 표시**하며 저장·불러오기를 막는다.
   - 로그인한 이메일은 모달에 표시되고, **[로그아웃]** 버튼으로 토큰을 폐기할 수 있다.
4. **[드라이브에 저장]** — 현재 화면의 대지 조건과 ALT 4개를 JSON 으로 만들어 내 구 폴더에 새 버전 파일로 저장한다.
   - 메시지에 `구 / 파일명 (새 버전 v1.1) · 수정 시각` 이 표시된다.
5. **[드라이브에서 불러오기]** — 현재 화면 주소의 구 폴더에서 같은 주소의 가장 최근 날짜·가장 높은 버전 파일을 읽어 화면에 적용한다.
   - 저장된 데이터가 없으면 "구 폴더에 저장된 데이터가 없습니다" 안내가 나온다.
6. **저장된 프로젝트** — 모달 아래 목록에서 저장 루트 아래 모든 구 폴더(`_백업` 제외)의 저장 JSON 파일을 **최신 날짜·버전 순**으로 보여 준다.
   - 모달을 열 때는 목록을 자동으로 조회하지 않고, **[목록불러오기]** 버튼을 눌렀을 때만 불러온다(목록 조회 중 다른 버튼이 막히지 않도록). 각 행에 구·주소(슬러그를 읽기 쉽게)·파일명·저장 날짜(YYYY-MM-DD)·버전(v1.1 등)을 표시한다.
   - **행을 클릭하면** 파일을 직접 고르지 않고 그 파일 내용을 읽어 대시보드에 바로 적용한다(기존 [드라이브에서 불러오기]와 같은 경로·같은 메시지 톤).
   - **[드라이브에 저장]** 직후에는 목록을 다시 조회하지 않고, 이미 불러온 목록이 있으면 방금 저장한 항목만 화면에 반영한다.
7. 로그인 상태가 아니거나 토큰이 만료되었으면 저장·불러오기·목록 조회를 누를 때 Google 로그인 창이 이어서 열린다(로그인 후 해당 동작을 자동 실행).

참고:
- 로그인 토큰·이메일은 **탭을 닫으면 사라진다**(sessionStorage). 클라이언트 ID 만 localStorage 에 남는다.
- API 키·위치도 이미지·규모도 입력은 저장 대상이 아니다(그 브라우저에만 남는다). 기존 **Data 저장**·**Data 열기**(로컬 JSON 파일)도 그대로 쓸 수 있다.

---

## 6. 저장 규칙 (구 폴더 · 파일명 · 버전 · 불러오기)

구현: `web/drive.js` (기존 `apps-script/Code.gs` 의 규칙·함수 로직 그대로 이식, Drive API 호출만 직접)

- **저장 루트**: 폴더 ID `1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg` (공유드라이브 `0AE74UKX7RvtVUk9PVA` 소속)
- **구 폴더**: 데이터의 `address` 에서 구를 뽑는다. 서울 25개 자치구 이름을 우선 탐색하고, 없으면 `○○구` 패턴(예: 경기도 성남시 분당구), 그래도 없으면 `구미지정`. 루트 아래 같은 이름 폴더에 저장하며 없으면 자동 생성한다.
- **파일명**: `<주소슬러그>_<YYMMDD>_v<버전>.json`
  - 주소슬러그: `address` (비어 있으면 `projectTitle`). 파일명에 못 쓰는 문자(`\ / : * ? " < > |`) 제거, 공백은 `_`, 최대 60자. 빈 값은 `제목없음`.
  - YYMMDD: 저장 시점의 한국 시간(`Asia/Seoul`) 날짜. 예 2026-12-23 → `261223`
  - 버전: 그 구·그 슬러그·그 날짜의 첫 파일은 `v1`. 다시 저장하면 `v1.1` → `v1.2` … (가장 높은 기존 major 유지, minor +1). 날짜가 바뀌면 그 날 `v1` 부터 다시 시작.
- **덮어쓰지 않는다** — 저장할 때마다 새 버전 파일을 만든다(이력은 날짜·버전 파일로 남는다).
- **불러오기**
  1. 현재 `address` 의 구 폴더에서 같은 슬러그의 파일이 있으면 그중 가장 최근 날짜·가장 높은 버전 파일 (`matched: address`)
  2. 없으면 그 구 폴더 전체에서 가장 최근 날짜·가장 높은 버전 파일 (`matched: district`)
  3. `address` 없이 불러오면 루트 아래 모든 구 폴더(`_백업` 제외)에서 가장 최근 날짜·가장 높은 버전 파일 (`matched: scan`)
  4. 날짜 파일이 없으면 이전 고정 이름 `fastfive_project.json` 을 확인 (`source: legacy`)

---

## 7. Drive API 호출 요약

모든 호출에 `Authorization: Bearer <access_token>` 을 붙이고, 공유드라이브 대응 파라미터를 넣는다.
(`window.FastFiveDrive.createApi({ accessToken }).load / .save / .listSavedProjects / .loadSavedProject`)

| 동작 | 요청 | 주요 파라미터 |
|---|---|---|
| 목록(폴더·파일) | `GET https://www.googleapis.com/drive/v3/files` | `q`(parents·name contains·trashed=false), `fields=files(id,name,parents,modifiedTime)`, `supportsAllDrives=true`, `includeItemsFromAllDrives=true`, `corpora=drive`, `driveId=0AE74UKX7RvtVUk9PVA`, `pageSize=1000`(필요 시 `pageToken`) |
| 구 폴더 생성 | `POST https://www.googleapis.com/drive/v3/files` | `supportsAllDrives=true`, 본문 `{ name, mimeType:'application/vnd.google-apps.folder', parents:[루트 ID] }` |
| 파일 저장 | `POST https://www.googleapis.com/upload/drive/v3/files` | `uploadType=multipart`, `supportsAllDrives=true`, `Content-Type: multipart/related; boundary=…` — ① 메타데이터 `{ name, mimeType:'application/json', parents:[구 폴더 ID], description }` ② JSON 미디어 |
| 파일 내용 읽기 | `GET https://www.googleapis.com/drive/v3/files/<id>` | `alt=media`, `supportsAllDrives=true` |

- OAuth 스코프: `https://www.googleapis.com/auth/drive openid email` — Drive 저장 권한 + ID 토큰(JWT)의 `email` 클레임을 받기 위해 `openid email` 포함.
- GIS: `google.accounts.oauth2.initTokenClient({ client_id, scope, callback })` → `requestAccessToken()` → 응답의 `access_token`·`id_token` 사용. 로그아웃 시 `google.accounts.oauth2.revoke(token)`.

---

## 8. 보안·공개 범위 주의

- **클라이언트 ID 는 비밀 값이 아니다.** 소스·사이트에 없고 각 사용자 브라우저 localStorage 에만 있다. 진짜 보호는 ① OAuth 동의 화면 **내부(Internal)** 제한(조직 계정만 발급) ② 사이트의 `@fastfive.co.kr` 도메인 검사 ③ 공유드라이브 접근 권한이다.
- 액세스 토큰은 `sessionStorage` 에만 있고 서버·저장소에 전송·저장되지 않는다. 공용 PC 에서는 **[로그아웃]** 을 누른다.
- 저장소는 공개지만 저장된 사업 데이터(JSON)는 공유드라이브 안에 있고 사이트에 포함되지 않는다.
- 기존 `apps-script/Code.gs` 와 `appsscript.json` 은 참고용으로만 남겨 둔다(사이트에서 호출하지 않음). 회사 계정 배포 제한 때문에 `/exec` 방식은 더 이상 쓰지 않는다.

---

## 9. 문제가 생기면

| 증상 | 원인·조치 |
|---|---|
| "먼저 Google OAuth 클라이언트 ID를 입력해 주세요." | [드라이브] 모달에서 클라이언트 ID 입력 |
| 로그인 창이 열리지 않음 / "Google 로그인 스크립트를 아직 불러오지 못했습니다" | `accounts.google.com/gsi/client` 로드 실패(네트워크·광고차단·방화벽). 새로고침 후 재시도 |
| 팝업: `origin_mismatch` / `redirect_uri_mismatch` | Google Cloud 콘솔 OAuth 클라이언트의 **승인된 자바스크립트 원본** 에 `https://fastfive-vc.github.io` 가 있는지 확인(경로 없이) |
| `액세스 차단됨: 이 앱의 요청이 유효하지 않습니다` | OAuth 동의 화면이 **내부(Internal)** 인지, 로그인 계정이 `@fastfive.co.kr` 조직 계정인지 확인 |
| "회사 계정만 사용할 수 있습니다" | 개인/외부 계정으로 로그인함. 회사 계정으로 다시 로그인 |
| `Google Drive 권한이 없습니다 (403)` | 로그인 계정에 공유드라이브·루트 폴더 접근 권한 부여, Google Cloud 프로젝트에서 **Drive API 사용 설정** 확인 |
| "로그인이 만료되었거나 권한이 없습니다" (401) | 토큰 만료. 저장·불러오기를 다시 누르면 재로그인 |
| `저장 루트 폴더` 관련 404 | 루트 폴더 ID 와 공유드라이브 ID, 계정 권한 확인(`web/drive.js` `CFG`) |
| "`'○○구' 폴더에 저장된 데이터가 없습니다`" | 아직 저장 이력이 없음. 먼저 [드라이브에 저장] |
| 구 폴더 자동 생성 실패 | 공유드라이브 편집 권한이 없으면 폴더를 만들 수 없음. 관리자에게 권한 요청 |

---

## 10. 검증 결과 (실행한 명령·결과)

- `npm run build` (`node tools/build-app.mjs .`) → `built web/app.js … chars` 성공.
- `npm test` (`node tools/test-drive.mjs`) → **checks=102 fails=0** (2026-12-24).
  - 구 추출(서울 25구·외곽 ○○구·구미지정), 슬러그 정규화·60자 제한, YYMMDD(KST 자정 경계), 파일명·`parseVersionFile`·`nextVersion`(v1→v1.1→v1.2, 날짜 바뀜 v1, major 유지), 정렬
  - ID 토큰(JWT) payload 이메일 추출·소문자 정규화, `@fastfive.co.kr` 만 허용(gmail·하위 도메인·유사 도메인·빈 값 차단, "회사 계정만 사용할 수 있습니다" 메시지)
  - Drive API 스텁(가짜 fetch)으로: 송파구 저장 v1 → 같은 날 v1.1 → v1.2 → 다음 날 261224 v1, 덮어쓰지 않음, 없는 구(강서구) 폴더 자동 생성, 주소 없음(구미지정 + projectTitle 슬러그)
  - 불러오기: 같은 주소 최신 날짜·같은 슬러그 우선, 같은 주소 없으면 구 폴더 최신, 주소 없으면 전체 구 최신(`_백업` 제외), 레거시 `fastfive_project.json`, 없는 구 안내
  - 저장된 프로젝트 목록: 버전 파일만(`_백업`·레거시·비버전 제외), 최신 날짜→major→minor 순 정렬, 행 필드(구·주소라벨·날짜 라벨·버전·파일명·ID·URL), 목록 `files.list` 공유드라이브 파라미터·Bearer, 클릭 로드(`loadSavedProject` = 해당 파일 미디어 조회 → `data` 반환), 최소 항목·ID 없음·깨진 JSON·401·403·빈 루트
  - 모든 `files.list` 에 `supportsAllDrives=true`·`includeItemsFromAllDrives=true`·`corpora=drive`·`driveId=0AE74UKX7RvtVUk9PVA`, `fields`/`q` 형식, 폴더 생성·multipart 업로드·미디어 조회의 `supportsAllDrives=true`, Bearer 토큰
  - 오류: 401(로그인 만료), 403(권한·공유드라이브 안내), 깨진 JSON, 잘못된 data
- 브라우저 목 테스트(Chrome headless + Playwright, `web/` 로컬 서빙, GIS 스크립트와 `googleapis.com` 응답을 목으로 대체) → **16/16 PASS** (저장된 프로젝트 목록, 2026-12-24) + **26/26 PASS** (기존 OAuth·저장·불러오기 회귀, 2026-12-24)
  - 저장된 프로젝트: 로그인 전 안내 → [목록불러오기] 누르면 로그인 후 조회(레거시·`_백업` 제외, 최신순 2행) → 행 클릭으로 송파구/강남구 저장본을 제목·주소까지 바로 적용·해당 파일 미디어 조회 확인 → 저장 직후 이미 불러온 목록에 새 항목 반영 → 모달을 다시 열어도 자동 조회하지 않음([목록불러오기]를 눌러야 조회) → 401 시 만료 안내·로그인 해제, pageerror 0
  - 모달: 클라이언트 ID 입력 존재, 기존 Apps Script URL/토큰 입력·문구 제거, 클라이언트 ID localStorage 저장
  - 개인 계정 로그인 → "회사 계정만 사용할 수 있습니다" + 토큰 저장 안 함 + revoke
  - 회사 계정 로그인 → 이메일 표시, 로그아웃 버튼, GIS `initTokenClient` client_id·스코프(drive+openid+email)
  - 저장 v1 → 같은 날 v1.1 → 데이터 변경 후 불러오기로 최신 v1.1 복원(파일명·버전·수정 시각 표시)
  - 저장 JSON: 대지·ALT 포함, 기본 로고 base64 미포함
  - 로그아웃 → 이메일 숨김·sessionStorage 삭제·revoke, 401 → 재로그인 안내 + 로그인 해제, 클라이언트 ID 없음 → 저장 전 안내
  - pageerror 0

### NOT TESTED (검증하지 못한 것)
- **실제 Google 로그인과 실제 Drive API 저장·불러오기·저장된 프로젝트 목록 조회** — 실제 OAuth 클라이언트 ID·회사 계정·공유드라이브 접근 권한이 이 샌드박스에 없어 실행하지 못했다. 위 검증은 모두 목/스텁이다.
- 실제 Google Cloud 콘솔에서의 설정 단계(동의 화면 내부·승인된 자바스크립트 원본 등록)와 실제 조직 정책에서의 동의 화면 동작.
- 실제 공유드라이브에서 `files.list` 의 `corpora=drive&driveId=…` 동작(스펙상 요구 파라미터 기준으로 구현).
- GitHub Pages 실제 배포 반영(푸시 후 Actions 실행 결과로 확인 필요).

---

## 11. 참고: 소스 수정 지점 (유지보수용)

- `web/drive.js` — 저장 규칙·버전 산정·Drive API 호출·JWT 이메일·도메인 검사 전부. 규칙을 바꾸려면 여기와 `tools/test-drive.mjs` 를 함께 고친다.
  - 상수: `CFG.ROOT_FOLDER_ID`, `CFG.SHARED_DRIVE_ID`, `CFG.ALLOWED_DOMAIN`, `CFG.OAUTH_SCOPES`, `CFG.DATE_TZ`
  - `createApi({ accessToken, fetch, rootFolderId, sharedDriveId, now })` — `fetch`/`now` 주입 가능(테스트용)
- `web/src/app.jsx`
  - 상단: `readDriveCfg/writeDriveCfg`(localStorage `fastfive_drive_cfg`, `{clientId}`), `readDriveAuth/writeDriveAuth`(sessionStorage `fastfive_drive_auth`)
  - App 상태: `driveAuth`, `driveLoggingIn`, `driveMsg`, `driveBusy`, `driveList`, `driveListLoaded`, `driveOpenId`, `driveTokenClientRef`, `drivePendingRef`
  - 핸들러: `handleDriveTokenResponse`(ID 토큰 이메일 검사·로그인), `requestDriveLogin`, `ensureDriveAuth`, `runDriveLoad`, `runDriveSave`, `runDriveList`, `runDriveOpen`, `handleDriveList`, `handleDriveOpen`, `handleDriveLogout`
  - 모달: `data-testid="drive-modal"`, `drive-client-id`, `drive-login-btn`, `drive-email`, `drive-logout-btn`, `drive-load-btn`, `drive-save-btn`, `drive-list`, `drive-list-refresh-btn`, `drive-list-item`, `drive-msg`
- `web/index.html` — `accounts.google.com/gsi/client` 스크립트와 `drive.js` 로드.
- 변경 후: `npm run build` → `npm test` → 커밋·푸시.
