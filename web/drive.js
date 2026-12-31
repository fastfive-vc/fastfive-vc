/* FASTFIVE 밸류애드 사업성검토 — Google Drive 직접 저장소 (Google Identity Services + Drive API v3)
 *
 * 브라우저: <script src="drive.js"></script> → window.FastFiveDrive
 * Node 테스트: const drive = require('./drive.js')
 *
 * ■ 저장 구조 (확정 — 기존 Apps Script Code.gs 규칙 그대로)
 *   저장 루트 폴더 ID: 1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg  (공유드라이브 0AE74UKX7RvtVUk9PVA 소속)
 *     ├─ 강남구/ 강동구/ … 송파구/ 중랑구/   ← 서울 25개 자치구 폴더 (없으면 자동 생성)
 *     │     ├─ 서울시_송파구_석촌동_286-1_261223_v1.json
 *     │     ├─ 서울시_송파구_석촌동_286-1_261223_v1.1.json   ← 같은 날 다시 저장
 *     │     └─ 서울시_송파구_석촌동_286-1_261224_v1.json     ← 다음 날은 그 날의 v1 부터
 *   · 파일명: <주소슬러그>_<YYMMDD>_v<버전>.json (Asia/Seoul 날짜, 덮어쓰지 않고 새 버전 파일)
 *   · 불러오기: 현재 address 의 구 폴더에서 같은 슬러그의 가장 최근 날짜·가장 높은 버전 →
 *              없으면 그 구 폴더의 가장 최근 파일 → address 없으면 전체 구 폴더에서 가장 최근 파일
 *   · 저장된 프로젝트 목록: 루트 아래 모든 구 폴더(_백업 제외)의 버전 파일을 주소 가나다순으로 조회
 *              (listSavedProjects) → 항목 하나를 골라 읽기 (loadSavedProject)
 *   · 폴더 탐색: 루트 아래 구 폴더 목록과 폴더별 파일 개수(listDistrictFolders) →
 *              폴더 하나의 저장 파일 목록(listFolderProjects) → 항목을 골라 읽기 (loadSavedProject)
 *   · 검색: 전체 구 폴더의 저장 파일을 파일명·주소·구 이름으로 거르기
 *              (filterSavedProjects / searchSavedProjects)
 *   · 영업활동(통화·미팅·제안서·메모): 공유드라이브 루트의 '영업활동' 폴더 안 '활동기록.json' 한 파일에
 *              { version, updatedAt, activities: [ { id, buildingKey, address, buildingName, district,
 *                type:'call'|'meeting'|'proposal'|'note', content, date:'YYYY-MM-DD', userEmail, userName,
 *                createdAt, proposalFile?: { fileId, fileName, district, addressLabel } } ] }
 *              로 모아 저장한다(readActivities / addActivity). 쓰기 전 ETag(If-Match)를 붙이고
 *              다른 사람이 먼저 저장해 412 가 오면 최신 내용을 다시 읽어 내 기록만 덧붙여 재시도한다.
 *   · Drive API 호출은 모두 supportsAllDrives=true, 목록은 includeItemsFromAllDrives=true &
 *     corpora=drive & driveId=<공유드라이브> 로 공유드라이브를 지원한다.
 */
