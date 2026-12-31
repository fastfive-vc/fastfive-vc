/* FASTFIVE 건축물대장 물건찾기 — 페이지 로직 (vanilla JS)
 *
 * · 구별 데이터(leads/서울_<구>.json)를 필요한 구만 lazy load 해서 검색·필터·정렬·페이지네이션한다.
 * · 활동 기록(통화·미팅·제안서·메모)은 drive.js(FastFiveDrive)로 공유드라이브 '영업활동/활동기록.json' 에 저장한다.
 * · 제안서는 드라이브 저장 프로젝트 목록에서 골라 연결하고, [제안서 열기]는
 *   index.html?driveFile=<fileId>&district=<구>&fileName=<파일명> 으로 대시보드를 연다.
 * · 화면은 세 탭: 'VC매물'(등록 물건 카드 + Naver 지도, 내 물건|전체 전환·FF지점 카테고리·작업모드 칩 필터)
 *   / '활동로그'(공유드라이브의 전체 활동 기록, 최신 활동순 + 유형 탭) / '건축물대장 검색·등록'(등록할 건물 찾기).
 * · 담당자는 팀원 명단(leads-core TEAM_MEMBERS, vc이름.xlsx)에서 고르고 manager(한글 이름)+managerEmail 로 저장한다.
 *   로그인 이메일 기준 '내 물건'을 우선 노출하고, 활동 기록 이름도 명단의 한글 이름으로 표시한다.
 * · VC매물은 공유드라이브 '물건관리/물건목록.json' 에 등급·작업모드와 함께 저장하고, 이미지는 '물건관리/이미지' 에 올린다.
 * · FF지점(패스트파이브 공유오피스 지점)은 leads/ff-branches.json 에서 읽고, 좌표가 없는 지점은 브라우저에서 VWorld JSONP 로 지오코딩해 localStorage 에 캐시한다.
 * · 지도는 Naver Maps v3(leads-map.js) — 건축물대장에 좌표가 없어 주소를 지오코딩(Naver Geocoder → VWorld JSONP)해 마커로 표시한다.
 */
