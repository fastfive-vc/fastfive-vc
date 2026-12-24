/* FASTFIVE 건축물대장 물건찾기 — 페이지 로직 (vanilla JS)
 *
 * · 구별 데이터(leads/서울_<구>.json)를 필요한 구만 lazy load 해서 검색·필터·정렬·페이지네이션한다.
 * · 활동 기록(통화·미팅·제안서·메모)은 drive.js(FastFiveDrive)로 공유드라이브 '영업활동/활동기록.json' 에 저장한다.
 * · 제안서는 드라이브 저장 프로젝트 목록에서 골라 연결하고, [제안서 열기]는
 *   index.html?driveFile=<fileId>&district=<구>&fileName=<파일명> 으로 대시보드를 연다.
 * · 지도는 leads-map.js 플레이스홀더 — 지금은 영역만 두고 Naver 지도는 나중에 교체한다.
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
    picker: { open: false, items: null, loading: false, error: '', query: '' },
    mapApi: null,
    renderTimer: null,
    lastRenderAt: 0,
    debounceTimer: null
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
  };
  const clearAuth = () => {
    writeDriveAuth(null);
    state.auth = null;
    state.activities = [];
    state.activitiesByKey = new Map();
    state.activitiesLoaded = false;
    state.activitiesError = '';
    state.picker = { open: false, items: null, loading: false, error: '', query: '' };
    state.activitiesVersion++;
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
    state.picker = { open: false, items: null, loading: false, error: '', query: '' };
    renderAll();
    await loadActivities();
  };
  const logout = () => {
    const auth = state.auth;
    if (auth && auth.accessToken && window.google && window.google.accounts && window.google.accounts.oauth2 && window.google.accounts.oauth2.revoke) {
      try { window.google.accounts.oauth2.revoke(auth.accessToken); } catch (e) {}
    }
    clearAuth();
    renderAll();
    toast('로그아웃했습니다.');
  };

  const loadActivities = async () => {
    if (!state.auth || state.activitiesLoading) return;
    state.activitiesLoading = true;
    state.activitiesError = '';
    renderNotice();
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

  // ── 데이터 로딩 ─────────────────────────────────────────────────
  const getDistrictMeta = (name) => {
    if (!state.index || !Array.isArray(state.index.districts)) return null;
    return state.index.districts.find((d) => d.name === name) || null;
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
    renderAll();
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
      state.district, filters, state.sort, state.loadEpoch, state.activitiesVersion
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
      if (!criteriaActive() && !state.allLoading && !state.allMerged) {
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
    const sorted = Core.sortBuildings(filtered, state.sort);
    const value = {
      items: sorted,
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
    const wait = state.allLoading ? Math.max(0, 180 - (now - state.lastRenderAt)) : 0;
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
    return '<div class="px-4 md:px-5 py-3 border-b border-slate-100 hover:bg-slate-50/80 cursor-pointer flex flex-col md:flex-row md:items-center gap-2 md:gap-4" data-action="open-detail" data-idx="' + idx + '" data-key="' + esc(b.key) + '">' +
      '<div class="flex-1 min-w-0">' +
        '<div class="flex flex-wrap items-center gap-1.5">' +
          '<span class="text-[14px] font-extrabold text-slate-900 break-all">' + esc(b.name || '(건물명 없음)') + '</span>' +
          badges +
          (b.bldDong ? '<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">' + esc(b.bldDong) + '</span>' : '') +
        '</div>' +
        '<div class="text-[12px] text-slate-600 mt-0.5 break-words">' + esc(b.road || b.jibun || '-') + '</div>' +
        (b.road && b.jibun ? '<div class="text-[11px] text-slate-400 break-words">지번 ' + esc(b.jibun) + '</div>' : '') +
        '<div class="text-[11px] text-slate-400 mt-0.5">' + esc(b.district) + ' · ' + esc(b.dong) + (b.use ? ' · ' + esc(b.use) : '') + '</div>' +
      '</div>' +
      '<div class="grid grid-cols-3 gap-3 md:gap-5 shrink-0 w-full md:w-auto md:text-right">' +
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
    const pageInfo = Core.paginate(res.items, state.page, PAGE_SIZE);
    state.page = pageInfo.page;
    state.pageItems = pageInfo.items;

    if (state.mapApi) {
      state.mapApi.setBadges(state.activitiesByKey);
      state.mapApi.setBuildings(res.items);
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

  const renderSummary = () => {
    const elx = $('summary-bar');
    if (!elx) return;
    if (!state.index) { elx.textContent = '건축물대장 데이터를 불러오는 중…'; return; }
    const idx = state.index;
    const gen = idx.generatedAt ? new Date(idx.generatedAt) : null;
    const genLabel = gen && !isNaN(gen.getTime()) ? (gen.getFullYear() + '-' + String(gen.getMonth() + 1).padStart(2, '0') + '-' + String(gen.getDate()).padStart(2, '0')) : '';
    elx.innerHTML = '서울 건축물대장 표제부 <b class="text-slate-700 tabular-nums">' + esc((idx.totalCount || 0).toLocaleString('ko-KR')) + '건</b> · ' +
      esc(idx.districtCount || (idx.districts || []).length) + '개 구 · ' + esc(fmtBytes(idx.totalBytes)) +
      (genLabel ? ' · 수집일 ' + esc(genLabel) : '') +
      ' · 출처: 국토교통부 건축물대장(건축HUB) 표제부';
  };

  const renderDetail = () => {
    const modal = $('detail-modal');
    const panel = $('detail-panel');
    if (!modal || !panel) return;
    const b = state.detail.building;
    if (!b) { modal.classList.add('hidden'); return; }
    const act = state.activitiesByKey.get(b.key);
    const f = state.detail.form || { type: 'call', date: Core.todayString(), content: '', proposalFile: null, error: '', busy: false };
    state.detail.form = f;
    const acts = Core.activitiesForBuilding(state.activities, b.key);

    const infoCell = (label, value) =>
      '<div><div class="text-[10px] font-bold text-slate-400">' + esc(label) + '</div><div class="text-[13px] font-bold text-slate-800 mt-0.5 break-words">' + value + '</div></div>';

    let html = '';
    html += '<div class="p-5 border-b border-slate-100 flex items-start justify-between gap-3 sticky top-0 bg-white z-10">' +
      '<div class="min-w-0">' +
        '<div class="flex flex-wrap items-center gap-1.5">' +
          '<span class="text-lg font-extrabold text-slate-900 break-words" data-testid="detail-name">' + esc(b.name || '(건물명 없음)') + '</span>' +
          listBadgesHtml(b, act) +
        '</div>' +
        '<div class="text-[13px] text-slate-600 mt-1 break-words">' + esc(b.road || '-') + '</div>' +
        (b.jibun ? '<div class="text-[12px] text-slate-400 break-words">지번 ' + esc(b.jibun) + '</div>' : '') +
      '</div>' +
      '<button type="button" data-action="close-detail" class="w-8 h-8 shrink-0 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 font-bold" aria-label="닫기">✕</button>' +
      '</div>';

    html += '<div class="p-5 space-y-5">';
    html += '<div class="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-3">' +
      infoCell('구 · 법정동', esc(b.district) + ' · ' + esc(b.dong) + (b.bldDong ? ' · ' + esc(b.bldDong) : '')) +
      infoCell('주용도', esc(b.use || '-')) +
      infoCell('사용승인일', esc(b.approved || '-')) +
      infoCell('연면적', '<span class="text-fastfive-main tabular-nums">' + esc(Core.formatNumber(b.totArea, 1)) + '㎡</span> <span class="text-slate-400 font-normal tabular-nums">(' + esc(Core.formatNumber(Core.sqmToPyung(b.totArea), 1)) + '평)</span>') +
      infoCell('대지면적', '<span class="tabular-nums">' + esc(Core.formatNumber(b.platArea, 1)) + '㎡</span> <span class="text-slate-400 font-normal tabular-nums">(' + esc(Core.formatNumber(Core.sqmToPyung(b.platArea), 1)) + '평)</span>') +
      infoCell('건축면적', '<span class="tabular-nums">' + esc(Core.formatNumber(b.archArea, 1)) + '㎡</span> <span class="text-slate-400 font-normal tabular-nums">(' + esc(Core.formatNumber(Core.sqmToPyung(b.archArea), 1)) + '평)</span>') +
      infoCell('층수', '<span class="tabular-nums">지상 ' + esc(b.floorsAbove) + '층' + (b.floorsBelow ? ' / 지하 ' + esc(b.floorsBelow) + '층' : '') + '</span>') +
      infoCell('높이', b.height ? '<span class="tabular-nums">' + esc(b.height) + 'm</span>' : '-') +
      infoCell('가구수', b.households ? '<span class="tabular-nums">' + esc(b.households) + '가구</span>' : '-') +
      infoCell('관리번호', '<span class="tabular-nums text-[12px] font-mono">' + esc(b.key) + '</span>') +
      '</div>';

    html += '<div class="flex flex-wrap items-center gap-2 text-[12px]">' +
      '<a href="index.html" target="_blank" rel="noopener" class="px-3 py-2 bg-slate-100 text-slate-700 font-bold rounded-lg hover:bg-slate-200">사업성검토 대시보드 새 창에서 열기 →</a>' +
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
          '<div><label class="block text-[11px] font-bold text-slate-500 mb-1" for="act-date">날짜</label>' +
          '<input id="act-date" type="date" value="' + esc(f.date) + '" class="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-fastfive-light/40" /></div>' +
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
              '<span class="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-extrabold tabular-nums" data-testid="timeline-date">' + esc(a.date) + '</span>' +
              '<span class="px-2 py-0.5 rounded-md text-[11px] font-bold ' + typeBadgeClass(a.type) + '">' + esc(Core.activityTypeLabel(a.type)) + '</span>' +
              '<span class="text-[11px] text-slate-400">' + esc(a.userName || a.userEmail || '') + (a.createdAt ? ' · ' + esc(dateLabel(a.createdAt)) : '') + '</span>' +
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

  const renderAll = () => {
    renderAuth();
    renderNotice();
    renderSummary();
    renderResults();
    if (state.detail.building) renderDetail();
    if (state.picker.open) renderPicker();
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

  const openDetail = (building) => {
    if (!building) return;
    state.detail.building = building;
    state.detail.form = { type: 'call', date: Core.todayString(), content: '', proposalFile: null, error: '', busy: false };
    renderDetail();
    if (state.mapApi) state.mapApi.focus(building);
  };
  const closeDetail = () => {
    state.detail.building = null;
    state.detail.form = null;
    const modal = $('detail-modal');
    if (modal) modal.classList.add('hidden');
    if (!state.picker.open) document.body.classList.remove('modal-open');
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
  const openPicker = () => {
    if (!state.auth) { toast('제안서 목록을 불러오려면 Google 로그인이 필요합니다.'); return; }
    if (!state.detail.building) return;
    state.picker.open = true;
    state.picker.query = '';
    renderPicker();
    if (!state.picker.items && !state.picker.loading) loadProjects();
  };
  const closePicker = () => {
    state.picker.open = false;
    const modal = $('proposal-modal');
    if (modal) modal.classList.add('hidden');
    if (!state.detail.building) document.body.classList.remove('modal-open');
  };
  const pickProject = (idx) => {
    const items = state.picker.visibleItems || [];
    const it = items[idx];
    if (!it || !state.detail.form) return;
    state.detail.form.proposalFile = {
      fileId: it.fileId || it.id,
      fileName: it.fileName || it.name || '',
      district: it.district || it.folderName || '',
      addressLabel: it.addressLabel || ''
    };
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
      userEmail: state.auth.email,
      userName: String(state.auth.email || '').split('@')[0],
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
      if (state.district === 'ALL' && state.query !== prevQuery) {
        const det = Core.detectDistrictFromQuery(state.query, state.index ? state.index.districts : []);
        if (det) {
          state.district = det;
          const sel = $('f-district');
          if (sel) sel.value = det;
        }
      }
      state.page = 1;
      state.resultsCache = null;
      applyDistrictPolicy();
      renderResults();
    }, 220);
  };

  const onDistrictChange = () => {
    const sel = $('f-district');
    state.district = sel ? sel.value : 'ALL';
    state.page = 1;
    state.resultsCache = null;
    applyDistrictPolicy();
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
    if (action === 'open-picker') { openPicker(); return; }
    if (action === 'close-picker') { closePicker(); return; }
    if (action === 'reload-projects') { loadProjects(); return; }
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
        renderResults();
      });
    }
    ['f-purpose', 'f-sort'].forEach((id) => {
      const elx = $(id);
      if (elx) elx.addEventListener('change', () => {
        readFiltersFromInputs();
        state.page = 1;
        state.resultsCache = null;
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
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (state.picker.open) closePicker();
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
    bindEvents();
    initAuth();
    if (MapMod && $('map-root')) {
      try { state.mapApi = MapMod.create($('map-root'), { onSelect: openDetail }); } catch (e) { state.mapApi = null; }
    }
    renderAll();
    await loadIndex();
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
    }
    renderDistrictSelect();
    renderPurposeSelect();
    readFiltersFromInputs();
    renderAll();
    if (state.index) applyDistrictPolicy();
    renderAll();
    if (state.auth && !state.activitiesLoaded && !state.activitiesLoading) loadActivities();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