(function (root) {
  'use strict';

  const CFG = {
    ROOT_FOLDER_ID: '1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg',
    SHARED_DRIVE_ID: '0AE74UKX7RvtVUk9PVA',
    FALLBACK_DISTRICT: '구미지정',
    FALLBACK_SLUG: '제목없음',
    LEGACY_FILE_NAME: 'fastfive_project.json',
    DATE_TZ: 'Asia/Seoul',
    MAX_SLUG_LENGTH: 60,
    MAX_TEXT_LENGTH: 5 * 1024 * 1024,
    ALLOWED_DOMAIN: 'fastfive.co.kr',
    DRIVE_SCOPE: 'https://www.googleapis.com/auth/drive',
    OAUTH_SCOPES: 'https://www.googleapis.com/auth/drive openid email',
    API_BASE: 'https://www.googleapis.com/drive/v3',
    UPLOAD_BASE: 'https://www.googleapis.com/upload/drive/v3',
    USERINFO_URL: 'https://www.googleapis.com/oauth2/v3/userinfo',
    FOLDER_MIME: 'application/vnd.google-apps.folder',
    LIST_FIELDS: 'id,name,parents,modifiedTime',
    ACTIVITY_FOLDER_NAME: '영업활동',
    ACTIVITY_FILE_NAME: '활동기록.json',
    ACTIVITY_MAX_ATTEMPTS: 4,
    MANAGED_FOLDER_NAME: '물건관리',
    MANAGED_FILE_NAME: '물건목록.json',
    MANAGED_IMAGE_FOLDER_NAME: '이미지',
    VIRTUAL_COVER_REQUEST_FOLDER_NAME: '가상조감도요청',
    MANAGED_MAX_ATTEMPTS: 4
  };

  // 서울특별시 25개 자치구 (주소 문자열에서 우선 탐색)
  const SEOUL_GU = [
    '종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구',
    '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구', '영등포구', '동작구',
    '관악구', '서초구', '강남구', '송파구', '강동구'
  ];

  // <슬러그>_<YYMMDD>_v<정수>[.<증가번호>].json
  const VERSION_FILE_RE = /^(.+)_(\d{6})_v(\d+)(?:\.(\d+))?\.json$/i;

  // ── 구 추출·파일명 규칙 ────────────────────────────────────────
  const districtOf = (address) => {
    const raw = String(address || '');
    const compact = raw.replace(/\s+/g, '');
    if (!compact) return CFG.FALLBACK_DISTRICT;
    for (let i = 0; i < SEOUL_GU.length; i++) {
      if (compact.indexOf(SEOUL_GU[i]) >= 0) return SEOUL_GU[i];
    }
    const m = raw.match(/([가-힣]{1,4}구)(?=\s|[0-9]|$)/);
    if (m && m[1] && m[1].length >= 2) return m[1];
    return CFG.FALLBACK_DISTRICT;
  };

  const cleanDistrictParam = (district) => {
    const d = String(district || '').trim();
    if (!d) return '';
    if (d === CFG.FALLBACK_DISTRICT) return d;
    if (/^[가-힣]{1,6}구$/.test(d)) return d;
    return '';
  };

  // 구 폴더인지: 서울 자치구 등 '…구' 폴더와 구미지정 폴더만 폴더 목록에 보여 준다.
  // _백업·_임시·기타 이름의 폴더와 파일은 제외한다.
  const isDistrictFolderName = (name) => cleanDistrictParam(name) !== '';

  const sanitizeSlug = (s) => {
    let out = String(s || '').trim();
    if (!out) return CFG.FALLBACK_SLUG;
    out = out.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
    if (!out) out = CFG.FALLBACK_SLUG;
    if (out.length > CFG.MAX_SLUG_LENGTH) out = out.slice(0, CFG.MAX_SLUG_LENGTH).replace(/_+$/g, '');
    return out;
  };

  // 주소 → 슬러그 (주소가 없으면 프로젝트명)
  const slugOfData = (data) => {
    let s = String((data && data.address) || '').trim();
    if (!s) s = String((data && data.projectTitle) || '').trim();
    return sanitizeSlug(s);
  };

  const slugOfAddress = (address) => sanitizeSlug(String(address || '').trim());

  // 저장 날짜(YYMMDD) — Asia/Seoul 기준
  const dateStamp = (date) => {
    const d = date instanceof Date ? date : new Date(date === undefined ? Date.now() : date);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: CFG.DATE_TZ, year: '2-digit', month: '2-digit', day: '2-digit'
    }).formatToParts(d);
    const get = (type) => {
      const hit = parts.find((p) => p.type === type);
      return hit ? hit.value : '';
    };
    return get('year') + get('month') + get('day');
  };

  // 시각(HHmm) — Asia/Seoul 기준 (요청 파일 이름에 같은 분 중복을 피하려고)
  const timeStamp = (date) => {
    const d = date instanceof Date ? date : new Date(date === undefined ? Date.now() : date);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: CFG.DATE_TZ, hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(d);
    const get = (type) => {
      const hit = parts.find((p) => p.type === type);
      return hit ? hit.value : '';
    };
    return get('hour') + get('minute');
  };

  const versionFileName = (slug, date, major, minor) => (
    slug + '_' + date + '_v' + major + (minor > 0 ? ('.' + minor) : '') + '.json'
  );

  // 파일 이름에서 슬러그·날짜·버전 파싱 (규칙에 맞지 않으면 null)
  const parseVersionFile = (name) => {
    const m = VERSION_FILE_RE.exec(String(name || ''));
    if (!m) return null;
    const major = parseInt(m[3], 10);
    const minor = m[4] !== undefined ? parseInt(m[4], 10) : 0;
    return {
      slug: m[1], date: m[2], major: major, minor: minor,
      version: 'v' + major + (minor > 0 ? ('.' + minor) : '')
    };
  };

  // 버전 파일 정렬: 날짜 내림차순 → major 내림차순 → minor 내림차순 → 수정 시각 내림차순
  const sortVersionFiles = (list) => list.slice().sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.major !== b.major) return b.major - a.major;
    if (a.minor !== b.minor) return b.minor - a.minor;
    return (Number(b.updated) || 0) - (Number(a.updated) || 0);
  });

  // 저장 파일 목록 정렬: 주소 라벨 가나다순 → 구 폴더명 → 저장 날짜 오름차순 → 버전 오름차순(v1 → v1.1)
  const sortSavedItemsByName = (items) => (Array.isArray(items) ? items.slice() : []).sort((a, b) => {
    const ka = String((a && (a.addressLabel || a.slug || a.fileName || a.name)) || '');
    const kb = String((b && (b.addressLabel || b.slug || b.fileName || b.name)) || '');
    const c = ka.localeCompare(kb, 'ko', { numeric: true });
    if (c !== 0) return c;
    const da = String((a && a.district) || ''), db = String((b && b.district) || '');
    if (da !== db) return da.localeCompare(db, 'ko');
    const ta = String((a && a.date) || ''), tb = String((b && b.date) || '');
    if (ta !== tb) return ta < tb ? -1 : 1;
    if ((Number(a && a.major) || 0) !== (Number(b && b.major) || 0)) return (Number(a && a.major) || 0) - (Number(b && b.major) || 0);
    if ((Number(a && a.minor) || 0) !== (Number(b && b.minor) || 0)) return (Number(a && a.minor) || 0) - (Number(b && b.minor) || 0);
    const fa = String((a && a.fileName) || ''), fb = String((b && b.fileName) || '');
    return fa < fb ? -1 : (fa > fb ? 1 : 0);
  });

  // 목록에 보여 줄 주소 라벨(슬러그의 _ → 공백) · 저장 날짜 라벨(YYMMDD → YYYY-MM-DD)
  const slugToAddressLabel = (slug) => String(slug || '').replace(/_+/g, ' ').trim();
  const versionDateLabel = (date) => {
    const s = String(date || '');
    if (!/^\d{6}$/.test(s)) return s;
    return '20' + s.slice(0, 2) + '-' + s.slice(2, 4) + '-' + s.slice(4, 6);
  };

  // 저장된 파일 검색: 검색어를 공백으로 나눈 모든 낱말이 파일명·주소·구 폴더명에 들어 있으면 맞는다.
  // (파일명에 날짜·버전이 들어 있어 날짜·버전 검색도 함께 동작한다)
  const filterSavedProjects = (items, query) => {
    const tokens = String(query || '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (!tokens.length) return [];
    return (Array.isArray(items) ? items : []).filter((item) => {
      if (!item) return false;
      const hay = [
        item.fileName, item.name, item.slug, item.addressLabel,
        item.district, item.folderName, item.version, item.dateLabel
      ].filter(Boolean).join(' ').toLowerCase();
      return tokens.every((t) => hay.indexOf(t) >= 0);
    });
  };

  // 같은 슬러그·같은 날짜의 다음 버전 (첫 저장 v1, 다음 v1.1 → v1.2 → …)
  const nextVersion = (parsedList, slug, date) => {
    let top = null;
    (parsedList || []).forEach((e) => {
      if (!e || e.slug !== slug || e.date !== date) return;
      if (!top || e.major > top.major || (e.major === top.major && e.minor > top.minor)) top = e;
    });
    if (!top) {
      return { major: 1, minor: 0, version: 'v1', fileName: versionFileName(slug, date, 1, 0) };
    }
    const major = top.major;
    const minor = top.minor + 1;
    return {
      major: major, minor: minor,
      version: 'v' + major + '.' + minor,
      fileName: versionFileName(slug, date, major, minor)
    };
  };

  // ── 계정(도메인) 검사: ID 토큰(JWT) 디코딩 ─────────────────────
  const decodeJwtPayload = (jwt) => {
    try {
      const parts = String(jwt || '').split('.');
      if (parts.length < 2) return null;
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      let json;
      if (typeof atob === 'function' && typeof TextDecoder !== 'undefined') {
        const bin = atob(pad);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        json = new TextDecoder('utf-8').decode(bytes);
      } else if (typeof Buffer !== 'undefined') {
        json = Buffer.from(pad, 'base64').toString('utf8');
      } else {
        return null;
      }
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  };

  const parseIdTokenEmail = (jwt) => {
    const payload = decodeJwtPayload(jwt);
    return (payload && typeof payload.email === 'string') ? payload.email.trim().toLowerCase() : '';
  };

  // GIS 토큰 응답에는 id_token 이 없는 경우가 있어(토큰 모델), 액세스 토큰으로 userinfo 를 불러 이메일을 확인한다.
  const fetchUserEmail = async (accessToken, fetchImpl) => {
    const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(root) : null);
    const token = String(accessToken || '');
    if (!f || !token) return '';
    try {
      const res = await f(CFG.USERINFO_URL, { headers: { Authorization: 'Bearer ' + token } });
      if (!res || !res.ok) return '';
      const json = await res.json();
      return (json && typeof json.email === 'string') ? json.email.trim().toLowerCase() : '';
    } catch (e) {
      return '';
    }
  };

  // GIS 토큰 응답의 scope 문자열에 Drive 범위가 실제로 부여됐는지 확인한다.
  // (OAuth 동의 화면 '데이터 액세스'에 드라이브 범위가 없으면 Google 이 스코프를 빼고 토큰을 발급한다)
  const hasDriveScope = (scope) => {
    const s = String(scope || '').trim();
    if (!s) return true;
    return s.split(/\s+/).indexOf(CFG.DRIVE_SCOPE) >= 0;
  };

  const checkAccount = (email) => {
    const e = String(email || '').trim().toLowerCase();
    const domain = '@' + CFG.ALLOWED_DOMAIN;
    if (!e || e.indexOf('@') <= 0) {
      return { ok: false, message: '로그인한 Google 계정의 이메일을 확인하지 못했습니다. 다시 로그인해 주세요.' };
    }
    if (e.slice(-domain.length) !== domain) {
      return {
        ok: false,
        message: '회사 계정만 사용할 수 있습니다. (' + e + ' — @' + CFG.ALLOWED_DOMAIN + ' 계정으로 로그인해 주세요)'
      };
    }
    return { ok: true, message: '' };
  };

  // ── Drive API 클라이언트 ───────────────────────────────────────
  const escapeQueryValue = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  const apiUrl = (base, path, params) => {
    const u = new URL(base + path);
    Object.keys(params || {}).forEach((k) => {
      const v = params[k];
      if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
    });
    return u.toString();
  };

  const driveFileUrl = (id) => 'https://drive.google.com/file/d/' + encodeURIComponent(String(id || '')) + '/view';
  const driveFolderUrl = (id) => 'https://drive.google.com/drive/folders/' + encodeURIComponent(String(id || ''));

  // 폴더·파일 ID 캐시 — 저장할 때마다 같은 폴더/파일을 다시 검색하던 왕복을 줄인다.
  // 키에 공유드라이브·루트를 넣어 다른 설정과 섞이지 않게 하고, 값은 조회 Promise(동시 요청도 한 번만 나간다).
  const resolveCache = new Map();

  const createApi = (opts) => {
    const o = opts || {};
    const accessToken = o.accessToken || '';
    const fetchImpl = o.fetch || (typeof fetch !== 'undefined' ? fetch.bind(root) : null);
    const rootFolderId = o.rootFolderId || CFG.ROOT_FOLDER_ID;
    const sharedDriveId = o.sharedDriveId !== undefined ? o.sharedDriveId : CFG.SHARED_DRIVE_ID;
    const now = o.now || (() => new Date());
    if (!fetchImpl) throw new Error('fetch 를 사용할 수 없습니다.');
    const cacheKey = (kind, a, b) => [kind, sharedDriveId || '', rootFolderId || '', a || '', b || ''].join('|');
    const cachedResolve = async (key, loader) => {
      if (resolveCache.has(key)) return await resolveCache.get(key);
      const p = loader();
      resolveCache.set(key, p);
      try { return await p; } catch (err) { resolveCache.delete(key); throw err; }
    };

    const request = async (url, init) => {
      const headers = Object.assign({ Authorization: 'Bearer ' + accessToken }, (init && init.headers) || {});
      let res;
      try {
        res = await fetchImpl(url, Object.assign({}, init, { headers }));
      } catch (err) {
        throw new Error('Google Drive 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
      }
      if (!res.ok) {
        let detail = '';
        try {
          const j = await res.json();
          detail = (j && j.error && (j.error.message || j.error.status)) || '';
        } catch (e) {}
        if (res.status === 401) {
          const e = new Error('로그인이 만료되었거나 권한이 없습니다. Google 로그인을 다시 해 주세요.');
          e.status = 401;
          e.code = 'AUTH_EXPIRED';
          throw e;
        }
        if (res.status === 403) {
          const e = new Error('Google Drive 권한이 없습니다' + (detail ? ' (' + detail + ')' : '') +
            '. 로그인한 회사 계정이 저장 공유드라이브에 접근 권한이 있는지, Drive API 가 사용 설정되어 있는지 확인해 주세요.');
          e.status = 403;
          throw e;
        }
        const e = new Error('Google Drive API 오류 (HTTP ' + res.status + ')' + (detail ? ': ' + detail : ''));
        e.status = res.status;
        throw e;
      }
      return res;
    };

    // files.list — 공유드라이브 대응 (supportsAllDrives / includeItemsFromAllDrives / corpora=drive&driveId)
    const listFiles = async (q, fields) => {
      const files = [];
      let pageToken = '';
      let guard = 0;
      do {
        const params = {
          q: q,
          fields: 'nextPageToken, files(' + (fields || CFG.LIST_FIELDS) + ')',
          pageSize: '1000',
          supportsAllDrives: 'true',
          includeItemsFromAllDrives: 'true'
        };
        if (sharedDriveId) {
          params.corpora = 'drive';
          params.driveId = sharedDriveId;
        }
        if (pageToken) params.pageToken = pageToken;
        const res = await request(apiUrl(CFG.API_BASE, '/files', params), { method: 'GET' });
        const json = await res.json();
        (json.files || []).forEach((f) => files.push(f));
        pageToken = json.nextPageToken || '';
        guard++;
      } while (pageToken && guard < 50);
      return files;
    };

    // 루트 아래 이름이 정확히 같은 폴더 (q 는 name contains 로 넓게 조회 후 정확 일치 필터)
    const findChildFolder = async (parentId, name) => cachedResolve(cacheKey('folder', parentId, name), async () => {
      const q = "'" + escapeQueryValue(parentId) + "' in parents and name contains '" +
        escapeQueryValue(name) + "' and mimeType = '" + CFG.FOLDER_MIME + "' and trashed = false";
      const files = await listFiles(q);
      const exact = files.filter((f) => f && f.name === name && (!f.parents || f.parents.indexOf(parentId) >= 0));
      return exact.length ? exact[0] : null;
    });

    // 부모 폴더 아래 이름이 정확히 같은 폴더(없으면 create=true 일 때 folders.create)
    const ensureChildFolder = async (parentId, name, create) => {
      const found = await findChildFolder(parentId, name);
      if (found || !create) return found;
      const res = await request(apiUrl(CFG.API_BASE, '/files', {
        supportsAllDrives: 'true',
        fields: CFG.LIST_FIELDS
      }), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({ name: name, mimeType: CFG.FOLDER_MIME, parents: [parentId] })
      });
      const json = await res.json();
      const created = {
        id: json.id, name: json.name || name,
        parents: json.parents || [parentId], modifiedTime: json.modifiedTime || null
      };
      resolveCache.set(cacheKey('folder', parentId, name), Promise.resolve(created));
      return created;
    };

    // 구 폴더 (없으면 create=true 일 때 folders.create = POST /files + mimeType folder)
    const ensureDistrictFolder = async (district, create) => ensureChildFolder(rootFolderId, district, create);

    // 구 폴더 안의 버전 파일 목록 (정렬: 최신 날짜·가장 높은 버전 우선)
    const listVersionFiles = async (folderId) => {
      const q = "'" + escapeQueryValue(folderId) + "' in parents and name contains '.json' and trashed = false";
      const files = await listFiles(q);
      const out = [];
      files.forEach((f) => {
        if (!f || !f.name) return;
        const p = parseVersionFile(f.name);
        if (!p) return;
        out.push(Object.assign({
          file: f, id: f.id, name: f.name,
          parents: f.parents || [folderId],
          modifiedTime: f.modifiedTime || null,
          updated: f.modifiedTime ? (Date.parse(f.modifiedTime) || 0) : 0
        }, p));
      });
      return sortVersionFiles(out);
    };

    const findFileExact = async (folderId, fileName) => {
      const q = "'" + escapeQueryValue(folderId) + "' in parents and name contains '" +
        escapeQueryValue(fileName) + "' and trashed = false";
      const files = await listFiles(q);
      const exact = files.filter((f) => f && f.name === fileName);
      return exact.length ? exact[0] : null;
    };

    // 구 폴더에서 최신 항목: 같은 슬러그(주소) 우선 → 없으면 구 폴더 전체 최신 → 이전 고정 이름 호환
    const resolveInFolder = async (folderId, slug) => {
      const list = await listVersionFiles(folderId);
      if (list.length) {
        if (slug) {
          const same = list.filter((e) => e.slug === slug);
          if (same.length) {
            return {
              file: same[0].file, slug: same[0].slug, date: same[0].date,
              version: same[0].version, source: 'version', matched: 'address'
            };
          }
        }
        return {
          file: list[0].file, slug: list[0].slug, date: list[0].date,
          version: list[0].version, source: 'version', matched: 'district'
        };
      }
      const legacy = await findFileExact(folderId, CFG.LEGACY_FILE_NAME);
      if (legacy) {
        return { file: legacy, slug: null, date: null, version: null, source: 'legacy', matched: 'district' };
      }
      return null;
    };

    // 루트 아래 모든 구 폴더에서 가장 최근 날짜·가장 높은 버전 찾기 (address 없이 불러올 때)
    const resolveAcrossDistricts = async () => {
      const q = "'" + escapeQueryValue(rootFolderId) + "' in parents and mimeType = '" +
        CFG.FOLDER_MIME + "' and trashed = false";
      const folders = await listFiles(q);
      const candidates = [];
      for (let i = 0; i < folders.length; i++) {
        const folder = folders[i];
        if (!folder || !folder.id) continue;
        const name = folder.name || '';
        if (name === '_백업') continue;
        const list = await listVersionFiles(folder.id);
        list.forEach((e) => {
          candidates.push({
            folder: folder, district: name, file: e.file, slug: e.slug, date: e.date,
            major: e.major, minor: e.minor, version: e.version, updated: e.updated, source: 'version'
          });
        });
        if (list.length === 0) {
          const legacy = await findFileExact(folder.id, CFG.LEGACY_FILE_NAME);
          if (legacy) {
            candidates.push({
              folder: folder, district: name, file: legacy, slug: null, date: null,
              major: 0, minor: 0, version: null,
              updated: legacy.modifiedTime ? (Date.parse(legacy.modifiedTime) || 0) : 0,
              source: 'legacy'
            });
          }
        }
      }
      if (!candidates.length) return null;
      candidates.sort((a, b) => {
        const da = a.date || '';
        const db = b.date || '';
        if (da !== db) return da < db ? 1 : -1;
        if (a.major !== b.major) return b.major - a.major;
        if (a.minor !== b.minor) return b.minor - a.minor;
        return (Number(b.updated) || 0) - (Number(a.updated) || 0);
      });
      return candidates[0];
    };

    // 동시 요청 수를 제한해 배열을 병렬 처리한다(결과 순서는 입력과 같다)
    const mapLimit = async (arr, limit, fn) => {
      const out = new Array(arr.length);
      let next = 0;
      const n = Math.max(1, Math.min(Number(limit) || 1, arr.length || 1));
      const workers = [];
      for (let w = 0; w < n; w++) {
        workers.push((async () => {
          while (next < arr.length) {
            const idx = next++;
            out[idx] = await fn(arr[idx], idx);
          }
        })());
      }
      await Promise.all(workers);
      return out;
    };

    // 루트 아래 구 폴더(…구 / 구미지정)를 찾아 각 폴더의 버전 파일 목록까지 모은다.
    // _백업 등 구 폴더가 아닌 폴더와 루트의 파일은 제외한다.
    // 폴더별 files.list 는 순차 호출하면 25번 왕복이 쌓여 느리므로 제한된 병렬(6개 동시)로 조회한다.
    const listDistrictFolderRecords = async () => {
      const q = "'" + escapeQueryValue(rootFolderId) + "' in parents and mimeType = '" +
        CFG.FOLDER_MIME + "' and trashed = false";
      const rawFolders = await listFiles(q);
      const targets = (rawFolders || []).filter((f) => f && f.id && isDistrictFolderName(f.name || ''));
      return mapLimit(targets, 6, async (folder) => ({
        folder: folder, name: folder.name || '', list: await listVersionFiles(folder.id)
      }));
    };

    const savedItemFrom = (e, folder, district) => ({
      id: e.id, fileId: e.id, name: e.name, fileName: e.name,
      district: district, folderName: district, folderId: folder.id,
      slug: e.slug, addressLabel: slugToAddressLabel(e.slug),
      date: e.date, dateLabel: versionDateLabel(e.date),
      major: e.major, minor: e.minor, version: e.version,
      updated: e.updated, updatedAt: e.modifiedTime || null,
      modifiedTime: e.modifiedTime || null,
      fileUrl: driveFileUrl(e.id), source: 'version'
    });

    // 루트 아래 모든 구 폴더(_백업 제외)의 저장 JSON 파일 목록 — 주소 가나다순(같은 주소는 날짜·버전 오름차순)
    const listSavedProjects = async () => {
      const records = await listDistrictFolderRecords();
      const items = [];
      records.forEach((rec) => {
        rec.list.forEach((e) => {
          items.push(savedItemFrom(e, rec.folder, rec.name));
        });
      });
      const sorted = sortSavedItemsByName(items);
      return { ok: true, action: 'list', items: sorted, count: sorted.length };
    };

    // 루트 아래 구 폴더 목록 — 폴더명 가나다순, 폴더별 저장 파일 개수·최근 저장 정보 포함.
    // 저장 파일이 하나도 없는 빈 구 폴더는 목록에서 제외한다.
    const listDistrictFolders = async () => {
      const records = (await listDistrictFolderRecords()).filter((rec) => rec.list.length > 0);
      const folders = records.map((rec) => {
        const top = rec.list.length ? rec.list[0] : null;
        return {
          id: rec.folder.id, folderId: rec.folder.id,
          name: rec.name, district: rec.name, folderName: rec.name,
          count: rec.list.length, fileCount: rec.list.length,
          latestDate: top ? top.date : null,
          latestDateLabel: top ? versionDateLabel(top.date) : null,
          latestVersion: top ? top.version : null,
          latestAddressLabel: top ? slugToAddressLabel(top.slug) : null,
          latestUpdated: top ? top.updated : 0,
          updatedAt: rec.folder.modifiedTime || null,
          folderUrl: driveFolderUrl(rec.folder.id)
        };
      });
      folders.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
      const totalFiles = folders.reduce((n, f) => n + f.count, 0);
      // 검색을 바로 하도록 전체 저장 파일 목록(가나다순)을 함께 돌려준다 — 목록을 다시 조회하지 않게 한다
      const items = [];
      records.forEach((rec) => {
        rec.list.forEach((e) => items.push(savedItemFrom(e, rec.folder, rec.name)));
      });
      return {
        ok: true, action: 'folders', folders: folders, count: folders.length, totalFiles: totalFiles,
        items: sortSavedItemsByName(items)
      };
    };

    // 폴더 하나의 저장 파일 목록 — 주소 가나다순(같은 주소는 날짜·버전 오름차순).
    // ref: 폴더 ID 문자열 또는 { folderId, district } (구 이름이 없으면 루트 폴더 목록에서 이름을 찾는다)
    const listFolderProjects = async (ref) => {
      const r = (typeof ref === 'string') ? { folderId: ref } : (ref || {});
      const folderId = String(r.folderId || r.id || '').trim();
      if (!folderId) throw new Error('불러올 구 폴더 정보가 없습니다.');
      let district = String(r.district || r.folderName || r.name || '').trim();
      let folderMeta = { id: folderId, name: district };
      if (!district) {
        const q = "'" + escapeQueryValue(rootFolderId) + "' in parents and mimeType = '" +
          CFG.FOLDER_MIME + "' and trashed = false";
        const folders = await listFiles(q);
        const hit = folders.filter((f) => f && f.id === folderId)[0];
        if (hit) {
          district = hit.name || '';
          folderMeta = hit;
        }
      }
      const list = await listVersionFiles(folderId);
      const items = sortSavedItemsByName(list.map((e) => savedItemFrom(e, folderMeta, district)));
      return {
        ok: true, action: 'folder',
        folder: { id: folderId, folderId: folderId, name: district, district: district, count: items.length },
        items: items, count: items.length
      };
    };

    // 검색어에 구 이름('강남구' 등)이 들어 있으면 그 구 폴더만 조회해 훨씬 적은 요청으로 찾는다.
    const districtHintOfQuery = (q) => {
      const s = String(q || '');
      for (let i = 0; i < SEOUL_GU.length; i++) {
        if (s.indexOf(SEOUL_GU[i]) >= 0) return SEOUL_GU[i];
      }
      return '';
    };

    // 전체 구 폴더의 저장 파일에서 검색어로 거르기 (파일명·주소·구 폴더명)
    // districtHint: 페이지가 검색어의 동 이름으로 알아낸 구(법정동→구 표) — 있으면 그 구 폴더만 조회한다.
    const searchSavedProjects = async (query, districtHint) => {
      const q = String(query || '').trim();
      if (!q) return { ok: true, action: 'search', query: '', items: [], count: 0 };
      const provided = String(districtHint || '').trim();
      const hint = districtHintOfQuery(q) || (SEOUL_GU.indexOf(provided) >= 0 ? provided : '');
      if (hint) {
        const folder = await findChildFolder(rootFolderId, hint);
        if (folder) {
          const list = await listVersionFiles(folder.id);
          const items = sortSavedItemsByName(list.map((e) => savedItemFrom(e, folder, hint)));
          const matched = filterSavedProjects(items, q);
          return { ok: true, action: 'search', query: q, districtHint: hint, items: matched, count: matched.length, scanned: items.length };
        }
      }
      const listed = await listSavedProjects();
      const items = filterSavedProjects(listed.items, q);
      return { ok: true, action: 'search', query: q, districtHint: '', items: items, count: items.length, scanned: listed.items.length };
    };

    const readFileText = async (fileId) => {
      const res = await request(apiUrl(CFG.API_BASE, '/files/' + encodeURIComponent(fileId), {
        alt: 'media',
        supportsAllDrives: 'true'
      }), { method: 'GET' });
      return await res.text();
    };

    const readLoadFrom = async (file, district, meta, scanned) => {
      const text = await readFileText(file.id);
      let data;
      try {
        data = JSON.parse(text);
      } catch (err) {
        throw new Error('드라이브 파일의 JSON 형식이 올바르지 않습니다 (' + (file.name || file.id) + '): ' + err);
      }
      return {
        ok: true, action: 'load', exists: true, data: data,
        district: district, folderName: district,
        fileName: file.name || null, fileId: file.id || null, fileUrl: driveFileUrl(file.id),
        updatedAt: file.modifiedTime || null, size: text.length,
        date: (meta && meta.date) || null, version: (meta && meta.version) || null, slug: (meta && meta.slug) || null,
        source: (meta && meta.source) || 'version',
        matched: scanned ? 'scan' : ((meta && meta.matched) || 'district')
      };
    };

    // 목록에서 고른 저장 파일 하나를 읽어 data 까지 반환 (기존 불러오기와 같은 결과 형태)
    const loadSavedProject = async (item) => {
      const id = item && (item.fileId || item.id);
      if (!id) throw new Error('불러올 저장 파일 정보가 없습니다.');
      const name = (item && (item.fileName || item.name)) || String(id);
      const parsed = parseVersionFile(name) || {};
      const file = {
        id: id,
        name: name,
        modifiedTime: (item && (item.updatedAt || item.modifiedTime)) || null
      };
      return readLoadFrom(file, (item && (item.district || item.folderName)) || '', {
        date: (item && item.date) || parsed.date || null,
        version: (item && item.version) || parsed.version || null,
        slug: (item && item.slug) || parsed.slug || null,
        source: 'version',
        matched: 'list'
      }, false);
    };

    const load = async (req) => {
      const address = String((req && req.address) || '').trim();
      const requestedDistrict = cleanDistrictParam(req && req.district);
      const district = requestedDistrict || (address ? districtOf(address) : '');

      if (!district) {
        const best = await resolveAcrossDistricts();
        if (!best) {
          return {
            ok: true, action: 'load', exists: false, data: null, district: null,
            message: '저장 루트에 저장된 JSON 데이터가 없습니다. 먼저 [드라이브에 저장]을 눌러 주세요.'
          };
        }
        return readLoadFrom(best.file, best.district, best, true);
      }

      const folder = await findChildFolder(rootFolderId, district);
      if (!folder) {
        return {
          ok: true, action: 'load', exists: false, data: null, district: district,
          message: "'" + district + "' 폴더에 저장된 데이터가 없습니다. 먼저 [드라이브에 저장]을 눌러 주세요."
        };
      }
      const hit = await resolveInFolder(folder.id, address ? slugOfAddress(address) : '');
      if (!hit) {
        return {
          ok: true, action: 'load', exists: false, data: null, district: district,
          message: "'" + district + "' 폴더에 저장된 데이터가 없습니다. 먼저 [드라이브에 저장]을 눌러 주세요."
        };
      }
      return readLoadFrom(hit.file, district, hit, false);
    };

    const save = async (data) => {
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('data 는 JSON 객체여야 합니다.');
      }
      const text = JSON.stringify(data, null, 2);
      if (text.length > CFG.MAX_TEXT_LENGTH) {
        throw new Error('데이터가 너무 큽니다 (' + text.length + '자). 위치도 이미지 등 큰 값은 저장 대상에서 빼고 다시 시도해 주세요.');
      }

      const address = (data.address !== undefined && data.address !== null) ? String(data.address) : '';
      const district = districtOf(address);
      const folder = await ensureDistrictFolder(district, true); // 없으면 자동 생성
      const slug = slugOfData(data);
      const date = dateStamp(now());
      const parsed = (await listVersionFiles(folder.id)).map((e) => ({
        name: e.name, slug: e.slug, date: e.date, major: e.major, minor: e.minor, updated: e.updated
      }));
      let next = nextVersion(parsed, slug, date);

      // 안전장치: 같은 이름의 파일이 이미 있으면 버전을 더 올린다 (덮어쓰지 않는다)
      let tries = 0;
      while (parsed.some((e) => e.name === next.fileName) && tries < 50) {
        parsed.push({ slug: slug, date: date, major: next.major, minor: next.minor });
        next = nextVersion(parsed, slug, date);
        tries++;
      }

      // files.create — multipart/related (metadata + JSON media) 업로드
      const boundary = 'fastfive_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const metadata = {
        name: next.fileName,
        mimeType: 'application/json',
        parents: [folder.id],
        description: 'FASTFIVE 밸류애드 사업성검토 JSON (' + district + ' · ' + date + ' · ' + next.version + ')'
      };
      const body = '--' + boundary + '\r\n' +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) + '\r\n' +
        '--' + boundary + '\r\n' +
        'Content-Type: application/json\r\n\r\n' +
        text + '\r\n' +
        '--' + boundary + '--';

      const res = await request(apiUrl(CFG.UPLOAD_BASE, '/files', {
        uploadType: 'multipart',
        supportsAllDrives: 'true',
        fields: CFG.LIST_FIELDS
      }), {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: body
      });
      const json = await res.json();
      const fileName = json.name || next.fileName;

      return {
        ok: true, action: 'save',
        district: district, folderName: district,
        folderId: folder.id, folderUrl: driveFolderUrl(folder.id),
        fileName: fileName, fileId: json.id || null,
        fileUrl: driveFileUrl(json.id),
        updatedAt: json.modifiedTime || null,
        size: text.length, date: date, version: next.version, slug: slug,
        created: true, overwritten: false,
        message: district + ' / ' + fileName + ' (새 버전 ' + next.version + ') 으로 저장했습니다.'
      };
    };

    // ── 영업활동(활동기록.json) ─────────────────────────────────────
    // 파일 메타데이터(+ETag) — If-Match 로 동시 수정 충돌을 감지한다.
    const getFileMeta = async (fileId) => {
      const res = await request(apiUrl(CFG.API_BASE, '/files/' + encodeURIComponent(fileId), {
        fields: 'id,name,parents,modifiedTime,version,size',
        supportsAllDrives: 'true'
      }), { method: 'GET' });
      const etag = (res.headers && typeof res.headers.get === 'function')
        ? (res.headers.get('ETag') || res.headers.get('etag') || '') : '';
      const meta = await res.json();
      return {
        id: meta.id || fileId, name: meta.name || '', parents: meta.parents || [],
        modifiedTime: meta.modifiedTime || null, version: meta.version || null, etag: etag
      };
    };

    // JSON 파일 새로 만들기 — multipart 업로드(메타데이터 + 본문)
    const createJsonFile = async (folderId, fileName, text, description) => {
      const boundary = 'fastfive_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const metadata = {
        name: fileName, mimeType: 'application/json', parents: [folderId],
        description: description || ('FASTFIVE 영업활동 기록 (' + fileName + ')')
      };
      const body = '--' + boundary + '\r\n' +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) + '\r\n' +
        '--' + boundary + '\r\n' +
        'Content-Type: application/json\r\n\r\n' +
        text + '\r\n' +
        '--' + boundary + '--';
      const res = await request(apiUrl(CFG.UPLOAD_BASE, '/files', {
        uploadType: 'multipart',
        supportsAllDrives: 'true',
        fields: CFG.LIST_FIELDS
      }), {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: body
      });
      const json = await res.json();
      return { id: json.id, name: json.name || fileName, parents: json.parents || [folderId], modifiedTime: json.modifiedTime || null };
    };

    const findActivityFile = async (folderId) => cachedResolve(cacheKey('file', folderId, CFG.ACTIVITY_FILE_NAME), async () => {
      const files = await listFiles("'" + escapeQueryValue(folderId) + "' in parents and name contains '" +
        escapeQueryValue(CFG.ACTIVITY_FILE_NAME) + "' and trashed = false");
      const exact = (files || []).filter((f) => f && f.name === CFG.ACTIVITY_FILE_NAME);
      return exact.length ? exact[0] : null;
    });

    // '영업활동' 폴더와 '활동기록.json' 을 준비한다(없으면 만든다). 폴더·파일 ID 를 돌려준다.
    const ensureActivityFile = async () => {
      const folder = await ensureDistrictFolder(CFG.ACTIVITY_FOLDER_NAME, true);
      let file = await findActivityFile(folder.id);
      let created = false;
      if (!file) {
        const initial = { version: 1, updatedAt: now().toISOString(), activities: [] };
        file = await createJsonFile(folder.id, CFG.ACTIVITY_FILE_NAME, JSON.stringify(initial, null, 2));
        created = true;
        resolveCache.set(cacheKey('file', folder.id, CFG.ACTIVITY_FILE_NAME), Promise.resolve(file));
      }
      return { folderId: folder.id, folderUrl: driveFolderUrl(folder.id), fileId: file.id, fileName: file.name || CFG.ACTIVITY_FILE_NAME, created: created };
    };

    // 본문 읽기 + 메타(ETag) — { folderId, fileId, etag, modifiedTime, data }
    const readActivityRaw = async () => {
      const load = async () => {
        const ens = await ensureActivityFile();
        const [meta, text] = await Promise.all([getFileMeta(ens.fileId), readFileText(ens.fileId)]);
        return { ens, meta, text };
      };
      let out;
      try { out = await load(); }
      catch (err) {
        if (err && err.status === 404) { resolveCache.clear(); out = await load(); }
        else throw err;
      }
      const ens = out.ens, meta = out.meta, text = out.text;
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (err) {
        throw new Error('활동기록.json 형식이 올바르지 않습니다: ' + err);
      }
      return {
        folderId: ens.folderId, fileId: ens.fileId, fileName: ens.fileName,
        etag: meta.etag || '', modifiedTime: meta.modifiedTime || null,
        data: normalizeActivitiesData(parsed)
      };
    };

    // 파일 본문 덮어쓰기(uploadType=media). opts.etag 가 있으면 If-Match 로 선행 수정을 막는다.
    // Drive API v3 은 기존 파일 갱신에 PATCH 를 쓴다 — PUT 은 업로드 서버가 404(HTML, CORS 헤더 없음)를 돌려줘
    // 브라우저 fetch 가 "연결하지 못했습니다"로 실패한다.
    const updateFileText = async (fileId, text, opts) => {
      const o = opts || {};
      const headers = { 'Content-Type': 'application/json' };
      if (o.etag) headers['If-Match'] = o.etag;
      let res;
      try {
        res = await request(apiUrl(CFG.UPLOAD_BASE, '/files/' + encodeURIComponent(fileId), {
          uploadType: 'media',
          supportsAllDrives: 'true',
          fields: CFG.LIST_FIELDS
        }), { method: 'PATCH', headers: headers, body: text });
      } catch (err) {
        if (err && (err.status === 412 || err.status === 409)) {
          const e = new Error('활동기록이 다른 사람에 의해 먼저 수정되었습니다.');
          e.status = err.status;
          e.code = 'CONFLICT';
          throw e;
        }
        throw err;
      }
      const json = await res.json();
      return { id: json.id || fileId, name: json.name || '', modifiedTime: json.modifiedTime || null };
    };

    // 활동기록 전체 읽기 — { ok, fileId, folderId, modifiedTime, count, data:{version,updatedAt,activities} }
    const readActivities = async () => {
      const cur = await readActivityRaw();
      return {
        ok: true, action: 'activities',
        folderId: cur.folderId, fileId: cur.fileId, fileName: cur.fileName,
        modifiedTime: cur.modifiedTime, count: cur.data.activities.length,
        data: cur.data
      };
    };

    // 활동 하나 추가 — 최신 내용을 읽어 id 중복을 확인하고 덧붙인 뒤 저장.
    // 다른 사람이 먼저 저장해 412(CONFLICT)가 나면 다시 읽어 내 기록만 다시 덧붙인다(최대 ACTIVITY_MAX_ATTEMPTS 회).
    const addActivity = async (record) => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        throw new Error('활동 기록이 올바르지 않습니다.');
      }
      const rec = Object.assign({}, record);
      if (!rec.id) rec.id = 'act_' + now().getTime().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      if (!rec.createdAt) rec.createdAt = now().toISOString();
      if (!rec.buildingKey) throw new Error('활동 기록에는 건물 관리번호(buildingKey)가 필요합니다.');
      let lastErr = null;
      for (let attempt = 1; attempt <= CFG.ACTIVITY_MAX_ATTEMPTS; attempt++) {
        const cur = await readActivityRaw();
        const activities = cur.data.activities.slice();
        if (!activities.some((a) => a && a.id === rec.id)) activities.push(rec);
        const nextData = { version: 1, updatedAt: now().toISOString(), activities: activities };
        try {
          const saved = await updateFileText(cur.fileId, JSON.stringify(nextData, null, 2), { etag: cur.etag });
          return {
            ok: true, action: 'activity-add',
            record: rec,
            folderId: cur.folderId, fileId: cur.fileId,
            modifiedTime: saved.modifiedTime || null,
            count: activities.length,
            attempts: attempt,
            data: nextData
          };
        } catch (err) {
          lastErr = err;
          if (err && err.code === 'CONFLICT') continue;
          throw err;
        }
      }
      throw lastErr || new Error('활동 기록을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    };

    // ── 물건관리(물건목록.json + 이미지) ──────────────────────────
    const findManagedFile = async (folderId) => cachedResolve(cacheKey('file', folderId, CFG.MANAGED_FILE_NAME), async () => {
      const files = await listFiles("'" + escapeQueryValue(folderId) + "' in parents and name contains '" +
        escapeQueryValue(CFG.MANAGED_FILE_NAME) + "' and trashed = false");
      const exact = (files || []).filter((f) => f && f.name === CFG.MANAGED_FILE_NAME);
      return exact.length ? exact[0] : null;
    });

    const ensureManagedFile = async () => {
      const folder = await ensureChildFolder(rootFolderId, CFG.MANAGED_FOLDER_NAME, true);
      let file = await findManagedFile(folder.id);
      let created = false;
      if (!file) {
        const initial = { version: 1, updatedAt: now().toISOString(), properties: [] };
        file = await createJsonFile(folder.id, CFG.MANAGED_FILE_NAME, JSON.stringify(initial, null, 2), 'FASTFIVE 물건관리 목록');
        created = true;
        resolveCache.set(cacheKey('file', folder.id, CFG.MANAGED_FILE_NAME), Promise.resolve(file));
      }
      return { folderId: folder.id, folderUrl: driveFolderUrl(folder.id), fileId: file.id, fileName: file.name || CFG.MANAGED_FILE_NAME, created: created };
    };

    const readManagedRaw = async () => {
      const load = async () => {
        const ens = await ensureManagedFile();
        const [meta, text] = await Promise.all([getFileMeta(ens.fileId), readFileText(ens.fileId)]);
        return { ens, meta, text };
      };
      let out;
      try { out = await load(); }
      catch (err) {
        if (err && err.status === 404) { resolveCache.clear(); out = await load(); }
        else throw err;
      }
      const ens = out.ens, meta = out.meta, text = out.text;
      let parsed;
      try { parsed = JSON.parse(text); } catch (err) { throw new Error('물건목록.json 형식이 올바르지 않습니다: ' + err); }
      return { folderId: ens.folderId, fileId: ens.fileId, fileName: ens.fileName, etag: meta.etag || '', modifiedTime: meta.modifiedTime || null, data: normalizeManagedData(parsed) };
    };

    const readManagedProperties = async () => {
      const cur = await readManagedRaw();
      return {
        ok: true, action: 'managed-properties',
        folderId: cur.folderId, fileId: cur.fileId, fileName: cur.fileName,
        modifiedTime: cur.modifiedTime, count: cur.data.properties.length, data: cur.data
      };
    };

    // 물건 등록·수정(upsert) — buildingKey(또는 id) 같은 기록이 있으면 갱신, 없으면 새로 추가. ETag 재시도.
    const saveManagedProperty = async (record) => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('물건 정보가 올바르지 않습니다.');
      let rec = Object.assign({}, record);
      if (!rec.buildingKey && !rec.id) throw new Error('물건 기록에는 건물 관리번호(buildingKey)가 필요합니다.');
      if (!rec.id) rec.id = 'prp_' + now().getTime().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      if (!rec.createdAt) rec.createdAt = now().toISOString();
      rec.updatedAt = now().toISOString();
      if (rec.images !== undefined) {
        rec.imageCategories = normalizeImageCategories(rec.imageCategories, rec.images);
        rec.images = normalizeManagedImages(rec.images, rec.imageCategories);
      } else if (rec.imageCategories !== undefined) {
        rec.imageCategories = normalizeImageCategories(rec.imageCategories, null);
      }
      let lastErr = null;
      for (let attempt = 1; attempt <= CFG.MANAGED_MAX_ATTEMPTS; attempt++) {
        const cur = await readManagedRaw();
        const properties = cur.data.properties.slice();
        const idx = properties.findIndex((p) => p && ((p.id && p.id === rec.id) || (rec.buildingKey && p.buildingKey === rec.buildingKey)));
        if (idx >= 0) {
          const prev = properties[idx];
          rec.id = prev.id || rec.id;
          if (!rec.createdAt) rec.createdAt = prev.createdAt || rec.createdAt;
          if (!rec.createdBy) rec.createdBy = prev.createdBy || '';
          if (rec.imageCategories !== undefined && rec.images === undefined && Array.isArray(prev.images)) {
            rec.images = normalizeManagedImages(prev.images, rec.imageCategories);
          }
          properties[idx] = normalizeManagedProperty(Object.assign({}, prev, rec));
        } else {
          properties.push(normalizeManagedProperty(rec));
        }
        const savedRec = properties.find((p) => p && p.id === rec.id) || rec;
        const nextData = { version: 1, updatedAt: now().toISOString(), properties: properties };
        try {
          const saved = await updateFileText(cur.fileId, JSON.stringify(nextData, null, 2), { etag: cur.etag });
          return {
            ok: true, action: 'managed-save', record: savedRec,
            folderId: cur.folderId, fileId: cur.fileId, modifiedTime: saved.modifiedTime || null,
            count: properties.length, attempts: attempt, data: nextData
          };
        } catch (err) {
          lastErr = err;
          if (err && err.code === 'CONFLICT') continue;
          throw err;
        }
      }
      throw lastErr || new Error('물건 정보를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    };

    // 여러 물건을 한 번에 등록·수정(일괄) — 물건목록.json 을 한 번 읽어 한 번에 쓴다(If-Match, 412 재시도).
    const saveManagedProperties = async (records) => {
      const input = Array.isArray(records) ? records.filter((r) => r && typeof r === 'object' && !Array.isArray(r)) : [];
      if (!input.length) throw new Error('등록할 물건 정보가 없습니다.');
      const prepared = input.map((record, i) => {
        const rec = Object.assign({}, record);
        if (!rec.buildingKey && !rec.id) throw new Error('물건 기록에는 건물 관리번호(buildingKey)가 필요합니다.');
        if (!rec.id) rec.id = 'prp_' + now().getTime().toString(36) + '_' + i + '_' + Math.random().toString(36).slice(2, 8);
        if (!rec.createdAt) rec.createdAt = now().toISOString();
        rec.updatedAt = now().toISOString();
        if (rec.images !== undefined) {
          rec.imageCategories = normalizeImageCategories(rec.imageCategories, rec.images);
          rec.images = normalizeManagedImages(rec.images, rec.imageCategories);
        } else if (rec.imageCategories !== undefined) {
          rec.imageCategories = normalizeImageCategories(rec.imageCategories, null);
        }
        return rec;
      });
      let lastErr = null;
      for (let attempt = 1; attempt <= CFG.MANAGED_MAX_ATTEMPTS; attempt++) {
        const cur = await readManagedRaw();
        const properties = cur.data.properties.slice();
        const savedRecords = [];
        let added = 0, updated = 0;
        prepared.forEach((rec) => {
          const idx = properties.findIndex((p) => p && ((p.id && p.id === rec.id) || (rec.buildingKey && p.buildingKey === rec.buildingKey)));
          const next = Object.assign({}, rec);
          if (idx >= 0) {
            const prev = properties[idx];
            next.id = prev.id || next.id;
            if (!next.createdAt) next.createdAt = prev.createdAt || next.createdAt;
            if (!next.createdBy) next.createdBy = prev.createdBy || '';
            if (next.imageCategories !== undefined && next.images === undefined && Array.isArray(prev.images)) {
              next.images = normalizeManagedImages(prev.images, next.imageCategories);
            }
            properties[idx] = normalizeManagedProperty(Object.assign({}, prev, next));
            savedRecords.push(properties[idx]);
            updated++;
          } else {
            const norm = normalizeManagedProperty(next);
            properties.push(norm);
            savedRecords.push(norm);
            added++;
          }
        });
        const nextData = { version: 1, updatedAt: now().toISOString(), properties: properties };
        try {
          const saved = await updateFileText(cur.fileId, JSON.stringify(nextData, null, 2), { etag: cur.etag });
          return {
            ok: true, action: 'managed-bulk-save', records: savedRecords, added: added, updated: updated,
            folderId: cur.folderId, fileId: cur.fileId, modifiedTime: saved.modifiedTime || null,
            count: properties.length, attempts: attempt, data: nextData
          };
        } catch (err) {
          lastErr = err;
          if (err && err.code === 'CONFLICT') continue;
          throw err;
        }
      }
      throw lastErr || new Error('물건 정보를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    };

    const deleteManagedProperty = async (id) => {
      const targetId = String(id || '').trim();
      if (!targetId) throw new Error('삭제할 물건 ID가 없습니다.');
      let lastErr = null;
      for (let attempt = 1; attempt <= CFG.MANAGED_MAX_ATTEMPTS; attempt++) {
        const cur = await readManagedRaw();
        const properties = cur.data.properties.filter((p) => p && p.id !== targetId);
        const nextData = { version: 1, updatedAt: now().toISOString(), properties: properties };
        try {
          const saved = await updateFileText(cur.fileId, JSON.stringify(nextData, null, 2), { etag: cur.etag });
          return {
            ok: true, action: 'managed-delete', deletedId: targetId,
            fileId: cur.fileId, modifiedTime: saved.modifiedTime || null,
            count: properties.length, attempts: attempt, data: nextData
          };
        } catch (err) {
          lastErr = err;
          if (err && err.code === 'CONFLICT') continue;
          throw err;
        }
      }
      throw lastErr || new Error('물건 정보를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    };

    // '물건관리/가상조감도요청' 폴더(없으면 생성) — 웹 [가상 조감도 만들기] 버튼이 기록하는 요청 파일을 둔다.
    const ensureVirtualCoverRequestFolder = async () => {
      const managed = await ensureChildFolder(rootFolderId, CFG.MANAGED_FOLDER_NAME, true);
      return await ensureChildFolder(managed.id, CFG.VIRTUAL_COVER_REQUEST_FOLDER_NAME, true);
    };

    // 가상 조감도 생성 요청 JSON 저장 — 프롬프트·제안서 요약·물건 정보를 Drive 요청 폴더에 새 파일로 남긴다.
    const saveVirtualCoverRequest = async (payload) => {
      const p = (payload && typeof payload === 'object' && !Array.isArray(payload)) ? payload : {};
      const prompt = String(p.prompt || '').trim();
      if (!prompt) throw new Error('가상 조감도 프롬프트가 없습니다.');
      const folder = await ensureVirtualCoverRequestFolder();
      const slug = sanitizeSlug(p.address || p.name || p.buildingKey || '물건');
      const d = now();
      const fileName = '가상조감도요청_' + slug + '_' + dateStamp(d) + '_' + timeStamp(d) + '.json';
      const body = {
        version: 1, status: 'pending',
        buildingKey: String(p.buildingKey || ''),
        name: String(p.name || ''),
        address: String(p.address || ''),
        district: String(p.district || ''),
        proposalFile: p.proposalFile || null,
        summary: p.summary || null,
        prompt: prompt,
        requestedBy: String(p.requestedBy || ''),
        requestedAt: d.toISOString(),
        note: 'FASTFIVE 물건관리의 [가상 조감도 만들기] 버튼으로 기록된 생성 요청. 담당 에이전트가 이 파일을 읽어 실사형 4:3 가상 조감도를 만들어 물건관리/이미지 폴더에 올리고 web/leads/virtual-covers.json 에 buildingKey→fileId 를 등록한다.'
      };
      const file = await createJsonFile(folder.id, fileName, JSON.stringify(body, null, 2), 'FASTFIVE 가상 조감도 생성 요청');
      return {
        ok: true, action: 'virtual-cover-request',
        folderId: folder.id, folderName: CFG.MANAGED_FOLDER_NAME + '/' + CFG.VIRTUAL_COVER_REQUEST_FOLDER_NAME,
        fileName: file.name || fileName, fileId: file.id, fileUrl: driveFileUrl(file.id)
      };
    };

    // '물건관리/이미지' 폴더(없으면 생성)
    const ensureManagedImageFolder = async () => {
      const managed = await ensureChildFolder(rootFolderId, CFG.MANAGED_FOLDER_NAME, true);
      return await ensureChildFolder(managed.id, CFG.MANAGED_IMAGE_FOLDER_NAME, true);
    };

    // 이미지 업로드 — multipart/related(metadata + binary)
    const uploadManagedImage = async (file) => {
      if (!file) throw new Error('업로드할 이미지가 없습니다.');
      const folder = await ensureManagedImageFolder();
      const name = String(file.name || ('image_' + Date.now())).replace(/[\\/:*?"<>|]/g, '_');
      const mimeType = String(file.type || 'application/octet-stream');
      const boundary = 'fastfive_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const metadata = { name: name, mimeType: mimeType, parents: [folder.id], description: 'FASTFIVE 물건관리 이미지' };
      const head = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(metadata) +
        '\r\n--' + boundary + '\r\nContent-Type: ' + mimeType + '\r\n\r\n';
      const tail = '\r\n--' + boundary + '--';
      const body = new Blob([head, file, tail], { type: 'multipart/related; boundary=' + boundary });
      const res = await request(apiUrl(CFG.UPLOAD_BASE, '/files', {
        uploadType: 'multipart', supportsAllDrives: 'true', fields: CFG.LIST_FIELDS
      }), { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: body });
      const json = await res.json();
      return {
        fileId: json.id, name: json.name || name, mimeType: mimeType,
        size: Number(file.size) || 0, modifiedTime: json.modifiedTime || null, fileUrl: driveFileUrl(json.id)
      };
    };

    // 이미지 본문(Blob) 조회 — 페이지에서 URL.createObjectURL 로 표시한다
    const fetchFileBlob = async (fileId) => {
      const id = String(fileId || '').trim();
      if (!id) throw new Error('파일 ID가 없습니다.');
      const res = await request(apiUrl(CFG.API_BASE, '/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: 'true' }), { method: 'GET' });
      if (typeof res.blob === 'function') return await res.blob();
      if (typeof res.arrayBuffer === 'function') return new Blob([await res.arrayBuffer()]);
      return await res.text();
    };

    return {
      accessToken, rootFolderId, sharedDriveId, now,
      listFiles, findChildFolder, ensureDistrictFolder, ensureChildFolder, listVersionFiles, mapLimit,
      resolveInFolder, resolveAcrossDistricts, listSavedProjects, readFileText,
      listDistrictFolders, listFolderProjects, searchSavedProjects,
      loadSavedProject, load, save,
      ensureActivityFile, readActivities, addActivity,
      ensureManagedFile, readManagedProperties, saveManagedProperty, saveManagedProperties, deleteManagedProperty,
      uploadManagedImage, fetchFileBlob, saveVirtualCoverRequest
    };
  };

  // 활동기록.json 내용 정리 — { version, updatedAt, activities: [] } 형태로 맞춘다(형식이 어긋나면 오류)
  const normalizeActivitiesData = (raw) => {
    if (raw === undefined || raw === null || raw === '') return { version: 1, updatedAt: '', activities: [] };
    if (Array.isArray(raw)) return { version: 1, updatedAt: '', activities: raw.slice() };
    if (typeof raw !== 'object') throw new Error('활동기록.json 형식이 올바르지 않습니다.');
    const activities = Array.isArray(raw.activities) ? raw.activities.slice() : null;
    if (!activities) throw new Error('활동기록.json 형식이 올바르지 않습니다. (activities 배열이 없습니다)');
    return {
      version: Number(raw.version) || 1,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      activities: activities
    };
  };

  // 물건 이미지 항목(카테고리) 기본값 — 기존 데이터(category·imageCategories 없음)에 그대로 적용된다
  const DEFAULT_IMAGE_CATEGORIES = ['조감도', '평면도'];

  // 이미지 항목 목록 정리 — 비어 있으면 기본 항목, 이미지에만 있는 항목도 목록에 포함
  const normalizeImageCategories = (raw, images) => {
    const list = [];
    const push = (v) => {
      const s = typeof v === 'string' ? v.trim() : '';
      if (s && list.indexOf(s) < 0) list.push(s);
    };
    if (Array.isArray(raw)) raw.forEach(push);
    if (!list.length) DEFAULT_IMAGE_CATEGORIES.forEach(push);
    if (Array.isArray(images)) images.forEach((im) => { if (im && typeof im.category === 'string') push(im.category); });
    return list;
  };

  // 물건 이미지 정리 — [{ fileId, name, category, isCover }] 로 맞춘다.
  // 기존(role:'highlight', category 없음) 이미지도 깨지지 않게 기본 항목으로 옮기고 대표 1장을 보장한다.
  const normalizeManagedImages = (raw, categories) => {
    const cats = (Array.isArray(categories) && categories.length) ? categories : DEFAULT_IMAGE_CATEGORIES.slice();
    const out = [];
    let coverSet = false;
    (Array.isArray(raw) ? raw : []).forEach((im) => {
      if (!im || typeof im !== 'object') return;
      const fileId = typeof im.fileId === 'string' ? im.fileId.trim() : '';
      if (!fileId) return;
      const name = typeof im.name === 'string' ? im.name : '';
      let category = typeof im.category === 'string' ? im.category.trim() : '';
      if (!category || cats.indexOf(category) < 0) category = cats[0] || DEFAULT_IMAGE_CATEGORIES[0];
      const isCover = (im.isCover === true || im.role === 'highlight') && !coverSet;
      if (isCover) coverSet = true;
      out.push({ fileId: fileId, name: name, category: category, isCover: isCover });
    });
    if (out.length && !coverSet) out[0].isCover = true;
    return out;
  };

  const normalizeManagedProperty = (p) => {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return p;
    const copy = Object.assign({}, p);
    if (copy.workMode === '작업중') copy.workMode = '상담중'; // 작업모드 이름 변경 전 데이터 보정
    const cats = normalizeImageCategories(p.imageCategories, p.images);
    copy.imageCategories = cats;
    copy.images = normalizeManagedImages(p.images, cats);
    return copy;
  };

  // 물건목록.json 내용 정리 — { version, updatedAt, properties: [] } 형태로 맞춘다
  const normalizeManagedData = (raw) => {
    if (raw === undefined || raw === null || raw === '') return { version: 1, updatedAt: '', properties: [] };
    if (Array.isArray(raw)) return { version: 1, updatedAt: '', properties: raw.map(normalizeManagedProperty) };
    if (typeof raw !== 'object') throw new Error('물건목록.json 형식이 올바르지 않습니다.');
    const properties = Array.isArray(raw.properties) ? raw.properties.slice() : null;
    if (!properties) throw new Error('물건목록.json 형식이 올바르지 않습니다. (properties 배열이 없습니다)');
    return {
      version: Number(raw.version) || 1,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      properties: properties.map(normalizeManagedProperty)
    };
  };

  const api = {
    CFG, SEOUL_GU,
    DEFAULT_IMAGE_CATEGORIES: DEFAULT_IMAGE_CATEGORIES,
    normalizeImageCategories: normalizeImageCategories,
    normalizeManagedImages: normalizeManagedImages,
    normalizeManagedProperty: normalizeManagedProperty,
    normalizeActivitiesData: normalizeActivitiesData,
    normalizeManagedData: normalizeManagedData,
    districtOf, cleanDistrictParam, isDistrictFolderName, sanitizeSlug, slugOfData, slugOfAddress,
    dateStamp, versionFileName, parseVersionFile, sortVersionFiles, sortSavedItemsByName, nextVersion,
    slugToAddressLabel, versionDateLabel, filterSavedProjects,
    decodeJwtPayload, parseIdTokenEmail, fetchUserEmail, hasDriveScope, checkAccount,
    escapeQueryValue, apiUrl, driveFileUrl, driveFolderUrl, createApi
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FastFiveDrive = api;
})(typeof window !== 'undefined' ? window : globalThis);