(function () {
  'use strict';

  const Core = window.FastFiveLeads;
  const Drive = window.FastFiveDrive;
  const MapMod = window.FastFiveLeadsMap;
  if (!Core || !Drive) {
    document.body.innerHTML = '<div style="max-width:560px;margin:64px auto;padding:24px;border:1px solid #fecdd3;background:#fff1f2;border-radius:16px;color:#881337;font-family:Pretendard,sans-serif">스크립트(drive.js·leads-core.js)를 불러오지 못했습니다. 페이지를 새로고침해 주세요.</div>';
    return;
  }

  const LEADS_BASE = 'leads';
  const PAGE_SIZE = 50;
  const DRIVE_CFG_STORE = 'fastfive_drive_cfg';
  const DRIVE_AUTH_STORE = 'fastfive_drive_auth';
  const GEO_STORE = 'fastfive_leads_geo_v1';
  const FF_GEO_STORE = 'fastfive_ff_geo_v1';
  // 계정(로그인 이메일)별 마지막 설정 — { v, users: { '<email>': { tab, search, managed, nrg … } } }
  const USER_PREFS_STORE = 'fastfive_leads_prefs_v1';
  const FF_BRANCH_COLOR = '#E11D48';
  const GEO_CONCURRENCY = 2;
  // 대시보드(app.jsx)에 내장된 VWorld 인증키와 같은 키 — 주소→좌표 변환(Naver Geocoding 불가 시 대체)
  const VWORLD_KEY = '1E83E16F-1400-4A93-8F73-040BF324E131';

  // ── Google Drive 로그인 저장소 (대시보드 app.jsx 와 같은 키) ──
  const readDriveCfg = () => {
    try {
      const raw = localStorage.getItem(DRIVE_CFG_STORE);
      const o = raw ? JSON.parse(raw) : null;
      return { clientId: (o && typeof o.clientId === 'string') ? o.clientId : '' };
    } catch (e) { return { clientId: '' }; }
  };
  const writeDriveCfg = (cfg) => {
    try { localStorage.setItem(DRIVE_CFG_STORE, JSON.stringify({ clientId: (cfg && cfg.clientId) || '' })); } catch (e) {}
  };
  const readDriveAuth = () => {
    try {
      const raw = sessionStorage.getItem(DRIVE_AUTH_STORE);
      const o = raw ? JSON.parse(raw) : null;
      if (!o || typeof o.accessToken !== 'string' || !o.accessToken) return null;
      return { accessToken: o.accessToken, email: typeof o.email === 'string' ? o.email : '', expiresAt: Number(o.expiresAt) || 0 };
    } catch (e) { return null; }
  };
  const writeDriveAuth = (auth) => {
    try {
      if (auth && auth.accessToken) sessionStorage.setItem(DRIVE_AUTH_STORE, JSON.stringify({ accessToken: auth.accessToken, email: auth.email || '', expiresAt: auth.expiresAt || 0 }));
      else sessionStorage.removeItem(DRIVE_AUTH_STORE);
    } catch (e) {}
  };

  const esc = (v) => String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const $ = (id) => document.getElementById(id);
  const errorText = (err) => {
    const raw = (err && err.message) ? String(err.message) : String(err || '');
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw)) {
      return '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
    }
    return raw || '알 수 없는 오류';
  };
  const fmtBytes = (bytes) => {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024) return (b / 1024 / 1024).toFixed(1) + 'MB';
    return Math.max(1, Math.round(b / 1024)) + 'KB';
  };
  const dateLabel = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  const state = {
    index: null,
    indexError: '',
    district: 'ALL',
    loaded: new Map(), // 구 이름 → { items, loading, error, promise }
    loadEpoch: 0,
    allMerged: null,
    allMergedEpoch: -1,
    allLoading: false,
    allDone: 0,
    allTotal: 0,
    query: '',
    purpose: '',
    sort: 'areaDesc',
    areaUnit: 'sqm',
    areaMin: '', areaMax: '', landMin: '', landMax: '',
    floorsMin: '', floorsMax: '', yearMin: '', yearMax: '',
    proposalOnly: false, activityOnly: false,
    page: 1,
    resultsCache: null,
    pageItems: [],
    detail: { building: null, form: null },
    activities: [],
    activitiesByKey: new Map(),
    activitiesLoaded: false,
    activitiesLoading: false,
    activitiesError: '',
    activitiesVersion: 0,
    auth: null,
    driveCfg: { clientId: '' },
    loggingIn: false,
    tokenClient: null,
    picker: { open: false, items: null, loading: false, error: '', query: '', target: 'activity' },
    proposalImport: { open: false, loading: false, busy: false, mode: 'idle', query: '', loadingLabel: '', progress: { done: 0, total: 0 }, error: '', message: '', items: [] },
    mapApi: null,
    renderTimer: null,
    lastRenderAt: 0,
    debounceTimer: null,
    tab: 'managed', // 'managed' VC매물(+FF지점) | 'activity' 활동로그 | 'search' 건축물대장 검색·등록
    lastResultTotal: 0,
    managed: {
      items: [], loaded: false, loading: false, error: '',
      query: '', district: 'ALL', grade: '', workMode: '', sort: 'updatedDesc',
      scope: 'mine', // 'mine' 내 물건 | 'all' 전체 (로그인 이메일 기준)
      imageUrls: {}, imagePending: {}, imageFailed: {}, lastKey: '',
      selectedId: '', selectedBranchId: '', mapSig: '', ffOnly: false,
      // FF지점 지도 표시 on/off (기본 표시) — 범례 옆 스위치로 켜고 끈다
      ffHidden: (() => { try { return localStorage.getItem('fastfive_ff_hidden') === '1'; } catch (e) { return false; } })()
    },
    activityLog: { type: 'all' }, // 활동로그 탭의 유형 필터: all | call | meeting | proposal | note
    ff: {
      branches: [], loaded: false, error: '', cache: {},
      pending: {}, failed: {}, queue: [], active: 0, disabled: false, errors: 0
    },
    // 가상 조감도(제안서 건축규모 기반 AI 생성) — 표지사진이 없는 VC매물에 기본 이미지로 붙인다 (leads/virtual-covers.json)
    virtualCovers: [],
    // 화면에서만 합쳐 보여 줄 물건 기록 (leads/extra-properties.json) — 물건목록.json 쓰기 권한 제약 우회
    extraProperties: [],
    // 상업용건물 매매 실거래 레이어 (leads/nrg-deals.json) — 지도 줌별 묶음 평균 평당가
    nrg: {
      deals: [], meta: null, loaded: false, loading: false, error: '',
      // 지도 표시 on/off (기본 표시) — 범례 옆 '실거래' 스위치로 켜고 끈다
      hidden: (() => { try { return localStorage.getItem('fastfive_nrg_hidden') === '1'; } catch (e) { return false; } })()
    },
    manageForm: null,
    geo: {
      cache: {}, failed: new Set(), pending: {}, queue: [], active: 0,
      disabled: false, errors: 0, lastSearchKey: '', fitPending: false
    }
  };

  // ── 주소 → 좌표 지오코딩 (Naver Geocoder 서브모듈 → VWorld JSONP) ────
  const readGeoCache = () => {
    try {
      const raw = localStorage.getItem(GEO_STORE);
      const o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  };
  let geoCacheTimer = null;
  const writeGeoCacheSoon = () => {
    if (geoCacheTimer) return;
    geoCacheTimer = setTimeout(() => {
      geoCacheTimer = null;
      try { localStorage.setItem(GEO_STORE, JSON.stringify(state.geo.cache)); } catch (e) {}
    }, 600);
  };

  const readFfGeoCache = () => {
    try {
      const raw = localStorage.getItem(FF_GEO_STORE);
      const o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  };
  let ffGeoCacheTimer = null;
  const writeFfGeoCacheSoon = () => {
    if (ffGeoCacheTimer) return;
    ffGeoCacheTimer = setTimeout(() => {
      ffGeoCacheTimer = null;
      try { localStorage.setItem(FF_GEO_STORE, JSON.stringify(state.ff.cache)); } catch (e) {}
    }, 600);
  };

  const geocodeNaver = (query) => new Promise((resolve, reject) => {
    const nv = window.naver;
    if (!nv || !nv.maps || !nv.maps.Service || typeof nv.maps.Service.geocode !== 'function') { reject({ code: 'UNAVAILABLE' }); return; }
    let done = false;
    const finish = (fn, val) => { if (done) return; done = true; clearTimeout(timer); fn(val); };
    const timer = setTimeout(() => finish(reject, { code: 'TIMEOUT' }), 7000);
    try {
      nv.maps.Service.geocode({ query: query }, (status, response) => {
        const okStatus = (nv.maps.Service.Status && nv.maps.Service.Status.OK != null) ? nv.maps.Service.Status.OK : 200;
        const addr = response && response.v2 && Array.isArray(response.v2.addresses) ? response.v2.addresses[0] : null;
        if (status === okStatus && addr) {
          const lat = Number(addr.y), lng = Number(addr.x);
          if (isFinite(lat) && isFinite(lng)) { finish(resolve, { lat: lat, lng: lng }); return; }
        }
        finish(reject, { code: status === okStatus ? 'NO_RESULT' : 'GEO_ERROR' });
      });
    } catch (e) { finish(reject, { code: 'GEO_ERROR' }); }
  });

  let geoJsonpSeq = 0;
  const jsonpRequest = (url, timeoutMs) => new Promise((resolve, reject) => {
    const cbName = '__f5geo' + (++geoJsonpSeq) + '_' + String(Date.now()).slice(-5);
    const script = document.createElement('script');
    let settled = false;
    const cleanup = () => {
      try { if (script.parentNode) script.parentNode.removeChild(script); } catch (e) {}
      try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
    };
    const timer = setTimeout(() => { if (settled) return; settled = true; cleanup(); reject({ code: 'TIMEOUT' }); }, timeoutMs || 8000);
    window[cbName] = (data) => { if (settled) return; settled = true; clearTimeout(timer); cleanup(); resolve(data); };
    script.onerror = () => { if (settled) return; settled = true; clearTimeout(timer); cleanup(); reject({ code: 'GEO_ERROR' }); };
    script.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'callback=' + cbName;
    document.head.appendChild(script);
  });

  // VWorld getcoord 주소 변형 — '서울시'/'서울'로 시작하거나 시·도 접두어가 없으면 '서울특별시' 형태도 시도한다.
  const vworldAddressVariants = (query) => {
    const q = String(query || '').trim();
    if (!q) return [];
    const out = [q];
    let alt = '';
    if (/^서울시\s/.test(q)) alt = q.replace(/^서울시\s/, '서울특별시 ');
    else if (/^서울\s/.test(q)) alt = q.replace(/^서울\s/, '서울특별시 ');
    else if (!/(특별시|광역시|도)\s/.test(q)) alt = '서울특별시 ' + q;
    if (alt && out.indexOf(alt) < 0) out.push(alt);
    return out;
  };
  const vworldGetCoord = (type, address) => {
    const url = 'https://api.vworld.kr/req/address?service=address&request=getcoord&version=2.0&crs=epsg:4326&type=' + type +
      '&address=' + encodeURIComponent(address) + '&key=' + encodeURIComponent(VWORLD_KEY) + '&format=json';
    return jsonpRequest(url, 8000).then((data) => {
      const resp = data && data.response;
      if (resp && (resp.status === 'OK' || resp.status === 'ok') && resp.result && resp.result.point) {
        const lat = Number(resp.result.point.y), lng = Number(resp.result.point.x);
        if (isFinite(lat) && isFinite(lng) && lat && lng) return { lat: lat, lng: lng };
      }
      // 응답은 왔지만 못 찾음 — 주소/유형 문제이므로 다음 유형·변형을 시도한다 (네트워크 오류와 구분)
      throw { code: 'NO_RESULT' };
    });
  };
  // 주소 유형(도로명/지번)을 바꿔가며, 필요하면 '서울특별시' 접두어 변형까지 시도한다.
  // (관리 물건의 주소 칸에 지번주소가 들어 있으면 도로명 유형으로는 못 찾는다)
  const geocodeVworld = async (input) => {
    const query = String((input && input.query) || '').trim();
    if (!query) throw { code: 'NO_RESULT' };
    const primary = (input && input.type === 'parcel') ? 'parcel' : 'road';
    const secondary = primary === 'road' ? 'parcel' : 'road';
    const variants = vworldAddressVariants(query);
    for (let vi = 0; vi < variants.length; vi += 1) {
      const text = variants[vi];
      const types = [primary, secondary];
      for (let ti = 0; ti < types.length; ti += 1) {
        try {
          return await vworldGetCoord(types[ti], text);
        } catch (e) {
          if (!e || e.code !== 'NO_RESULT') throw { code: 'GEO_ERROR' }; // 네트워크/타임아웃 — 더 시도하지 않는다
        }
      }
    }
    throw { code: 'NO_RESULT' };
  };

  const geocodeOne = async (input) => {
    if (!input || !input.query) throw { code: 'NO_RESULT' };
    try { return await geocodeNaver(input.query); } catch (e) { /* 네이버 지오코딩 실패·미지원 → VWorld 로 */ }
    try { return await geocodeVworld(input); } catch (e) {
      if (e && e.code === 'NO_RESULT') throw { code: 'NO_RESULT' };
      throw { code: 'GEO_ERROR' };
    }
  };

  const applyCachedCoordsTo = (b) => {
    if (!b) return false;
    const inp = Core.geocodeQueryFor(b);
    if (!inp) return false;
    const c = state.geo.cache[inp.query];
    if (Array.isArray(c) && c.length === 2) {
      const lat = Number(c[0]), lng = Number(c[1]);
      if (isFinite(lat) && isFinite(lng)) { b.lat = lat; b.lng = lng; return true; }
    }
    return false;
  };

  const enqueueGeocode = (buildings, scope) => {
    if (state.geo.disabled) return;
    (Array.isArray(buildings) ? buildings : []).forEach((b) => {
      if (!b) return;
      if (b.lat != null && b.lng != null) return;
      const inp = Core.geocodeQueryFor(b);
      if (!inp) return;
      const key = inp.query;
      if (state.geo.cache[key]) return;
      if (state.geo.failed.has(key) || state.geo.pending[key]) return;
      state.geo.pending[key] = true;
      state.geo.queue.push({ key: key, input: inp, scope: scope || 'search' });
    });
  };

  const cancelGeocodeScope = (scope) => {
    if (!state.geo.queue.length) return;
    const keep = [];
    state.geo.queue.forEach((job) => {
      if (job.scope === scope) delete state.geo.pending[job.key];
      else keep.push(job);
    });
    state.geo.queue = keep;
  };

  // 물건관리 기록 → 건축물대장 건물과 같은 모양(상세·활동·지도에서 재사용)
  const managedToBuilding = (m) => {
    if (!m) return null;
    const sn = m.snapshot || {};
    const b = {
      key: m.buildingKey || '', name: m.buildingName || m.name || '',
      road: m.address || '', jibun: m.jibun || '',
      district: m.district || '', dong: m.dong || '', bldDong: '', use: sn.use || '',
      totArea: Number(sn.totArea) || 0, platArea: Number(sn.platArea) || 0, archArea: Number(sn.archArea) || 0,
      floorsAbove: Number(sn.floorsAbove) || 0, floorsBelow: Number(sn.floorsBelow) || 0,
      approved: sn.approved || '', height: Number(sn.height) || 0, households: Number(sn.households) || 0,
      _managedId: m.id || ''
    };
    b.address = b.road || b.jibun;
    b.searchText = [m.name, b.name, b.address, b.road, b.jibun, b.dong, m.manager, m.grade, m.workMode, b.key]
      .filter(Boolean).join(' ').toLowerCase();
    if (m.lat != null && m.lng != null) { b.lat = Number(m.lat); b.lng = Number(m.lng); }
    return b;
  };
  const managedByKey = (buildingKey) => state.managed.items.find((m) => m && m.buildingKey === buildingKey) || null;
  const managedById = (id) => state.managed.items.find((m) => m && m.id === id) || null;
  const managedForBuilding = (building) => {
    if (!building) return null;
    const byKey = managedByKey(building.key);
    if (byKey) return byKey;
    if (building._managedId) return managedById(building._managedId);
    return null;
  };

  // ── 내 물건 우선 노출 (Google 로그인 이메일 기준) ──────────────
  // 로그인 이메일이 팀원 명단에 있는 사람이면 '내 물건'을 기본으로, 아니면 '전체'로 시작한다.
  const defaultManagedScope = (auth) => {
    const email = (auth && auth.email) || '';
    return Core.teamMemberByEmail(email) ? 'mine' : 'all';
  };
  const myEmail = () => ((state.auth && state.auth.email) ? String(state.auth.email).trim().toLowerCase() : '');
  const myDisplayName = () => {
    const e = myEmail();
    if (!e) return '';
    const mem = Core.teamMemberByEmail(e);
    return mem ? mem.name : e;
  };
  const isMyManaged = (m) => {
    const e = myEmail();
    if (!e || !m) return false;
    const direct = String(m.managerEmail || '').trim().toLowerCase();
    const mail = direct || Core.managedManagerEmail(m);
    return !!mail && mail === e;
  };

  // 지오코딩으로 찾은 좌표를 물건목록.json 에도 남긴다 — 다른 기기·브라우저에서도 지도에 바로 표시되게.
  // 여러 건이 한꺼번에 풀리므로 잠시 모아 한 번에 저장한다(실패는 조용히 무시 — 다음에 다시 지오코딩).
  let managedCoordSaveTimer = null;
  const pendingCoordSaves = new Set();
  const queueManagedCoordSave = (items) => {
    if (!state.auth || !Array.isArray(items) || !items.length) return;
    items.forEach((m) => { if (m) pendingCoordSaves.add(m.id || m.buildingKey); });
    if (managedCoordSaveTimer) return;
    managedCoordSaveTimer = setTimeout(() => {
      managedCoordSaveTimer = null;
      if (!state.auth) { pendingCoordSaves.clear(); return; }
      const keys = Array.from(pendingCoordSaves); pendingCoordSaves.clear();
      if (!keys.length) return;
      const recs = state.managed.items.filter((m) => m && keys.indexOf(m.id || m.buildingKey) >= 0 && m.lat != null && m.lng != null);
      if (!recs.length) return;
      Promise.resolve().then(() => driveApi().saveManagedProperties(recs.map((m) => Object.assign({}, m)))).catch(() => {});
    }, 1200);
  };

  // 좌표가 여러 건 한꺼번에 풀릴 때(FF지점 런타임 지오코딩 등) 목록·지도를 매번 다시 그리지 않고
  // 잠깐 모았다가 한 번만 다시 그린다.
  let managedRenderTimer = null;
  const scheduleManagedRender = () => {
    if (state.tab === 'search') return;
    if (managedRenderTimer) return;
    managedRenderTimer = setTimeout(() => {
      managedRenderTimer = null;
      if (state.tab !== 'search') renderManaged();
    }, 120);
  };

  const applyResolvedCoords = (qkey, coords) => {
    let changed = false;
    const matches = (b) => { const inp = Core.geocodeQueryFor(b); return !!(inp && inp.query === qkey); };
    state.pageItems.forEach((b) => { if (matches(b)) { b.lat = coords.lat; b.lng = coords.lng; changed = true; } });
    const newlyLocated = [];
    state.managed.items.forEach((m) => {
      const b = managedToBuilding(m);
      if (matches(b)) {
        if (m.lat == null || m.lng == null) newlyLocated.push(m);
        m.lat = coords.lat; m.lng = coords.lng; changed = true;
      }
    });
    if (state.detail.building && matches(state.detail.building)) { state.detail.building.lat = coords.lat; state.detail.building.lng = coords.lng; }
    if (changed && state.tab === 'search' && state.mapApi) {
      state.mapApi.setBuildings(state.pageItems, { totalMatched: state.lastResultTotal || state.pageItems.length });
    } else if (changed && state.tab !== 'search' && state.mapApi) {
      // 좌표가 풀린 물건·FF지점 표시·건수까지 지도 상태를 다시 맞춘다 (여러 건이면 한 번에)
      scheduleManagedRender();
    }
    if (newlyLocated.length) queueManagedCoordSave(newlyLocated);
  };

  const renderGeoStatus = () => {
    if (!state.mapApi || typeof state.mapApi.setGeoStatus !== 'function') return;
    let kind = 'ok', text = '';
    const missingFf = state.ff.branches.filter((b) => b && b.lat == null).length;
    if (state.geo.disabled) {
      kind = 'off';
      text = '주소→좌표 변환을 사용할 수 없어 마커를 표시하지 못했습니다. 네이버 지도 Application에 Geocoding 서비스를 추가하거나 잠시 후 새로고침해 주세요.';
    } else if (state.ff.disabled && missingFf > 0) {
      kind = 'off';
      text = 'FF지점 ' + missingFf + '곳은 주소→좌표 변환을 사용할 수 없어 지도를 표시하지 못했습니다. 잠시 후 새로고침해 주세요.';
    } else if (state.geo.active > 0 || state.geo.queue.length > 0 || state.ff.active > 0 || state.ff.queue.length > 0) {
      kind = 'loading';
      text = '주소로 위치를 찾는 중… (' + (state.geo.active + state.geo.queue.length + state.ff.active + state.ff.queue.length) + '건 남음)';
    } else {
      const st = (typeof state.mapApi.getState === 'function') ? state.mapApi.getState() : null;
      if (st && st.buildings > 0 && st.markers === 0) { kind = 'error'; text = '표시할 좌표를 찾지 못했습니다.'; }
    }
    state.mapApi.setGeoStatus({ kind: kind, text: text });
  };

  const maybeFit = () => {
    if (!state.geo.fitPending) return;
    if (state.geo.active > 0 || state.geo.queue.length > 0) return;
    if (state.ff && (state.ff.active > 0 || state.ff.queue.length > 0)) return;
    state.geo.fitPending = false;
    if (!state.mapApi || typeof state.mapApi.fitToMarkers !== 'function') return;
    const st = (typeof state.mapApi.getState === 'function') ? state.mapApi.getState() : null;
    if (st && st.markers > 0) state.mapApi.fitToMarkers();
  };

  const pumpGeoQueue = () => {
    if (!state.mapApi || state.geo.disabled) { renderGeoStatus(); return; }
    while (state.geo.active < GEO_CONCURRENCY && state.geo.queue.length) {
      const job = state.geo.queue.shift();
      state.geo.active++;
      geocodeOne(job.input).then((coords) => {
        state.geo.cache[job.key] = [coords.lat, coords.lng];
        state.geo.errors = 0;
        writeGeoCacheSoon();
        delete state.geo.pending[job.key];
        applyResolvedCoords(job.key, coords);
      }).catch((err) => {
        delete state.geo.pending[job.key];
        if (err && err.code === 'NO_RESULT') {
          state.geo.failed.add(job.key);
        } else {
          state.geo.errors = (state.geo.errors || 0) + 1;
          if (state.geo.errors >= 2) {
            state.geo.disabled = true;
            state.geo.queue.forEach((j) => { delete state.geo.pending[j.key]; });
            state.geo.queue = [];
          }
        }
      }).then(() => {
        state.geo.active = Math.max(0, state.geo.active - 1);
        renderGeoStatus();
        maybeFit();
        pumpGeoQueue();
      });
    }
    renderGeoStatus();
  };

  // ── 토스트 ──────────────────────────────────────────────────────
  let toastTimer = null;
  const toast = (msg, ms) => {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), ms || 2600);
  };

  // ── 인증 ────────────────────────────────────────────────────────
  const initAuth = () => {
    state.driveCfg = readDriveCfg();
    let auth = readDriveAuth();
    if (auth) {
      const chk = Drive.checkAccount(auth.email);
      if (!chk.ok) { auth = null; writeDriveAuth(null); }
      else if (auth.expiresAt && auth.expiresAt < Date.now()) { auth = null; writeDriveAuth(null); }
    }
    state.auth = auth;
    if (auth) state.managed.scope = defaultManagedScope(auth);
  };
  const clearAuth = () => {
    writeDriveAuth(null);
    state.auth = null;
    state.activities = [];
    state.activitiesByKey = new Map();
    state.activitiesLoaded = false;
    state.activitiesError = '';
    state.picker = { open: false, items: null, loading: false, error: '', query: '', target: 'activity' };
    state.activitiesVersion++;
    state.activityLog = { type: 'all' };
    Object.keys(state.managed.imageUrls).forEach((k) => { try { URL.revokeObjectURL(state.managed.imageUrls[k]); } catch (e) {} });
    state.managed.items = [];
    state.managed.loaded = false;
    state.managed.loading = false;
    state.managed.error = '';
    state.managed.scope = defaultManagedScope(null);
    state.managed.imageUrls = {};
    state.managed.imagePending = {};
    state.managed.imageFailed = {};
    state.managed.lastKey = '';
    state.managed.selectedId = '';
    state.managed.selectedBranchId = '';
    state.managed.mapSig = '';
    state.managed.ffOnly = false;
    state.manageForm = null;
  };
  const handleAuthError = (err) => {
    if (err && (err.status === 401 || err.code === 'AUTH_EXPIRED')) {
      clearAuth();
      toast('로그인이 만료되었습니다. 다시 로그인해 주세요.');
      renderAll();
      return true;
    }
    return false;
  };
  const driveApi = () => Drive.createApi({ accessToken: state.auth && state.auth.accessToken });

  const requestLogin = () => {
    const clientId = ((state.driveCfg && state.driveCfg.clientId) || '').trim();
    if (!clientId) {
      toast('먼저 Google OAuth 클라이언트 ID를 입력해 주세요.');
      const inp = document.querySelector('input[data-role="client-id"]');
      if (inp) inp.focus();
      return;
    }
    const gis = window.google && window.google.accounts && window.google.accounts.oauth2;
    if (!gis) { toast('Google 로그인 스크립트를 아직 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'); return; }
    state.loggingIn = true;
    renderAuth();
    try {
      if (!state.tokenClient || state.tokenClient.__clientId !== clientId) {
        const client = gis.initTokenClient({
          client_id: clientId,
          scope: Drive.CFG.OAUTH_SCOPES,
          callback: (resp) => onTokenResponse(resp),
          error_callback: (err) => {
            state.loggingIn = false;
            const reason = (err && (err.message || err.type)) || '';
            toast('Google 로그인을 완료하지 못했습니다.' + (reason ? ' (' + reason + ')' : ''));
            renderAuth();
          }
        });
        client.__clientId = clientId;
        state.tokenClient = client;
      }
      state.tokenClient.requestAccessToken({ prompt: state.auth ? '' : 'select_account' });
    } catch (err) {
      state.loggingIn = false;
      toast('Google 로그인을 시작하지 못했습니다: ' + errorText(err));
      renderAuth();
    }
  };
  const onTokenResponse = async (resp) => {
    state.loggingIn = false;
    if (!resp || resp.error || !resp.access_token) {
      const reason = (resp && resp.error) ? String(resp.error) : '';
      toast('Google 로그인을 완료하지 못했습니다.' + (reason ? ' (' + reason + ')' : ''));
      renderAll();
      return;
    }
    let email = Drive.parseIdTokenEmail(resp.id_token || '');
    if (!email && typeof Drive.fetchUserEmail === 'function') {
      email = await Drive.fetchUserEmail(resp.access_token);
    }
    const chk = Drive.checkAccount(email);
    if (!chk.ok) {
      try { window.google.accounts.oauth2.revoke(resp.access_token); } catch (e) {}
      clearAuth();
      toast(chk.message);
      renderAll();
      return;
    }
    if (!Drive.hasDriveScope(resp.scope)) {
      try { window.google.accounts.oauth2.revoke(resp.access_token); } catch (e) {}
      clearAuth();
      toast('Google 로그인에서 드라이브 권한이 허용되지 않았습니다. Google Cloud 콘솔 > Google 인증 플랫폼 > 데이터 액세스에 Drive 범위를 추가한 뒤 다시 로그인해 주세요.');
      renderAll();
      return;
    }
    const auth = {
      accessToken: resp.access_token,
      email: email,
      expiresAt: Date.now() + ((Number(resp.expires_in) || 3600) * 1000) - 60000
    };
    writeDriveAuth(auth);
    state.auth = auth;
    state.managed.scope = defaultManagedScope(auth);
    // 이 계정의 마지막 설정 복원 — 저장된 설정이 없으면(첫 로그인) 지금 화면 설정을 그대로 이 계정 설정으로 저장한다
    const savedPrefs = readUserPrefs(auth.email);
    if (savedPrefs) applyUserPrefs(savedPrefs);
    else saveUserPrefs();
    if (state.index) applyDistrictPolicy();
    state.picker = { open: false, items: null, loading: false, error: '', query: '', target: 'activity' };
    renderAll();
    await Promise.all([loadActivities(), loadManagedProperties()]);
  };
  const logout = () => {
    const auth = state.auth;
    if (auth && auth.accessToken && window.google && window.google.accounts && window.google.accounts.oauth2 && window.google.accounts.oauth2.revoke) {
      try { window.google.accounts.oauth2.revoke(auth.accessToken); } catch (e) {}
    }
    clearAuth();
    closeManageForm(true);
    applyUserPrefs(null); // 로그아웃하면 계정 설정을 비우고 기본값으로 되돌린다
    resetLegacyFilterKeys();
    renderAll();
    toast('로그아웃했습니다.');
  };

  const loadActivities = async () => {
    if (!state.auth || state.activitiesLoading) return;
    state.activitiesLoading = true;
    state.activitiesError = '';
    renderNotice();
    renderActivityLog();
    if (state.detail.building) renderDetail();
    try {
      const res = await driveApi().readActivities();
      const list = (res && res.data && Array.isArray(res.data.activities)) ? res.data.activities : [];
      state.activities = list;
      state.activitiesByKey = Core.summarizeActivities(list);
      state.activitiesLoaded = true;
      state.activitiesVersion++;
    } catch (err) {
      if (handleAuthError(err)) return;
      state.activitiesError = '활동 기록을 불러오지 못했습니다: ' + errorText(err);
    } finally {
      state.activitiesLoading = false;
      renderAll();
    }
  };

  // 가상 조감도 파일: 표지사진이 없는 VC매물에 붙일 대표 이미지(물건관리/이미지) 목록.
  // 물건목록.json 을 건드리지 않고 화면에서만 합쳐 보여 준다 — 물건을 수정·저장하면 images 에 함께 저장된다.
  const loadVirtualCovers = async () => {
    try {
      const res = await fetch(LEADS_BASE + '/virtual-covers.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      state.virtualCovers = Array.isArray(json) ? json.filter((c) => c && c.buildingKey && c.fileId) : [];
    } catch (err) {
      state.virtualCovers = [];
    }
  };
  const applyVirtualCovers = (p) => {
    if (!p || !Array.isArray(state.virtualCovers) || !state.virtualCovers.length) return p;
    const hits = state.virtualCovers.filter((c) => c.buildingKey === p.buildingKey);
    if (!hits.length) return p;
    const existing = Array.isArray(p.images) ? p.images.slice() : [];
    hits.forEach((c) => {
      if (existing.some((im) => im && im.fileId === c.fileId)) return;
      existing.push({ fileId: c.fileId, name: c.name || '가상 조감도', category: c.category || '조감도', isCover: !!c.isCover });
    });
    if (!existing.length) return p;
    if (!existing.some((im) => im.isCover)) existing[0].isCover = true;
    const cats = Array.isArray(p.imageCategories) && p.imageCategories.length ? p.imageCategories.slice() : [];
    existing.forEach((im) => { if (im.category && cats.indexOf(im.category) < 0) cats.push(im.category); });
    return Object.assign({}, p, { images: existing, imageCategories: cats });
  };

  // Drive 물건목록(또는 저장 응답)을 화면 목록으로 만들 때 항상 거치는 정규화:
  // 추가 물건(extra-properties.json) 합침 → 담당자 보정 → 가상 조감도 매핑 적용.
  // 저장·일괄등록·삭제 응답은 가상 조감도·추가 물건이 빠진 원본 properties 이므로 반드시 이 함수를 거친다.
  const decorateManagedList = (props) => {
    const merged = Core.mergeManagedExtras(props, state.extraProperties);
    return merged.map((p) => applyVirtualCovers(Core.reconcileManagedManager(Object.assign({}, p))));
  };

  // 화면에서만 합쳐 보여 줄 물건 기록(물건목록.json 을 고칠 수 없을 때의 대체 편집본)
  const loadExtraProperties = async () => {
    try {
      const res = await fetch(LEADS_BASE + '/extra-properties.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const list = Array.isArray(json) ? json : (json && Array.isArray(json.properties) ? json.properties : []);
      state.extraProperties = list.filter((p) => p && typeof p === 'object' && (p.buildingKey || p.id));
    } catch (err) {
      state.extraProperties = [];
    }
  };

  const loadManagedProperties = async () => {
    if (!state.auth || state.managed.loading) return;
    state.managed.loading = true;
    state.managed.error = '';
    renderManaged();
    try {
      const res = await driveApi().readManagedProperties();
      const props = (res && res.data && Array.isArray(res.data.properties)) ? res.data.properties : [];
      // 기존 물건의 담당자(이름) 보정·추가 물건 합침·가상 조감도 매핑을 모두 적용해 화면 목록을 만든다
      state.managed.items = decorateManagedList(props);
      state.managed.loaded = true;
      // 내 담당으로 지정된 물건이 하나도 없으면 전체 보기로 시작한다
      if (state.managed.scope === 'mine' && state.managed.items.length && !state.managed.items.some(isMyManaged)) {
        state.managed.scope = 'all';
      }
      ensureManagedImagesLoaded(state.managed.items);
    } catch (err) {
      if (handleAuthError(err)) return;
      state.managed.error = 'VC매물 목록을 불러오지 못했습니다: ' + errorText(err);
    } finally {
      state.managed.loading = false;
      renderManaged();
      renderSummary();
    }
  };

  // ── 데이터 로딩 ─────────────────────────────────────────────────
  const getDistrictMeta = (name) => {
    if (!state.index || !Array.isArray(state.index.districts)) return null;
    return state.index.districts.find((d) => d.name === name) || null;
  };

  // 구 파일을 다 풀면 검색문(searchText)을 유휴 시간에 조금씩 미리 만들어 둔다 —
  // 첫 검색 때 24,000행 검색문을 한꺼번에 만들지 않도록. (주소·이름 검색 없이 필터만 쓰면 아예 만들지 않는다)
  const warmDistrictSearchText = (items) => {
    if (!Array.isArray(items) || !items.length || typeof Core.buildSearchText !== 'function') return;
    let i = 0;
    const step = () => {
      const end = Date.now() + 4;
      while (i < items.length && Date.now() < end) {
        const b = items[i++];
        if (b && b.searchText === undefined) b.searchText = Core.buildSearchText(b);
      }
      if (i < items.length) schedule();
    };
    const schedule = () => {
      if (typeof window.requestIdleCallback === 'function') {
        try { window.requestIdleCallback(step, { timeout: 1000 }); return; } catch (e) {}
      }
      setTimeout(step, 30);
    };
    schedule();
  };

  const ensureDistrict = (name) => {
    if (!name || name === 'ALL') return Promise.resolve([]);
    const existing = state.loaded.get(name);
    if (existing && existing.items) return Promise.resolve(existing.items);
    if (existing && existing.promise) return existing.promise;
    const meta = getDistrictMeta(name);
    if (!meta) return Promise.resolve([]);
    const entry = { items: null, loading: true, error: '', promise: null };
    state.loaded.set(name, entry);
    entry.promise = fetch(Core.districtFileUrl(LEADS_BASE, meta.file), { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((json) => {
        const parsed = Core.parseDistrictFile(json);
        entry.items = parsed.items;
        entry.loading = false;
        warmDistrictSearchText(entry.items);
        state.loadEpoch++;
        return entry.items;
      })
      .catch((err) => {
        entry.loading = false;
        entry.error = errorText(err);
        throw err;
      })
      .finally(() => {
        if (state.district === name || state.district === 'ALL') scheduleRender();
      });
    // 서울 전체를 불러오는 중에는 구마다 전체 화면을 다시 그리지 않고 진행률만 갱신한다
    if (state.allLoading) scheduleRender(); else renderAll();
    return entry.promise;
  };

  const loadAllDistricts = async () => {
    if (!state.index || state.allLoading) return;
    const names = state.index.districts
      .map((d) => d.name)
      .filter((n) => {
        const e = state.loaded.get(n);
        return !(e && (e.items || e.promise));
      });
    if (!names.length) { renderResults(); return; }
    state.allLoading = true;
    state.allDone = 0;
    state.allTotal = names.length;
    renderResults();
    let cursor = 0;
    const worker = async () => {
      while (cursor < names.length) {
        const name = names[cursor++];
        try { await ensureDistrict(name); } catch (err) { /* 구별 오류는 entry.error 에 남는다 */ }
        state.allDone++;
        scheduleRender();
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    state.allLoading = false;
    state.loadEpoch++;
    renderAll();
  };

  const criteriaActive = () => {
    return !!(String(state.query).trim() || state.purpose ||
      String(state.areaMin).trim() || String(state.areaMax).trim() ||
      String(state.landMin).trim() || String(state.landMax).trim() ||
      String(state.floorsMin).trim() || String(state.floorsMax).trim() ||
      String(state.yearMin).trim() || String(state.yearMax).trim() ||
      state.proposalOnly || state.activityOnly);
  };

  // 검색어에 구·동 이름이 있으면 그 구를 골라 준다 (서울 전체에서 검색할 때 25개 구를 다 불러오지 않도록)
  const autoDetectDistrictFromQuery = () => {
    if (state.district !== 'ALL') return false;
    const q = String(state.query || '').trim();
    if (!q || !state.index) return false;
    const det = Core.detectDistrictFromQuery(q, state.index.districts || []);
    if (!det) return false;
    state.district = det;
    const sel = $('f-district');
    if (sel) sel.value = det;
    return true;
  };

  // 선택한 구에 맞춰 데이터를 불러온다. 서울 전체(ALL)는 조건이 있을 때만(또는 명시 요청 시) 전부 불러온다.
  const applyDistrictPolicy = () => {
    if (!state.index) return;
    if (state.district && state.district !== 'ALL') {
      ensureDistrict(state.district).catch(() => {});
      return;
    }
    if (state.district === 'ALL' && criteriaActive()) {
      loadAllDistricts();
    }
  };

  // ── 계정별 마지막 설정 저장·복원 ────────────────────────────────
  // 로그인 이메일마다 탭·건축물대장 검색 필터·VC매물 필터·지도(FF지점/실거래) 설정을 localStorage 에
  // 따로 저장해 두고, 다음에 같은 계정으로 로그인하면 그대로 되돌린다. 로그인 전에는 저장하지 않는다.
  const prefsEmailOf = (auth) => {
    return (auth && auth.email) ? String(auth.email).trim().toLowerCase() : '';
  };
  const readPrefsStore = () => {
    try {
      const o = JSON.parse(localStorage.getItem(USER_PREFS_STORE) || 'null');
      return (o && o.users && typeof o.users === 'object' && !Array.isArray(o.users)) ? o.users : {};
    } catch (e) { return {}; }
  };
  const readUserPrefs = (email) => {
    const key = String(email || '').trim().toLowerCase();
    if (!key) return null;
    const p = readPrefsStore()[key];
    return (p && typeof p === 'object' && !Array.isArray(p)) ? p : null;
  };
  const collectUserPrefs = () => {
    const f = (state.mapApi && typeof state.mapApi.getNrgFilters === 'function')
      ? state.mapApi.getNrgFilters() : { from: '', to: '', uses: [], size: '' };
    return {
      v: 1,
      savedAt: new Date().toISOString(),
      tab: state.tab,
      activityType: (state.activityLog && state.activityLog.type) || 'all',
      areaUnit: state.areaUnit === 'py' ? 'py' : 'sqm',
      search: {
        district: state.district || 'ALL', purpose: state.purpose || '', query: state.query || '', sort: state.sort || 'areaDesc',
        areaMin: state.areaMin || '', areaMax: state.areaMax || '', landMin: state.landMin || '', landMax: state.landMax || '',
        floorsMin: state.floorsMin || '', floorsMax: state.floorsMax || '', yearMin: state.yearMin || '', yearMax: state.yearMax || '',
        proposalOnly: !!state.proposalOnly, activityOnly: !!state.activityOnly
      },
      managed: {
        query: state.managed.query || '', district: state.managed.district || 'ALL', grade: state.managed.grade || '',
        workMode: state.managed.workMode || '', scope: state.managed.scope === 'all' ? 'all' : 'mine',
        ffOnly: !!state.managed.ffOnly, ffHidden: !!state.managed.ffHidden
      },
      nrg: { hidden: !!state.nrg.hidden, filters: f }
    };
  };
  // 같은 내용이면 localStorage 를 다시 쓰지 않는다 (입력할 때마다 쓰기·직렬화가 반복되지 않도록)
  let prefsSigMemo = null;
  const saveUserPrefs = () => {
    const email = prefsEmailOf(state.auth);
    if (!email) return;
    try {
      const next = collectUserPrefs();
      const sig = email + '\u0001' + JSON.stringify(Object.assign({}, next, { savedAt: '' }));
      if (sig === prefsSigMemo) return;
      const users = readPrefsStore();
      users[email] = next;
      localStorage.setItem(USER_PREFS_STORE, JSON.stringify({ v: 1, users: users }));
      prefsSigMemo = sig;
    } catch (e) {}
  };
  // 로그아웃 시 로그인 전(공용) 키도 기본값으로 되돌린다
  const resetLegacyFilterKeys = () => {
    try {
      localStorage.setItem('fastfive_ff_hidden', '0');
      localStorage.setItem('fastfive_nrg_hidden', '0');
      localStorage.setItem('fastfive_nrg_filter', JSON.stringify({ from: '', to: '', uses: [], size: '' }));
    } catch (e) {}
  };
  // state → 화면 입력값(필터·단위 토글) 동기화
  const syncPrefDom = () => {
    const val = (id, v) => { const el = $(id); if (el) el.value = (v === undefined || v === null) ? '' : String(v); };
    val('f-query', state.query);
    val('f-area-min', state.areaMin); val('f-area-max', state.areaMax);
    val('f-land-min', state.landMin); val('f-land-max', state.landMax);
    val('f-floors-min', state.floorsMin); val('f-floors-max', state.floorsMax);
    val('f-year-min', state.yearMin); val('f-year-max', state.yearMax);
    const setSel = (id, v) => {
      const el = $(id);
      if (!el) return;
      const list = Array.from(el.options || []);
      if (!list.length || list.some((o) => o.value === v)) el.value = v;
    };
    setSel('f-district', state.district || 'ALL');
    setSel('f-purpose', state.purpose || '');
    setSel('f-sort', state.sort || 'areaDesc');
    const chk = (id, v) => { const el = $(id); if (el) el.checked = !!v; };
    chk('f-proposal', state.proposalOnly); chk('f-activity', state.activityOnly);
    const qc = $('f-query-clear');
    if (qc) { qc.classList.toggle('hidden', !state.query); qc.classList.toggle('flex', !!state.query); }
    val('m-query', state.managed.query || '');
    setSel('m-district', state.managed.district || 'ALL');
    setSel('m-grade', state.managed.grade || '');
    setSel('m-mode', state.managed.workMode || '');
    const unit = state.areaUnit === 'py' ? 'py' : 'sqm';
    const tg = $('unit-toggle');
    if (tg) tg.querySelectorAll('button').forEach((btn) => {
      const on = btn.getAttribute('data-unit') === unit;
      btn.className = 'px-2 py-0.5 ' + (on ? 'bg-fastfive-main text-white' : 'bg-white text-slate-500 hover:bg-slate-50');
    });
    const minEl = $('f-area-min'), maxEl = $('f-area-max');
    if (minEl) minEl.placeholder = unit === 'py' ? '최소 평' : '최소 ㎡';
    if (maxEl) maxEl.placeholder = unit === 'py' ? '최대 평' : '최대 ㎡';
  };
  const setNrgFiltersSafe = (filters) => {
    if (state.mapApi && typeof state.mapApi.setNrgFilters === 'function') {
      state.mapApi.setNrgFilters(filters || { from: '', to: '', uses: [], size: '' });
    }
  };
  // 저장된 설정을 적용한다. raw 가 없으면 계정 기본값으로 초기화한다.
  const applyUserPrefs = (raw) => {
    state.tab = 'managed';
    state.activityLog = { type: 'all' };
    state.areaUnit = 'sqm';
    state.district = 'ALL';
    state.query = ''; state.purpose = ''; state.sort = 'areaDesc';
    state.areaMin = state.areaMax = state.landMin = state.landMax = '';
    state.floorsMin = state.floorsMax = state.yearMin = state.yearMax = '';
    state.proposalOnly = false; state.activityOnly = false;
    state.managed.query = ''; state.managed.district = 'ALL'; state.managed.grade = ''; state.managed.workMode = '';
    state.managed.ffOnly = false; state.managed.ffHidden = false;
    state.managed.scope = defaultManagedScope(state.auth);
    state.nrg.hidden = false;
    setNrgFiltersSafe(null);
    const p = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
    if (p) {
      const sc = (p.search && typeof p.search === 'object') ? p.search : {};
      const m = (p.managed && typeof p.managed === 'object') ? p.managed : {};
      const n = (p.nrg && typeof p.nrg === 'object') ? p.nrg : {};
      const str = (v) => (typeof v === 'string') ? v : '';
      const num = (v) => { const t = (typeof v === 'string' || typeof v === 'number') ? String(v).trim() : ''; return /^\d*(\.\d+)?$/.test(t) ? t : ''; };
      const int = (v) => { const t = (typeof v === 'string' || typeof v === 'number') ? String(v).trim() : ''; return /^\d*$/.test(t) ? t : ''; };
      if (p.tab === 'search' || p.tab === 'activity' || p.tab === 'managed') state.tab = p.tab;
      if (['all', 'call', 'meeting', 'proposal', 'note'].indexOf(p.activityType) >= 0) state.activityLog = { type: p.activityType };
      state.areaUnit = (p.areaUnit === 'py') ? 'py' : 'sqm';
      const dName = str(sc.district) || 'ALL';
      state.district = (dName === 'ALL' || !state.index || getDistrictMeta(dName)) ? dName : 'ALL';
      const purposes = (state.index && Array.isArray(state.index.districts))
        ? state.index.districts.reduce((acc, d) => acc.concat(d.purposes || []), []) : [];
      const pName = str(sc.purpose);
      state.purpose = (!state.index || !pName || purposes.indexOf(pName) >= 0) ? pName : '';
      state.query = str(sc.query);
      const sortKeys = (Core.SORT_OPTIONS || []).map((o) => o.key);
      state.sort = sortKeys.indexOf(sc.sort) >= 0 ? sc.sort : 'areaDesc';
      state.areaMin = num(sc.areaMin); state.areaMax = num(sc.areaMax);
      state.landMin = num(sc.landMin); state.landMax = num(sc.landMax);
      state.floorsMin = int(sc.floorsMin); state.floorsMax = int(sc.floorsMax);
      state.yearMin = int(sc.yearMin); state.yearMax = int(sc.yearMax);
      state.proposalOnly = !!sc.proposalOnly; state.activityOnly = !!sc.activityOnly;
      state.managed.query = str(m.query);
      const md = str(m.district) || 'ALL';
      state.managed.district = (md === 'ALL' || !state.index || getDistrictMeta(md)) ? md : 'ALL';
      const gr = str(m.grade);
      state.managed.grade = (Core.GRADES || []).indexOf(gr) >= 0 ? gr : '';
      const wm = str(m.workMode);
      state.managed.workMode = (Core.WORK_MODES || []).some((w) => w.key === wm) ? wm : '';
      state.managed.scope = (m.scope === 'all' || m.scope === 'mine') ? m.scope : defaultManagedScope(state.auth);
      state.managed.ffOnly = !!m.ffOnly && !state.managed.workMode;
      state.managed.ffHidden = !!m.ffHidden;
      state.nrg.hidden = !!n.hidden;
      setNrgFiltersSafe((n.filters && typeof n.filters === 'object') ? n.filters : null);
    }
    state.page = 1;
    state.resultsCache = null;
    prefsSigMemo = null;
    // 복원한 검색어에 구·동 이름이 있으면 그 구만 불러온다 (저장 당시 서울 전체였다 해도 25개 구를 다 받지 않게)
    autoDetectDistrictFromQuery();
    syncPrefDom();
    syncNrgLayer();
  };

  // ── 필터 읽기 ───────────────────────────────────────────────────
  const areaInputToSqm = (raw) => {
    const v = Number(raw);
    if (!isFinite(v) || v <= 0) return 0;
    return state.areaUnit === 'py' ? Core.pyungToSqm(v) : v;
  };
  const readFiltersFromInputs = () => {
    state.query = ($('f-query') && $('f-query').value) || '';
    state.purpose = ($('f-purpose') && $('f-purpose').value) || '';
    state.sort = ($('f-sort') && $('f-sort').value) || 'areaDesc';
    state.areaMin = ($('f-area-min') && $('f-area-min').value) || '';
    state.areaMax = ($('f-area-max') && $('f-area-max').value) || '';
    state.landMin = ($('f-land-min') && $('f-land-min').value) || '';
    state.landMax = ($('f-land-max') && $('f-land-max').value) || '';
    state.floorsMin = ($('f-floors-min') && $('f-floors-min').value) || '';
    state.floorsMax = ($('f-floors-max') && $('f-floors-max').value) || '';
    state.yearMin = ($('f-year-min') && $('f-year-min').value) || '';
    state.yearMax = ($('f-year-max') && $('f-year-max').value) || '';
    state.proposalOnly = !!($('f-proposal') && $('f-proposal').checked);
    state.activityOnly = !!($('f-activity') && $('f-activity').checked);
    const qClear = $('f-query-clear');
    if (qClear) qClear.classList.toggle('hidden', !state.query);
    if (qClear) qClear.classList.toggle('flex', !!state.query);
  };

  // ── 결과 계산 ───────────────────────────────────────────────────
  const getMergedAll = () => {
    if (state.allMerged && state.allMergedEpoch === state.loadEpoch) return state.allMerged;
    const merged = [];
    state.index.districts.forEach((d) => {
      const e = state.loaded.get(d.name);
      if (e && e.items) {
        for (let i = 0; i < e.items.length; i++) merged.push(e.items[i]);
      }
    });
    state.allMerged = merged;
    state.allMergedEpoch = state.loadEpoch;
    return merged;
  };

  const computeResults = () => {
    if (!state.index) {
      return { items: [], totalSource: 0, loading: false, loadingLabel: '', error: state.indexError, progress: null, idleAll: false };
    }
    const filters = {
      query: state.query,
      purpose: state.purpose,
      areaMin: areaInputToSqm(state.areaMin),
      areaMax: areaInputToSqm(state.areaMax),
      landMin: Number(state.landMin) > 0 ? Number(state.landMin) : 0,
      landMax: Number(state.landMax) > 0 ? Number(state.landMax) : 0,
      floorsMin: Number(state.floorsMin) > 0 ? Number(state.floorsMin) : 0,
      floorsMax: Number(state.floorsMax) > 0 ? Number(state.floorsMax) : 0,
      yearMin: Number(state.yearMin) > 0 ? Number(state.yearMin) : 0,
      yearMax: Number(state.yearMax) > 0 ? Number(state.yearMax) : 0,
      proposalOnly: state.proposalOnly,
      activityOnly: state.activityOnly,
      activitiesByKey: state.activitiesByKey
    };
    const cacheKey = JSON.stringify([
      state.district, filters, state.loadEpoch, state.activitiesVersion
    ]);
    if (state.resultsCache && state.resultsCache.key === cacheKey) return state.resultsCache.value;

    let source = [];
    let loading = false;
    let loadingLabel = '';
    let error = '';
    let idleAll = false;
    let progress = null;
    let districtTotal = 0;

    if (state.district !== 'ALL') {
      const meta = getDistrictMeta(state.district);
      const entry = state.loaded.get(state.district);
      districtTotal = meta ? meta.count : 0;
      if (!entry || (!entry.items && !entry.error)) {
        loading = true;
        loadingLabel = state.district + ' 데이터를 불러오는 중…' + (meta ? ' (' + fmtBytes(meta.bytes) + ')' : '');
        if (!entry) ensureDistrict(state.district).catch(() => {});
      } else if (entry.error) {
        error = "'" + state.district + "' 데이터를 불러오지 못했습니다: " + entry.error;
      } else {
        source = entry.items;
      }
    } else {
      if (state.allLoading) {
        loading = true;
        progress = { done: state.allDone, total: state.allTotal };
        loadingLabel = '서울 25개 구 데이터를 불러오는 중… ' + state.allDone + ' / ' + state.allTotal + ' 구';
      }
      if (!criteriaActive() && !state.allLoading && !(state.allMerged && state.allMerged.length)) {
        idleAll = true;
      }
      const loadedCount = state.index.districts.filter((d) => {
        const e = state.loaded.get(d.name);
        return e && e.items;
      }).length;
      if (criteriaActive() && loadedCount === 0 && !state.allLoading) {
        loading = true;
        loadingLabel = '서울 25개 구 데이터를 불러오는 중…';
        loadAllDistricts();
      }
      source = getMergedAll();
    }

    const filtered = loading && !source.length && !error ? [] : Core.filterBuildings(source, filters);
    // 정렬은 renderResults 에서 현재 페이지에 보일 만큼만 골라서 한다 (Core.pageBuildings)
    const value = {
      items: filtered,
      totalSource: source.length,
      districtTotal: districtTotal,
      loading: loading,
      loadingLabel: loadingLabel,
      error: error,
      progress: progress,
      idleAll: idleAll
    };
    state.resultsCache = { key: cacheKey, value: value };
    return value;
  };

  // ── 렌더링 ──────────────────────────────────────────────────────
  const scheduleRender = () => {
    const now = Date.now();
    if (state.renderTimer) return;
    // 서울 전체를 불러오는 동안에는 진행률만 자주 그리도록 간격을 둔다 (매 구마다 58만 건을 거르지 않게)
    const wait = state.allLoading ? Math.max(0, 450 - (now - state.lastRenderAt)) : 0;
    state.renderTimer = setTimeout(() => {
      state.renderTimer = null;
      state.lastRenderAt = Date.now();
      renderResults();
    }, wait);
  };

  const renderAuth = () => {
    const elx = $('auth-area');
    if (!elx) return;
    if (state.auth) {
      elx.innerHTML =
        '<span class="text-[11px] text-slate-500 hidden sm:inline" title="Google 계정">' + esc(state.auth.email) + '</span>' +
        '<button type="button" data-action="logout" class="px-3 py-2 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200">로그아웃</button>';
    } else {
      elx.innerHTML =
        '<button type="button" data-action="login" class="px-3 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark disabled:opacity-50"' +
        (state.loggingIn ? ' disabled' : '') + '>' + (state.loggingIn ? '로그인 중…' : 'Google 로그인') + '</button>';
    }
  };

  const canLoginBox = (extra) => {
    const clientId = ((state.driveCfg && state.driveCfg.clientId) || '').trim();
    if (clientId) {
      return '<button type="button" data-action="login" class="px-3.5 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark whitespace-nowrap">Google 로그인</button>';
    }
    return '<div class="flex flex-wrap items-center gap-1.5">' +
      '<input data-role="client-id" type="text" placeholder="Google OAuth 클라이언트 ID" value="" class="w-64 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40" />' +
      '<button type="button" data-action="save-client-id" class="px-3 py-2 bg-slate-800 text-white text-xs font-bold rounded-lg hover:bg-slate-700 whitespace-nowrap">ID 저장</button>' +
      '<button type="button" data-action="login" class="px-3 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark whitespace-nowrap">Google 로그인</button>' +
      '</div>' + (extra || '');
  };

  const renderNotice = () => {
    const elx = $('activity-notice');
    if (!elx) return;
    if (state.auth) {
      const n = state.activities.length;
      if (state.activitiesLoading && !state.activitiesLoaded) {
        elx.innerHTML = '<div class="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-[12px] text-slate-500">활동 기록을 불러오는 중…</div>';
        return;
      }
      if (state.activitiesError) {
        elx.innerHTML = '<div class="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[12px] text-rose-700 flex flex-wrap items-center justify-between gap-2">' +
          '<span>' + esc(state.activitiesError) + '</span>' +
          '<button type="button" data-action="reload-activities" class="px-2.5 py-1.5 bg-white border border-rose-200 rounded-lg font-bold text-rose-700 hover:bg-rose-100">다시 불러오기</button></div>';
        return;
      }
      elx.innerHTML = '<div class="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-[12px] text-slate-500 flex flex-wrap items-center justify-between gap-2">' +
        '<span><b class="text-slate-700">' + esc(state.auth.email) + '</b> 로 연결됨 · 활동 기록 <b class="text-fastfive-main tabular-nums">' + esc(n.toLocaleString('ko-KR')) + '건</b> · 공유드라이브 <code class="text-[11px] text-slate-400">영업활동/활동기록.json</code></span>' +
        '<button type="button" data-action="reload-activities" class="px-2.5 py-1.5 bg-slate-100 rounded-lg font-bold text-slate-600 hover:bg-slate-200">새로고침</button></div>';
      return;
    }
    elx.innerHTML = '<div class="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-3">' +
      '<div class="flex-1 min-w-[230px] text-[12px] text-slate-600 leading-relaxed">' +
        '<b class="text-slate-800">활동 기록(통화·미팅·제안서·메모)은 Google 드라이브에 저장됩니다.</b><br>' +
        '회사 계정(@fastfive.co.kr)으로 로그인하면 건물별 활동 타임라인과 제안서 발송 표시가 나타납니다.' +
      '</div>' + canLoginBox() + '</div>';
  };

  const typeBadgeClass = (type) => {
    if (type === 'call') return 'bg-blue-50 text-blue-700';
    if (type === 'meeting') return 'bg-violet-50 text-violet-700';
    if (type === 'proposal') return 'bg-fastfive-main text-white';
    return 'bg-slate-100 text-slate-600';
  };

  const detailProposalFile = (a) => (a && a.proposalFile && a.proposalFile.fileId) ? a.proposalFile : null;

  const listBadgesHtml = (b, act) => {
    let out = '';
    if (act && act.proposalCount > 0) {
      const canOpen = act.latestProposal && detailProposalFile(act.latestProposal);
      out += '<button type="button" data-action="' + (canOpen ? 'open-proposal' : 'open-detail-key') + '" data-key="' + esc(b.key) + '"' +
        (canOpen ? ' data-actid="' + esc(act.latestProposal.id) + '"' : '') +
        ' class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-fastfive-main text-white text-[10px] font-extrabold hover:bg-fastfive-dark whitespace-nowrap" title="' + (canOpen ? '제안서 열기' : '제안서 활동 보기') + '">' +
        '제안서 발송' + (act.proposalCount > 1 ? ' ' + act.proposalCount : '') + '</button>';
    }
    if (act && act.count > 0) {
      out += '<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-fastfive-bg text-fastfive-main text-[10px] font-extrabold whitespace-nowrap">활동 ' + act.count + '</span>';
    }
    return out;
  };

  const rowHtml = (b, idx) => {
    const act = state.activitiesByKey.get(b.key);
    const badges = listBadgesHtml(b, act);
    const mng = managedByKey(b.key);
    const mngBadge = mng ? '<span data-testid="row-managed" class="px-1.5 py-0.5 rounded border text-[10px] font-extrabold ' + esc(Core.workModeMeta(mng.workMode).badge) + '">' + esc(mng.workMode || '') + '</span>' : '';
    const mngBtn = mng
      ? '<button type="button" data-action="edit-managed" data-id="' + esc(mng.id || '') + '" class="px-2 py-1 bg-fastfive-bg text-fastfive-main text-[10.5px] font-extrabold rounded-md hover:bg-fastfive-main/15 whitespace-nowrap">물건 관리</button>'
      : '<button type="button" data-action="open-manage-key" data-key="' + esc(b.key) + '" class="px-2 py-1 bg-white border border-fastfive-main/40 text-fastfive-main text-[10.5px] font-extrabold rounded-md hover:bg-fastfive-bg whitespace-nowrap">+ 물건 등록</button>';
    return '<div class="px-3 py-2.5 border-b border-slate-100 hover:bg-slate-50/80 cursor-pointer flex flex-col gap-2" data-action="open-detail" data-idx="' + idx + '" data-key="' + esc(b.key) + '">' +
      '<div class="flex-1 min-w-0">' +
        '<div class="flex flex-wrap items-center gap-1.5">' +
          '<span class="text-[14px] font-extrabold text-slate-900 break-all">' + esc(b.name || '(건물명 없음)') + '</span>' +
          badges + mngBadge +
          (b.bldDong ? '<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">' + esc(b.bldDong) + '</span>' : '') +
          mngBtn +
        '</div>' +
        '<div class="text-[12px] text-slate-600 mt-0.5 break-words">' + esc(b.road || b.jibun || '-') + '</div>' +
        (b.road && b.jibun ? '<div class="text-[11px] text-slate-400 break-words">지번 ' + esc(b.jibun) + '</div>' : '') +
        '<div class="text-[11px] text-slate-400 mt-0.5">' + esc(b.district) + ' · ' + esc(b.dong) + (b.use ? ' · ' + esc(b.use) : '') + '</div>' +
      '</div>' +
      '<div class="grid grid-cols-3 gap-2 shrink-0 w-full">' +
        '<div><div class="text-[10px] text-slate-400 font-bold">연면적</div>' +
          '<div class="text-[13px] font-extrabold text-fastfive-main tabular-nums">' + esc(Core.formatNumber(b.totArea, 1)) + '㎡</div>' +
          '<div class="text-[10px] text-slate-400 tabular-nums">' + esc(Core.formatNumber(Core.sqmToPyung(b.totArea), 1)) + '평</div></div>' +
        '<div><div class="text-[10px] text-slate-400 font-bold">층수</div>' +
          '<div class="text-[13px] font-bold text-slate-700 tabular-nums">지상 ' + esc(b.floorsAbove) + '</div>' +
          '<div class="text-[10px] text-slate-400 tabular-nums">' + (b.floorsBelow ? '지하 ' + esc(b.floorsBelow) : '&nbsp;') + '</div></div>' +
        '<div><div class="text-[10px] text-slate-400 font-bold">사용승인</div>' +
          '<div class="text-[13px] font-bold text-slate-700 tabular-nums">' + esc(b.approved ? b.approved.slice(0, 7) : '-') + '</div>' +
          '<div class="text-[10px] text-slate-400 tabular-nums">' + (b.height ? '높이 ' + esc(b.height) + 'm' : '&nbsp;') + '</div></div>' +
      '</div>' +
    '</div>';
  };

  const renderResults = () => {
    const head = $('results-head');
    const listEl = $('results-list');
    const pagEl = $('pagination');
    if (!head || !listEl || !pagEl) return;

    if (!state.index) {
      head.innerHTML = '<span class="font-bold text-slate-700">건축물대장 데이터 목록을 불러오는 중…</span>';
      listEl.innerHTML = state.indexError
        ? '<div class="px-5 py-10 text-center text-[13px] text-rose-600">' + esc(state.indexError) + '</div>'
        : '<div class="px-5 py-12 text-center text-[13px] text-slate-400">잠시만 기다려 주세요…</div>';
      pagEl.innerHTML = '';
      return;
    }

    const res = computeResults();
    const pageInfo = (typeof Core.pageBuildings === 'function')
      ? Core.pageBuildings(res.items, state.sort, state.page, PAGE_SIZE)
      : Core.paginate(Core.sortBuildings(res.items, state.sort), state.page, PAGE_SIZE);
    state.page = pageInfo.page;
    state.pageItems = pageInfo.items;

    state.lastResultTotal = pageInfo.total;
    if (state.mapApi && state.tab === 'search') {
      pageInfo.items.forEach((b) => applyCachedCoordsTo(b));
      state.mapApi.setLegend([{ label: '제안서 발송', color: '#10543D' }, { label: '활동 있음', color: '#2563EB' }, { label: '일반', color: '#1B8C66' }]);
      if (typeof state.mapApi.setFfToggle === 'function') state.mapApi.setFfToggle(null); // 검색 탭에는 FF지점 스위치 없음
      state.mapApi.setBadges(state.activitiesByKey);
      state.mapApi.setBuildings(pageInfo.items, { totalMatched: pageInfo.total });
      const geoPageKey = [state.district, state.page, state.sort, pageInfo.total, pageInfo.items.length ? pageInfo.items[0].key : ''].join('|');
      if (state.geo.lastSearchKey !== geoPageKey) {
        state.geo.lastSearchKey = geoPageKey;
        state.geo.fitPending = true;
        cancelGeocodeScope('search');
      }
      enqueueGeocode(pageInfo.items, 'search');
      pumpGeoQueue();
      renderGeoStatus();
      maybeFit();
    }

    // 머리말
    const left = [];
    left.push('<span class="font-extrabold text-slate-800">' + (state.district === 'ALL' ? '서울 전체' : esc(state.district)) + '</span>');
    if (res.loading && res.progress) {
      left.push('<span class="text-fastfive-main font-bold">' + esc(res.loadingLabel) + '</span>');
    } else if (!res.loading && !res.error && !res.idleAll) {
      left.push('<span>검색·필터 결과 <b class="text-slate-800 tabular-nums">' + esc(pageInfo.total.toLocaleString('ko-KR')) + '건</b>' +
        (state.district !== 'ALL' && res.districtTotal ? ' / 구 전체 ' + esc(res.districtTotal.toLocaleString('ko-KR')) + '건' : '') + '</span>');
      if (pageInfo.total > 0) left.push('<span>페이지 <b class="text-slate-700 tabular-nums">' + pageInfo.page + '</b> / ' + pageInfo.pages + '</span>');
      if (state.sort && state.sort !== 'areaDesc') left.push('<span class="text-slate-400">정렬: ' + esc((Core.SORT_OPTIONS.find((o) => o.key === state.sort) || {}).label || state.sort) + '</span>');
    } else if (res.loading && res.loadingLabel && !res.progress) {
      left.push('<span class="text-fastfive-main font-bold">' + esc(res.loadingLabel) + '</span>');
    }
    head.innerHTML = left.join('<span class="text-slate-300">·</span>');

    // 목록
    if (res.error) {
      listEl.innerHTML = '<div class="px-5 py-10 text-center">' +
        '<div class="text-[13px] text-rose-600 font-bold">' + esc(res.error) + '</div>' +
        '<button type="button" data-action="retry-district" class="mt-3 px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200">다시 시도</button></div>';
      pagEl.innerHTML = '';
      return;
    }
    if (res.idleAll) {
      if (state.mapApi && state.tab === 'search') { state.mapApi.setBuildings([], { totalMatched: 0 }); renderGeoStatus(); }
      listEl.innerHTML = '<div class="px-5 py-12 text-center">' +
        '<div class="text-[14px] font-extrabold text-slate-800">구를 선택하거나 검색어·조건을 입력해 주세요</div>' +
        '<div class="mt-1.5 text-[12px] text-slate-500 leading-relaxed max-w-xl mx-auto">' +
          '구를 고르면 그 구의 건축물대장만 불러옵니다. 서울 전체를 한 번에 불러오면 데이터가 커서(약 50MB) 시간이 걸리므로,<br>' +
          '검색어에 구·동 이름(예: 강남구, 역삼동)을 넣으면 해당 구만 바로 불러옵니다.' +
        '</div>' +
        '<button type="button" data-action="load-all" class="mt-4 px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark">서울 전체 불러오기</button>' +
        '</div>';
      pagEl.innerHTML = '';
      return;
    }
    if (res.loading && pageInfo.total === 0) {
      listEl.innerHTML = '<div class="px-5 py-12 text-center text-[13px] text-slate-400">' + esc(res.loadingLabel || '불러오는 중…') + '</div>';
      pagEl.innerHTML = '';
      return;
    }
    if (pageInfo.total === 0) {
      listEl.innerHTML = '<div class="px-5 py-12 text-center">' +
        '<div class="text-[14px] font-extrabold text-slate-800">조건에 맞는 건물이 없습니다</div>' +
        '<div class="mt-1 text-[12px] text-slate-500">검색어나 필터를 조금 넓혀 보세요.</div>' +
        '<button type="button" data-action="reset-filters" class="mt-3 px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200">필터 초기화</button></div>';
      pagEl.innerHTML = '';
      return;
    }

    let html = '';
    for (let i = 0; i < pageInfo.items.length; i++) {
      html += rowHtml(pageInfo.items[i], i);
    }
    if (res.loading && res.progress) {
      html += '<div class="px-5 py-3 text-center text-[12px] text-slate-400">' + esc(res.loadingLabel) + '</div>';
    }
    listEl.innerHTML = html;

    // 페이지네이션
    if (pageInfo.pages <= 1) {
      pagEl.innerHTML = '';
    } else {
      const nums = [];
      const add = (n) => { if (n >= 1 && n <= pageInfo.pages && nums.indexOf(n) < 0) nums.push(n); };
      add(1);
      for (let n = Math.max(2, pageInfo.page - 2); n <= Math.min(pageInfo.pages - 1, pageInfo.page + 2); n++) add(n);
      add(pageInfo.pages);
      nums.sort((a, b) => a - b);
      const parts = [];
      parts.push('<button type="button" data-action="page" data-page="' + Math.max(1, pageInfo.page - 1) + '" class="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 ' + (pageInfo.page <= 1 ? 'text-slate-300 bg-slate-50 cursor-default' : 'text-slate-600 bg-white hover:bg-slate-100') + '"' + (pageInfo.page <= 1 ? ' disabled' : '') + '>이전</button>');
      let prev = 0;
      nums.forEach((n) => {
        if (prev && n - prev > 1) parts.push('<span class="px-1 text-slate-400 text-xs">…</span>');
        parts.push('<button type="button" data-action="page" data-page="' + n + '" class="px-3 py-1.5 text-xs font-bold rounded-lg border tabular-nums ' + (n === pageInfo.page ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100') + '">' + n + '</button>');
        prev = n;
      });
      parts.push('<button type="button" data-action="page" data-page="' + Math.min(pageInfo.pages, pageInfo.page + 1) + '" class="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 ' + (pageInfo.page >= pageInfo.pages ? 'text-slate-300 bg-slate-50 cursor-default' : 'text-slate-600 bg-white hover:bg-slate-100') + '"' + (pageInfo.page >= pageInfo.pages ? ' disabled' : '') + '>다음</button>');
      pagEl.innerHTML = parts.join('');
    }
  };

  // ── VC매물(등록 목록) 렌더 ───────────────────────────────────
  const filteredManaged = () => {
    const tokens = String(state.managed.query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = state.managed.items.filter((m) => {
      if (!m) return false;
      if (state.managed.district !== 'ALL' && m.district !== state.managed.district) return false;
      if (state.managed.grade && m.grade !== state.managed.grade) return false;
      if (state.managed.workMode && m.workMode !== state.managed.workMode) return false;
      if (tokens.length) {
        const b = managedToBuilding(m);
        const hay = [m.name, b.name, b.address, m.jibun, m.dong, m.manager, m.managerEmail, m.note, m.grade, m.workMode].filter(Boolean).join(' ').toLowerCase();
        if (!tokens.every((t) => hay.indexOf(t) >= 0)) return false;
      }
      return true;
    });
    const sort = state.managed.sort || 'updatedDesc';
    list.sort((a, b) => {
      if (sort === 'name') return String(a.name || '').localeCompare(String(b.name || ''), 'ko');
      if (sort === 'areaDesc') return (Number((b.snapshot || {}).totArea) || 0) - (Number((a.snapshot || {}).totArea) || 0);
      if (sort === 'mode') {
        const ia = Core.WORK_MODE_KEYS.indexOf(a.workMode);
        const ib = Core.WORK_MODE_KEYS.indexOf(b.workMode);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      }
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  };

  const managedProposalFile = (m) => {
    if (m && m.proposalFile && m.proposalFile.fileId) return m.proposalFile;
    const sum = m ? state.activitiesByKey.get(m.buildingKey) : null;
    const act = sum && sum.latestProposal;
    return (act && detailProposalFile(act)) ? act.proposalFile : null;
  };

  // 제안서가 나간 물건 — 연결된 제안서 파일이 있거나 활동에 제안서 기록(발송)이 있으면 true
  const managedProposalSent = (m) => {
    if (!m) return false;
    if (m.proposalFile && m.proposalFile.fileId) return true;
    const sum = m.buildingKey ? state.activitiesByKey.get(m.buildingKey) : null;
    return !!(sum && sum.proposalCount > 0);
  };

  const managedMapItem = (m) => {
    if (!m) return null;
    const b = managedToBuilding(m);
    const wm = Core.workModeMeta(m.workMode);
    return {
      key: b.key, name: m.name || b.name || '', address: b.address || '',
      road: b.road, jibun: b.jibun, district: b.district,
      lat: m.lat, lng: m.lng, mapLabel: wm.short, mapColor: wm.color, mapProposal: managedProposalSent(m), _managedId: m.id || ''
    };
  };
  const managedMapItems = (list) => {
    const arr = Array.isArray(list) ? list : state.managed.items;
    return arr.map((m) => managedMapItem(m)).filter(Boolean);
  };
  // 캐시된 좌표를 모든 등록 물건에 적용 (지도는 필터와 무관하게 등록 물건 전부를 표시)
  const applyCachedCoordsToManaged = () => {
    const newlyLocated = [];
    state.managed.items.forEach((m) => {
      if (!m || (m.lat != null && m.lng != null)) return;
      const b = managedToBuilding(m);
      if (applyCachedCoordsTo(b)) { m.lat = b.lat; m.lng = b.lng; newlyLocated.push(m); }
    });
    if (newlyLocated.length) queueManagedCoordSave(newlyLocated);
  };

  // ── FF지점(패스트파이브 지점) 카테고리 ──────────────────────────
  const branchQuery = (b) => {
    if (!b || !b.address) return null;
    try { return Core.normalizeBranchAddress(b.address); } catch (e) { return null; }
  };
  const branchDistrict = (b) => {
    const m = String((b && b.address) || '').match(/([가-힣]+[구군])/);
    return m ? m[1] : '';
  };
  // 주소 비교 키 — VC매물과 FF지점이 같은 자리(같은 주소)면 지도에서 지점 하나로 합쳐 표시한다
  const addressKeyOfQuery = (q) => {
    const inp = q && q.query ? q : null;
    return inp ? Core.normalizeAddressKey(inp.query) : '';
  };
  const managedAddressKey = (m) => {
    if (!m) return '';
    try { return addressKeyOfQuery(Core.geocodeQueryFor(managedToBuilding(m))); } catch (e) { return ''; }
  };
  // VC매물과 같은 주소인 FF지점 찾기 (없으면 null)
  const ffBranchForManaged = (m) => {
    const k = managedAddressKey(m);
    if (!k) return null;
    const list = state.ff.branches || [];
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] && list[i].addressKey === k) return list[i];
    }
    return null;
  };
  const loadFfBranches = async () => {
    try {
      const res = await fetch(LEADS_BASE + '/ff-branches.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const list = Array.isArray(json) ? json : (Array.isArray(json && json.branches) ? json.branches : []);
      state.ff.branches = list.filter((b) => b && b.name).map((b, i) => {
        const q = branchQuery(b);
        const addressKey = addressKeyOfQuery(q);
        const cached = q ? state.ff.cache[q.query] : null;
        let lat = Number(b.lat), lng = Number(b.lng);
        if (!(isFinite(lat) && isFinite(lng) && lat && lng)) {
          if (Array.isArray(cached) && cached.length === 2) { lat = Number(cached[0]); lng = Number(cached[1]); }
          else { lat = null; lng = null; }
        }
        return {
          id: 'ff_' + i, name: String(b.name), address: String(b.address || ''),
          addressKey: addressKey, lat: lat, lng: lng, _idx: i
        };
      });
      state.ff.loaded = true;
      state.ff.error = '';
    } catch (err) {
      state.ff.loaded = true;
      state.ff.error = 'FF지점 목록을 불러오지 못했습니다: ' + errorText(err);
      state.ff.branches = [];
    }
    if (state.tab !== 'search') renderManaged();
  };
  // ── 상업용건물 매매 실거래 레이어 ──────────────────────────────
  // 첫 화면(지도·목록·구 목록)이 그려진 뒤 유휴 시간에 실거래 데이터를 따로 불러온다 —
  // 2.3MB JSON 다운로드·파싱이 초기 표시를 막지 않도록. (HTTP 캐시 사용: GitHub Pages max-age=600)
  const scheduleNrgLoad = () => {
    if (state.nrg.loading || state.nrg.loaded) return;
    const run = () => {
      if (!state.nrg.loading && !state.nrg.loaded) loadNrgDeals();
    };
    if (typeof window.requestIdleCallback === 'function') {
      try { window.requestIdleCallback(run, { timeout: 800 }); return; } catch (e) {}
    }
    setTimeout(run, 60);
  };
  const loadNrgDeals = async () => {
    if (state.nrg.loading || state.nrg.loaded) return;
    state.nrg.loading = true;
    try {
      const res = await fetch(LEADS_BASE + '/nrg-deals.json');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const parsed = Core.parseNrgFile(json);
      if (!parsed.meta || !parsed.deals.length) throw new Error('실거래 데이터 형식이 올바르지 않습니다.');
      state.nrg.deals = parsed.deals;
      state.nrg.meta = parsed.meta;
      state.nrg.loaded = true;
      state.nrg.error = '';
    } catch (err) {
      state.nrg.error = '상업용건물 실거래를 불러오지 못했습니다: ' + errorText(err);
      state.nrg.deals = [];
      state.nrg.meta = null;
    }
    state.nrg.loading = false;
    syncNrgLayer();
  };
  const syncNrgLayer = () => {
    if (!state.mapApi) return;
    const visible = !state.nrg.hidden;
    if (typeof state.mapApi.setDealToggle === 'function') {
      state.mapApi.setDealToggle(state.nrg.error ? null : { on: visible });
    }
    if (typeof state.mapApi.setDeals === 'function') {
      state.mapApi.setDeals(state.nrg.deals, { visible: visible, meta: state.nrg.meta });
    }
  };
  const onToggleNrg = () => {
    state.nrg.hidden = !state.nrg.hidden;
    try { localStorage.setItem('fastfive_nrg_hidden', state.nrg.hidden ? '1' : '0'); } catch (e) {}
    saveUserPrefs();
    syncNrgLayer();
  };

  const filteredBranches = () => {
    const tokens = String(state.managed.query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    return state.ff.branches.filter((b) => {
      if (!b) return false;
      if (state.managed.district !== 'ALL' && state.managed.district && branchDistrict(b) !== state.managed.district) return false;
      if (tokens.length) {
        const hay = [b.name, b.address].filter(Boolean).join(' ').toLowerCase();
        if (!tokens.every((t) => hay.indexOf(t) >= 0)) return false;
      }
      return true;
    });
  };
  const branchMapItem = (b) => {
    if (!b) return null;
    return {
      key: b.id, name: b.name, address: b.address, road: '', jibun: '', district: branchDistrict(b),
      lat: b.lat, lng: b.lng, mapLabel: 'FF', mapColor: FF_BRANCH_COLOR, mapKind: 'branch', _ffId: b.id
    };
  };
  const branchMapItems = (list) => (Array.isArray(list) ? list : filteredBranches()).map((b) => branchMapItem(b)).filter(Boolean);
  const enqueueFfGeocode = () => {
    if (state.ff.disabled) return;
    state.ff.branches.forEach((b) => {
      if (!b || (b.lat != null && b.lng != null)) return;
      if (state.ff.pending[b.id] || state.ff.failed[b.id]) return;
      const inp = branchQuery(b);
      if (!inp) { state.ff.failed[b.id] = true; return; }
      if (state.ff.cache[inp.query]) {
        const c = state.ff.cache[inp.query];
        if (Array.isArray(c) && c.length === 2) { b.lat = Number(c[0]); b.lng = Number(c[1]); return; }
      }
      state.ff.pending[b.id] = true;
      state.ff.queue.push({ id: b.id, input: inp });
    });
  };
  const pumpFfGeoQueue = () => {
    if (state.ff.disabled) { renderGeoStatus(); return; }
    while (state.ff.active < GEO_CONCURRENCY && state.ff.queue.length) {
      const job = state.ff.queue.shift();
      state.ff.active++;
      let resolved = false;
      geocodeOne(job.input).then((coords) => {
        state.ff.cache[job.input.query] = [coords.lat, coords.lng];
        state.ff.errors = 0;
        writeFfGeoCacheSoon();
        const b = state.ff.branches.find((x) => x && x.id === job.id);
        if (b) { b.lat = coords.lat; b.lng = coords.lng; }
        delete state.ff.pending[job.id];
        delete state.ff.failed[job.id];
        resolved = true;
      }).catch(() => {
        delete state.ff.pending[job.id];
        state.ff.failed[job.id] = true;
        state.ff.errors = (state.ff.errors || 0) + 1;
        if (state.ff.errors >= 2) {
          state.ff.disabled = true;
          state.ff.queue.forEach((j) => { delete state.ff.pending[j.id]; state.ff.failed[j.id] = true; });
          state.ff.queue = [];
        }
      }).then(() => {
        state.ff.active = Math.max(0, state.ff.active - 1);
        renderGeoStatus();
        if (resolved && state.tab !== 'search') scheduleManagedRender();
        pumpFfGeoQueue();
      });
    }
    renderGeoStatus();
  };
  const managedLegend = () => {
    const items = [{ key: 'ALL', label: '전체', color: '#0F172A', active: !state.managed.workMode && !state.managed.ffOnly, clickable: true }];
    Core.WORK_MODES.forEach((w) => {
      items.push({ key: w.key, label: w.key, color: w.color, active: !state.managed.ffOnly && state.managed.workMode === w.key, clickable: true });
    });
    items.push({ key: 'FF', label: 'FF지점', color: FF_BRANCH_COLOR, active: !!state.managed.ffOnly, clickable: true });
    items.push({ key: 'PROPOSAL', label: '제안 배지 = 제안서 발송', color: '#10543D', clickable: false });
    return items;
  };

  const imageThumbHtml = (m, im) => {
    const url = im && im.fileId ? state.managed.imageUrls[im.fileId] : '';
    const isCover = !!(im && (im.isCover || im.role === 'highlight'));
    const coverBadge = isCover ? '<span class="absolute left-1 top-1 px-1.5 py-0.5 rounded bg-fastfive-main text-white text-[9px] font-extrabold">대표</span>' : '';
    const catBadge = (im && im.category) ? '<span class="absolute left-1 bottom-1 px-1.5 py-0.5 rounded bg-slate-900/70 text-white text-[9px] font-bold" data-testid="managed-thumb-category">' + esc(im.category) + '</span>' : '';
    return '<div class="relative shrink-0 w-20 h-14 rounded-lg overflow-hidden bg-slate-100 border border-slate-200" data-testid="managed-thumb">' +
      (url ? '<img src="' + esc(url) + '" alt="" class="w-full h-full object-cover" />'
           : '<div class="w-full h-full flex items-center justify-center text-[9px] text-slate-400">' + (isCover ? '대표' : '이미지') + '</div>') +
      coverBadge + catBadge +
      '</div>';
  };

  const managedCardHtml = (m) => {
    const b = managedToBuilding(m);
    const wm = Core.workModeMeta(m.workMode);
    const act = state.activitiesByKey.get(m.buildingKey);
    const pf = managedProposalFile(m);
    const imgs = Array.isArray(m.images) ? m.images.filter((im) => im && im.fileId) : [];
    const hi = imgs.find((im) => im.isCover || im.role === 'highlight') || imgs[0] || null;
    const hiUrl = hi ? (state.managed.imageUrls[hi.fileId] || '') : '';
    const selected = !!(state.managed.selectedId && state.managed.selectedId === (m.id || ''));
    const preview = hiUrl
      ? '<img src="' + esc(hiUrl) + '" alt="" class="w-full h-full object-cover" data-testid="managed-highlight" />'
      : '<div class="w-full h-full flex flex-col items-center justify-center gap-0.5 px-1 text-center">' +
          '<div class="text-[11px] font-extrabold text-fastfive-main/60 line-clamp-2">' + esc(m.name || '물건') + '</div>' +
          '<div class="text-[9px] text-slate-400">대표 이미지 없음</div></div>';
    const gradeBadge = m.grade
      ? '<span data-testid="managed-grade" class="px-1.5 py-0.5 rounded border text-[10px] font-extrabold ' + (Core.GRADE_BADGES[m.grade] || 'bg-slate-100 text-slate-600 border-slate-200') + '">등급 ' + esc(m.grade) + '</span>'
      : '';
    const ffBranch = ffBranchForManaged(m);
    const branchBadge = ffBranch
      ? '<span data-testid="managed-branch-merged" title="FF지점과 같은 자리 — 지도에는 지점으로 표시됩니다" class="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-extrabold">FF지점</span>'
      : '';
    const modeBadge = '<span data-testid="managed-mode" class="px-1.5 py-0.5 rounded border text-[10px] font-extrabold ' + esc(wm.badge) + '">' + esc(m.workMode || wm.key) + '</span>';
    const proposalBadge = pf
      ? '<span data-testid="managed-proposal-badge" class="px-1.5 py-0.5 rounded bg-fastfive-main text-white text-[10px] font-extrabold">제안서</span>'
      : '';
    const proposalSentBadge = (act && act.proposalCount > 0)
      ? '<span data-testid="managed-proposal-sent" class="px-1.5 py-0.5 rounded bg-fastfive-main/10 text-fastfive-main border border-fastfive-main/30 text-[10px] font-extrabold">제안서 발송</span>'
      : '';
    const actBadge = act && act.count ? '<span class="px-1.5 py-0.5 rounded bg-fastfive-bg text-fastfive-main text-[10px] font-extrabold">활동 ' + act.count + '</span>' : '';
    const proposalBtn = pf
      ? '<button type="button" data-action="open-managed-proposal" data-id="' + esc(m.id || '') + '" data-testid="managed-proposal-btn" class="px-2.5 py-1.5 bg-fastfive-main text-white text-[11px] font-bold rounded-lg hover:bg-fastfive-dark whitespace-nowrap">사업성검토</button>'
      : '<button type="button" data-action="open-managed-proposal" data-id="' + esc(m.id || '') + '" data-testid="managed-proposal-btn" data-disabled="true" aria-disabled="true" title="연결된 제안서가 없습니다" class="px-2.5 py-1.5 bg-slate-100 border border-slate-200 text-slate-400 text-[11px] font-bold rounded-lg cursor-not-allowed whitespace-nowrap">사업성검토</button>';
    return '<div class="bg-white rounded-2xl border ' + (selected ? 'border-fastfive-main ring-2 ring-fastfive-main/40 ' : 'border-slate-200 ') + 'shadow-sm overflow-hidden cursor-pointer hover:border-fastfive-light/60 hover:shadow-md transition" data-testid="managed-card" data-action="open-managed" data-id="' + esc(m.id || '') + '" data-selected="' + (selected ? 'true' : 'false') + '">' +
      '<div class="p-3 flex gap-3">' +
        '<div class="w-24 h-24 shrink-0 rounded-xl bg-slate-100 overflow-hidden border border-slate-100">' + preview + '</div>' +
        '<div class="min-w-0 flex-1 space-y-1">' +
          '<div class="flex flex-wrap items-center gap-1.5">' +
            '<span class="text-[14px] font-extrabold text-slate-900 break-all" data-testid="managed-name">' + esc(m.name || '(물건명 없음)') + '</span>' +
            gradeBadge + modeBadge + branchBadge + proposalBadge + proposalSentBadge + actBadge +
          '</div>' +
          '<div class="text-[11.5px] text-slate-600 break-words line-clamp-2">' + esc(b.name || '') + (b.name && b.address ? ' · ' : '') + esc(b.address || '') + '</div>' +
          '<div class="text-[10.5px] text-slate-400 flex flex-wrap gap-x-2">' +
            (m.district ? '<span>' + esc(m.district) + '</span>' : '') +
            '<span class="tabular-nums">연면적 ' + esc(Core.formatNumber(b.totArea, 1)) + '㎡ (' + esc(Core.formatNumber(Core.sqmToPyung(b.totArea), 1)) + '평)</span>' +
            '<span class="tabular-nums">지상 ' + esc(b.floorsAbove) + '층</span>' +
            (b.approved ? '<span class="tabular-nums">' + esc(b.approved.slice(0, 7)) + '</span>' : '') +
          '</div>' +
          (m.manager || m.note ? '<div class="text-[10.5px] text-slate-500 truncate">' + (m.manager ? '담당 ' + esc(m.manager) : '') + (m.note ? (m.manager ? ' · ' : '') + esc(m.note) : '') + '</div>' : '') +
        '</div>' +
      '</div>' +
      (imgs.length ? '<div class="px-3 pb-2"><div class="flex items-center gap-1.5 overflow-x-auto pt-0.5" data-testid="managed-image-strip">' + imgs.map((im) => imageThumbHtml(m, im)).join('') + '</div></div>' : '') +
      '<div class="px-3 py-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">' +
        '<span class="text-[10.5px] text-slate-400">' + (m.updatedAt ? '수정 ' + esc(dateLabel(m.updatedAt)) : '') + '</span>' +
        '<div class="flex items-center gap-1.5">' +
          '<button type="button" data-action="open-managed-detail" data-id="' + esc(m.id || '') + '" class="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-600 text-[11px] font-bold rounded-lg hover:bg-slate-100">상세</button>' +
          proposalBtn +
          '<button type="button" data-action="edit-managed" data-id="' + esc(m.id || '') + '" class="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-600 text-[11px] font-bold rounded-lg hover:bg-slate-100">수정</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  };

  const loadManagedImageUrl = (fileId) => {
    if (!fileId || !state.auth) return;
    if (state.managed.imageUrls[fileId] || state.managed.imagePending[fileId] || state.managed.imageFailed[fileId]) return;
    state.managed.imagePending[fileId] = true;
    driveApi().fetchFileBlob(fileId).then((blob) => {
      const url = URL.createObjectURL(blob);
      state.managed.imageUrls[fileId] = url;
      delete state.managed.imageFailed[fileId];
      renderManaged();
      if (state.detail.building) renderDetail();
    }).catch((err) => {
      if (err && (err.status === 401 || err.code === 'AUTH_EXPIRED')) { handleAuthError(err); return; }
      state.managed.imageFailed[fileId] = true;
    }).then(() => { delete state.managed.imagePending[fileId]; });
  };
  const ensureManagedImagesLoaded = (items) => {
    (Array.isArray(items) ? items : []).forEach((m) => {
      (m && Array.isArray(m.images) ? m.images : []).forEach((im) => { if (im && im.fileId) loadManagedImageUrl(im.fileId); });
    });
  };

  const renderManagedSelects = () => {
    const dsel = $('m-district');
    if (dsel && state.index) {
      const districts = state.index.districts || [];
      dsel.innerHTML = '<option value="ALL">전체 구</option>' + districts.map((d) => '<option value="' + esc(d.name) + '">' + esc(d.name) + '</option>').join('');
      dsel.value = state.managed.district || 'ALL';
    }
    const gsel = $('m-grade');
    if (gsel) {
      gsel.innerHTML = '<option value="">전체 등급</option>' + Core.GRADES.map((g) => '<option value="' + esc(g) + '">' + esc(g) + '</option>').join('');
      gsel.value = state.managed.grade || '';
    }
    const msel = $('m-mode');
    if (msel) {
      msel.innerHTML = '<option value="">전체 작업모드</option>' + Core.WORK_MODES.map((w) => '<option value="' + esc(w.key) + '">' + esc(w.key) + '</option>').join('');
      msel.value = state.managed.workMode || '';
    }
  };

  const branchCardHtml = (b) => {
    const selected = !!(state.managed.selectedBranchId && state.managed.selectedBranchId === b.id);
    const hasCoords = b.lat != null && b.lng != null;
    return '<div class="bg-white rounded-2xl border ' + (selected ? 'border-fastfive-main ring-2 ring-fastfive-main/40 ' : 'border-slate-200 ') +
      'shadow-sm overflow-hidden cursor-pointer hover:border-fastfive-light/60 hover:shadow-md transition" data-testid="ff-branch-card" data-action="select-ff-branch" data-ff-id="' + esc(b.id) + '" data-selected="' + (selected ? 'true' : 'false') + '">' +
      '<div class="p-3 flex items-start gap-2">' +
        '<span class="px-1.5 py-0.5 rounded-md text-white text-[10px] font-black shrink-0" style="background:' + FF_BRANCH_COLOR + '">FF</span>' +
        '<div class="min-w-0 flex-1">' +
          '<div class="text-[13px] font-extrabold text-slate-900 break-all" data-testid="ff-branch-name">' + esc(b.name) + '</div>' +
          '<div class="text-[11.5px] text-slate-600 break-words mt-0.5">' + esc(b.address) + '</div>' +
          '<div class="text-[10px] text-slate-400 mt-0.5" data-testid="ff-branch-coord">' + (hasCoords ? '지도에 표시됨' : (state.ff.disabled ? '좌표를 찾지 못했습니다' : '좌표를 찾는 중…')) + '</div>' +
        '</div>' +
        (hasCoords ? '<button type="button" data-action="select-ff-branch" data-ff-id="' + esc(b.id) + '" class="px-2 py-1 bg-slate-100 text-slate-600 text-[10.5px] font-bold rounded-md hover:bg-slate-200 whitespace-nowrap">지도에서 보기</button>' : '') +
      '</div>' +
    '</div>';
  };

  const syncManagedMap = () => {
    if (state.tab === 'search' || !state.mapApi) return; // 활동로그 탭에서도 VC매물 지도를 유지한다
    const all = state.managed.items;
    applyCachedCoordsToManaged();
    const ffOnly = !!state.managed.ffOnly;
    const ffShown = !state.managed.ffHidden; // FF지점 지도 표시 on/off 스위치
    const mode = state.managed.workMode || '';
    const branchList = filteredBranches();
    let items = [];
    let parts = [];
    if (ffOnly) {
      // 'FF지점' 카테고리: FF지점만 지도·목록에 표시
      const shown = ffShown ? branchList : [];
      items = branchMapItems(shown);
      parts = [{ label: 'FF지점', count: shown.length, unit: '곳' }];
    } else if (mode) {
      // 작업모드 칩: 그 작업모드로 등록된 VC매물만 지도·목록에 표시
      const modeList = all.filter((m) => m && m.workMode === mode);
      items = managedMapItems(modeList);
      parts = [{ label: 'VC매물', count: modeList.length, unit: '건' }];
    } else if (ffShown) {
      // 전체(FF지점 표시 켜짐): FF지점과 같은 주소(지번·도로명)인 VC매물은 지점 마커 하나로 합쳐 표시
      const merged = all.filter((m) => !!ffBranchForManaged(m));
      const shownManaged = merged.length ? all.filter((m) => merged.indexOf(m) < 0) : all;
      items = managedMapItems(shownManaged);
      parts = [{ label: 'VC매물', count: shownManaged.length, unit: '건' }];
      if (state.ff.branches.length || state.ff.error) {
        items = items.concat(branchMapItems(state.ff.branches));
        parts.push({ label: 'FF지점', count: state.ff.branches.length, unit: '곳' });
      }
      if (merged.length) parts.push({ label: '지점 합침', count: merged.length, unit: '건' });
    } else {
      // 전체(FF지점 숨김): 등록 VC매물(좌표 있는 것) 전부
      items = managedMapItems(all);
      parts = [{ label: 'VC매물', count: all.length, unit: '건' }];
    }
    state.mapApi.setLegend(managedLegend());
    if (typeof state.mapApi.setFfToggle === 'function') state.mapApi.setFfToggle({ on: ffShown });
    state.mapApi.setBadges(state.activitiesByKey);
    state.mapApi.setBuildings(items, { totalMatched: items.length, entityLabel: 'VC매물', countParts: parts });
    const sig = items.map((i) => i.key + ':' + ((i.lat != null && i.lng != null) ? '1' : '0')).join(',');
    if (state.managed.mapSig !== sig) {
      state.managed.mapSig = sig;
      state.geo.fitPending = true;
      cancelGeocodeScope('managed');
    }
    enqueueGeocode(all.map(managedToBuilding), 'managed');
    pumpGeoQueue();
    enqueueFfGeocode();
    pumpFfGeoQueue();
    renderGeoStatus();
    maybeFit();
  };

  // 내 물건 | 전체 전환 바 — 건수는 현재 검색·필터가 적용된 목록 기준
  const renderManagedScope = (filteredAll) => {
    const bar = $('managed-scope-bar');
    if (!bar) return;
    const show = !!state.auth && state.managed.loaded && !state.managed.error && !state.managed.ffOnly;
    bar.classList.toggle('hidden', !show);
    bar.classList.toggle('flex', show);
    if (!show) return;
    const list = Array.isArray(filteredAll) ? filteredAll : [];
    const mineCount = list.filter(isMyManaged).length;
    const active = state.managed.scope === 'mine' ? 'mine' : 'all';
    const paint = (scope, count) => {
      const btn = bar.querySelector('[data-scope="' + scope + '"]');
      if (!btn) return;
      const on = active === scope;
      btn.className = 'flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-extrabold ' +
        (on ? 'bg-white text-fastfive-main shadow-sm' : 'text-slate-600 hover:text-slate-800');
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      const c = btn.querySelector('span');
      if (c) c.textContent = String(count);
    };
    paint('mine', mineCount);
    paint('all', list.length);
  };

  const managedGroupHeaderHtml = (label, count, mine) => {
    return '<div class="flex items-center gap-2 px-0.5 pt-1" data-testid="' + (mine ? 'managed-group-mine' : 'managed-group-others') + '">' +
      '<span class="px-2 py-0.5 rounded-md text-[11px] font-extrabold ' + (mine ? 'bg-fastfive-main text-white' : 'bg-slate-100 text-slate-600 border border-slate-200') + '">' + esc(label) + '</span>' +
      '<span class="text-[11px] font-bold text-slate-600 tabular-nums">' + esc(count) + '건</span>' +
      '<span class="h-px flex-1 ' + (mine ? 'bg-fastfive-main/25' : 'bg-slate-200') + '"></span>' +
      '</div>';
  };

  const renderManaged = () => {
    const listEl = $('managed-list');
    const summaryEl = $('managed-summary');
    const countEl = $('managed-count');
    if (!listEl) return;
    if (countEl) countEl.textContent = String(state.managed.loaded ? state.managed.items.length : state.managed.items.length || 0);
    if (state.managed.selectedId && !managedById(state.managed.selectedId)) state.managed.selectedId = '';
    // 'FF지점' 카테고리 필터: FF지점 목록만 표시 (로그인 없이도 표시)
    if (state.managed.ffOnly) {
      renderManagedScope([]);
      const blist = filteredBranches();
      if (state.managed.selectedBranchId && !state.ff.branches.some((b) => b && b.id === state.managed.selectedBranchId)) state.managed.selectedBranchId = '';
      if (summaryEl) {
        summaryEl.textContent = 'FF지점 ' + blist.length + '곳' + (state.ff.branches.length !== blist.length ? ' / 전체 ' + state.ff.branches.length + '곳' : '') +
          (state.ff.error ? ' · ' + state.ff.error : '') + ' · 패스트파이브 공유오피스 지점';
      }
      if (!blist.length) {
        listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center">' +
          '<div class="text-[14px] font-extrabold text-slate-800">' + (!state.ff.loaded ? 'FF지점 목록을 불러오는 중…' : (state.ff.error ? 'FF지점 목록을 불러오지 못했습니다' : (state.ff.branches.length ? '조건에 맞는 FF지점이 없습니다' : 'FF지점이 없습니다'))) + '</div>' +
          '<button type="button" data-action="map-category" data-category="ALL" class="mt-3 px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark">전체 보기</button></div>';
        syncManagedMap();
        return;
      }
      listEl.innerHTML = blist.map((b) => branchCardHtml(b)).join('');
      syncManagedMap();
      return;
    }
    if (!state.auth) {
      renderManagedScope([]);
      if (summaryEl) summaryEl.textContent = 'VC매물은 Google 드라이브에 저장됩니다.';
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4" data-testid="managed-login">' +
        '<div class="text-[13.5px] font-extrabold text-slate-900">VC매물을 보려면 로그인해 주세요</div>' +
        '<div class="mt-1 text-[12px] text-slate-500 leading-relaxed">회사 계정(@fastfive.co.kr)으로 Google 로그인하면 공유드라이브에 저장된 VC매물(등급·작업모드·이미지·활동)을 불러옵니다.</div>' +
        '<div class="mt-3">' + canLoginBox() + '</div>' +
        '<button type="button" data-action="set-tab" data-tab="search" class="mt-3 text-[12px] font-bold text-fastfive-main underline">건축물대장 검색·등록 화면으로</button>' +
        '</div>';
      syncManagedMap();
      return;
    }
    if (!state.managed.loaded && !state.managed.error) {
      renderManagedScope([]);
      if (summaryEl) summaryEl.textContent = 'VC매물을 불러오는 중…';
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center text-[13px] text-slate-400">VC매물을 불러오는 중…</div>';
      return;
    }
    if (state.managed.error) {
      renderManagedScope([]);
      if (summaryEl) summaryEl.textContent = 'VC매물을 불러오지 못했습니다.';
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 text-center">' +
        '<div class="text-[13px] font-bold text-rose-600">' + esc(state.managed.error) + '</div>' +
        '<button type="button" data-action="reload-managed" class="mt-3 px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200">다시 불러오기</button></div>';
      return;
    }
    const filteredAll = filteredManaged();
    renderManagedScope(filteredAll);
    const scope = state.managed.scope === 'mine' ? 'mine' : 'all';
    const mineList = filteredAll.filter((m) => isMyManaged(m));
    const othersList = filteredAll.filter((m) => !isMyManaged(m));
    const list = scope === 'mine' ? mineList : filteredAll;
    if (summaryEl) {
      if (scope === 'mine') {
        summaryEl.textContent = '내 담당 물건 ' + mineList.length + '개' + (filteredAll.length !== mineList.length ? ' / 전체 ' + filteredAll.length + '개' : '') +
          (myDisplayName() ? ' · 담당 ' + myDisplayName() : '');
      } else {
        summaryEl.textContent = 'VC매물 ' + list.length + '개' + (state.managed.items.length !== list.length ? ' / 전체 ' + state.managed.items.length + '개' : '') + ' · Google 드라이브 물건관리/물건목록.json';
      }
    }
    if (!list.length) {
      if (scope === 'mine' && !state.managed.ffOnly && filteredAll.length) {
        const narrowed = !!(String(state.managed.query || '').trim() || state.managed.district !== 'ALL' || state.managed.grade || state.managed.workMode);
        listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center" data-testid="managed-mine-empty">' +
          '<div class="text-[14px] font-extrabold text-slate-800">' + (narrowed ? '조건에 맞는 내 담당 물건이 없습니다' : '내 담당으로 지정된 물건이 없습니다') + '</div>' +
          '<div class="mt-1 text-[12px] text-slate-500 leading-relaxed">' + esc(myDisplayName() || '') + ' 계정(' + esc(myEmail()) + ') 기준입니다.<br>' + (narrowed ? '검색·필터를 넓히거나 전체 보기로 다른 담당 물건을 확인해 보세요.' : '물건 [수정]의 담당자에서 내 이름을 고르면 여기에 먼저 모입니다.') + '</div>' +
          '<button type="button" data-action="set-managed-scope" data-scope="all" class="mt-3 px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark">전체 물건 보기</button></div>';
        syncManagedMap();
        return;
      }
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center">' +
        '<div class="text-[14px] font-extrabold text-slate-800">' + (state.managed.items.length ? '조건에 맞는 물건이 없습니다' : '아직 등록한 물건이 없습니다') + '</div>' +
        '<div class="mt-1 text-[12px] text-slate-500">건축물대장에서 건물을 검색해 VC매물로 등록해 보세요.</div>' +
        '<button type="button" data-action="set-tab" data-tab="search" class="mt-3 px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark">건축물대장에서 VC매물 등록</button></div>';
      syncManagedMap();
      return;
    }
    let listHtml = '';
    if (scope === 'mine') {
      listHtml = list.map((m) => managedCardHtml(m)).join('');
    } else if (!mineList.length) {
      // 내 담당 물건이 없으면 묶음 머리말 없이 그냥 전체 목록
      listHtml = othersList.map((m) => managedCardHtml(m)).join('');
    } else {
      // 전체 보기에도 내 담당 물건을 먼저 묶어 보여준다
      listHtml += managedGroupHeaderHtml('내 담당 물건', mineList.length, true) + mineList.map((m) => managedCardHtml(m)).join('');
      if (othersList.length) {
        listHtml += managedGroupHeaderHtml('그 외 물건', othersList.length, false) + othersList.map((m) => managedCardHtml(m)).join('');
      }
    }
    listEl.innerHTML = listHtml;
    ensureManagedImagesLoaded(list);
    syncManagedMap();
  };

  const renderSummary = () => {
    const elx = $('summary-bar');
    if (!elx) return;
    if (!state.index) { elx.textContent = '건축물대장 데이터를 불러오는 중…'; return; }
    const idx = state.index;
    const gen = idx.generatedAt ? new Date(idx.generatedAt) : null;
    const genLabel = gen && !isNaN(gen.getTime()) ? (gen.getFullYear() + '-' + String(gen.getMonth() + 1).padStart(2, '0') + '-' + String(gen.getDate()).padStart(2, '0')) : '';
    const mng = state.managed.loaded ? 'VC매물 <b class="text-slate-700 tabular-nums">' + esc(state.managed.items.length) + '</b>개 · ' : '';
    elx.innerHTML = mng + '서울 건축물대장 표제부 <b class="text-slate-700 tabular-nums">' + esc((idx.totalCount || 0).toLocaleString('ko-KR')) + '건</b> · ' +
      esc(idx.districtCount || (idx.districts || []).length) + '개 구 · ' + esc(fmtBytes(idx.totalBytes)) +
      (genLabel ? ' · 수집일 ' + esc(genLabel) : '') +
      ' · 출처: 국토교통부 건축물대장(건축HUB) 표제부';
  };

  // ── 활동로그 탭 — 공유드라이브의 전체 활동 기록 ──────────────────
  const activityBuildingName = (a) => {
    if (!a) return '';
    const m = a.buildingKey ? managedByKey(a.buildingKey) : null;
    return (m && m.name) || a.buildingName || a.address || '(물건명 없음)';
  };

  const activityRowHtml = (a) => {
    const pf = detailProposalFile(a);
    const key = a.buildingKey || '';
    const who = Core.activityUserName(a);
    const name = activityBuildingName(a);
    const dateTime = Core.activityDateTimeLabel(a);
    return '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 space-y-1.5 cursor-pointer hover:border-fastfive-light/60 hover:shadow-md transition" data-testid="activity-card" data-action="open-activity-building" data-key="' + esc(key) + '" data-actid="' + esc(a.id || '') + '" data-type="' + esc(a.type || '') + '">' +
      '<div class="flex flex-wrap items-center gap-1.5">' +
        '<span class="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-extrabold tabular-nums" data-testid="activity-datetime">' + esc(dateTime) + '</span>' +
        '<span class="px-2 py-0.5 rounded-md text-[11px] font-bold ' + typeBadgeClass(a.type) + '" data-testid="activity-type">' + esc(Core.activityTypeLabel(a.type)) + '</span>' +
        (a.createdAt ? '<span class="ml-auto text-[10.5px] text-slate-500 tabular-nums">입력 ' + esc(dateLabel(a.createdAt)) + '</span>' : '') +
      '</div>' +
      '<div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">' +
        '<div class="text-[13.5px] font-extrabold text-slate-900 break-all min-w-0" data-testid="activity-building">' + esc(name) + '</div>' +
        (who ? '<div class="text-[11px] text-slate-600 shrink-0" data-testid="activity-user">담당 <b class="font-bold text-slate-800">' + esc(who) + '</b></div>' : '') +
      '</div>' +
      (a.content ? '<div class="text-[12.5px] text-slate-700 whitespace-pre-wrap break-words">' + esc(a.content) + '</div>' : '') +
      '<div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">' +
        (pf
          ? '<button type="button" data-action="open-proposal-file" data-key="' + esc(key) + '" data-actid="' + esc(a.id || '') + '" data-testid="activity-proposal-btn" class="px-2.5 py-1.5 bg-fastfive-main text-white text-[11px] font-bold rounded-lg hover:bg-fastfive-dark whitespace-nowrap">제안서 열기 →</button>'
          : '') +
        '<button type="button" data-action="open-activity-building" data-key="' + esc(key) + '" data-testid="activity-detail-btn" class="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-600 text-[11px] font-bold rounded-lg hover:bg-slate-100 whitespace-nowrap">물건 상세 →</button>' +
      '</div>' +
    '</div>';
  };

  const renderActivityLog = () => {
    const listEl = $('activity-list');
    const tabsEl = $('activity-filter-tabs');
    if (!listEl) return;
    const countEl = $('activity-count');
    if (countEl) countEl.textContent = String(state.activities.length);
    const reloadBtn = $('activity-reload');
    if (reloadBtn) reloadBtn.classList.toggle('hidden', !state.auth);
    const activeType = state.activityLog.type || 'all';

    if (!state.auth) {
      if (tabsEl) tabsEl.innerHTML = '';
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4" data-testid="activity-login">' +
        '<div class="text-[13.5px] font-extrabold text-slate-900">활동로그를 보려면 로그인해 주세요</div>' +
        '<div class="mt-1 text-[12px] text-slate-500 leading-relaxed">회사 계정(@fastfive.co.kr)으로 Google 로그인하면 공유드라이브에 쌓인 전체 활동 기록(통화·미팅·제안서·메모)을 활동 날짜·시간 최신순으로 봅니다.</div>' +
        '<div class="mt-3">' + canLoginBox() + '</div></div>';
      return;
    }
    if (state.activitiesLoading && !state.activitiesLoaded) {
      if (tabsEl) tabsEl.innerHTML = '';
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center text-[13px] text-slate-400">활동 기록을 불러오는 중…</div>';
      return;
    }
    if (state.activitiesError) {
      if (tabsEl) tabsEl.innerHTML = '';
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 text-center">' +
        '<div class="text-[13px] font-bold text-rose-600">' + esc(state.activitiesError) + '</div>' +
        '<button type="button" data-action="reload-activities" class="mt-3 px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200">다시 불러오기</button></div>';
      return;
    }
    const counts = Core.activityTypeCounts(state.activities);
    if (tabsEl) {
      tabsEl.innerHTML = Core.ACTIVITY_LOG_TABS.map((t) => {
        const on = activeType === t.key;
        return '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-action="set-activity-type" data-type="' + esc(t.key) + '" data-testid="activity-tab-' + esc(t.key) + '" ' +
          'class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-extrabold border ' +
          (on ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100') + '">' +
          esc(t.label) + ' <span class="tabular-nums ' + (on ? 'text-white/85' : 'text-slate-500') + '">' + esc(String(counts[t.key] || 0)) + '</span></button>';
      }).join('');
    }
    if (!state.activities.length) {
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center" data-testid="activity-empty">' +
        '<div class="text-[14px] font-extrabold text-slate-800">아직 활동 기록이 없습니다</div>' +
        '<div class="mt-1 text-[12px] text-slate-500">물건을 열어 첫 통화·미팅·제안서·메모를 남겨 보세요.</div></div>';
      return;
    }
    const items = Core.filterActivities(state.activities, activeType);
    if (!items.length) {
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center" data-testid="activity-empty-type">' +
        '<div class="text-[14px] font-extrabold text-slate-800">' + esc(Core.activityTypeLabel(activeType)) + ' 기록이 없습니다</div>' +
        '<button type="button" data-action="set-activity-type" data-type="all" class="mt-3 px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200">전체 보기</button></div>';
      return;
    }
    listEl.innerHTML = items.map((a) => activityRowHtml(a)).join('');
  };

  const renderDetail = () => {
    const modal = $('detail-modal');
    const panel = $('detail-panel');
    if (!modal || !panel) return;
    const b = state.detail.building;
    if (!b) { modal.classList.add('hidden'); return; }
    const act = state.activitiesByKey.get(b.key);
    const managed = managedByKey(b.key) || null;
    if (managed) ensureManagedImagesLoaded([managed]);
    const f = state.detail.form || { type: 'call', date: Core.todayString(), time: Core.nowTimeString(), content: '', proposalFile: null, error: '', busy: false };
    state.detail.form = f;
    const acts = Core.activitiesForBuilding(state.activities, b.key);

    const infoCell = (label, value) =>
      '<div><div class="text-[10px] font-bold text-slate-400">' + esc(label) + '</div><div class="text-[13px] font-bold text-slate-800 mt-0.5 break-words">' + value + '</div></div>';

    let html = '';
    html += '<div class="p-5 border-b border-slate-100 flex items-start justify-between gap-3 sticky top-0 bg-white z-10">' +
      '<div class="min-w-0">' +
        '<div class="flex flex-wrap items-center gap-1.5">' +
          (managed
            ? '<span class="text-lg font-extrabold text-slate-900 break-words" data-testid="detail-name">' + esc(managed.name || '(물건명 없음)') + '</span>' +
              (managed.grade ? '<span data-testid="detail-grade" class="px-1.5 py-0.5 rounded border text-[10px] font-extrabold ' + (Core.GRADE_BADGES[managed.grade] || 'bg-slate-100 text-slate-600 border-slate-200') + '">등급 ' + esc(managed.grade) + '</span>' : '') +
              '<span data-testid="detail-mode" class="px-1.5 py-0.5 rounded border text-[10px] font-extrabold ' + esc(Core.workModeMeta(managed.workMode).badge) + '">' + esc(managed.workMode || '') + '</span>' +
              '<span class="text-[12px] font-bold text-slate-500 break-words">' + esc(b.name || '') + '</span>'
            : '<span class="text-lg font-extrabold text-slate-900 break-words" data-testid="detail-name">' + esc(b.name || '(건물명 없음)') + '</span>') +
          listBadgesHtml(b, act) +
        '</div>' +
        '<div class="text-[13px] text-slate-600 mt-1 break-words">' + esc(b.road || '-') + '</div>' +
        (b.jibun ? '<div class="text-[12px] text-slate-400 break-words">지번 ' + esc(b.jibun) + '</div>' : '') +
      '</div>' +
      '<button type="button" data-action="close-detail" class="w-8 h-8 shrink-0 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 font-bold" aria-label="닫기">✕</button>' +
      '</div>';

    html += '<div class="p-5 space-y-5">';
    if (managed) {
      const imgs = Array.isArray(managed.images) ? managed.images.filter((im) => im && im.fileId) : [];
      const pf = managedProposalFile(managed);
      html += '<div class="rounded-xl border border-fastfive-light/30 bg-fastfive-bg/40 p-3.5 space-y-2.5" data-testid="managed-panel">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex flex-wrap items-center gap-1.5">' +
            '<span class="text-[12px] font-extrabold text-fastfive-main">VC매물</span>' +
            (managed.manager ? '<span class="text-[11px] text-slate-500">담당 ' + esc(managed.manager) + '</span>' : '') +
          '</div>' +
          '<div class="flex items-center gap-1.5">' +
            (pf ? '<button type="button" data-action="open-proposal-file" data-key="' + esc(b.key) + '" data-actid="' + esc((managed.proposalFile && managed.proposalFile.fileId) ? '' : (state.activitiesByKey.get(b.key) && state.activitiesByKey.get(b.key).latestProposal ? state.activitiesByKey.get(b.key).latestProposal.id : '')) + '" class="px-2.5 py-1.5 bg-fastfive-main text-white text-[11px] font-bold rounded-lg hover:bg-fastfive-dark">제안서 열기 →</button>' : '') +
            '<button type="button" data-action="edit-managed" data-id="' + esc(managed.id || '') + '" class="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-600 text-[11px] font-bold rounded-lg hover:bg-slate-100">수정</button>' +
            '<button type="button" data-action="delete-managed" data-id="' + esc(managed.id || '') + '" class="px-2.5 py-1.5 bg-white border border-rose-200 text-rose-600 text-[11px] font-bold rounded-lg hover:bg-rose-50">삭제</button>' +
          '</div>' +
        '</div>' +
        (managed.note ? '<div class="text-[12px] text-slate-700 whitespace-pre-wrap break-words">' + esc(managed.note) + '</div>' : '') +
        (imgs.length ? '<div class="flex items-center gap-1.5 overflow-x-auto" data-testid="detail-images">' + imgs.map((im) => imageThumbHtml(managed, im)).join('') + '</div>' : '') +
        (pf && pf.fileName && !(managed.proposalFile && managed.proposalFile.fileId) ? '<div class="text-[11px] text-slate-400">제안서: ' + esc(pf.fileName) + '</div>' : '') +
        '</div>';
    }
    html += '<div class="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-3">' +
      infoCell('구 · 법정동', esc(b.district) + ' · ' + esc(b.dong) + (b.bldDong ? ' · ' + esc(b.bldDong) : '')) +
      infoCell('주용도', esc(b.use || '-')) +
      infoCell('사용승인일', esc(b.approved || '-')) +
      infoCell('연면적', '<span class="text-fastfive-main tabular-nums">' + esc(Core.formatNumber(b.totArea, 1)) + '㎡</span> <span class="text-slate-400 font-normal tabular-nums">(' + esc(Core.formatNumber(Core.sqmToPyung(b.totArea), 1)) + '평)</span>') +
      infoCell('대지면적', '<span class="tabular-nums">' + esc(Core.formatNumber(b.platArea, 1)) + '㎡</span> <span class="text-slate-400 font-normal tabular-nums">(' + esc(Core.formatNumber(Core.sqmToPyung(b.platArea), 1)) + '평)</span>') +
      infoCell('건축면적', '<span class="tabular-nums">' + esc(Core.formatNumber(b.archArea, 1)) + '㎡</span> <span class="text-slate-400 font-normal tabular-nums">(' + esc(Core.formatNumber(Core.sqmToPyung(b.archArea), 1)) + '평)</span>') +
      infoCell('층수', '<span class="tabular-nums">지상 ' + esc(b.floorsAbove) + '층' + (b.floorsBelow ? ' / 지하 ' + esc(b.floorsBelow) + '층' : '') + '</span>') +
      infoCell('높이', b.height ? '<span class="tabular-nums">' + esc(b.height) + 'm</span>' : '-') +
      infoCell('관리번호', '<span class="tabular-nums text-[12px] font-mono">' + esc(b.key) + '</span>') +
      '</div>';

    html += '<div class="flex flex-wrap items-center gap-2 text-[12px]">' +
      '<a href="index.html" target="_blank" rel="noopener" class="px-3 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg hover:bg-slate-200">사업성검토 대시보드 새 창에서 열기 →</a>' +
      (!managed && state.auth ? '<button type="button" data-action="open-manage-key" data-key="' + esc(b.key) + '" class="px-3 py-2 bg-fastfive-main text-white font-bold rounded-lg hover:bg-fastfive-dark">+ VC매물로 등록</button>' : '') +
      (!managed && !state.auth ? '<span class="text-slate-500">물건으로 등록하려면 Google 로그인이 필요합니다.</span>' : '') +
      '<span class="text-slate-400">제안서는 대시보드 [드라이브]에서 저장한 뒤 이 화면에서 연결할 수 있습니다.</span>' +
      '</div>';

    // 활동 기록 영역
    html += '<div class="border-t border-slate-100 pt-4">' +
      '<div class="flex flex-wrap items-center justify-between gap-2">' +
        '<div class="text-[14px] font-extrabold text-slate-900">활동 기록</div>' +
        '<div class="text-[11px] text-slate-400">통화·미팅·제안서·메모 · 날짜별 타임라인 · Google 드라이브 저장</div>' +
      '</div>';

    if (!state.auth) {
      html += '<div class="mt-3 rounded-xl bg-fastfive-bg/70 border border-fastfive-light/30 p-3 text-[12px] text-slate-600 flex flex-wrap items-center justify-between gap-2">' +
        '<span>활동을 기록하려면 회사 Google 계정(@fastfive.co.kr)으로 로그인해 주세요.</span>' +
        canLoginBox() +
        '</div>';
    } else {
      const typesHtml = Core.ACTIVITY_TYPES.map((t) =>
        '<button type="button" data-action="set-type" data-type="' + t.key + '" class="px-3 py-1.5 rounded-lg text-xs font-bold border ' +
        (f.type === t.key ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100') + '">' + esc(t.label) + '</button>'
      ).join('');
      html += '<div class="mt-3 rounded-xl border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/50">' +
        '<div class="flex flex-wrap gap-1.5">' + typesHtml + '</div>' +
        '<div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">' +
          '<div class="grid grid-cols-2 gap-2"><div><label class="block text-[11px] font-bold text-slate-500 mb-1" for="act-date">날짜</label>' +
          '<input id="act-date" type="date" value="' + esc(f.date) + '" class="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40" /></div>' +
          '<div><label class="block text-[11px] font-bold text-slate-500 mb-1" for="act-time">시간</label>' +
          '<input id="act-time" type="time" value="' + esc(f.time || '') + '" class="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40" /></div></div>' +
          (f.type === 'proposal' ? '<div class="md:col-span-2"><div class="text-[11px] font-bold text-slate-500 mb-1">연결할 제안서 JSON (드라이브 저장 프로젝트)</div>' +
            (f.proposalFile
              ? '<div class="flex flex-wrap items-center gap-2 text-[12px]"><span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-fastfive-bg text-fastfive-main font-bold"><span class="px-1 rounded bg-white text-[10px]">' + esc(f.proposalFile.district || '') + '</span>' + esc(f.proposalFile.addressLabel || f.proposalFile.fileName) + '</span>' +
                '<button type="button" data-action="open-picker" class="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold text-slate-600 hover:bg-slate-100">다른 제안서</button>' +
                '<button type="button" data-action="clear-proposal" class="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold text-slate-500 hover:bg-slate-100">연결 해제</button></div>'
              : '<button type="button" data-action="open-picker" class="px-3 py-2 bg-white border border-fastfive-main/40 text-fastfive-main text-xs font-bold rounded-lg hover:bg-fastfive-bg">드라이브에서 제안서 선택</button>' +
                '<span class="text-[11px] text-slate-400 ml-1">대시보드에서 Google 드라이브에 저장한 JSON을 고릅니다.</span>') +
            '</div>' : '') +
        '</div>' +
        '<div><label class="block text-[11px] font-bold text-slate-500 mb-1" for="act-content">' + (f.type === 'proposal' ? '내용 (선택 — 예: 3안 제안서 발송, 회신 대기)' : '내용') + '</label>' +
          '<textarea id="act-content" rows="3" placeholder="' + (f.type === 'call' ? '통화 내용을 적어 주세요' : f.type === 'meeting' ? '미팅 내용을 적어 주세요' : f.type === 'proposal' ? '제안서 발송 내용을 적어 주세요' : '메모를 적어 주세요') + '" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40">' + esc(f.content) + '</textarea></div>' +
        (f.error ? '<div id="act-error" class="text-[12px] font-bold text-rose-600">' + esc(f.error) + '</div>' : '') +
        '<div class="flex items-center justify-between gap-2">' +
          '<span class="text-[11px] text-slate-400">' + esc(state.auth.email) + ' · 입력한 날짜가 타임라인에 표시됩니다</span>' +
          '<button id="save-activity-btn" type="button" data-action="save-activity" class="px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark disabled:opacity-50"' + (f.busy ? ' disabled' : '') + '>' + (f.busy ? '저장 중…' : '기록 저장') + '</button>' +
        '</div>' +
        '</div>';

      // 타임라인
      if (state.activitiesLoading && !state.activitiesLoaded) {
        html += '<div class="mt-3 text-[12px] text-slate-400">활동 기록을 불러오는 중…</div>';
      } else if (state.activitiesError) {
        html += '<div class="mt-3 text-[12px] text-rose-600">' + esc(state.activitiesError) + '</div>';
      } else if (!acts.length) {
        html += '<div class="mt-3 text-[12px] text-slate-400">아직 기록이 없습니다. 첫 통화·미팅·제안서를 남겨 보세요.</div>';
      } else {
        html += '<div class="mt-3 space-y-2" data-testid="timeline">' + acts.map((a) => {
          const pf = detailProposalFile(a);
          return '<div class="rounded-xl border border-slate-200 p-3" data-activity-id="' + esc(a.id) + '" data-activity-date="' + esc(a.date) + '">' +
            '<div class="flex flex-wrap items-center gap-2">' +
              '<span class="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-extrabold tabular-nums" data-testid="timeline-date">' + esc(Core.activityDateTimeLabel(a)) + '</span>' +
              '<span class="px-2 py-0.5 rounded-md text-[11px] font-bold ' + typeBadgeClass(a.type) + '">' + esc(Core.activityTypeLabel(a.type)) + '</span>' +
              '<span class="text-[11px] text-slate-400">' + esc(Core.activityUserName(a)) + (a.createdAt ? ' · ' + esc(dateLabel(a.createdAt)) : '') + '</span>' +
            '</div>' +
            (a.content ? '<div class="mt-1.5 text-[13px] text-slate-700 whitespace-pre-wrap break-words">' + esc(a.content) + '</div>' : '') +
            (pf ? '<div class="mt-2 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">' +
              '<span class="text-[11px] text-slate-500 break-all">' + esc(pf.fileName || '제안서 JSON') + '</span>' +
              '<button type="button" data-action="open-proposal-file" data-key="' + esc(b.key) + '" data-actid="' + esc(a.id) + '" class="px-2.5 py-1.5 bg-fastfive-main text-white text-[11px] font-bold rounded-lg hover:bg-fastfive-dark whitespace-nowrap">제안서 열기 →</button>' +
              '</div>' : '') +
            '</div>';
        }).join('') + '</div>';
      }
    }
    html += '</div></div>';

    panel.innerHTML = html;
    modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  };

  const renderPicker = () => {
    const modal = $('proposal-modal');
    const panel = $('proposal-panel');
    if (!modal || !panel) return;
    if (!state.picker.open) { modal.classList.add('hidden'); return; }
    panel.innerHTML =
      '<div class="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">' +
        '<div><div class="text-[15px] font-extrabold text-slate-900">제안서 선택</div>' +
        '<div class="text-[11px] text-slate-400 mt-0.5">Google 드라이브에 저장된 사업성검토 JSON을 골라 연결합니다.</div></div>' +
        '<button type="button" data-action="close-picker" class="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 font-bold" aria-label="닫기">✕</button>' +
      '</div>' +
      '<div class="px-5 py-3 border-b border-slate-100">' +
        '<div class="relative"><input id="picker-query" type="search" autocomplete="off" placeholder="주소·파일명·구 검색 (예: 역삼동, 261224)" value="' + esc(state.picker.query) + '" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40" /></div>' +
        '<div id="picker-summary" class="text-[11px] text-slate-400 mt-1.5"></div>' +
      '</div>' +
      '<div id="picker-list" class="flex-1 overflow-y-auto px-3 py-2 space-y-1"></div>';
    modal.classList.remove('hidden');
    renderPickerList();
  };

  const renderPickerList = () => {
    const listEl = $('picker-list');
    const sumEl = $('picker-summary');
    if (!listEl) return;
    const p = state.picker;
    if (p.loading) {
      listEl.innerHTML = '<div class="py-10 text-center text-[12px] text-slate-400">드라이브에서 저장된 제안서 목록을 불러오는 중…</div>';
      if (sumEl) sumEl.textContent = '불러오는 중…';
      return;
    }
    if (p.error) {
      listEl.innerHTML = '<div class="py-8 text-center"><div class="text-[12px] text-rose-600 font-bold">' + esc(p.error) + '</div>' +
        '<button type="button" data-action="reload-projects" class="mt-3 px-3 py-2 bg-slate-100 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-200">다시 불러오기</button></div>';
      if (sumEl) sumEl.textContent = '';
      return;
    }
    const all = Array.isArray(p.items) ? p.items : [];
    const q = String(p.query || '').trim();
    const items = q ? Drive.filterSavedProjects(all, q) : all;
    if (sumEl) {
      sumEl.textContent = '저장된 프로젝트 ' + all.length.toLocaleString('ko-KR') + '개' + (q ? ' · 검색 결과 ' + items.length.toLocaleString('ko-KR') + '개' : '') +
        (items.length > 100 ? ' · 상위 100개 표시(검색어로 좁혀 주세요)' : '');
    }
    if (!items.length) {
      listEl.innerHTML = '<div class="py-10 text-center text-[12px] text-slate-400">' +
        (all.length ? '검색어와 맞는 저장 프로젝트가 없습니다.' : '저장된 제안서 JSON이 없습니다. 먼저 대시보드에서 [드라이브에 저장]을 눌러 주세요.') + '</div>';
      return;
    }
    const capped = items.slice(0, 100);
    listEl.innerHTML = capped.map((it, i) =>
      '<button type="button" data-action="pick-project" data-idx="' + i + '" class="w-full text-left px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-fastfive-bg/60 hover:border-fastfive-light/40">' +
        '<div class="flex flex-wrap items-center gap-1.5">' +
          '<span class="px-1.5 py-0.5 rounded bg-fastfive-bg text-fastfive-main text-[10px] font-extrabold">' + esc(it.district || it.folderName || '구미지정') + '</span>' +
          '<span class="text-[13px] font-extrabold text-slate-900 break-all">' + esc(it.addressLabel || it.slug || it.fileName) + '</span>' +
          (it.version ? '<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">' + esc(it.version) + '</span>' : '') +
          (it.dateLabel ? '<span class="text-[11px] text-slate-400 tabular-nums">' + esc(it.dateLabel) + '</span>' : '') +
        '</div>' +
        '<div class="text-[11px] text-slate-400 mt-0.5 break-all">' + esc(it.fileName || it.name || '') + '</div>' +
      '</button>'
    ).join('');
    state.picker.visibleItems = capped;
  };

  const renderDistrictSelect = () => {
    const sel = $('f-district');
    if (!sel || !state.index) return;
    const parts = ['<option value="ALL">서울 전체</option>'];
    state.index.districts.forEach((d) => {
      parts.push('<option value="' + esc(d.name) + '">' + esc(d.name) + ' (' + esc((d.count || 0).toLocaleString('ko-KR')) + ')</option>');
    });
    sel.innerHTML = parts.join('');
    sel.value = state.district;
  };

  const renderPurposeSelect = () => {
    const sel = $('f-purpose');
    if (!sel || !state.index) return;
    const seen = new Set();
    state.index.districts.forEach((d) => (d.purposes || []).forEach((p) => { if (p) seen.add(p); }));
    const list = Array.from(seen).sort((a, b) => String(a).localeCompare(String(b), 'ko'));
    sel.innerHTML = '<option value="">전체 주용도</option>' + list.map((p) => '<option value="' + esc(p) + '">' + esc(p) + '</option>').join('');
    sel.value = state.purpose;
  };

  const renderTabs = () => {
    const tab = (state.tab === 'search' || state.tab === 'activity') ? state.tab : 'managed';
    const tm = $('tab-managed');
    const ta = $('tab-activity');
    const ts = $('tab-search');
    const on = 'px-4 py-2 rounded-lg text-xs font-extrabold bg-fastfive-main text-white';
    const off = 'px-4 py-2 rounded-lg text-xs font-extrabold text-slate-600 hover:bg-slate-100';
    if (tm) tm.className = tab === 'managed' ? on : off;
    if (ta) ta.className = tab === 'activity' ? on : off;
    if (ts) ts.className = tab === 'search' ? on : off;
    const mv = $('managed-view');
    const av = $('activity-view');
    const sv = $('search-view');
    if (mv) mv.classList.toggle('hidden', tab !== 'managed');
    if (av) av.classList.toggle('hidden', tab !== 'activity');
    if (sv) sv.classList.toggle('hidden', tab !== 'search');
  };

  const renderAll = () => {
    renderAuth();
    renderNotice();
    renderSummary();
    renderTabs();
    renderManaged();
    renderResults();
    renderActivityLog();
    if (state.detail.building) renderDetail();
    if (state.manageForm) renderManageForm();
    if (state.picker.open) renderPicker();
    if (state.proposalImport && state.proposalImport.open) renderProposalImport();
  };

  // ── 상세 모달 열기·닫기 ──────────────────────────────────────────
  const findBuildingByKey = (key) => {
    if (!key) return null;
    for (let i = 0; i < state.pageItems.length; i++) {
      if (state.pageItems[i].key === key) return state.pageItems[i];
    }
    for (const entry of state.loaded.values()) {
      if (entry.items) {
        const hit = entry.items.find((b) => b.key === key);
        if (hit) return hit;
      }
    }
    return null;
  };

  // 선택한 VC매물 카드 강조 (+ 목록으로 스크롤)
  const setManagedSelected = (id) => {
    state.managed.selectedId = id || '';
    const listEl = $('managed-list');
    if (!listEl) return;
    let target = null;
    listEl.querySelectorAll('[data-testid="managed-card"]').forEach((card) => {
      const on = !!id && card.getAttribute('data-id') === id;
      card.classList.toggle('ring-2', on);
      card.classList.toggle('ring-fastfive-main/40', on);
      card.classList.toggle('border-fastfive-main', on);
      card.classList.toggle('border-slate-200', !on);
      card.setAttribute('data-selected', on ? 'true' : 'false');
      if (on) target = card;
    });
    if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const setBranchSelected = (id) => {
    state.managed.selectedBranchId = id || '';
    const listEl = $('managed-list');
    if (!listEl) return;
    let target = null;
    listEl.querySelectorAll('[data-testid="ff-branch-card"]').forEach((card) => {
      const on = !!id && card.getAttribute('data-ff-id') === id;
      card.classList.toggle('ring-2', on);
      card.classList.toggle('ring-fastfive-main/40', on);
      card.classList.toggle('border-fastfive-main', on);
      card.classList.toggle('border-slate-200', !on);
      card.setAttribute('data-selected', on ? 'true' : 'false');
      if (on) target = card;
    });
    if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const focusBranch = (b) => {
    if (!b) return;
    setManagedSelected('');
    setBranchSelected(b.id);
    if (b.lat == null || b.lng == null) {
      toast('아직 좌표를 찾지 못했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    if (state.mapApi) state.mapApi.focus(branchMapItem(b));
    toast(b.name + ' · ' + b.address);
  };

  // 활동로그 행 → 물건 상세. 등록 물건이면 그 물건으로, 아니면 건축물대장 데이터·활동 기록의 이름/주소로 연다.
  const openActivityBuilding = (key) => {
    if (!key) return;
    const m = managedByKey(key);
    if (m) { openDetail(managedToBuilding(m)); return; }
    const b = findBuildingByKey(key);
    if (b) { openDetail(b); return; }
    const a = state.activities.find((x) => x && x.buildingKey === key) || null;
    if (!a) { toast('연결된 물건을 찾지 못했습니다.'); return; }
    const pseudo = {
      key: key, name: a.buildingName || '', road: a.address || '', jibun: '', district: a.district || '', dong: '',
      bldDong: '', use: '', totArea: 0, platArea: 0, archArea: 0, floorsAbove: 0, floorsBelow: 0,
      approved: '', height: 0, households: 0
    };
    pseudo.address = pseudo.road;
    pseudo.searchText = '';
    openDetail(pseudo);
  };

  const openDetail = (building) => {
    if (!building) return;
    const m = managedForBuilding(building);
    setBranchSelected('');
    if (m) setManagedSelected(m.id || '');
    state.detail.building = building;
    state.detail.form = { type: 'call', date: Core.todayString(), time: Core.nowTimeString(), content: '', proposalFile: null, error: '', busy: false };
    renderDetail();
    if (state.mapApi) state.mapApi.focus(m ? managedMapItem(m) : building);
  };
  const closeDetail = () => {
    state.detail.building = null;
    state.detail.form = null;
    const modal = $('detail-modal');
    if (modal) modal.classList.add('hidden');
    if (!state.picker.open && !state.manageForm) document.body.classList.remove('modal-open');
    setManagedSelected('');
    setBranchSelected('');
    if (state.mapApi) state.mapApi.focus(null);
  };

  // ── 제안서 선택지 ───────────────────────────────────────────────
  const loadProjects = async () => {
    if (!state.auth) return;
    state.picker.loading = true;
    state.picker.error = '';
    renderPicker();
    try {
      const res = await driveApi().listSavedProjects();
      state.picker.items = (res && Array.isArray(res.items)) ? res.items : [];
    } catch (err) {
      if (handleAuthError(err)) { closePicker(); return; }
      state.picker.error = '저장된 제안서 목록을 불러오지 못했습니다: ' + errorText(err);
    } finally {
      state.picker.loading = false;
      renderPicker();
    }
  };
  const openPicker = (target) => {
    if (!state.auth) { toast('제안서 목록을 불러오려면 Google 로그인이 필요합니다.'); return; }
    const tgt = target === 'managed' ? 'managed' : 'activity';
    if (tgt === 'activity' && !state.detail.building) return;
    if (tgt === 'managed' && !state.manageForm) return;
    state.picker.open = true;
    state.picker.target = tgt;
    state.picker.query = '';
    renderPicker();
    if (!state.picker.items && !state.picker.loading) loadProjects();
  };
  const closePicker = () => {
    state.picker.open = false;
    const modal = $('proposal-modal');
    if (modal) modal.classList.add('hidden');
    if (!state.detail.building && !state.manageForm) document.body.classList.remove('modal-open');
  };
  const pickProject = (idx) => {
    const items = state.picker.visibleItems || [];
    const it = items[idx];
    if (!it) return;
    const pf = {
      fileId: it.fileId || it.id,
      fileName: it.fileName || it.name || '',
      district: it.district || it.folderName || '',
      addressLabel: it.addressLabel || ''
    };
    if (state.picker.target === 'managed') {
      if (!state.manageForm) { closePicker(); return; }
      state.manageForm.proposalFile = pf;
      state.manageForm.error = '';
      closePicker();
      renderManageForm();
      toast('제안서를 연결했습니다.');
      return;
    }
    if (!state.detail.form) return;
    state.detail.form.proposalFile = pf;
    state.detail.form.error = '';
    closePicker();
    renderDetail();
    toast('제안서를 연결했습니다.');
  };
  const openProposalById = (actId, key) => {
    let act = null;
    if (actId) act = state.activities.find((a) => a && a.id === actId) || null;
    if (!act && key) {
      const sum = state.activitiesByKey.get(key);
      act = sum && sum.latestProposal;
    }
    const pf = detailProposalFile(act);
    if (!pf) { toast('연결된 제안서 파일이 없습니다.'); return; }
    window.open(Core.buildDashboardUrl(pf), '_blank', 'noopener');
  };

  // ── 드라이브 제안서(건축규모검토 JSON) → VC매물 자동 등록 ─────────
  const emptyProposalImport = () => ({
    open: false, loading: false, busy: false, mode: 'idle', query: '', loadingLabel: '',
    progress: { done: 0, total: 0 }, error: '', message: '', items: []
  });
  const closeProposalImport = () => {
    state.proposalImport = emptyProposalImport();
    const modal = $('import-modal');
    if (modal) modal.classList.add('hidden');
    if (!state.detail.building && !state.manageForm && !state.picker.open) document.body.classList.remove('modal-open');
  };
  const openProposalImport = () => {
    if (!state.auth) { toast('드라이브 제안서를 불러오려면 Google 로그인이 필요합니다.'); return; }
    state.proposalImport = Object.assign(emptyProposalImport(), { open: true });
    renderProposalImport();
    // 모달을 열기만 하면 전체 목록을 자동으로 읽지 않는다 — 검색어로 찾거나 [전체 불러오기]를 누를 때만 조회한다.
    setTimeout(() => { const inp = $('import-query'); if (inp && typeof inp.focus === 'function') { try { inp.focus(); } catch (e) {} } }, 30);
  };
  const proposalRowVersionKey = (row) => {
    const d = Number(String((row && row.dateLabel) || '').replace(/[^0-9]/g, '')) || 0;
    return d * 100000 + (Number(row && row.major) || 0) * 100 + (Number(row && row.minor) || 0);
  };
  const updateImportProgress = () => {
    const pi = state.proposalImport;
    if (!pi) return;
    const p = pi.progress || { done: 0, total: 0 };
    const txt = document.querySelector('[data-testid="import-progress-text"]');
    if (txt) txt.textContent = p.total ? (p.done + ' / ' + p.total) : '목록을 확인하는 중…';
    const bar = document.querySelector('[data-testid="import-progress-bar"]');
    if (bar) bar.style.width = (p.total ? Math.round((p.done / p.total) * 100) : 5) + '%';
  };
  // mode: 'search' 검색어로 찾은 제안서만 읽기 | 'all' 전체 목록 불러오기(진행률 표시)
  const loadProposalImport = async (opts) => {
    const pi = state.proposalImport;
    if (!pi || !pi.open || pi.loading || pi.busy) return;
    const mode = (opts && opts.mode === 'all') ? 'all' : 'search';
    const query = mode === 'search' ? String((opts && opts.query !== undefined ? opts.query : (pi.query || '')) || '').trim() : '';
    pi.error = ''; pi.message = ''; pi.items = [];
    if (mode === 'search' && !query) {
      pi.mode = 'idle';
      pi.query = '';
      pi.error = '검색어(주소·구·파일명 등)를 입력해 주세요.';
      renderProposalImport();
      return;
    }
    pi.mode = mode;
    pi.query = query;
    pi.loading = true;
    pi.progress = { done: 0, total: 0 };
    pi.loadingLabel = mode === 'all' ? '드라이브의 전체 제안서 목록을 확인하는 중…' : '검색 중…';
    renderProposalImport();
    try {
      const api = driveApi();
      if (!state.managed.loaded && !state.managed.loading) await loadManagedProperties();
      let districtHint = '';
      if (mode === 'search' && state.index && Array.isArray(state.index.districts) && typeof Core.detectDistrictFromQuery === 'function') {
        try { districtHint = Core.detectDistrictFromQuery(query, state.index.districts) || ''; } catch (e) { districtHint = ''; }
      }
      const res = (mode === 'all') ? await api.listSavedProjects() : await api.searchSavedProjects(query, districtHint);
      const all = (res && Array.isArray(res.items)) ? res.items : [];
      const latest = Core.latestProposalProjects(all);
      pi.progress = { done: 0, total: latest.length };
      if (!latest.length) {
        pi.items = [];
        pi.loading = false;
        renderProposalImport();
        return;
      }
      pi.loadingLabel = (mode === 'all' ? '전체 제안서 ' : '검색 결과 ') + latest.length + '개를 읽는 중…';
      renderProposalImport();
      const loaded = await api.mapLimit(latest, 4, async (it) => {
        const base = {
          fileId: it.fileId || it.id || '',
          fileName: it.fileName || it.name || '',
          district: it.district || it.folderName || '',
          folderDistrict: it.district || it.folderName || '',
          slug: it.slug || '',
          addressLabel: it.addressLabel || '',
          dateLabel: it.dateLabel || '',
          version: it.version || ''
        };
        const row = {
          fileId: base.fileId, fileName: base.fileName, district: base.district, slug: base.slug,
          addressLabel: base.addressLabel, dateLabel: base.dateLabel, version: base.version,
          major: Number(it.major) || 0, minor: Number(it.minor) || 0,
          title: base.addressLabel || base.slug || base.fileName, address: '', summary: null,
          record: null, duplicate: false, duplicateLabel: '', checked: false, error: ''
        };
        try {
          const text = await api.readFileText(base.fileId);
          let data;
          try { data = JSON.parse(text); } catch (e) { throw new Error('JSON 형식이 올바르지 않습니다.'); }
          const mapped = Core.mapProposalToManaged(data, Object.assign({}, base, { userEmail: state.auth.email }));
          const rec = mapped.record;
          const dup = Core.managedDuplicateMatch(state.managed.items, Object.assign({}, rec, {
            slug: base.slug, fileName: base.fileName, addressLabel: base.addressLabel
          }));
          row.addressLabel = mapped.addressLabel || base.addressLabel;
          row.title = rec.name || row.addressLabel;
          row.address = rec.address || '';
          row.summary = mapped.summary;
          row.record = rec;
          row.duplicate = !!dup;
          row.duplicateLabel = dup ? (dup.item.name || dup.item.buildingName || dup.item.address || '이미 등록된 물건') : '';
          row.checked = !dup;
        } catch (err) {
          row.error = errorText(err);
        }
        pi.progress.done = (pi.progress.done || 0) + 1;
        updateImportProgress();
        return row;
      });
      // 같은 주소의 제안서가 서로 다른 슬러그로 중복돼 있으면 최신 날짜·버전만 남긴다
      const byAddr = new Map();
      loaded.forEach((row) => {
        if (!row || row.error || !row.record) return;
        const key = Core.normalizeAddressKey(row.address || row.addressLabel);
        if (!key) return;
        const prev = byAddr.get(key);
        if (!prev) { byAddr.set(key, row); return; }
        const newer = proposalRowVersionKey(row) >= proposalRowVersionKey(prev) ? row : prev;
        const older = newer === row ? prev : row;
        older.duplicate = true;
        older.duplicateLabel = newer.title || newer.addressLabel || '같은 주소의 다른 제안서';
        older.checked = false;
        byAddr.set(key, newer);
      });
      pi.items = loaded;
      pi.loading = false;
      renderProposalImport();
    } catch (err) {
      if (handleAuthError(err)) { closeProposalImport(); return; }
      pi.loading = false;
      pi.error = '드라이브 제안서 목록을 불러오지 못했습니다: ' + errorText(err);
      renderProposalImport();
    }
  };
  const proposalSummaryLine = (summary) => {
    if (!summary) return '';
    const parts = [];
    if (summary.landArea > 0) parts.push('대지 ' + Core.formatNumber(summary.landArea, 1) + '㎡ (' + Core.formatNumber(Core.sqmToPyung(summary.landArea), 1) + '평)');
    if (summary.altCount > 0) parts.push('검토안 ' + summary.altCount + '개');
    if (summary.totArea > 0) parts.push('연면적 ' + Core.formatNumber(summary.totArea, 0) + '㎡');
    const fl = [];
    if (summary.floorsAbove) fl.push('지상 ' + summary.floorsAbove + '층');
    if (summary.floorsBelow) fl.push('지하 ' + summary.floorsBelow + '층');
    if (fl.length) parts.push(fl.join(' / '));
    if (summary.use) parts.push('주용도 ' + summary.use);
    return parts.join(' · ');
  };
  const renderProposalImport = () => {
    const modal = $('import-modal');
    const panel = $('import-panel');
    if (!modal || !panel) return;
    const pi = state.proposalImport;
    if (!pi || !pi.open) { modal.classList.add('hidden'); return; }
    const items = Array.isArray(pi.items) ? pi.items : [];
    const newCount = items.filter((x) => x && !x.duplicate && !x.error && x.record).length;
    const dupCount = items.filter((x) => x && x.duplicate && !x.error && x.record).length;
    const errCount = items.filter((x) => x && x.error).length;
    const selectedCount = items.filter((x) => x && x.checked && !x.duplicate && !x.error && x.record).length;
    const busy = pi.loading || pi.busy;
    const disabled = busy ? ' disabled' : '';
    let body = '';
    let summaryText = '';
    if (pi.loading) {
      const p = pi.progress || { done: 0, total: 0 };
      const pct = p.total ? Math.round((p.done / p.total) * 100) : 5;
      summaryText = (pi.loadingLabel || '불러오는 중…') + (p.total ? ' (' + p.done + '/' + p.total + ')' : '');
      body = '<div class="py-12 text-center text-[12px] text-slate-400" data-testid="import-loading">' + esc(pi.loadingLabel || '불러오는 중…') +
        '<div class="mt-2 text-[11px] text-slate-500 tabular-nums" data-testid="import-progress-text">' + (p.total ? (p.done + ' / ' + p.total) : '목록을 확인하는 중…') + '</div>' +
        '<div class="mx-auto mt-2 h-1.5 w-56 max-w-full rounded-full bg-slate-200 overflow-hidden"><div data-testid="import-progress-bar" class="h-full bg-fastfive-main" style="width:' + pct + '%"></div></div></div>';
    } else if (pi.error) {
      body = '<div class="py-10 text-center"><div class="text-[12px] font-bold text-rose-600" data-testid="import-error">' + esc(pi.error) + '</div>' +
        '<button type="button" data-action="retry-import" class="mt-3 px-3 py-2 bg-slate-100 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-200">다시 시도</button></div>';
    } else if (pi.mode === 'idle') {
      summaryText = '아직 불러오지 않음';
      body = '<div class="py-12 text-center text-[12px] text-slate-400 leading-relaxed" data-testid="import-idle">검색어(주소·구·파일명 등)로 제안서를 찾아 불러오세요.<br/>드라이브의 모든 제안서를 한 번에 보려면 [전체 불러오기]를 누르세요. (제안서가 많으면 시간이 걸립니다)</div>';
    } else if (!items.length) {
      if (pi.mode === 'search') {
        summaryText = '검색 결과 0개';
        body = '<div class="py-12 text-center text-[12px] text-slate-400" data-testid="import-empty">‘' + esc(pi.query) + '’에 해당하는 제안서가 없습니다. 다른 검색어로 찾아보시거나 [전체 불러오기]를 눌러 주세요.</div>';
      } else {
        summaryText = '제안서 0개';
        body = '<div class="py-12 text-center text-[12px] text-slate-400" data-testid="import-empty">드라이브에 저장된 제안서 JSON이 없습니다. 먼저 대시보드에서 [드라이브에 저장]을 눌러 주세요.</div>';
      }
    } else {
      const scopeText = (pi.mode === 'search' && pi.query) ? ('‘' + pi.query + '’ 검색 결과 ') : '전체 ';
      summaryText = scopeText + '제안서 프로젝트 ' + items.length + '개(최신 버전 기준) · 새로 등록 ' + newCount + '개' +
        (dupCount ? ' · 이미 등록 ' + dupCount + '개' : '') + (errCount ? ' · 읽기 오류 ' + errCount + '개' : '');
      body = items.map((row, i) => {
        if (!row) return '';
        const dur = row.error ? 'border-rose-200 bg-rose-50/40'
          : (row.duplicate ? 'border-slate-200 bg-slate-50' : 'border-slate-200 hover:border-fastfive-light/50');
        return '<label class="flex items-start gap-2.5 rounded-xl border ' + dur + ' p-3 cursor-pointer" data-testid="import-row" data-file-id="' + esc(row.fileId || '') + '" data-duplicate="' + (row.duplicate ? 'true' : 'false') + '" data-error="' + (row.error ? 'true' : 'false') + '">' +
          '<input type="checkbox" data-testid="import-check" data-idx="' + i + '" class="mt-0.5 accent-fastfive-main w-4 h-4 shrink-0"' +
            (row.checked && !row.duplicate && !row.error ? ' checked' : '') + (row.duplicate || row.error ? ' disabled' : '') + ' />' +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              '<span class="px-1.5 py-0.5 rounded bg-fastfive-bg text-fastfive-main text-[10px] font-extrabold">' + esc(row.district || '구미지정') + '</span>' +
              '<span class="text-[13px] font-extrabold text-slate-900 break-all" data-testid="import-title">' + esc(row.title || row.fileName || '') + '</span>' +
              (row.version ? '<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold" data-testid="import-version">' + esc(row.version) + '</span>' : '') +
              (row.dateLabel ? '<span class="text-[11px] text-slate-400 tabular-nums">' + esc(row.dateLabel) + '</span>' : '') +
              (row.duplicate && !row.error ? '<span class="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-extrabold" data-testid="import-dup">이미 등록됨' + (row.duplicateLabel ? ' · ' + esc(row.duplicateLabel) : '') + '</span>' : '') +
            '</div>' +
            (row.address ? '<div class="text-[11.5px] text-slate-600 mt-0.5 break-words" data-testid="import-address">' + esc(row.address) + '</div>' : '') +
            (proposalSummaryLine(row.summary) ? '<div class="text-[11px] text-slate-500 mt-0.5 tabular-nums" data-testid="import-summary">' + esc(proposalSummaryLine(row.summary)) + '</div>' : '') +
            '<div class="text-[10.5px] text-slate-400 mt-0.5 break-all">' + esc(row.fileName || '') + '</div>' +
            (row.error ? '<div class="text-[11px] font-bold text-rose-600 mt-0.5" data-testid="import-row-error">' + esc(row.error) + '</div>' : '') +
          '</div>' +
        '</label>';
      }).join('');
    }
    panel.innerHTML =
      '<div class="px-5 py-3.5 border-b border-slate-100 flex items-start justify-between gap-2">' +
        '<div class="min-w-0">' +
          '<div class="text-[15px] font-extrabold text-slate-900" data-testid="import-title-label">드라이브 제안서에서 VC매물 자동 등록</div>' +
          '<div class="text-[11px] text-slate-500 mt-0.5 leading-relaxed">대시보드가 Google 드라이브에 저장한 건축규모검토 제안서 JSON(같은 주소는 최신 버전)을 읽어 VC매물로 등록합니다. 검색어로 찾은 것만 불러오고, [전체 불러오기]로 전체 목록을 읽습니다. 이미 등록된 물건(같은 buildingKey·주소·제안서)은 건너뜁니다.</div>' +
        '</div>' +
        '<button type="button" data-action="close-import" class="w-8 h-8 shrink-0 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 font-bold" aria-label="닫기">✕</button>' +
      '</div>' +
      '<div class="px-5 py-2.5 border-b border-slate-100 space-y-2">' +
        '<div class="flex flex-wrap items-center gap-2">' +
          '<input id="import-query" data-testid="import-query" type="search" value="' + esc(pi.query || '') + '" placeholder="주소·구·파일명 검색 (예: 논현동, 강남구, 261231)" autocomplete="off" class="flex-1 min-w-[170px] px-3 py-2 text-[12.5px] border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40"' + disabled + ' />' +
          '<button type="button" data-action="search-import" data-testid="import-search" class="px-3 py-2 bg-fastfive-main text-white text-[11.5px] font-bold rounded-lg hover:bg-fastfive-dark disabled:opacity-50 whitespace-nowrap"' + disabled + '>제안서 검색</button>' +
          '<button type="button" data-action="load-all-import" data-testid="import-load-all" class="px-3 py-2 bg-slate-100 text-slate-700 text-[11.5px] font-bold rounded-lg hover:bg-slate-200 disabled:opacity-50 whitespace-nowrap"' + disabled + '>전체 불러오기</button>' +
        '</div>' +
        '<div id="import-summary" class="text-[11.5px] text-slate-500" data-testid="import-summary-bar">' + esc(summaryText) + '</div>' +
      '</div>' +
      '<div id="import-list" class="flex-1 overflow-y-auto px-4 py-3 space-y-2" data-testid="import-list">' + body + '</div>' +
      (pi.message ? '<div class="px-5 py-2 text-[12px] font-bold text-fastfive-main border-t border-slate-100" data-testid="import-message">' + esc(pi.message) + '</div>' : '') +
      '<div class="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">' +
        '<button type="button" data-action="close-import" class="px-3.5 py-2 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200">닫기</button>' +
        '<button type="button" data-action="run-import" data-testid="run-import" class="px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark disabled:opacity-50"' +
          (busy || !selectedCount ? ' disabled' : '') + '>' +
          (pi.busy ? '등록 중…' : '선택 항목 VC매물로 등록' + (selectedCount ? ' (' + selectedCount + ')' : '')) + '</button>' +
      '</div>';
    modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  };
  const runProposalImport = async () => {
    const pi = state.proposalImport;
    if (!pi || !pi.open || pi.busy || pi.loading) return;
    if (!state.auth) { pi.error = 'Google 로그인이 필요합니다.'; renderProposalImport(); return; }
    const picked = (pi.items || []).filter((x) => x && x.checked && !x.duplicate && !x.error && x.record);
    if (!picked.length) { toast('등록할 제안서를 선택해 주세요.'); return; }
    pi.busy = true; pi.error = ''; pi.message = '';
    renderProposalImport();
    try {
      const records = [];
      const skipped = [];
      const working = (state.managed.items || []).slice();
      picked.forEach((row) => {
        const dup = Core.managedDuplicateMatch(working, Object.assign({}, row.record, {
          slug: row.slug, fileName: row.fileName, addressLabel: row.addressLabel
        }));
        if (dup) { skipped.push(row.title || row.addressLabel || row.fileName); return; }
        const rec = Object.assign({}, row.record, { createdBy: state.auth.email, updatedBy: state.auth.email });
        records.push(rec);
        working.push(rec);
      });
      if (!records.length) {
        pi.busy = false;
        pi.message = '선택한 제안서는 모두 이미 등록된 물건이라 새로 등록하지 않았습니다.';
        renderProposalImport();
        return;
      }
      const res = await driveApi().saveManagedProperties(records);
      const props = (res && res.data && Array.isArray(res.data.properties)) ? res.data.properties : state.managed.items.concat(records);
      state.managed.items = decorateManagedList(props);
      state.managed.loaded = true;
      if (state.managed.scope === 'mine' && !state.managed.items.some(isMyManaged)) state.managed.scope = 'all';
      const added = (res && typeof res.added === 'number') ? res.added : records.length;
      pi.busy = false;
      closeProposalImport();
      toast('드라이브 제안서에서 VC매물 ' + added + '건을 등록했습니다.' + (skipped.length ? ' (이미 등록 ' + skipped.length + '건 건너뜀)' : ''));
      ensureManagedImagesLoaded(state.managed.items);
      renderAll();
    } catch (err) {
      pi.busy = false;
      if (handleAuthError(err)) { closeProposalImport(); return; }
      pi.error = '등록하지 못했습니다: ' + errorText(err);
      renderProposalImport();
    }
  };

  // ── VC매물 등록·수정·삭제 ────────────────────────────────────
  // 사업성검토: 연결된 제안서가 있으면 대시보드(새 창), 없으면 안내만
  const openManagedProposal = (m) => {
    if (!m) return;
    const pf = managedProposalFile(m);
    if (pf && pf.fileId) { window.open(Core.buildDashboardUrl(pf), '_blank', 'noopener'); return; }
    toast('연결된 제안서가 없습니다. [수정]에서 제안서를 연결해 주세요.');
  };
  const onMapSelect = (item) => {
    if (!item) return;
    if (item._ffId) {
      const b = state.ff.branches.find((x) => x && x.id === item._ffId);
      if (b) { focusBranch(b); return; }
    }
    if (item._managedId) {
      const m = managedById(item._managedId) || managedByKey(item.key);
      if (m) { openDetail(managedToBuilding(m)); return; }
    }
    openDetail(item);
  };

  // 지도 범례·카테고리 칩 클릭 — '전체' / 작업모드 6종 / 'FF지점' (다시 누르면 해제)
  const onCategoryClick = (key) => {
    if (state.tab === 'search') return;
    const fromActivity = state.tab === 'activity';
    if (fromActivity) state.tab = 'managed'; // 활동로그에서 범례를 누르면 VC매물 탭으로 돌아와 적용
    if (key === 'ALL') {
      state.managed.ffOnly = false;
      state.managed.workMode = '';
    } else if (key === 'FF') {
      // FF지점만 보기로 들어갈 때는 FF지점 지도 표시도 함께 켠다
      if (!state.managed.ffOnly && state.managed.ffHidden) {
        state.managed.ffHidden = false;
        try { localStorage.setItem('fastfive_ff_hidden', '0'); } catch (e) {}
      }
      state.managed.ffOnly = !state.managed.ffOnly;
      if (state.managed.ffOnly) state.managed.workMode = '';
    } else {
      const was = !state.managed.ffOnly && state.managed.workMode === key;
      state.managed.ffOnly = false;
      state.managed.workMode = was ? '' : key;
    }
    const msel = $('m-mode');
    if (msel) msel.value = state.managed.workMode || '';
    saveUserPrefs();
    if (fromActivity) renderAll(); else renderManaged();
  };

  // FF지점 지도 표시 on/off 스위치 — FF지점 마커만 따로 켜고 끈다 (설정은 localStorage 에 유지)
  const onToggleFf = () => {
    if (state.tab === 'search') return;
    const fromActivity = state.tab === 'activity';
    if (fromActivity) state.tab = 'managed';
    state.managed.ffHidden = !state.managed.ffHidden;
    if (state.managed.ffHidden) state.managed.ffOnly = false; // FF지점을 숨기면 FF전용 보기는 해제
    try { localStorage.setItem('fastfive_ff_hidden', state.managed.ffHidden ? '1' : '0'); } catch (e) {}
    saveUserPrefs();
    if (fromActivity) renderAll(); else renderManaged();
  };

  const openManageForm = (building, existing) => {
    if (!state.auth) { toast('물건을 등록하려면 Google 로그인 후 다시 시도해 주세요.'); return; }
    if (!building) return;
    const m = existing || managedByKey(building.key);
    const base = m ? managedToBuilding(m) : building;
    // 기존 데이터에 항목(imageCategories)이 없으면 기본 항목(조감도·평면도)을 만든다
    const cats = (m && Array.isArray(m.imageCategories) && m.imageCategories.length)
      ? m.imageCategories.filter((c, i, arr) => typeof c === 'string' && c.trim() && arr.indexOf(c) === i)
      : Drive.DEFAULT_IMAGE_CATEGORIES.slice();
    const fallbackCat = cats[0] || Drive.DEFAULT_IMAGE_CATEGORIES[0];
    const imgs = (m && Array.isArray(m.images) ? m.images : []).map((im) => ({
      fileId: im.fileId || '', name: im.name || '',
      category: (im.category && cats.indexOf(im.category) >= 0) ? im.category : fallbackCat,
      isCover: !!(im.isCover || im.role === 'highlight'),
      url: im.fileId ? (state.managed.imageUrls[im.fileId] || '') : '',
      _newUrl: false
    }));
    Core.ensureSingleCover(imgs);
    state.manageForm = {
      mode: m ? 'edit' : 'create',
      recordId: m ? (m.id || '') : '',
      buildingKey: base.key || '',
      buildingName: base.name || '',
      address: base.address || base.road || base.jibun || '',
      jibun: base.jibun || '',
      district: base.district || '',
      dong: base.dong || '',
      building: base,
      name: m ? (m.name || '') : '',
      grade: m ? (m.grade || '') : '',
      workMode: m ? (Core.normalizeWorkMode(m.workMode) || '상담중') : '상담중',
      manager: m ? (Core.reconcileManagedManager(m).manager || '') : '',
      managerEmail: m ? (Core.reconcileManagedManager(m).managerEmail || '') : '',
      note: m ? (m.note || '') : '',
      proposalFile: (m && m.proposalFile) ? Object.assign({}, m.proposalFile) : null,
      imageCategories: cats,
      activeCategory: fallbackCat,
      newCategory: '',
      categoryError: '',
      pendingCategoryDelete: null,
      images: imgs,
      existing: m || null,
      virtualBusy: false,
      virtualError: '',
      virtualRequest: null,
      busy: false,
      error: ''
    };
    renderManageForm();
  };

  const closeManageForm = (saved) => {
    const f = state.manageForm;
    if (f && Array.isArray(f.images) && !saved) {
      f.images.forEach((im) => { if (im && im._newUrl && im.url) { try { URL.revokeObjectURL(im.url); } catch (e) {} } });
    }
    state.manageForm = null;
    const modal = $('manage-modal');
    if (modal) modal.classList.add('hidden');
    if (!state.detail.building && !state.picker.open) document.body.classList.remove('modal-open');
  };

  // ── 이미지 항목(카테고리) 편집 헬퍼 ──
  const ensureFormCover = (f) => {
    if (!f || !Array.isArray(f.images)) return;
    Core.ensureSingleCover(f.images);
  };
  const formCategoryName = (f, category) => {
    if (!f) return Drive.DEFAULT_IMAGE_CATEGORIES[0];
    if (category && f.imageCategories.indexOf(category) >= 0) return category;
    if (f.activeCategory && f.imageCategories.indexOf(f.activeCategory) >= 0) return f.activeCategory;
    return f.imageCategories[0] || Drive.DEFAULT_IMAGE_CATEGORIES[0];
  };
  const addImagesToForm = (f, category, files) => {
    if (!f) return 0;
    const cat = formCategoryName(f, category);
    const list = Array.prototype.slice.call(files || []);
    let added = 0;
    list.forEach((file) => {
      if (!file || !/^image\//.test(file.type || '')) return;
      if (file.size > 15 * 1024 * 1024) { toast('이미지 한 장은 15MB 이하만 올릴 수 있습니다.'); return; }
      const url = URL.createObjectURL(file);
      f.images.push({ fileId: '', name: file.name || 'image', category: cat, isCover: false, url: url, _file: file, _newUrl: true });
      added++;
    });
    if (added) {
      f.activeCategory = cat;
      f.categoryError = '';
      ensureFormCover(f);
    }
    return added;
  };
  const removeFormCategory = (f, category, moveTarget) => {
    if (!f || !category) return;
    const rest = [];
    f.images.forEach((im) => {
      if (!im || im.category !== category) { if (im) rest.push(im); return; }
      if (moveTarget) { im.category = moveTarget; rest.push(im); return; }
      if (im._newUrl && im.url) { try { URL.revokeObjectURL(im.url); } catch (e) {} }
    });
    f.images = rest;
    f.imageCategories = f.imageCategories.filter((c) => c !== category);
    if (f.activeCategory === category) f.activeCategory = moveTarget || f.imageCategories[0] || '';
    if (f.pendingCategoryDelete && f.pendingCategoryDelete.category === category) f.pendingCategoryDelete = null;
    ensureFormCover(f);
  };

  const renderManageForm = () => {
    const modal = $('manage-modal');
    const panel = $('manage-panel');
    if (!modal || !panel) return;
    const f = state.manageForm;
    if (!f) { modal.classList.add('hidden'); return; }
    const b = f.building || {};
    const gradeOpts = '<option value="">등급 미지정</option>' + Core.GRADES.map((g) => '<option value="' + esc(g) + '"' + (f.grade === g ? ' selected' : '') + '>' + esc(g) + '</option>').join('');
    const modeOpts = Core.WORK_MODES.map((w) => '<option value="' + esc(w.key) + '"' + (f.workMode === w.key ? ' selected' : '') + '>' + esc(w.key) + '</option>').join('');
    // 담당자: 명단(vc이름.xlsx)에서 고른다. 명단에 없는 기존 자유 입력 이름은 그대로 선택지로 남겨 상실하지 않게 한다.
    const rosterHasManager = Core.TEAM_MEMBERS.some((x) => x.name === f.manager);
    const legacyManager = (f.manager && !rosterHasManager) ? f.manager : '';
    const managerOpts = '<option value="">담당자 없음</option>' +
      Core.TEAM_MEMBERS.map((x) => '<option value="' + esc(x.name) + '"' + (f.manager === x.name ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') +
      (legacyManager ? '<option value="' + esc(legacyManager) + '" selected>' + esc(legacyManager) + ' (명단에 없음)</option>' : '');
    const managerMember = Core.teamMemberFromValue(f.manager);
    const managerEmailText = managerMember
      ? managerMember.email
      : (f.manager ? '명단에 없는 이름이라 이메일이 저장되지 않습니다' : '명단에서 고르면 담당자 이메일도 함께 저장됩니다');
    const catOptions = (exclude) => f.imageCategories.filter((c) => c !== exclude)
      .map((c) => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
    const imageTileHtml = (im, i) => {
      const url = im.url || (im.fileId ? (state.managed.imageUrls[im.fileId] || '') : '');
      return '<div class="relative rounded-lg overflow-hidden border ' + (im.isCover ? 'border-fastfive-main ring-2 ring-fastfive-main/30' : 'border-slate-200') + ' bg-slate-100 w-24 h-20 shrink-0" data-testid="manage-image" data-idx="' + i + '" data-category="' + esc(im.category) + '">' +
        (url ? '<img src="' + esc(url) + '" alt="" class="w-full h-full object-cover" />' : '<div class="w-full h-full flex items-center justify-center text-[10px] text-slate-400">이미지</div>') +
        (im.isCover ? '<span class="absolute left-1 top-1 px-1.5 py-0.5 rounded bg-fastfive-main text-white text-[9px] font-extrabold">대표</span>' : '') +
        '<div class="absolute inset-x-1 bottom-1 flex gap-1 justify-center">' +
          (!im.isCover ? '<button type="button" data-action="manage-set-highlight" data-idx="' + i + '" class="px-1.5 py-0.5 rounded bg-white/90 text-slate-700 text-[9px] font-bold hover:bg-white">대표로</button>' : '') +
          '<button type="button" data-action="manage-remove-image" data-idx="' + i + '" class="px-1.5 py-0.5 rounded bg-white/90 text-rose-600 text-[9px] font-bold hover:bg-white">삭제</button>' +
        '</div></div>';
    };
    const categoriesHtml = f.imageCategories.map((cat, ci) => {
      const catImages = f.images.map((im, i) => ({ im, i })).filter((x) => x.im && x.im.category === cat);
      const tiles = catImages.map((x) => imageTileHtml(x.im, x.i)).join('');
      const active = f.activeCategory === cat;
      return '<div class="rounded-xl border ' + (active ? 'border-fastfive-main ring-1 ring-fastfive-main/30 bg-fastfive-bg/30' : 'border-slate-200 bg-white') + ' p-2.5 space-y-2" data-testid="manage-category" data-category="' + esc(cat) + '" data-cidx="' + ci + '" data-active="' + (active ? 'true' : 'false') + '">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex items-center gap-1.5 min-w-0">' +
            '<input type="text" data-testid="manage-category-name" data-cidx="' + ci + '" value="' + esc(cat) + '" aria-label="항목 이름" title="항목 이름을 고쳐 쓰세요" maxlength="20" class="w-36 px-2 py-1 text-[12px] font-extrabold text-slate-800 bg-transparent border border-transparent hover:border-slate-200 focus:border-fastfive-main focus:bg-white rounded" />' +
            '<span class="text-[10px] text-slate-400 tabular-nums" data-testid="manage-category-count">' + catImages.length + '장</span>' +
            '<span class="text-[10px] font-bold text-fastfive-main' + (active ? '' : ' hidden') + '" data-testid="manage-category-selected">선택됨</span>' +
          '</div>' +
          '<div class="flex items-center gap-1.5">' +
            '<label class="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-200 rounded-md text-[10px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer">' +
              '<input type="file" accept="image/*" multiple class="hidden" data-testid="manage-category-file" data-cidx="' + ci + '" data-category="' + esc(cat) + '" />+ 사진 추가</label>' +
            '<button type="button" data-action="manage-remove-category" data-cidx="' + ci + '" data-testid="manage-remove-category" class="px-2 py-1 bg-white border border-rose-200 text-rose-600 text-[10px] font-bold rounded-md hover:bg-rose-50">항목 삭제</button>' +
          '</div>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2 min-h-[64px] rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-2" data-testid="manage-category-drop" data-cidx="' + ci + '" data-category="' + esc(cat) + '">' +
          (tiles || '<div class="w-full text-center text-[11px] text-slate-400 py-3" data-testid="manage-category-empty">사진을 여기로 끌어다 놓거나 [+ 사진 추가]를 누르세요.</div>') +
        '</div>' +
      '</div>';
    }).join('');
    const pendingDel = f.pendingCategoryDelete;
    const pendingDelHtml = pendingDel ? (
      '<div class="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2" data-testid="manage-category-delete-confirm">' +
        '<div class="text-[12px] font-bold text-amber-900">‘' + esc(pendingDel.category) + '’ 항목에 사진 ' + esc(pendingDel.count) + '장이 있습니다. 어떻게 할까요?</div>' +
        '<div class="flex flex-wrap items-center gap-2">' +
          '<select id="mf-move-target" data-testid="manage-move-target" class="px-2 py-1.5 text-[12px] border border-slate-200 rounded-lg bg-white">' + catOptions(pendingDel.category) + '</select>' +
          '<button type="button" data-action="manage-confirm-move-category" data-testid="manage-confirm-move-category" class="px-2.5 py-1.5 bg-fastfive-main text-white text-[11px] font-bold rounded-lg hover:bg-fastfive-dark">다른 항목으로 이동</button>' +
          '<button type="button" data-action="manage-confirm-remove-category" data-testid="manage-confirm-remove-category" class="px-2.5 py-1.5 bg-white border border-rose-200 text-rose-600 text-[11px] font-bold rounded-lg hover:bg-rose-50">사진도 함께 삭제</button>' +
          '<button type="button" data-action="manage-cancel-remove-category" data-testid="manage-cancel-remove-category" class="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-600 text-[11px] font-bold rounded-lg hover:bg-slate-100">취소</button>' +
        '</div>' +
      '</div>'
    ) : '';
    const pf = f.proposalFile;
    panel.innerHTML = '<div class="p-5 border-b border-slate-100 flex items-start justify-between gap-3 sticky top-0 bg-white z-10">' +
      '<div><div class="text-lg font-extrabold text-slate-900" data-testid="manage-title">' + (f.mode === 'edit' ? 'VC매물 수정' : 'VC매물 등록') + '</div>' +
      '<div class="text-[12px] text-slate-500 mt-0.5">건축물대장 정보는 자동으로 채워졌습니다. 물건명·등급·작업모드를 정해 저장하세요.</div></div>' +
      '<button type="button" data-action="close-manage" class="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 font-bold" aria-label="닫기">✕</button></div>' +
      '<div class="p-5 space-y-4">' +
        '<div class="rounded-xl bg-fastfive-bg/50 border border-fastfive-light/30 p-3 text-[12px] space-y-1">' +
          '<div class="font-extrabold text-slate-800">' + esc(b.name || '(건물명 없음)') + '</div>' +
          '<div class="text-slate-600">' + esc(f.address || '-') + (f.jibun ? ' · 지번 ' + esc(f.jibun) : '') + '</div>' +
          '<div class="text-slate-500 tabular-nums">' + esc(f.district || '') + ' · 연면적 ' + esc(Core.formatNumber(b.totArea, 1)) + '㎡ (' + esc(Core.formatNumber(Core.sqmToPyung(b.totArea), 1)) + '평) · 지상 ' + esc(b.floorsAbove) + '층 · ' + esc(b.use || '-') + ' · 사용승인 ' + esc(b.approved || '-') + '</div>' +
          '<div class="text-[11px] text-slate-400 font-mono">관리번호 ' + esc(f.buildingKey || '') + '</div>' +
        '</div>' +
        '<div class="grid grid-cols-1 md:grid-cols-2 gap-3">' +
          '<div class="md:col-span-2"><label class="block text-[11px] font-bold text-slate-500 mb-1" for="mf-name">물건명 * <span class="font-normal text-slate-400">예: 강남4호점</span></label>' +
            '<input id="mf-name" type="text" data-testid="manage-name" value="' + esc(f.name) + '" placeholder="우리끼리 부르는 물건 이름" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40" /></div>' +
          '<div><label class="block text-[11px] font-bold text-slate-500 mb-1" for="mf-grade">등급</label>' +
            '<select id="mf-grade" data-testid="manage-grade" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">' + gradeOpts + '</select></div>' +
          '<div><label class="block text-[11px] font-bold text-slate-500 mb-1" for="mf-mode">작업모드</label>' +
            '<select id="mf-mode" data-testid="manage-mode" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">' + modeOpts + '</select></div>' +
          '<div><label class="block text-[11px] font-bold text-slate-500 mb-1" for="mf-manager">담당자</label>' +
            '<select id="mf-manager" data-testid="manage-manager" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40">' + managerOpts + '</select>' +
            '<div id="mf-manager-email" class="mt-1 text-[10.5px] text-slate-400 truncate">' + esc(managerEmailText) + '</div></div>' +
          '<div><label class="block text-[11px] font-bold text-slate-500 mb-1">제안서 JSON</label>' +
            (pf ? '<div class="flex flex-wrap items-center gap-2 text-[12px]"><span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-fastfive-bg text-fastfive-main font-bold"><span class="px-1 rounded bg-white text-[10px]">' + esc(pf.district || '') + '</span>' + esc(pf.addressLabel || pf.fileName) + '</span>' +
              '<button type="button" data-action="open-picker" data-target="managed" class="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold text-slate-600 hover:bg-slate-100">다른 제안서</button>' +
              '<button type="button" data-action="manage-clear-proposal" class="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold text-slate-500 hover:bg-slate-100">연결 해제</button></div>'
            : '<button type="button" data-action="open-picker" data-target="managed" class="px-3 py-2 bg-white border border-fastfive-main/40 text-fastfive-main text-xs font-bold rounded-lg hover:bg-fastfive-bg">드라이브에서 제안서 선택</button>') +
          '</div>' +
          '<div class="md:col-span-2"><label class="block text-[11px] font-bold text-slate-500 mb-1" for="mf-note">메모</label>' +
            '<textarea id="mf-note" rows="2" placeholder="메모" class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">' + esc(f.note) + '</textarea></div>' +
          '<div class="md:col-span-2">' +
            '<div class="flex flex-wrap items-center justify-between gap-2 mb-1">' +
              '<label class="text-[11px] font-bold text-slate-500" for="mf-images">이미지 <span class="font-normal text-slate-400">항목별 관리 · 대표(하이라이트) 1장 · 드래그&드롭/파일 선택 (Google 드라이브 물건관리/이미지)</span></label>' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<button type="button" data-action="manage-virtual-cover" data-testid="manage-virtual-cover" title="연결된 제안서의 건축규모로 실사형 가상 조감도를 만들어 달라고 요청합니다" class="px-3 py-1.5 bg-white border border-fastfive-main/40 text-fastfive-main text-[11px] font-bold rounded-lg hover:bg-fastfive-bg disabled:opacity-50"' + (f.virtualBusy ? ' disabled' : '') + '>' + (f.virtualBusy ? '요청 중…' : '가상 조감도 만들기') + '</button>' +
                '<label class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer">' +
                  '<input id="mf-images" type="file" accept="image/*" multiple data-testid="manage-image-input" class="hidden" />+ 이미지 추가 <span class="font-normal text-slate-400">→ <span data-testid="manage-active-category">' + esc(f.activeCategory || formCategoryName(f, '')) + '</span></span></label>' +
              '</div>' +
            '</div>' +
            '<div class="flex flex-wrap items-center gap-1.5 mb-2">' +
              '<input id="mf-new-category" type="text" data-testid="manage-new-category" value="' + esc(f.newCategory || '') + '" placeholder="새 항목 이름 (예: 투시도)" maxlength="20" class="w-40 px-2.5 py-1.5 text-[12px] border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40" />' +
              '<button type="button" data-action="manage-add-category" data-testid="manage-add-category" class="px-2.5 py-1.5 bg-white border border-fastfive-main/40 text-fastfive-main text-[11px] font-bold rounded-lg hover:bg-fastfive-bg">+ 항목 추가</button>' +
              (f.categoryError ? '<span data-testid="manage-category-error" class="text-[11px] font-bold text-rose-600">' + esc(f.categoryError) + '</span>' : '') +
            '</div>' +
            '<div class="space-y-2" data-testid="manage-images" data-active-category="' + esc(f.activeCategory || '') + '">' + (categoriesHtml || '') + pendingDelHtml + '</div>' +
            (f.virtualError ? '<div class="mt-2 rounded-xl border border-rose-200 bg-rose-50/60 p-2.5 text-[11.5px] font-bold text-rose-700" data-testid="manage-virtual-error">' + esc(f.virtualError) + '</div>' : '') +
            (f.virtualRequest ? '<div class="mt-2 rounded-xl border border-fastfive-light/40 bg-fastfive-bg/40 p-3 space-y-1.5" data-testid="manage-virtual-request">' +
              '<div class="text-[12px] font-extrabold text-fastfive-dark">가상 조감도 생성을 요청했습니다</div>' +
              '<div class="text-[11px] text-slate-600 leading-relaxed">요청 기록을 Drive <b>' + esc(f.virtualRequest.folderName || '물건관리/가상조감도요청') + '</b> 폴더에 저장했습니다 (' + esc(f.virtualRequest.fileName || '') + ').<br/>이 페이지에는 AI 이미지 생성 기능이 없어 바로 그림이 나오지는 않습니다 — 요청을 확인한 담당 에이전트가 제안서 건축규모대로 실사형 가상 조감도(4:3)를 만들어 물건관리/이미지 폴더에 올리면 이 물건의 대표사진으로 붙습니다. 지금 바로 만들려면 채팅에서 ‘가상 조감도 만들어줘’라고 알려 주세요.</div>' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<button type="button" data-action="manage-copy-virtual-prompt" data-testid="manage-copy-virtual-prompt" class="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-slate-100">프롬프트 복사</button>' +
                '<span class="text-[10.5px] text-slate-400">다른 이미지 생성 도구에 붙여 넣어도 됩니다</span>' +
              '</div>' +
              '<textarea readonly data-testid="manage-virtual-prompt" rows="3" class="w-full text-[10.5px] leading-relaxed text-slate-500 bg-white border border-slate-200 rounded-lg p-2 resize-none">' + esc(f.virtualRequest.prompt || '') + '</textarea>' +
            '</div>' : '') +
          '</div>' +
        '</div>' +
        (f.error ? '<div data-testid="manage-error" class="text-[12px] font-bold text-rose-600">' + esc(f.error) + '</div>' : '') +
        '<div class="flex flex-wrap items-center justify-between gap-2 pt-1">' +
          '<div>' + (f.mode === 'edit' ? '<button type="button" data-action="delete-managed" data-id="' + esc(f.recordId) + '" class="px-3 py-2 bg-white border border-rose-200 text-rose-600 text-xs font-bold rounded-lg hover:bg-rose-50">물건 삭제</button>' : '') + '</div>' +
          '<div class="flex items-center gap-2">' +
            '<button type="button" data-action="close-manage" class="px-3.5 py-2 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200">취소</button>' +
            '<button type="button" data-action="save-managed" id="save-managed-btn" data-testid="manage-save" class="px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark disabled:opacity-50"' + (f.busy ? ' disabled' : '') + '>' + (f.busy ? '저장 중…' : (f.mode === 'edit' ? '수정 저장' : '물건 등록')) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  };

  // 가상 조감도 만들기 — 연결된 제안서 건축규모로 프롬프트를 만들어 Drive '물건관리/가상조감도요청' 폴더에 요청 JSON 을 기록한다.
  // 정적 페이지에는 AI 이미지 생성 백엔드가 없어 이미지를 직접 만들 수 없다 → 요청 기록 + 프롬프트 복사 + 안내를 제공하고,
  // 담당 에이전트가 요청을 읽어 de image(실사형 4:3)로 생성해 물건관리/이미지 폴더에 올리고 virtual-covers.json 매핑을 등록한다.
  const requestVirtualCover = async () => {
    const f = state.manageForm;
    if (!f || f.virtualBusy) return;
    if (!state.auth) { f.virtualError = '가상 조감도 요청을 저장하려면 Google 로그인이 필요합니다.'; renderManageForm(); return; }
    const pf = f.proposalFile;
    if (!pf || !pf.fileId) {
      f.virtualError = '가상 조감도를 만들려면 먼저 제안서 JSON을 연결해 주세요. (제안서 JSON 항목에서 [드라이브에서 제안서 선택])';
      f.virtualRequest = null;
      renderManageForm();
      return;
    }
    f.virtualBusy = true;
    f.virtualError = '';
    renderManageForm();
    try {
      const api = driveApi();
      const text = await api.readFileText(pf.fileId);
      let data;
      try { data = JSON.parse(text); } catch (e) { throw new Error('제안서 JSON 형식이 올바르지 않습니다.'); }
      const b = f.building || {};
      const built = Core.virtualCoverPrompt(data, { name: f.name || b.name || '', address: f.address || '' });
      const res = await api.saveVirtualCoverRequest({
        buildingKey: f.buildingKey,
        name: f.name || b.name || '',
        address: f.address || b.address || '',
        district: f.district || b.district || '',
        proposalFile: pf,
        summary: built.summary,
        prompt: built.prompt,
        requestedBy: state.auth.email
      });
      f.virtualBusy = false;
      f.virtualRequest = {
        fileId: res.fileId, fileName: res.fileName, folderName: res.folderName, prompt: built.prompt
      };
      renderManageForm();
      toast('가상 조감도 생성을 Drive에 요청했습니다.');
    } catch (err) {
      f.virtualBusy = false;
      if (handleAuthError(err)) { renderManageForm(); return; }
      f.virtualError = '가상 조감도 요청을 저장하지 못했습니다: ' + errorText(err);
      renderManageForm();
    }
  };
  const copyVirtualPrompt = () => {
    const f = state.manageForm;
    const prompt = f && f.virtualRequest ? String(f.virtualRequest.prompt || '') : '';
    if (!prompt) return;
    const fallback = () => {
      try {
        const ta = document.querySelector('[data-testid="manage-virtual-prompt"]');
        if (ta) { ta.focus(); ta.select(); document.execCommand('copy'); }
        toast('가상 조감도 프롬프트를 복사했습니다.');
      } catch (e) { toast('프롬프트를 복사하지 못했습니다. 아래 상자에서 직접 선택해 복사해 주세요.'); }
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(prompt).then(() => toast('가상 조감도 프롬프트를 복사했습니다.'), fallback);
    } else {
      fallback();
    }
  };

  const saveManagedForm = async () => {
    const f = state.manageForm;
    if (!f || f.busy) return;
    if (!state.auth) { f.error = 'Google 로그인이 필요합니다.'; renderManageForm(); return; }
    const v = Core.validateManagedInput({ name: f.name, workMode: f.workMode, grade: f.grade });
    if (!v.ok) { f.error = v.message; renderManageForm(); return; }
    f.busy = true;
    f.error = '';
    renderManageForm();
    try {
      const api = driveApi();
      const uploaded = await api.mapLimit(f.images, 3, async (im) => {
        if (!im.fileId && im._file) {
          const up = await api.uploadManagedImage(im._file);
          im.fileId = up.fileId;
          im.name = up.name || im.name;
          delete im._file;
          if (im.url) { state.managed.imageUrls[up.fileId] = im.url; im._newUrl = false; }
        }
        return im.fileId ? { fileId: im.fileId, name: im.name || '', category: formCategoryName(f, im.category), isCover: !!im.isCover } : null;
      });
      const imagesOut = uploaded.filter(Boolean);
      Core.ensureSingleCover(imagesOut);
      const b = f.building || {};
      const record = {
        id: f.recordId || undefined,
        buildingKey: f.buildingKey,
        name: String(f.name || '').trim(),
        buildingName: f.buildingName || b.name || '',
        address: f.address || b.address || '',
        jibun: f.jibun || b.jibun || '',
        district: f.district || b.district || '',
        dong: f.dong || b.dong || '',
        grade: f.grade || '',
        workMode: Core.normalizeWorkMode(f.workMode) || '상담중',
        // 담당자는 명단의 한글 이름 + 이메일을 함께 저장한다(명단에 없는 옛 이름은 이메일 없이 그대로)
        manager: (Core.teamMemberFromValue(f.manager) || { name: String(f.manager || '').trim() }).name,
        managerEmail: (Core.teamMemberFromValue(f.manager) || { email: '' }).email,
        note: String(f.note || '').trim(),
        snapshot: {
          use: b.use || '', totArea: Number(b.totArea) || 0, platArea: Number(b.platArea) || 0, archArea: Number(b.archArea) || 0,
          floorsAbove: Number(b.floorsAbove) || 0, floorsBelow: Number(b.floorsBelow) || 0,
          approved: b.approved || '', height: Number(b.height) || 0, households: Number(b.households) || 0
        },
        proposalFile: f.proposalFile || null,
        imageCategories: (f.imageCategories || []).slice(),
        images: imagesOut,
        createdBy: (f.existing && f.existing.createdBy) ? f.existing.createdBy : state.auth.email,
        updatedBy: state.auth.email
      };
      if (b.lat != null && b.lng != null) { record.lat = b.lat; record.lng = b.lng; }
      const res = await api.saveManagedProperty(record);
      const props = (res && res.data && Array.isArray(res.data.properties)) ? res.data.properties : state.managed.items;
      state.managed.items = decorateManagedList(props);
      state.managed.loaded = true;
      closeManageForm(true);
      toast('물건을 저장했습니다.');
      ensureManagedImagesLoaded(state.managed.items);
      renderAll();
      if (state.detail.building && state.detail.building.key === f.buildingKey) renderDetail();
    } catch (err) {
      if (handleAuthError(err)) { f.busy = false; return; }
      f.busy = false;
      f.error = '저장하지 못했습니다: ' + errorText(err);
      renderManageForm();
    }
  };

  const deleteManagedById = async (id) => {
    if (!state.auth) return;
    const m = state.managed.items.find((x) => x && x.id === id);
    if (!m) return;
    if (!window.confirm("'" + (m.name || m.buildingName || '물건') + "'을(를) VC매물 목록에서 삭제할까요? (활동 기록은 남습니다)")) return;
    const f = state.manageForm;
    try {
      const res = await driveApi().deleteManagedProperty(id);
      const props = (res && res.data && Array.isArray(res.data.properties)) ? res.data.properties : state.managed.items.filter((x) => x.id !== id);
      state.managed.items = decorateManagedList(props);
      if (f && f.recordId === id) closeManageForm(true);
      toast('물건을 삭제했습니다.');
      renderAll();
      if (state.detail.building && state.detail.building.key === m.buildingKey) renderDetail();
    } catch (err) {
      if (handleAuthError(err)) return;
      const msg = '삭제하지 못했습니다: ' + errorText(err);
      if (state.manageForm && state.manageForm.recordId === id) { state.manageForm.error = msg; state.manageForm.busy = false; renderManageForm(); }
      else toast(msg);
    }
  };

  // ── 활동 저장 ───────────────────────────────────────────────────
  const saveActivity = async () => {
    const b = state.detail.building;
    const f = state.detail.form;
    if (!b || !f) return;
    if (!state.auth) { f.error = 'Google 로그인이 필요합니다.'; renderDetail(); return; }
    const input = {
      buildingKey: b.key,
      address: b.address,
      buildingName: b.name,
      district: b.district,
      type: f.type,
      content: f.content,
      date: f.date,
      time: f.time,
      userEmail: state.auth.email,
      userName: Core.userNameForEmail(state.auth.email), // 명단의 한글 이름으로 저장
      proposalFile: f.type === 'proposal' ? f.proposalFile : null
    };
    const v = Core.validateActivityInput(input);
    if (!v.ok) { f.error = v.message; renderDetail(); return; }
    if (f.busy) return;
    f.busy = true;
    f.error = '';
    renderDetail();
    try {
      const rec = Core.buildActivityRecord(input);
      const res = await driveApi().addActivity(rec);
      const list = (res && res.data && Array.isArray(res.data.activities)) ? res.data.activities : state.activities.concat([rec]);
      state.activities = list;
      state.activitiesByKey = Core.summarizeActivities(list);
      state.activitiesLoaded = true;
      state.activitiesVersion++;
      f.busy = false;
      f.content = '';
      f.proposalFile = null;
      f.error = '';
      f.date = Core.todayString();
      f.time = Core.nowTimeString();
      toast('활동을 저장했습니다.');
      renderAll();
    } catch (err) {
      f.busy = false;
      if (handleAuthError(err)) return;
      f.error = '저장하지 못했습니다: ' + errorText(err);
      renderDetail();
    }
  };

  // ── 이벤트 ──────────────────────────────────────────────────────
  const onFilterInput = () => {
    if (state.debounceTimer) clearTimeout(state.debounceTimer);
    state.debounceTimer = setTimeout(() => {
      state.debounceTimer = null;
      const prevQuery = state.query;
      readFiltersFromInputs();
      // 검색어에서 구를 알아낼 수 있고 지금 '서울 전체'라면 그 구만 불러온다
      if (state.query !== prevQuery) autoDetectDistrictFromQuery();
      state.page = 1;
      state.resultsCache = null;
      applyDistrictPolicy();
      saveUserPrefs();
      renderResults();
    }, 220);
  };

  const onDistrictChange = () => {
    const sel = $('f-district');
    state.district = sel ? sel.value : 'ALL';
    state.page = 1;
    state.resultsCache = null;
    applyDistrictPolicy();
    saveUserPrefs();
    renderResults();
  };

  const resetFilters = () => {
    state.query = '';
    state.purpose = '';
    state.areaMin = state.areaMax = state.landMin = state.landMax = '';
    state.floorsMin = state.floorsMax = state.yearMin = state.yearMax = '';
    state.proposalOnly = false;
    state.activityOnly = false;
    ['f-query', 'f-purpose', 'f-area-min', 'f-area-max', 'f-land-min', 'f-land-max', 'f-floors-min', 'f-floors-max', 'f-year-min', 'f-year-max'].forEach((id) => {
      const elx = $(id);
      if (elx) elx.value = '';
    });
    ['f-proposal', 'f-activity'].forEach((id) => { const elx = $(id); if (elx) elx.checked = false; });
    readFiltersFromInputs();
    state.page = 1;
    state.resultsCache = null;
    if (state.district !== 'ALL') ensureDistrict(state.district).catch(() => {});
    saveUserPrefs();
    renderResults();
  };

  const setUnit = (unit) => {
    if (unit !== 'py' && unit !== 'sqm') return;
    if (state.areaUnit === unit) return;
    const minEl = $('f-area-min');
    const maxEl = $('f-area-max');
    const conv = (raw) => {
      const v = Number(raw);
      if (!isFinite(v) || v <= 0) return '';
      return String(unit === 'py' ? Core.round(v * Core.SQM_TO_PYUNG, 1) : Core.round(v * Core.PYUNG_TO_SQM, 1));
    };
    if (minEl) minEl.value = conv(minEl.value);
    if (maxEl) maxEl.value = conv(maxEl.value);
    state.areaUnit = unit;
    if (minEl) minEl.placeholder = unit === 'py' ? '최소 평' : '최소 ㎡';
    if (maxEl) maxEl.placeholder = unit === 'py' ? '최대 평' : '최대 ㎡';
    const tg = $('unit-toggle');
    if (tg) {
      tg.querySelectorAll('button').forEach((btn) => {
        const on = btn.getAttribute('data-unit') === unit;
        btn.className = 'px-2 py-0.5 ' + (on ? 'bg-fastfive-main text-white' : 'bg-white text-slate-500 hover:bg-slate-50');
      });
    }
    readFiltersFromInputs();
    state.page = 1;
    state.resultsCache = null;
    saveUserPrefs();
    renderResults();
  };

  const handleAction = (action, target) => {
    if (action === 'login') { requestLogin(); return; }
    if (action === 'logout') { logout(); return; }
    if (action === 'save-client-id') {
      const wrap = target.parentElement;
      const inp = wrap ? wrap.querySelector('input[data-role="client-id"]') : null;
      const val = inp ? String(inp.value || '').trim() : '';
      if (!val) { toast('Google OAuth 클라이언트 ID를 입력해 주세요.'); return; }
      state.driveCfg = { clientId: val };
      writeDriveCfg(state.driveCfg);
      toast('클라이언트 ID를 저장했습니다. [Google 로그인]을 눌러 주세요.');
      renderNotice();
      if (state.detail.building) renderDetail();
      return;
    }
    if (action === 'reload-activities') { loadActivities(); return; }
    if (action === 'set-tab') {
      const rawTab = target.getAttribute('data-tab');
      const tab = (rawTab === 'search' || rawTab === 'activity') ? rawTab : 'managed';
      if (state.tab !== tab) {
        state.tab = tab;
        state.geo.fitPending = true;
        if (tab === 'search') cancelGeocodeScope('managed');
        else cancelGeocodeScope('search');
        if (tab === 'activity' && state.auth && !state.activitiesLoaded && !state.activitiesLoading) loadActivities();
        saveUserPrefs();
        renderAll();
      }
      return;
    }
    if (action === 'set-managed-scope') {
      const scope = target.getAttribute('data-scope') === 'mine' ? 'mine' : 'all';
      if (state.managed.scope !== scope) {
        state.managed.scope = scope;
        saveUserPrefs();
        renderManaged();
      }
      return;
    }
    if (action === 'set-activity-type') {
      const type = target.getAttribute('data-type') || 'all';
      if (state.activityLog.type !== type) {
        state.activityLog.type = type;
        saveUserPrefs();
        renderActivityLog();
      }
      return;
    }
    if (action === 'open-activity-building') {
      openActivityBuilding(target.getAttribute('data-key'));
      return;
    }
    if (action === 'reload-managed') { loadManagedProperties(); return; }
    if (action === 'map-category') { onCategoryClick(target.getAttribute('data-category') || 'ALL'); return; }
    if (action === 'select-ff-branch') {
      const b = state.ff.branches.find((x) => x && x.id === target.getAttribute('data-ff-id'));
      if (b) focusBranch(b);
      return;
    }
    if (action === 'open-managed') {
      const id = target.getAttribute('data-id');
      const m = managedById(id);
      if (m) openDetail(managedToBuilding(m));
      return;
    }
    if (action === 'open-managed-detail') {
      const id = target.getAttribute('data-id');
      const m = managedById(id);
      if (m) openDetail(managedToBuilding(m));
      return;
    }
    if (action === 'open-managed-proposal') {
      const id = target.getAttribute('data-id');
      const m = managedById(id);
      if (m) openManagedProposal(m);
      return;
    }
    if (action === 'edit-managed') {
      const id = target.getAttribute('data-id');
      const m = state.managed.items.find((x) => x && x.id === id);
      if (m) openManageForm(managedToBuilding(m), m);
      return;
    }
    if (action === 'open-manage-key') {
      const b = findBuildingByKey(target.getAttribute('data-key'));
      if (b) openManageForm(b);
      return;
    }
    if (action === 'delete-managed') { deleteManagedById(target.getAttribute('data-id')); return; }
    if (action === 'close-manage') { closeManageForm(false); return; }
    if (action === 'save-managed') { saveManagedForm(); return; }
    if (action === 'manage-set-highlight') {
      const f = state.manageForm;
      if (!f) return;
      const idx = Number(target.getAttribute('data-idx'));
      if (isFinite(idx) && f.images[idx]) {
        f.images.forEach((im, i) => { if (im) im.isCover = (i === idx); });
        renderManageForm();
      }
      return;
    }
    if (action === 'manage-remove-image') {
      const f = state.manageForm;
      if (!f) return;
      const idx = Number(target.getAttribute('data-idx'));
      if (isFinite(idx) && f.images[idx]) {
        const rem = f.images[idx];
        if (rem && rem._newUrl && rem.url) { try { URL.revokeObjectURL(rem.url); } catch (e) {} }
        f.images.splice(idx, 1);
        ensureFormCover(f); // 대표가 지워지면 남은 첫 장이 대표로
        renderManageForm();
      }
      return;
    }
    if (action === 'manage-add-category') {
      const f = state.manageForm;
      if (!f) return;
      const inp = $('mf-new-category');
      const raw = inp ? inp.value : (f.newCategory || '');
      const v = Core.validateImageCategoryName({ name: raw, categories: f.imageCategories });
      if (!v.ok) { f.newCategory = String(raw || ''); f.categoryError = v.message; renderManageForm(); return; }
      f.imageCategories.push(v.name);
      f.activeCategory = v.name;
      f.newCategory = '';
      f.categoryError = '';
      renderManageForm();
      return;
    }
    if (action === 'manage-remove-category') {
      const f = state.manageForm;
      if (!f) return;
      const cidx = Number(target.getAttribute('data-cidx'));
      const name = f.imageCategories[cidx];
      if (!name) return;
      if (f.imageCategories.length <= 1) { toast('이미지 항목은 최소 1개가 필요합니다.'); return; }
      const count = f.images.filter((im) => im && im.category === name).length;
      if (count > 0) {
        f.pendingCategoryDelete = { category: name, count: count };
        renderManageForm();
      } else {
        removeFormCategory(f, name, null);
        renderManageForm();
      }
      return;
    }
    if (action === 'manage-cancel-remove-category') {
      const f = state.manageForm;
      if (!f) return;
      f.pendingCategoryDelete = null;
      renderManageForm();
      return;
    }
    if (action === 'manage-confirm-remove-category') {
      const f = state.manageForm;
      if (!f || !f.pendingCategoryDelete) return;
      removeFormCategory(f, f.pendingCategoryDelete.category, null);
      renderManageForm();
      return;
    }
    if (action === 'manage-confirm-move-category') {
      const f = state.manageForm;
      if (!f || !f.pendingCategoryDelete) return;
      const from = f.pendingCategoryDelete.category;
      const sel = $('mf-move-target');
      const to = sel ? sel.value : '';
      if (!to || to === from || f.imageCategories.indexOf(to) < 0) { toast('사진을 옮길 다른 항목을 골라 주세요.'); return; }
      removeFormCategory(f, from, to);
      f.activeCategory = to;
      renderManageForm();
      return;
    }
    if (action === 'manage-clear-proposal') {
      if (state.manageForm) { state.manageForm.proposalFile = null; renderManageForm(); }
      return;
    }
    if (action === 'open-detail') {
      const idx = Number(target.getAttribute('data-idx'));
      const b = state.pageItems[idx];
      if (b) openDetail(b);
      return;
    }
    if (action === 'open-detail-key') {
      const b = findBuildingByKey(target.getAttribute('data-key'));
      if (b) openDetail(b);
      return;
    }
    if (action === 'close-detail') { closeDetail(); return; }
    if (action === 'open-proposal' || action === 'open-proposal-file') {
      openProposalById(target.getAttribute('data-actid'), target.getAttribute('data-key'));
      return;
    }
    if (action === 'page') {
      const n = Number(target.getAttribute('data-page'));
      if (isFinite(n) && n > 0) {
        state.page = n;
        renderResults();
        const main = document.querySelector('main');
        if (main && typeof main.scrollIntoView === 'function') window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    if (action === 'reset-filters') { resetFilters(); return; }
    if (action === 'retry-district') {
      const name = state.district;
      if (name && name !== 'ALL') {
        state.loaded.delete(name);
        state.resultsCache = null;
        ensureDistrict(name).catch(() => {});
        renderResults();
      }
      return;
    }
    if (action === 'load-all') { loadAllDistricts(); return; }
    if (action === 'set-type') {
      if (!state.detail.form) return;
      state.detail.form.type = target.getAttribute('data-type') || 'call';
      state.detail.form.error = '';
      renderDetail();
      return;
    }
    if (action === 'open-picker') { openPicker(target.getAttribute('data-target')); return; }
    if (action === 'close-picker') { closePicker(); return; }
    if (action === 'reload-projects') { loadProjects(); return; }
    if (action === 'open-proposal-import') { openProposalImport(); return; }
    if (action === 'close-import') { closeProposalImport(); return; }
    if (action === 'search-import') {
      const inp = $('import-query');
      const q = inp ? inp.value : ((state.proposalImport && state.proposalImport.query) || '');
      loadProposalImport({ mode: 'search', query: q });
      return;
    }
    if (action === 'load-all-import') { loadProposalImport({ mode: 'all' }); return; }
    if (action === 'retry-import') {
      const pi = state.proposalImport || {};
      if (pi.mode === 'all') loadProposalImport({ mode: 'all' });
      else if (pi.query) loadProposalImport({ mode: 'search', query: pi.query });
      return;
    }
    if (action === 'run-import') { runProposalImport(); return; }
    if (action === 'manage-virtual-cover') { requestVirtualCover(); return; }
    if (action === 'manage-copy-virtual-prompt') { copyVirtualPrompt(); return; }
    if (action === 'pick-project') {
      const idx = Number(target.closest('[data-action="pick-project"]').getAttribute('data-idx'));
      pickProject(idx);
      return;
    }
    if (action === 'clear-proposal') {
      if (state.detail.form) { state.detail.form.proposalFile = null; renderDetail(); }
      return;
    }
    if (action === 'save-activity') { saveActivity(); return; }
  };

  const bindEvents = () => {
    document.addEventListener('click', (e) => {
      const target = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!target) return;
      const action = target.getAttribute('data-action');
      if (action === 'open-proposal') e.preventDefault();
      handleAction(action, target);
    });

    // 필터 입력
    const queryEl = $('f-query');
    if (queryEl) {
      queryEl.addEventListener('input', onFilterInput);
      queryEl.addEventListener('search', onFilterInput);
    }
    const qClear = $('f-query-clear');
    if (qClear) {
      qClear.addEventListener('click', () => {
        if (queryEl) queryEl.value = '';
        readFiltersFromInputs();
        state.page = 1;
        state.resultsCache = null;
        saveUserPrefs();
        renderResults();
      });
    }
    ['f-purpose', 'f-sort'].forEach((id) => {
      const elx = $(id);
      if (elx) elx.addEventListener('change', () => {
        readFiltersFromInputs();
        state.page = 1;
        state.resultsCache = null;
        saveUserPrefs();
        renderResults();
      });
    });
    ['f-area-min', 'f-area-max', 'f-land-min', 'f-land-max', 'f-floors-min', 'f-floors-max', 'f-year-min', 'f-year-max'].forEach((id) => {
      const elx = $(id);
      if (elx) elx.addEventListener('input', onFilterInput);
    });
    ['f-proposal', 'f-activity'].forEach((id) => {
      const elx = $(id);
      if (elx) elx.addEventListener('change', () => {
        readFiltersFromInputs();
        state.page = 1;
        state.resultsCache = null;
        applyDistrictPolicy();
        saveUserPrefs();
        renderResults();
      });
    });
    const dsel = $('f-district');
    if (dsel) dsel.addEventListener('change', onDistrictChange);
    const resetBtn = $('f-reset');
    if (resetBtn) resetBtn.addEventListener('click', resetFilters);
    const unitToggle = $('unit-toggle');
    if (unitToggle) {
      unitToggle.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-unit]') : null;
        if (btn) setUnit(btn.getAttribute('data-unit'));
      });
    }

    // 상세 폼 입력(재렌더 없이 상태만 갱신)
    const detailPanel = $('detail-panel');
    if (detailPanel) {
      detailPanel.addEventListener('input', (e) => {
        if (!state.detail.form) return;
        if (e.target.id === 'act-content') state.detail.form.content = e.target.value;
        else if (e.target.id === 'act-date') state.detail.form.date = e.target.value;
        else if (e.target.id === 'act-time') state.detail.form.time = e.target.value;
      });
    }
    // 제안서 검색 입력
    const pickerPanel = $('proposal-panel');
    if (pickerPanel) {
      pickerPanel.addEventListener('input', (e) => {
        if (e.target.id === 'picker-query') {
          state.picker.query = e.target.value;
          renderPickerList();
        }
      });
    }
    // 드라이브 제안서 일괄 등록 — 체크박스 토글
    const importPanel = $('import-panel');
    if (importPanel) {
      importPanel.addEventListener('input', (e) => {
        const pi = state.proposalImport;
        if (!pi || !e.target || e.target.id !== 'import-query') return;
        pi.query = e.target.value || '';
      });
      importPanel.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        if (!e.target || e.target.id !== 'import-query') return;
        e.preventDefault();
        const pi = state.proposalImport;
        if (!pi || pi.loading || pi.busy) return;
        loadProposalImport({ mode: 'search', query: e.target.value || '' });
      });
      importPanel.addEventListener('change', (e) => {
        const pi = state.proposalImport;
        if (!pi || !e.target || e.target.getAttribute('data-testid') !== 'import-check') return;
        const idx = Number(e.target.getAttribute('data-idx'));
        const row = Array.isArray(pi.items) ? pi.items[idx] : null;
        if (!row || row.duplicate || row.error) { e.target.checked = !e.target.checked; return; }
        row.checked = !!e.target.checked;
        renderProposalImport();
      });
    }
    // VC매물 필터
    const mq = $('m-query');
    if (mq) mq.addEventListener('input', () => { state.managed.query = mq.value || ''; saveUserPrefs(); renderManaged(); });
    ['m-district', 'm-grade', 'm-mode'].forEach((id) => {
      const elx = $(id);
      if (elx) elx.addEventListener('change', () => {
        state.managed.district = ($('m-district') && $('m-district').value) || 'ALL';
        state.managed.grade = ($('m-grade') && $('m-grade').value) || '';
        state.managed.workMode = ($('m-mode') && $('m-mode').value) || '';
        if (id === 'm-mode') state.managed.ffOnly = false;
        saveUserPrefs();
        renderManaged();
      });
    });
    // 물건 등록·수정 폼 입력
    const managePanel = $('manage-panel');
    if (managePanel) {
      managePanel.addEventListener('input', (e) => {
        const f = state.manageForm;
        if (!f) return;
        if (e.target.id === 'mf-name') f.name = e.target.value;
        else if (e.target.id === 'mf-note') f.note = e.target.value;
        else if (e.target.id === 'mf-new-category') { f.newCategory = e.target.value; if (f.categoryError) { f.categoryError = ''; const errEl = managePanel.querySelector('[data-testid="manage-category-error"]'); if (errEl) errEl.remove(); } }
      });
      managePanel.addEventListener('change', (e) => {
        const f = state.manageForm;
        if (!f) return;
        if (e.target.id === 'mf-grade') { f.grade = e.target.value; return; }
        if (e.target.id === 'mf-mode') { f.workMode = e.target.value; return; }
        if (e.target.id === 'mf-manager') {
          f.manager = e.target.value || '';
          const mem = Core.teamMemberFromValue(f.manager);
          f.managerEmail = mem ? mem.email : '';
          const emEl = $('mf-manager-email');
          if (emEl) {
            emEl.textContent = mem ? mem.email : (f.manager ? '명단에 없는 이름이라 이메일이 저장되지 않습니다' : '명단에서 고르면 담당자 이메일도 함께 저장됩니다');
            emEl.classList.toggle('truncate', !!mem);
          }
          return;
        }
        if (e.target.id === 'mf-images') {
          const added = addImagesToForm(f, f.activeCategory, e.target.files);
          e.target.value = '';
          if (!added) { toast('이미지 파일만 올릴 수 있습니다. (한 장 15MB 이하)'); return; }
          renderManageForm();
          return;
        }
        if (e.target.getAttribute && e.target.getAttribute('data-testid') === 'manage-category-file') {
          const cidx = Number(e.target.getAttribute('data-cidx'));
          const cat = f.imageCategories[cidx] || '';
          const added = addImagesToForm(f, cat, e.target.files);
          e.target.value = '';
          if (!added) { toast('이미지 파일만 올릴 수 있습니다. (한 장 15MB 이하)'); return; }
          renderManageForm();
          return;
        }
        if (e.target.getAttribute && e.target.getAttribute('data-testid') === 'manage-category-name') {
          const cidx = Number(e.target.getAttribute('data-cidx'));
          const cur = f.imageCategories[cidx];
          if (!cur) return;
          const v = Core.validateImageCategoryName({ name: e.target.value, categories: f.imageCategories, current: cur });
          if (!v.ok) {
            f.categoryError = v.message;
            toast(v.message);
            renderManageForm();
            return;
          }
          if (v.name === cur) { e.target.value = cur; f.categoryError = ''; return; }
          f.imageCategories[cidx] = v.name;
          f.images.forEach((im) => { if (im && im.category === cur) im.category = v.name; });
          if (f.activeCategory === cur) f.activeCategory = v.name;
          if (f.pendingCategoryDelete && f.pendingCategoryDelete.category === cur) f.pendingCategoryDelete = null;
          f.categoryError = '';
          renderManageForm();
          return;
        }
      });
      managePanel.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        if (e.target && e.target.id === 'mf-new-category') {
          e.preventDefault();
          const btn = managePanel.querySelector('[data-action="manage-add-category"]');
          if (btn) handleAction('manage-add-category', btn);
          return;
        }
        if (e.target && e.target.getAttribute && e.target.getAttribute('data-testid') === 'manage-category-name') {
          e.preventDefault();
          e.target.blur(); // change 이벤트로 이름 검증·저장
        }
      });
      // 항목 박스 클릭 → 그 항목을 '선택된 항목'으로 (문서 click 핸들러보다 먼저 실행)
      managePanel.addEventListener('click', (e) => {
        const f = state.manageForm;
        if (!f || !e.target || !e.target.closest) return;
        if (e.target.closest('[data-action]')) return;
        if (e.target.closest('input, button, label, select, textarea')) return;
        const box = e.target.closest('[data-testid="manage-category"]');
        if (!box) return;
        const name = box.getAttribute('data-category');
        if (!name || f.activeCategory === name) return;
        f.activeCategory = name;
        managePanel.querySelectorAll('[data-testid="manage-category"]').forEach((el) => {
          const on = el.getAttribute('data-category') === name;
          el.setAttribute('data-active', on ? 'true' : 'false');
          el.classList.toggle('border-fastfive-main', on);
          el.classList.toggle('border-slate-200', !on);
          el.classList.toggle('ring-1', on);
          el.classList.toggle('ring-fastfive-main/30', on);
          el.classList.toggle('bg-fastfive-bg/30', on);
          el.classList.toggle('bg-white', !on);
          const label = el.querySelector('[data-testid="manage-category-selected"]');
          if (label) label.classList.toggle('hidden', !on);
        });
        const activeLabel = managePanel.querySelector('[data-testid="manage-active-category"]');
        if (activeLabel) activeLabel.textContent = name;
        const imagesWrap = managePanel.querySelector('[data-testid="manage-images"]');
        if (imagesWrap) imagesWrap.setAttribute('data-active-category', name);
      });
      // 드래그&드롭 — 항목 박스에 놓으면 그 항목에, 바깥(이미지 영역)에 놓으면 선택된 항목에 추가
      let dragHoverEl = null;
      const clearDragHover = () => {
        if (dragHoverEl) {
          dragHoverEl.classList.remove('ring-2', 'ring-fastfive-main', 'bg-fastfive-bg');
          dragHoverEl = null;
        }
      };
      managePanel.addEventListener('dragover', (e) => {
        const f = state.manageForm;
        const dt = e.dataTransfer;
        if (!f || !dt) return;
        const types = dt.types ? Array.prototype.slice.call(dt.types) : [];
        if (types.indexOf('Files') < 0) return;
        e.preventDefault();
        try { dt.dropEffect = 'copy'; } catch (err) {}
        const box = e.target && e.target.closest ? e.target.closest('[data-testid="manage-category"]') : null;
        if (box) {
          if (dragHoverEl !== box) clearDragHover();
          dragHoverEl = box;
          box.classList.add('ring-2', 'ring-fastfive-main', 'bg-fastfive-bg');
        }
      });
      managePanel.addEventListener('dragleave', (e) => {
        const box = dragHoverEl;
        if (!box) return;
        if (e.relatedTarget && box.contains(e.relatedTarget)) return;
        clearDragHover();
      });
      managePanel.addEventListener('drop', (e) => {
        const f = state.manageForm;
        if (!f) return;
        const dt = e.dataTransfer;
        if (!dt) return;
        e.preventDefault();
        clearDragHover();
        const box = e.target && e.target.closest ? e.target.closest('[data-testid="manage-category"]') : null;
        let category = box ? box.getAttribute('data-category') : '';
        if (!category) category = formCategoryName(f, f.activeCategory);
        const added = addImagesToForm(f, category, dt.files);
        if (!added) { toast('이미지 파일만 올릴 수 있습니다. (한 장 15MB 이하)'); return; }
        toast('‘' + category + '’ 항목에 사진 ' + added + '장을 추가했습니다.');
        renderManageForm();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (state.proposalImport && state.proposalImport.open) closeProposalImport();
      else if (state.picker.open) closePicker();
      else if (state.manageForm && state.manageForm.pendingCategoryDelete) {
        state.manageForm.pendingCategoryDelete = null;
        renderManageForm();
      }
      else if (state.manageForm) closeManageForm(false);
      else if (state.detail.building) closeDetail();
    });
  };

  // ── 시작 ────────────────────────────────────────────────────────
  const loadIndex = async () => {
    try {
      const res = await fetch(LEADS_BASE + '/index.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      if (!json || !Array.isArray(json.districts)) throw new Error('index.json 형식이 올바르지 않습니다.');
      state.index = json;
      state.indexError = '';
    } catch (err) {
      state.indexError = '건축물대장 데이터 목록(leads/index.json)을 불러오지 못했습니다: ' + errorText(err);
    }
  };

  const init = async () => {
    state.geo.cache = readGeoCache();
    state.ff.cache = readFfGeoCache();
    bindEvents();
    initAuth();
    if (MapMod && $('map-root')) {
      try { state.mapApi = MapMod.create($('map-root'), { onSelect: onMapSelect, onCategoryClick: onCategoryClick, onFfToggle: onToggleFf, onDealToggle: onToggleNrg, onNrgFilter: saveUserPrefs }); } catch (e) { state.mapApi = null; }
    }
    renderAll();
    await Promise.all([loadIndex(), loadFfBranches(), loadVirtualCovers(), loadExtraProperties()]);
    // 로그인 상태가 남아 있으면 이 계정의 마지막 설정을 먼저 되돌린다 (URL 파라미터가 있으면 그 값이 우선)
    if (state.auth) {
      const saved = readUserPrefs(state.auth.email);
      if (saved) applyUserPrefs(saved);
    }
    if (state.index) {
      // URL 파라미터(?district=강남구&q=역삼동)로 바로 열기 지원
      try {
        const p = new URLSearchParams(window.location.search);
        const d = (p.get('district') || '').trim();
        if (d && getDistrictMeta(d)) state.district = d;
        const q = p.get('q');
        if (q) {
          state.query = q;
          const qi = $('f-query');
          if (qi) qi.value = q;
        }
      } catch (e) {}
      autoDetectDistrictFromQuery();
    }
    renderDistrictSelect();
    renderPurposeSelect();
    renderManagedSelects();
    readFiltersFromInputs();
    renderAll();
    if (state.index) applyDistrictPolicy();
    renderAll();
    if (state.auth) {
      if (!state.activitiesLoaded && !state.activitiesLoading) loadActivities();
      if (!state.managed.loaded && !state.managed.loading) loadManagedProperties();
    }
    scheduleNrgLoad();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
