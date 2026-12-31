/* FASTFIVE 건축물대장 물건찾기 — 공용 로직 (브라우저/Node 둘 다 사용)
 *
 * 브라우저: <script src="leads-core.js"></script> → window.FastFiveLeads
 * Node 테스트: const core = require('./web/leads-core.js')
 *
 * · 구별 데이터 파일(web/leads/서울_<구>.json)의 압축 행을 풀어 검색·필터·정렬한다.
 * · 활동(통화·미팅·제안서·메모) 요약과 대시보드 열기 URL 조립, 날짜·평 환산 같은 순수 계산만 둔다.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FastFiveLeads = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const COLUMNS = [
    'key', 'name', 'road', 'jibun', 'dong', 'bldDong', 'use',
    'totArea', 'platArea', 'archArea', 'floorsAbove', 'floorsBelow',
    'approved', 'height', 'households'
  ];

  // 기존 사업성검토 대시보드(calc.js)와 같은 환산: 평 = ㎡ × 0.3025
  const SQM_TO_PYUNG = 0.3025;
  const PYUNG_TO_SQM = 1 / SQM_TO_PYUNG;

  const ACTIVITY_TYPES = [
    { key: 'call', label: '통화' },
    { key: 'meeting', label: '미팅' },
    { key: 'proposal', label: '제안서' },
    { key: 'note', label: '메모' }
  ];
  const ACTIVITY_TYPE_KEYS = ACTIVITY_TYPES.map((t) => t.key);

  // 우리가 관리하는 물건의 작업모드 — 진행 단계
  // key·표시 이름: '작업중' → '상담중' 으로 변경. 예전에 저장된 '작업중' 값은 normalizeWorkMode 로 보정한다.
  const WORK_MODES = [
    { key: '상담중', short: '상담', color: '#2563EB', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
    { key: '설계중', short: '설계', color: '#7C3AED', badge: 'bg-violet-50 text-violet-700 border-violet-200' },
    { key: '건축중', short: '건축', color: '#D97706', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
    { key: '보류', short: '보류', color: '#64748B', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
    { key: '건축완료', short: '완료', color: '#0E9F6E', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { key: '입점완료', short: '입점', color: '#10543D', badge: 'bg-fastfive-main text-white border-fastfive-main' }
  ];
  const WORK_MODE_KEYS = WORK_MODES.map((m) => m.key);
  // 이름 변경 전에 저장된 물건 보정: '작업중' → '상담중'
  const normalizeWorkMode = (mode) => {
    const v = toStr(mode).trim();
    if (v === '작업중') return '상담중';
    return v;
  };
  const workModeMeta = (mode) => WORK_MODES.find((m) => m.key === normalizeWorkMode(mode)) || WORK_MODES[0];

  // 등급 (PBF Admin 과 같은 구분: A·B·C·N·FF·D, 미지정 허용)
  const GRADES = ['A', 'B', 'C', 'N', 'FF', 'D'];
  const GRADE_COLORS = { A: '#EF4444', B: '#F59E0B', C: '#0F172A', N: '#0F172A', FF: '#2563EB', D: '#94A3B8' };
  const GRADE_BADGES = {
    A: 'bg-rose-50 text-rose-700 border-rose-200', B: 'bg-amber-50 text-amber-700 border-amber-200',
    C: 'bg-slate-900 text-white border-slate-900', N: 'bg-slate-800 text-white border-slate-800',
    FF: 'bg-blue-50 text-blue-700 border-blue-200', D: 'bg-slate-100 text-slate-600 border-slate-200'
  };
  const gradeColor = (g) => GRADE_COLORS[g] || '#94A3B8';

  // ── 팀원 명단 — 담당자 선택과 활동 기록 이름 표시(vc이름.xlsx 기준) ──────
  // 명단에 없는 이름은 선택·매칭하지 않는다(기존 자유 입력 이름은 그대로 유지).
  const TEAM_MEMBERS = [
    { name: '박재규', email: 'jk.park@fastfive.co.kr' },
    { name: '김정호', email: 'jungho.k@fastfive.co.kr' },
    { name: '김영도', email: 'youngdo.k@fastfive.co.kr' },
    { name: '육재복', email: 'jb.youk@fastfive.co.kr' },
    { name: '전계웅', email: 'gw.jun@fastfive.co.kr' },
    { name: '김준석', email: 'junseok.k@fastfive.co.kr' },
    { name: '이태연', email: 'ty.lee@fastfive.co.kr' }
  ];
  const normalizeMemberEmail = (v) => toStr(v).trim().toLowerCase();
  const teamMemberByEmail = (email) => {
    const e = normalizeMemberEmail(email);
    if (!e) return null;
    for (let i = 0; i < TEAM_MEMBERS.length; i++) if (TEAM_MEMBERS[i].email === e) return TEAM_MEMBERS[i];
    return null;
  };
  const teamMemberByName = (name) => {
    const n = toStr(name).trim();
    if (!n) return null;
    for (let i = 0; i < TEAM_MEMBERS.length; i++) if (TEAM_MEMBERS[i].name === n) return TEAM_MEMBERS[i];
    return null;
  };
  // 이름·이메일·이메일 앞부분(예전 userName) 어느 쪽이 들어와도 명단의 사람을 찾는다
  const teamMemberFromValue = (value) => {
    const v = toStr(value).trim();
    if (!v) return null;
    const byName = teamMemberByName(v);
    if (byName) return byName;
    const byEmail = teamMemberByEmail(v);
    if (byEmail) return byEmail;
    const local = v.split('@')[0].toLowerCase();
    if (!local) return null;
    for (let i = 0; i < TEAM_MEMBERS.length; i++) {
      if (TEAM_MEMBERS[i].email.split('@')[0] === local) return TEAM_MEMBERS[i];
    }
    return null;
  };
  // 물건 레코드의 담당자 보정 — 이름·이메일을 명단과 매칭해 manager(한글 이름)와 managerEmail 을 함께 채운다.
  // 명단에 없는 기존 이름(자유 입력)은 지우지 않고 그대로 둔다.
  const reconcileManagedManager = (m) => {
    if (!m || typeof m !== 'object') return m;
    const out = Object.assign({}, m);
    const member = teamMemberFromValue(out.manager) || teamMemberByEmail(out.managerEmail);
    if (member) {
      out.manager = member.name;
      out.managerEmail = member.email;
    } else {
      out.manager = toStr(out.manager).trim();
      out.managerEmail = normalizeMemberEmail(out.managerEmail);
    }
    return out;
  };
  const managedManagerEmail = (m) => {
    if (!m) return '';
    const direct = normalizeMemberEmail(m.managerEmail);
    if (direct) return direct;
    const member = teamMemberFromValue(m.manager);
    return member ? member.email : '';
  };
  const isManagedByEmail = (m, email) => {
    const e = normalizeMemberEmail(email);
    return !!e && managedManagerEmail(m) === e;
  };
  // 활동 기록에 표시할 사람 이름 — 명단 한글 이름 우선, 없으면 저장된 이름, 이메일 앞부분 순
  const activityUserName = (a) => {
    if (!a) return '';
    const member = teamMemberByEmail(a.userEmail) || teamMemberFromValue(a.userName);
    if (member) return member.name;
    const name = toStr(a.userName).trim();
    if (name) return name;
    const email = toStr(a.userEmail).trim();
    return email ? email.split('@')[0] : '';
  };
  // 새 활동 기록에 저장할 userName — 명단 한글 이름(명단에 없으면 이메일 앞부분)
  const userNameForEmail = (email) => {
    const member = teamMemberByEmail(email);
    if (member) return member.name;
    const e = toStr(email).trim();
    return e ? e.split('@')[0] : '';
  };

  const validateManagedInput = (input) => {
    const name = toStr(input && input.name).trim();
    if (!name) return { ok: false, message: '물건명을 입력해 주세요.' };
    const mode = normalizeWorkMode(input && input.workMode);
    if (mode && WORK_MODE_KEYS.indexOf(mode) < 0) return { ok: false, message: '작업모드가 올바르지 않습니다.' };
    const grade = toStr(input && input.grade).trim();
    if (grade && GRADES.indexOf(grade) < 0) return { ok: false, message: '등급이 올바르지 않습니다.' };
    return { ok: true, message: '' };
  };

  // ── 물건 이미지 항목(카테고리) — 기본 항목과 이름 검증·묶기 헬퍼 ──
  const DEFAULT_IMAGE_CATEGORIES = ['조감도', '평면도'];
  const IMAGE_CATEGORY_MAX_LEN = 20;

  // 항목 이름 검증: 빈값·중복·길이. current 는 이름 편집 시 자기 자신을 허용하기 위해 받는다.
  const validateImageCategoryName = (input) => {
    const raw = (typeof input === 'string') ? { name: input } : (input || {});
    const name = toStr(raw.name).trim();
    if (!name) return { ok: false, message: '항목 이름을 입력해 주세요.' };
    if (name.length > IMAGE_CATEGORY_MAX_LEN) return { ok: false, message: '항목 이름은 ' + IMAGE_CATEGORY_MAX_LEN + '자 이하로 입력해 주세요.' };
    const current = toStr(raw.current).trim();
    const cats = Array.isArray(raw.categories) ? raw.categories : [];
    if (name !== current && cats.some((c) => toStr(c).trim() === name)) {
      return { ok: false, message: '이미 같은 항목이 있습니다.' };
    }
    return { ok: true, message: '', name: name };
  };

  // 항목 순서대로 이미지를 묶는다. 목록에 없는 항목명이 이미지에 있으면 뒤에 따로 묶는다.
  const groupImagesByCategory = (images, categories) => {
    const cats = (Array.isArray(categories) ? categories : []).map((c) => toStr(c).trim()).filter(Boolean);
    const list = Array.isArray(images) ? images : [];
    const out = cats.map((category) => ({ category: category, images: [] }));
    list.forEach((im) => {
      if (!im) return;
      const c = toStr(im.category).trim() || cats[0] || DEFAULT_IMAGE_CATEGORIES[0];
      let bucket = out.find((g) => g.category === c);
      if (!bucket) { bucket = { category: c, images: [] }; out.push(bucket); }
      bucket.images.push(im);
    });
    return out;
  };

  // 대표 이미지는 항상 정확히 1장 — 여러 장이 표시됐으면 첫 장만 남기고, 없으면 첫 장을 대표로.
  const ensureSingleCover = (images) => {
    const list = Array.isArray(images) ? images : [];
    let seen = false;
    list.forEach((im) => {
      if (!im) return;
      const on = !!im.isCover && !seen;
      im.isCover = on;
      if (on) seen = true;
    });
    if (list.length && !seen && list[0]) list[0].isCover = true;
    return list;
  };

  const SORT_OPTIONS = [
    { key: 'areaDesc', label: '연면적 큰 순' },
    { key: 'areaAsc', label: '연면적 작은 순' },
    { key: 'floorsDesc', label: '지상층 높은 순' },
    { key: 'approvedDesc', label: '사용승인 최신 순' },
    { key: 'approvedAsc', label: '사용승인 오래된 순' },
    { key: 'address', label: '주소 가나다순' },
    { key: 'name', label: '건물명 가나다순' }
  ];

  const toStr = (v) => (v === undefined || v === null ? '' : String(v));
  const toNum = (v) => {
    const n = Number(v);
    return isFinite(n) ? n : 0;
  };

  const sqmToPyung = (sqm) => toNum(sqm) * SQM_TO_PYUNG;
  const pyungToSqm = (py) => toNum(py) * PYUNG_TO_SQM;
  const round = (v, digits) => {
    const p = Math.pow(10, digits === undefined ? 1 : digits);
    return Math.round(toNum(v) * p) / p;
  };
  const formatNumber = (v, digits) => {
    const d = digits === undefined ? 1 : digits;
    const n = round(v, d);
    const fixed = n.toFixed(d);
    const parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return d > 0 ? parts.join('.') : parts[0];
  };
  const formatSqm = (v) => formatNumber(v, 1) + '㎡';
  const formatPyung = (v) => formatNumber(sqmToPyung(v), 1) + '평';

  // 도로명이 '서울숲길' 처럼 '서울'로 시작해도 전체 주소가 아니다 — '서울특별시 ' 등으로 시작할 때만 전체 주소로 본다
  const isFullSeoulAddr = (v) => {
    const t = String(v);
    return t.startsWith('서울특별시 ') || t.startsWith('서울시 ') || t.startsWith('서울 ');
  };

  // 구별 파일 풀기용 공통 상수(구 이름·동/용도 목록·주소 접두어) — 행마다 다시 만들지 않는다
  const districtDecodeCtx = (meta) => {
    const m = meta || {};
    const district = toStr(m.district);
    return {
      district: district,
      dongs: Array.isArray(m.dongs) ? m.dongs : [],
      purposes: Array.isArray(m.purposes) ? m.purposes : [],
      prefix: district ? '서울특별시 ' + district + ' ' : '서울특별시 '
    };
  };

  // 압축 행 → 건물 객체. ctx: districtDecodeCtx() 결과. withSearchText=false 면 검색문은 처음 검색할 때 만든다(로딩 속도).
  const decodeRowWithCtx = (row, ctx, withSearchText) => {
    const r4 = row[4];
    const dong = typeof r4 === 'number' ? (r4 > 0 ? toStr(ctx.dongs[r4 - 1]) : '') : toStr(r4);
    const r6 = row[6];
    const use = typeof r6 === 'number' ? (r6 > 0 ? toStr(ctx.purposes[r6 - 1]) : '') : toStr(r6);
    // 주소 복원: 저장 파일은 '서울특별시 <구> ' 와 ' (<동>)' / '번지' 를 뗀 형태다
    let road = toStr(row[2]);
    if (road && !isFullSeoulAddr(road)) {
      road = ctx.prefix + road + (dong ? ' (' + dong + ')' : '');
    }
    let jibun = toStr(row[3]);
    if (jibun && !isFullSeoulAddr(jibun)) {
      // 저장 파일의 지번은 '서울특별시 <구> ' 만 뗀 형태다(법정동은 안에 그대로 있다)
      const suffix = jibun.length >= 2 && jibun.slice(-2) === '번지' ? jibun : jibun + '번지';
      jibun = ctx.prefix + suffix;
    }
    const key = toStr(row[0]);
    const name = toStr(row[1]);
    const bldDong = toStr(row[5]);
    const approved = toStr(row[12]);
    const b = {
      key: key,
      name: name,
      road: road,
      jibun: jibun,
      dong: dong,
      bldDong: bldDong,
      use: use,
      totArea: toNum(row[7]),
      platArea: toNum(row[8]),
      archArea: toNum(row[9]),
      floorsAbove: toNum(row[10]),
      floorsBelow: toNum(row[11]),
      approved: approved,
      height: toNum(row[13]),
      households: toNum(row[14]),
      district: ctx.district
    };
    b.address = road || jibun;
    if (withSearchText) {
      b.searchText = (name + ' ' + road + ' ' + jibun + ' ' + dong + ' ' + bldDong + ' ' + use + ' ' +
        ctx.district + ' ' + key + ' ' + approved + ' ' + (approved ? approved.slice(0, 4) : '')).toLowerCase();
    }
    return b;
  };

  // 압축 행 → 건물 객체. meta = { district, dongs:[법정동명], purposes:[주용도명] }
  const decodeRow = (row, meta) => decodeRowWithCtx(row, districtDecodeCtx(meta), true);

  // 구별 데이터 파일 JSON → { district, items:[건물], purposes, dongs, count }
  // 성능: 행마다 meta 를 다시 읽지 않고 공통 상수(ctx)를 쓰고, 검색문(searchText)은 첫 검색 때 만든다.
  const parseDistrictFile = (json) => {
    const meta = {
      district: toStr(json && json.district),
      dongs: Array.isArray(json && json.dongs) ? json.dongs : [],
      purposes: Array.isArray(json && json.purposes) ? json.purposes : []
    };
    const rows = Array.isArray(json && json.items) ? json.items : [];
    const ctx = districtDecodeCtx(meta);
    const items = [];
    for (let i = 0; i < rows.length; i++) {
      const b = decodeRowWithCtx(rows[i], ctx, false);
      if (b.key || b.name || b.address) items.push(b);
    }
    return { district: meta.district, items: items, purposes: meta.purposes, dongs: meta.dongs, count: items.length };
  };

  const queryTokens = (query) => toStr(query).toLowerCase().replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);

  // 검색어(공백 낱말 AND) + 필터 → 같은 배열에서 걸러낸 새 배열
  // filters: { query, purpose, areaMin, areaMax, landMin, landMax, floorsMin, floorsMax, yearMin, yearMax,
  //            proposalOnly, activityOnly, activitiesByKey (Map) }
  const filterBuildings = (list, filters) => {
    const f = filters || {};
    const tokens = queryTokens(f.query);
    const purpose = toStr(f.purpose);
    const areaMin = toNum(f.areaMin) > 0 ? toNum(f.areaMin) : 0;
    const areaMax = toNum(f.areaMax) > 0 ? toNum(f.areaMax) : 0;
    const landMin = toNum(f.landMin) > 0 ? toNum(f.landMin) : 0;
    const landMax = toNum(f.landMax) > 0 ? toNum(f.landMax) : 0;
    const floorsMin = toNum(f.floorsMin) > 0 ? toNum(f.floorsMin) : 0;
    const floorsMax = toNum(f.floorsMax) > 0 ? toNum(f.floorsMax) : 0;
    const yearMin = toNum(f.yearMin) > 0 ? toNum(f.yearMin) : 0;
    const yearMax = toNum(f.yearMax) > 0 ? toNum(f.yearMax) : 0;
    const proposalOnly = !!f.proposalOnly;
    const activityOnly = !!f.activityOnly;
    const actMap = f.activitiesByKey || null;
    const out = [];
    const src = Array.isArray(list) ? list : [];
    for (let i = 0; i < src.length; i++) {
      const b = src[i];
      if (!b) continue;
      if (tokens.length > 0) {
        let hay = b.searchText;
        if (hay === undefined) { hay = buildSearchText(b); b.searchText = hay; }
        let miss = false;
        for (let t = 0; t < tokens.length; t++) {
          if (hay.indexOf(tokens[t]) < 0) { miss = true; break; }
        }
        if (miss) continue;
      }
      if (purpose && b.use !== purpose) continue;
      if (areaMin && b.totArea < areaMin) continue;
      if (areaMax && b.totArea > areaMax) continue;
      if (landMin && b.platArea < landMin) continue;
      if (landMax && b.platArea > landMax) continue;
      if (floorsMin && b.floorsAbove < floorsMin) continue;
      if (floorsMax && b.floorsAbove > floorsMax) continue;
      if (yearMin || yearMax) {
        const yr = b.approved ? parseInt(b.approved.slice(0, 4), 10) : 0;
        if (!yr) continue;
        if (yearMin && yr < yearMin) continue;
        if (yearMax && yr > yearMax) continue;
      }
      if (proposalOnly || activityOnly) {
        const act = actMap && b.key ? actMap.get(b.key) : null;
        if (proposalOnly && !(act && act.proposalCount > 0)) continue;
        if (activityOnly && !(act && act.count > 0)) continue;
      }
      out.push(b);
    }
    return out;
  };

  const buildSearchText = (b) => (
    (b.name || '') + ' ' + (b.road || '') + ' ' + (b.jibun || '') + ' ' + (b.dong || '') + ' ' +
    (b.bldDong || '') + ' ' + (b.use || '') + ' ' + (b.district || '') + ' ' + (b.key || '') + ' ' +
    (b.approved || '') + ' ' + (b.approved ? b.approved.slice(0, 4) : '')
  ).toLowerCase();

  // 성능: 비교할 때마다 localeCompare 로 콜레이터를 만들지 않고 하나를 재사용한다 (정렬 순서는 같다)
  const KO_COLLATOR = (typeof Intl !== 'undefined' && typeof Intl.Collator === 'function')
    ? new Intl.Collator('ko', { numeric: true }) : null;
  const cmpKo = (a, b) => (KO_COLLATOR
    ? KO_COLLATOR.compare(String(a || ''), String(b || ''))
    : String(a || '').localeCompare(String(b || ''), 'ko', { numeric: true }));

  const cmpAreaDesc = (a, b) => (b.totArea - a.totArea) || cmpKo(a.name, b.name) || cmpKo(a.key, b.key);

  const comparatorFor = (sortKey) => {
    const key = sortKey || 'areaDesc';
    if (key === 'areaAsc') return (a, b) => (a.totArea - b.totArea) || cmpKo(a.name, b.name) || cmpKo(a.key, b.key);
    if (key === 'floorsDesc') return (a, b) => (b.floorsAbove - a.floorsAbove) || cmpAreaDesc(a, b);
    if (key === 'approvedDesc') return (a, b) => {
      const da = a.approved || '', db = b.approved || '';
      if (!da && !db) return cmpAreaDesc(a, b);
      if (!da) return 1;
      if (!db) return -1;
      return (da < db ? 1 : da > db ? -1 : 0) || cmpAreaDesc(a, b);
    };
    if (key === 'approvedAsc') return (a, b) => {
      const da = a.approved || '', db = b.approved || '';
      if (!da && !db) return cmpAreaDesc(a, b);
      if (!da) return 1;
      if (!db) return -1;
      return (da < db ? -1 : da > db ? 1 : 0) || cmpAreaDesc(a, b);
    };
    if (key === 'address') return (a, b) => cmpKo(a.address, b.address) || cmpAreaDesc(a, b);
    if (key === 'name') return (a, b) => {
      if (!a.name && !b.name) return cmpAreaDesc(a, b);
      if (!a.name) return 1;
      if (!b.name) return -1;
      return cmpKo(a.name, b.name) || cmpAreaDesc(a, b);
    };
    return cmpAreaDesc;
  };

  const sortBuildings = (list, sortKey) => {
    const arr = (Array.isArray(list) ? list : []).slice();
    return arr.sort(comparatorFor(sortKey));
  };

  const paginate = (list, page, pageSize) => {
    const size = Math.max(1, toNum(pageSize) || 50);
    const total = Array.isArray(list) ? list.length : 0;
    const pages = Math.max(1, Math.ceil(total / size));
    const p = Math.min(Math.max(1, toNum(page) || 1), pages);
    const start = (p - 1) * size;
    return { items: (list || []).slice(start, start + size), page: p, pages: pages, total: total, pageSize: size };
  };

  // 선택 정렬: arr[0..k] 가 가장 작은 (k+1)개가 되도록 나눈다 (Quickselect, 평균 O(n))
  const selectKth = (arr, k, cmp) => {
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const x = arr[lo], y = arr[mid], z = arr[hi];
      let pivot;
      if (cmp(y, x) < 0) pivot = (cmp(z, y) < 0) ? y : ((cmp(z, x) < 0) ? z : x);
      else pivot = (cmp(z, x) > 0) ? y : ((cmp(z, y) > 0) ? z : x);
      let i = lo, j = hi;
      while (i <= j) {
        while (cmp(arr[i], pivot) < 0) i++;
        while (cmp(arr[j], pivot) > 0) j--;
        if (i <= j) {
          const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
          i++; j--;
        }
      }
      if (k <= j) hi = j;
      else if (k >= i) lo = i;
      else return;
    }
  };

  // 현재 페이지에 보일 만큼만 골라 정렬한다 — 서울 전체(58만 건)도 페이지 첫 화면을 빨리 그린다.
  // (결과 순서는 sortBuildings + paginate 와 같다)
  const pageBuildings = (list, sortKey, page, pageSize) => {
    const size = Math.max(1, toNum(pageSize) || 50);
    const src = Array.isArray(list) ? list : [];
    const total = src.length;
    const pages = Math.max(1, Math.ceil(total / size));
    const p = Math.min(Math.max(1, toNum(page) || 1), pages);
    const start = (p - 1) * size;
    const end = Math.min(total, start + size);
    if (!total || start >= total) return { items: [], page: p, pages: pages, total: total, pageSize: size };
    const cmp = comparatorFor(sortKey);
    if (total <= 4000) {
      const sorted = src.slice().sort(cmp);
      return { items: sorted.slice(start, end), page: p, pages: pages, total: total, pageSize: size };
    }
    const arr = src.slice();
    selectKth(arr, end - 1, cmp);
    const head = arr.slice(0, end).sort(cmp);
    return { items: head.slice(start, end), page: p, pages: pages, total: total, pageSize: size };
  };

  // ── 활동 요약 ──────────────────────────────────────────────────
  const isProposalActivity = (a) => !!a && (a.type === 'proposal' || !!a.proposalFile);

  const pad2 = (n) => String(n).padStart(2, '0');
  // 현재 시각의 HH:MM (브라우저/실행 환경의 지역 시각)
  const nowTimeString = (date) => {
    const d = date instanceof Date ? date : new Date(date === undefined ? Date.now() : date);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  };
  const isValidTimeString = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(toStr(s));

  // 활동 시각(HH:MM) — 기록에 time 이 있으면 그것, 없으면(기존 기록) createdAt 의 지역 시각
  const activityTime = (a) => {
    if (!a) return '';
    if (isValidTimeString(a.time)) return toStr(a.time);
    const c = toStr(a.createdAt);
    if (!c) return '';
    const d = new Date(c);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  };

  // 타임라인 표시용 날짜+시간 라벨 'YYYY-MM-DD HH:MM'
  const activityDateTimeLabel = (a) => {
    const d = toStr(a && a.date);
    const t = activityTime(a);
    return d + (t ? ' ' + t : '');
  };

  const activitySort = (a, b) => {
    const da = activityDateTimeLabel(a), db = activityDateTimeLabel(b);
    if (da !== db) return da < db ? 1 : -1;
    const ca = toStr(a && a.createdAt), cb = toStr(b && b.createdAt);
    if (ca !== cb) return ca < cb ? 1 : -1;
    return 0;
  };

  // activities 배열 → Map(buildingKey → { count, proposalCount, lastDate, latestProposal, items })
  const summarizeActivities = (activities) => {
    const byKey = new Map();
    const list = Array.isArray(activities) ? activities : [];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a || !a.buildingKey) continue;
      let cur = byKey.get(a.buildingKey);
      if (!cur) {
        cur = { buildingKey: a.buildingKey, count: 0, proposalCount: 0, lastDate: '', latestProposal: null, items: [] };
        byKey.set(a.buildingKey, cur);
      }
      cur.count++;
      cur.items.push(a);
      if (isProposalActivity(a)) {
        cur.proposalCount++;
        if (!cur.latestProposal || activitySort(a, cur.latestProposal) < 0) cur.latestProposal = a;
      }
      if (toStr(a.date) > cur.lastDate) cur.lastDate = toStr(a.date);
    }
    byKey.forEach((cur) => cur.items.sort(activitySort));
    return byKey;
  };

  const activitiesForBuilding = (activities, buildingKey) => {
    const list = Array.isArray(activities) ? activities : [];
    return list.filter((a) => a && a.buildingKey === buildingKey).sort(activitySort);
  };

  const activityTypeLabel = (type) => {
    const hit = ACTIVITY_TYPES.filter((t) => t.key === type)[0];
    return hit ? hit.label : toStr(type);
  };

  // ── 활동로그(전체 활동) 탭 — 유형 필터·건수·정렬 ─────────────────
  const ACTIVITY_LOG_TABS = [{ key: 'all', label: '전체' }].concat(ACTIVITY_TYPES);
  // 'proposal' 은 제안서 파일이 연결된 기록도 포함한다(기존 데이터의 유형 혼재 보정)
  const activityMatchesType = (a, type) => {
    if (!a) return false;
    const t = toStr(type) || 'all';
    if (t === 'all') return true;
    if (t === 'proposal') return a.type === 'proposal' || isProposalActivity(a);
    return a.type === t;
  };
  const activityTypeCounts = (activities) => {
    const list = Array.isArray(activities) ? activities : [];
    const counts = { all: 0 };
    ACTIVITY_TYPE_KEYS.forEach((k) => { counts[k] = 0; });
    list.forEach((a) => {
      if (!a) return;
      counts.all++;
      ACTIVITY_LOG_TABS.forEach((t) => { if (t.key !== 'all' && activityMatchesType(a, t.key)) counts[t.key]++; });
    });
    return counts;
  };
  // 활동로그 순서: 활동 날짜·시간 최신순, 같으면 입력 시각(createdAt) 최신순
  const sortActivities = (activities) => (Array.isArray(activities) ? activities : [])
    .filter((a) => !!a)
    .slice()
    .sort(activitySort);
  const filterActivities = (activities, type) => sortActivities(activities).filter((a) => activityMatchesType(a, type));

  const todayString = (date) => {
    const d = date instanceof Date ? date : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  };

  const isValidDateString = (s) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(toStr(s))) return false;
    const d = new Date(s + 'T00:00:00');
    if (isNaN(d.getTime())) return false;
    return todayString(d) === s;
  };

  const validateActivityInput = (input) => {
    const i = input || {};
    if (ACTIVITY_TYPE_KEYS.indexOf(i.type) < 0) return { ok: false, message: '활동 종류를 선택해 주세요.' };
    if (!toStr(i.date) || !isValidDateString(i.date)) return { ok: false, message: '날짜를 YYYY-MM-DD 형식으로 입력해 주세요.' };
    if (toStr(i.time) && !isValidTimeString(i.time)) return { ok: false, message: '시간을 HH:MM 형식으로 입력해 주세요.' };
    const hasProposalFile = !!(i.proposalFile && i.proposalFile.fileId);
    if (i.type === 'proposal' && !hasProposalFile) {
      return { ok: false, message: '제안서는 구글 드라이브에 저장된 제안서 JSON을 골라 연결해 주세요.' };
    }
    if (!hasProposalFile && !toStr(i.content).trim()) {
      return { ok: false, message: '내용을 입력해 주세요.' };
    }
    return { ok: true, message: '' };
  };

  const makeActivityId = (now) => {
    const t = (now instanceof Date ? now.getTime() : Date.now()).toString(36);
    const rnd = Math.random().toString(36).slice(2, 8);
    return 'act_' + t + '_' + rnd;
  };

  // 활동 레코드 생성 — 저장 전 형식 검증은 validateActivityInput 사용
  const buildActivityRecord = (input, opts) => {
    const i = input || {};
    const o = opts || {};
    const now = o.now instanceof Date ? o.now : (o.now ? new Date(o.now) : new Date());
    const rec = {
      id: o.id || makeActivityId(now),
      buildingKey: toStr(i.buildingKey),
      address: toStr(i.address),
      buildingName: toStr(i.buildingName),
      district: toStr(i.district),
      type: toStr(i.type),
      content: toStr(i.content).trim(),
      date: toStr(i.date) || todayString(now),
      time: isValidTimeString(i.time) ? toStr(i.time) : nowTimeString(now),
      userEmail: toStr(i.userEmail),
      userName: toStr(i.userName),
      createdAt: toStr(i.createdAt) || now.toISOString()
    };
    if (i.proposalFile && i.proposalFile.fileId) {
      rec.proposalFile = {
        fileId: toStr(i.proposalFile.fileId),
        fileName: toStr(i.proposalFile.fileName),
        district: toStr(i.proposalFile.district),
        addressLabel: toStr(i.proposalFile.addressLabel)
      };
    }
    return rec;
  };

  // 제안서 열기 → 기존 사업성검토 대시보드(index.html) 로 넘기는 URL
  const buildDashboardUrl = (proposalFile, fileName) => {
    const p = proposalFile || {};
    const p2 = new URLSearchParams();
    if (p.fileId) p2.set('driveFile', toStr(p.fileId));
    if (p.district) p2.set('district', toStr(p.district));
    const name = toStr(p.fileName || fileName);
    if (name) p2.set('fileName', name);
    const q = p2.toString();
    return 'index.html' + (q ? '?' + q : '');
  };

  // 검색어에서 구를 추정한다 — '강남구' 같은 구 이름 우선, 없으면 유일한 법정동 이름('역삼동')
  const detectDistrictFromQuery = (query, indexDistricts) => {
    const q = toStr(query).replace(/\s+/g, '');
    if (!q) return '';
    const list = Array.isArray(indexDistricts) ? indexDistricts : [];
    for (let i = 0; i < list.length; i++) {
      const name = toStr(list[i] && list[i].name);
      if (name && q.indexOf(name.replace(/\s+/g, '')) >= 0) return name;
    }
    const dongToDistrict = new Map();
    const dup = new Set();
    list.forEach((d) => {
      const dn = toStr(d && d.name);
      (Array.isArray(d && d.dongs) ? d.dongs : []).forEach((dong) => {
        const name = toStr(dong);
        if (!name) return;
        if (districtDongHas(dongToDistrict, name)) {
          const prev = dongToDistrict.get(name);
          if (prev !== dn) dup.add(name);
        } else {
          dongToDistrict.set(name, dn);
        }
      });
    });
    let best = '';
    let bestLen = 0;
    const allDongs = Array.from(dongToDistrict.keys());
    for (let i = 0; i < allDongs.length; i++) {
      const name = allDongs[i];
      const short = name.length > 2 ? name.slice(0, -1) : ''; // '동' 제외한 부분도 허용 ('역삼동' → '역삼')
      const matched = q.indexOf(name) >= 0 ? name : (short.length >= 2 && q.indexOf(short) >= 0 ? short : '');
      if (!matched) continue;
      if (dup.has(name)) continue; // 여러 구에 있는 동 이름은 구를 추정하지 않는다
      if (matched.length > bestLen) { best = dongToDistrict.get(name); bestLen = matched.length; }
    }
    return best;
  };
  const districtDongHas = (map, name) => map.has(name);

  // 데이터 파일 URL (index.json 기준)
  const districtFileUrl = (basePath, file) => toStr(basePath).replace(/\/+$/, '') + '/' + encodeURIComponent(toStr(file));

  // 주소 지오코딩용 검색어 — 도로명주소가 있으면 도로명(road), 없으면 지번(parcel).
  // 끝의 ' (동)' 표기와 '번지' 접미사는 제거해 지오코더가 알아듣기 쉬운 형태로 만든다.
  // 관리 물건은 도로명 칸(address)에 지번주소가 들어 있는 경우가 있어(예: '서울시 강남구 논현동 78-6')
  // 주소 글자 모양으로 유형을 정한다 — '~로/길/대로 + 번호'가 없으면 지번(parcel).
  const isRoadAddressText = (q) => /(?:로|길|대로)\s*\d/.test(toStr(q));
  const geocodeQueryFor = (building) => {
    const b = building || {};
    const useRoad = !!(b.road && toStr(b.road).trim());
    const clean = (v) => toStr(v).replace(/\s*\([^)]*\)\s*$/, '').replace(/번지\s*$/, '').trim();
    let query = clean(useRoad ? b.road : (b.jibun || b.address || ''));
    if (!query) query = clean(b.address || '');
    if (!query) return null;
    return { query: query, type: isRoadAddressText(query) ? 'road' : 'parcel' };
  };

  // FF지점 주소 정규화 — 괄호(층·빌딩명) 제거, '서울특별시특별시'·'서울특별시시'·'서울 구' 오타 보정,
  // 도로명/지번 핵심 주소만 남겨 지오코딩 검색어로 만든다. (예: '도산150', '송파대로 423' 같은 지명형 주소도 처리)
  const normalizeBranchAddress = (raw) => {
    let s = toStr(raw).trim();
    if (!s) return null;
    s = s.replace(/서울특별시특별시/g, '서울특별시').replace(/서울특별시시/g, '서울특별시');
    s = s.replace(/^서울\s+/, '서울특별시 ');
    let prev;
    do { prev = s; s = s.replace(/\([^()]*\)/g, ' '); } while (s !== prev);
    const parts = s.split(',').map((x) => x.trim()).filter(Boolean);
    let main = (parts[0] || s).replace(/\s+/g, ' ').trim();
    let m = main.match(/^(.+?(?:로|길)\s*\d+(?:-\d+)?(?:\s*[가-힣]?길\s*\d+(?:-\d+)?)?)/);
    if (m) {
      main = m[1].replace(/([가-힣]+구)\s+[가-힣0-9]+동\s+(?=[가-힣0-9]+(?:로|길))/, '$1 ');
      return { query: main.trim(), type: 'road' };
    }
    m = main.match(/^(.+?(?:동(?:\s*\d+가)?|가|리)\s+\d+(?:-\d+)?)/);
    if (m) return { query: m[1].trim(), type: 'parcel' };
    return { query: main.trim(), type: 'road' };
  };

  // ── 드라이브 제안서(건축규모검토 JSON) → VC매물 자동 등록 ─────────
  // 주소 비교용 키: 괄호(동) 제거, '서울특별시/서울시' → '서울', '번지' 제거, 공백·기호 제거
  const normalizeAddressKey = (v) => {
    let s = toStr(v).toLowerCase();
    s = s.replace(/\([^()]*\)/g, '');
    s = s.replace(/서울특별시/g, '서울').replace(/서울시/g, '서울');
    s = s.replace(/번지/g, '');
    return s.replace(/[^가-힣0-9a-z-]/g, '');
  };

  // 서울특별시 25개 자치구 (주소에서 구 추출 시 우선 탐색)
  const SEOUL_DISTRICTS = [
    '종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구',
    '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구', '영등포구', '동작구',
    '관악구', '서초구', '강남구', '송파구', '강동구'
  ];
  const districtOfAddress = (address) => {
    const raw = toStr(address);
    const compact = raw.replace(/\s+/g, '');
    if (!compact) return '';
    for (let i = 0; i < SEOUL_DISTRICTS.length; i++) {
      if (compact.indexOf(SEOUL_DISTRICTS[i]) >= 0) return SEOUL_DISTRICTS[i];
    }
    const m = raw.match(/([가-힣]{1,4}구)(?=\s|[0-9]|$)/);
    return (m && m[1] && m[1].length >= 2) ? m[1] : '';
  };
  // 주소에서 법정동 이름 추출 (예: '서울시 송파구 석촌동 286-1' → '석촌동')
  const dongOfAddress = (address) => {
    const m = toStr(address).match(/([가-힣0-9]+동)(?:\s|\d|$)/);
    return m ? m[1] : '';
  };

  // 제안서 파일명에서 슬러그 추출: '서울시_송파구_석촌동_286-1_261224_v1.1.json' → '서울시_송파구_석촌동_286-1'
  const proposalSlugOf = (meta) => {
    const m = meta || {};
    const slug = toStr(m.slug).trim();
    if (slug) return slug;
    return toStr(m.fileName || m.name).replace(/_\d{6}_v\d+(?:\.\d+)?\.json$/i, '').trim();
  };
  const proposalBuildingKey = (slugOrAddress) => 'proposal:' + (toStr(slugOrAddress).trim() || 'unknown');

  // 딜 모델 JSON(alts[].floors)에서 대표 검토안 요약 — 연면적·건축면적·층수·주용도
  const proposalFloorSummary = (data) => {
    const alts = (data && Array.isArray(data.alts)) ? data.alts.filter((a) => a && typeof a === 'object') : [];
    const enabled = alts.filter((a) => a.enabled !== false);
    const primary = enabled[0] || alts[0] || null;
    const floors = (primary && Array.isArray(primary.floors)) ? primary.floors.filter((f) => f && typeof f === 'object') : [];
    let totArea = 0;
    const aboveSet = new Set(), belowSet = new Set();
    const usages = [];
    floors.forEach((f, idx) => {
      totArea += toNum(f.areaSqm);
      // 같은 층에 기전기실·주차장처럼 행이 나뉜 경우(예: '지하 1층', '지하 1층 기전기실')는 한 층으로 센다
      const floorName = toStr(f.name).replace(/\s+/g, ' ').trim();
      const fm = floorName.match(/^(지하\s*\d+층|\d+층)/);
      const floorKey = fm ? fm[1].replace(/\s+/g, '') : (floorName || ('#' + idx));
      if (f.isAboveGround === true) aboveSet.add(floorKey);
      else if (f.isAboveGround === false) belowSet.add(floorKey);
      const u = toStr(f.usage).replace(/\([^()]*\)/g, '').trim();
      if (u && f.isAboveGround !== false) usages.push(u);
    });
    const above = aboveSet.size, below = belowSet.size;
    let use = '';
    if (usages.length) {
      const counts = {};
      usages.forEach((u) => { counts[u] = (counts[u] || 0) + 1; });
      use = usages.slice().sort((a, b) => (counts[b] - counts[a]) || (usages.indexOf(a) - usages.indexOf(b)))[0] || '';
    }
    return {
      altCount: alts.length,
      enabledAltCount: enabled.length,
      primaryTitle: primary ? toStr(primary.title) : '',
      totArea: round(totArea, 2),
      archArea: primary ? round(toNum(primary.buildingAreaSqm), 2) : 0,
      floorsAbove: above,
      floorsBelow: below,
      use: use
    };
  };

  // 드라이브 제안서 JSON(딜 모델) → VC매물 스키마 레코드
  // meta: { fileId, fileName, district/folderDistrict, slug, addressLabel, dateLabel, version, userEmail }
  const mapProposalToManaged = (proposal, meta) => {
    if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) {
      throw new Error('제안서 JSON 형식이 올바르지 않습니다.');
    }
    const m = meta || {};
    const proposalAddress = toStr(proposal.address).trim();
    const projectTitle = toStr(proposal.projectTitle).trim();
    if (!proposalAddress && !projectTitle) {
      throw new Error('제안서에 주소와 프로젝트명이 없습니다.');
    }
    const slug = proposalSlugOf(m);
    const slugLabel = toStr(m.addressLabel).trim() || slug.replace(/_+/g, ' ').trim();
    const address = proposalAddress || slugLabel;
    const folderDistrict = toStr(m.folderDistrict || m.district).trim();
    const district = districtOfAddress(address) || (folderDistrict || '구미지정');
    const fileId = toStr(m.fileId).trim();
    const fileName = toStr(m.fileName).trim();
    const summary = proposalFloorSummary(proposal);
    const landArea = round(toNum(proposal.landAreaSqm), 2);
    summary.landArea = landArea;
    const zoning = Array.isArray(proposal.zoning)
      ? proposal.zoning.map((z) => toStr(z).trim()).filter(Boolean)
      : (toStr(proposal.zoning).trim() ? [toStr(proposal.zoning).trim()] : []);
    const noteParts = ['드라이브 제안서에서 자동 등록'];
    if (fileName) noteParts.push('파일 ' + fileName);
    if (landArea > 0) noteParts.push('대지 ' + formatNumber(landArea, 1) + '㎡');
    if (zoning.length) noteParts.push('용도지역 ' + zoning.join(', '));
    if (summary.altCount > 0) noteParts.push('검토안 ' + summary.altCount + '개');
    if (toStr(m.dateLabel).trim()) noteParts.push(toStr(m.dateLabel).trim());
    const proposalFile = fileId ? {
      fileId: fileId,
      fileName: fileName,
      district: folderDistrict || district,
      addressLabel: address
    } : null;
    const lat = Number(proposal.lat), lng = Number(proposal.lng);
    const record = {
      buildingKey: proposalBuildingKey(slug || address || projectTitle),
      name: projectTitle || slugLabel || address,
      buildingName: '',
      address: address,
      jibun: '',
      district: district,
      dong: dongOfAddress(address),
      grade: '',
      workMode: '상담중',
      manager: '',
      managerEmail: '',
      note: noteParts.join(' · '),
      snapshot: {
        use: summary.use,
        totArea: summary.totArea,
        platArea: landArea,
        archArea: summary.archArea,
        floorsAbove: summary.floorsAbove,
        floorsBelow: summary.floorsBelow,
        approved: '',
        height: 0,
        households: 0
      },
      imageCategories: DEFAULT_IMAGE_CATEGORIES.slice(),
      images: []
    };
    if (proposalFile) record.proposalFile = proposalFile;
    if (isFinite(lat) && isFinite(lng) && lat && lng) { record.lat = lat; record.lng = lng; }
    if (toStr(m.userEmail).trim()) {
      record.createdBy = toStr(m.userEmail).trim();
      record.updatedBy = toStr(m.userEmail).trim();
    }
    return { record: record, summary: summary, slug: slug, addressLabel: address };
  };

  // 가상 조감도 생성 프롬프트 — 연결된 제안서(건축규모검토 JSON)의 대표 검토안 규모를 사람이 읽는 문장으로 정리한다.
  const virtualCoverMassingLine = (data) => {
    const alts = (data && Array.isArray(data.alts)) ? data.alts.filter((a) => a && typeof a === 'object') : [];
    const enabled = alts.filter((a) => a.enabled !== false);
    const primary = enabled[0] || alts[0] || null;
    const floors = (primary && Array.isArray(primary.floors)) ? primary.floors.filter((f) => f && typeof f === 'object') : [];
    const above = [];
    floors.forEach((f) => {
      if (f.isAboveGround === false) return;
      const name = toStr(f.name).replace(/\s+/g, ' ').trim();
      const use = toStr(f.usage).replace(/\([^()]*\)/g, '').replace(/\s+/g, ' ').trim();
      const area = toNum(f.areaSqm);
      const part = [name || '지상층', use, area > 0 ? formatNumber(area, 0) + '㎡' : ''].filter(Boolean).join(' ');
      if (part) above.push(part);
    });
    return above.join(', ');
  };

  // 제안서 건축규모 → 실사형 가상 조감도 프롬프트(4:3). meta: { name, address }
  const virtualCoverPrompt = (proposal, meta) => {
    const p = (proposal && typeof proposal === 'object' && !Array.isArray(proposal)) ? proposal : {};
    const m = meta || {};
    const address = toStr(p.address).trim() || toStr(m.address).trim();
    const title = toStr(p.projectTitle).trim() || toStr(m.name).trim() || address || '신축 건물';
    const summary = proposalFloorSummary(p);
    const landArea = round(toNum(p.landAreaSqm), 2);
    summary.landArea = landArea;
    const zoning = Array.isArray(p.zoning)
      ? p.zoning.map((z) => toStr(z).trim()).filter(Boolean)
      : (toStr(p.zoning).trim() ? [toStr(p.zoning).trim()] : []);
    const massing = virtualCoverMassingLine(p);
    const parts = [];
    if (address) parts.push('위치: ' + address);
    if (landArea > 0) parts.push('대지면적 ' + formatNumber(landArea, 1) + '㎡ (' + formatNumber(sqmToPyung(landArea), 1) + '평)');
    if (summary.archArea > 0) parts.push('건축면적 ' + formatNumber(summary.archArea, 1) + '㎡');
    if (summary.totArea > 0) parts.push('연면적 ' + formatNumber(summary.totArea, 0) + '㎡');
    if (summary.floorsAbove || summary.floorsBelow) parts.push('규모: 지상 ' + summary.floorsAbove + '층' + (summary.floorsBelow ? ' / 지하 ' + summary.floorsBelow + '층' : ''));
    if (zoning.length) parts.push('용도지역: ' + zoning.join(', '));
    if (summary.use) parts.push('주용도: ' + summary.use);
    if (massing) parts.push('층별 구성: ' + massing);
    if (toStr(summary.primaryTitle).trim()) parts.push('검토안: ' + toStr(summary.primaryTitle).trim());
    const prompt = [
      '실사형 건축 외관 조감도(사진처럼 사실적인 렌더링), 가로 4:3 비율, 맑은 낮 자연광.',
      '서울 도심 도로변에 새로 지을 "' + title + '" 건물. ' + parts.join(' / ') + '.',
      '현대적인 도시형 상업·업무용 신축 건물: 유리 커튼월과 알루미늄·콘크리트 마감, 저층부는 개방감 있는 상가·로비, 상층부는 사무실 창이 반복되는 깔끔한 파사드.',
      '시점은 사람 눈높이보다 약간 높은 3/4 사선 부감으로 건물 전경이 중앙에 오게 하고, 주변 도로·보도·가로수·인접 건물이 어우러진 현실적인 도시 맥락.',
      '실제 설계 도면이 아닌 제안서 건축규모를 바탕으로 상상한 가상 조감도 — 건물 간판·글자·로고·워터마크 없이 고해상도 사진 질감.'
    ].join('\n');
    return { title: title, address: address, summary: Object.assign({}, summary, { zoning: zoning }), lines: parts, prompt: prompt };
  };

  // 제안서 파일명의 슬러그 비교 키 ('..._261224_v1.1.json' → 주소 비교 키)
  const proposalFileSlugKey = (fileName) => {
    const base = toStr(fileName).replace(/_\d{6}_v\d+(?:\.\d+)?\.json$/i, '');
    return normalizeAddressKey(base.replace(/_+/g, ' '));
  };

  // 이미 등록된 VC매물과 같은 건인지: buildingKey · 연결 제안서(fileId/파일명 슬러그) · 주소 비교
  // candidate: 제안서 레코드(또는 record + slug/fileName/addressLabel). 맞으면 { item, reason } 반환.
  const managedDuplicateMatch = (items, candidate) => {
    const list = Array.isArray(items) ? items : [];
    const c = candidate || {};
    const cKey = toStr(c.buildingKey).trim();
    const cFileId = toStr(c.proposalFile && c.proposalFile.fileId).trim();
    const cSlugKey = proposalFileSlugKey(c.fileName || (c.proposalFile && c.proposalFile.fileName) || '');
    const cSlugNorm = normalizeAddressKey(toStr(c.slug).replace(/_+/g, ' '));
    const cAddrKeys = [
      c.address, c.jibun, c.addressLabel,
      toStr(c.slug).replace(/_+/g, ' ')
    ].map(normalizeAddressKey).filter((k) => k && k.length >= 4);
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m || typeof m !== 'object') continue;
      if (cKey && toStr(m.buildingKey).trim() === cKey) return { item: m, reason: 'buildingKey' };
      const pf = (m.proposalFile && typeof m.proposalFile === 'object') ? m.proposalFile : null;
      if (pf) {
        if (cFileId && toStr(pf.fileId).trim() === cFileId) return { item: m, reason: 'proposalFile' };
        const fKey = proposalFileSlugKey(pf.fileName || '');
        if (fKey && ((cSlugKey && fKey === cSlugKey) || (cSlugNorm && fKey === cSlugNorm))) return { item: m, reason: 'fileName' };
      }
      const existingKeys = [m.address, m.jibun, m.road].map(normalizeAddressKey).filter((k) => k && k.length >= 4);
      if (cAddrKeys.length && existingKeys.some((k) => cAddrKeys.indexOf(k) >= 0)) return { item: m, reason: 'address' };
    }
    return null;
  };

  // 화면에서만 합쳐 보여 줄 물건(leads/extra-properties.json)을 물건목록.json 기록에 덧붙인다.
  // 물건목록.json 은 Google Drive 쓰기 권한 제약으로 커넥터가 고칠 수 없어, 별도 파일에 둔 기록을
  // 같은 buildingKey·id 가 없을 때만 뒤에 붙인다(Drive 물건목록.json 에 같은 기록이 생기면 그쪽이 우선).
  const mergeManagedExtras = (properties, extras) => {
    const base = Array.isArray(properties) ? properties.slice() : [];
    const list = Array.isArray(extras) ? extras : (extras && Array.isArray(extras.properties) ? extras.properties : []);
    list.forEach((extra) => {
      if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return;
      const key = toStr(extra.buildingKey).trim();
      const id = toStr(extra.id).trim();
      if (!key && !id) return;
      const dup = base.some((p) => p && typeof p === 'object' && ((key && toStr(p.buildingKey).trim() === key) || (id && toStr(p.id).trim() === id)));
      if (!dup) base.push(extra);
    });
    return base;
  };

  // 저장된 제안서 파일 목록에서 같은 슬러그(같은 주소/프로젝트)의 최신 날짜·버전 파일만 하나씩 고른다
  const compareProposalVersion = (a, b) => {
    const da = toStr(a && a.date), db = toStr(b && b.date);
    if (da !== db) return da < db ? -1 : 1;
    const ma = Number(a && a.major) || 0, mb = Number(b && b.major) || 0;
    if (ma !== mb) return ma - mb;
    const na = Number(a && a.minor) || 0, nb = Number(b && b.minor) || 0;
    if (na !== nb) return na - nb;
    return 0;
  };
  const latestProposalProjects = (items) => {
    const list = Array.isArray(items) ? items.filter((it) => it && typeof it === 'object') : [];
    const bySlug = new Map();
    list.forEach((it) => {
      const slug = toStr(it.slug).trim() || proposalSlugOf({ fileName: it.fileName || it.name });
      if (!slug) return;
      const cur = bySlug.get(slug);
      if (!cur || compareProposalVersion(it, cur) > 0) bySlug.set(slug, it);
    });
    return Array.from(bySlug.values()).sort((a, b) => {
      const ka = toStr(a.addressLabel || a.slug || a.fileName);
      const kb = toStr(b.addressLabel || b.slug || b.fileName);
      return ka.localeCompare(kb, 'ko', { numeric: true });
    });
  };

  // ── 상업용건물 매매 실거래가 (국토교통부 상업업무용) — 지도 줌별 평균 평당가 레이어 ──
  // web/leads/nrg-deals.json (tools/fetch-nrg.mjs 생성)을 읽어, 지도 줌에 따라 거래를 묶어
  // 묶음별 평균 평당가(만원/평)와 건수를 표시한다.
  const NRG_INDIVIDUAL_ZOOM = 18; // 이 줌 이상은 거래별 개별 마커 (그 아래는 묶어서 평균)
  const NRG_PREC_LABEL = { 1: '도로명주소 일치', 2: '같은 도로 인접 번지(추정)', 3: '동 중심(근사)' };

  // 붙여: 평당 매매가(만원/평) = 거래금액(만원) ÷ (건물면적㎡ × 0.3025)
  const nrgPricePerPyung = (deal) => {
    const amt = Number(deal && deal.amt), ar = Number(deal && deal.ar);
    if (!(amt > 0) || !(ar > 0)) return null;
    return amt / (ar * SQM_TO_PYUNG);
  };

  // nrg-deals.json → { meta, deals:[{ lat, lng, prec, amt, ar, land, date, gu, dong, jibun, use, btype, floor, deal, name, road, pp }] }
  const parseNrgFile = (json) => {
    if (!json || !Array.isArray(json.items) || !Array.isArray(json.columns)) return { meta: null, deals: [] };
    const col = {};
    json.columns.forEach((c, i) => { col[c] = i; });
    const districts = Array.isArray(json.districts) ? json.districts : [];
    const dongs = Array.isArray(json.dongs) ? json.dongs : [];
    const uses = Array.isArray(json.uses) ? json.uses : [];
    const deals = [];
    json.items.forEach((row) => {
      if (!Array.isArray(row)) return;
      const lat = Number(row[col.lat]), lng = Number(row[col.lng]);
      if (!isFinite(lat) || !isFinite(lng)) return;
      const amt = Number(row[col.amt]), ar = Number(row[col.ar]);
      if (!(amt > 0) || !(ar > 0)) return;
      const landRaw = row[col.land];
      const floorRaw = row[col.floor];
      const guIdx = Number(row[col.gu]), dongIdx = Number(row[col.dong]), useIdx = Number(row[col.use]);
      const deal = {
        lat: lat, lng: lng,
        prec: Number(row[col.prec]) || 3,
        amt: amt, ar: ar,
        land: (landRaw === null || landRaw === undefined || landRaw === '') ? null : Number(landRaw),
        date: Number(row[col.date]) || 0,
        gu: toStr(districts[guIdx]), dong: toStr(dongs[dongIdx]),
        jibun: toStr(row[col.jibun]), use: toStr(uses[useIdx]),
        btype: Number(row[col.btype]) || 0,
        floor: (floorRaw === null || floorRaw === undefined || floorRaw === '') ? null : Number(floorRaw),
        deal: Number(row[col.deal]) || 0,
        name: toStr(row[col.name]), road: toStr(row[col.road])
      };
      deal.pp = nrgPricePerPyung(deal);
      deals.push(deal);
    });
    const meta = {
      generatedAt: toStr(json.generatedAt),
      source: toStr(json.source),
      attribution: toStr(json.attribution),
      months: Array.isArray(json.months) ? json.months.map(toStr) : [],
      monthCounts: (json.monthCounts && typeof json.monthCounts === 'object') ? json.monthCounts : {},
      note: toStr(json.note),
      count: deals.length
    };
    return { meta: meta, deals: deals };
  };

  // 줌 → 묶음 격자 크기(위도·경도 도). 0 이면 개별 거래.
  // z11≈0.05°(약 5.5km), 한 단계 올라갈 때마다 절반. z18 부터 개별.
  // (2026-12-30 한 단계 더 묶음: 지도에 더 큰 묶음으로 평균 평당가를 보여 달라는 요청)
  const nrgGridSizeForZoom = (zoom) => {
    const z = Number(zoom);
    if (!isFinite(z)) return 0.05;
    if (z >= NRG_INDIVIDUAL_ZOOM) return 0;
    if (z <= 9) return 0.2;
    return 0.05 * Math.pow(2, 11 - z);
  };

  // 연면적 규모 구간(평) — 실거래 필터의 '규모' 선택지. min 이상 max 미만. 거래 연면적(㎡)을 평으로 바꿔 소수 2자리로 반올림해 비교한다.
  const NRG_SIZE_BANDS = [
    { key: 'lt100', label: '100평 미만', min: 0, max: 100 },
    { key: '100-300', label: '100~300평', min: 100, max: 300 },
    { key: '300-1000', label: '300~1,000평', min: 300, max: 1000 },
    { key: 'gte1000', label: '1,000평 이상', min: 1000, max: Infinity }
  ];
  const nrgSizeBand = (key) => {
    const k = String(key || '');
    return k ? (NRG_SIZE_BANDS.find((b) => b.key === k) || null) : null;
  };

  // 기간·용도·규모 필터. filters: { from: 'YYYYMM', to: 'YYYYMM', uses: ['업무', ...], size: 'lt100'|... } — 비면 전체
  const filterNrgDeals = (deals, filters) => {
    const list = Array.isArray(deals) ? deals : [];
    const f = filters || {};
    const from = /^\d{6}$/.test(String(f.from || '')) ? Number(f.from) : 0;
    const to = /^\d{6}$/.test(String(f.to || '')) ? Number(f.to) : 0;
    const uses = Array.isArray(f.uses) ? f.uses.filter(Boolean) : [];
    const useSet = uses.length ? new Set(uses.map(String)) : null;
    const band = nrgSizeBand(f.size);
    if (!from && !to && !useSet && !band) return list.slice();
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!d) continue;
      if (from || to) {
        const ym = Math.floor((Number(d.date) || 0) / 100); // YYYYMMDD → YYYYMM
        if (from && ym < from) continue;
        if (to && ym > to) continue;
      }
      if (useSet && !useSet.has(String(d.use || ''))) continue;
      if (band) {
        const py = Math.round((Number(d.ar) || 0) * SQM_TO_PYUNG * 100) / 100;
        if (py < band.min || py >= band.max) continue;
      }
      out.push(d);
    }
    return out;
  };

  // 거래 묶음 집계. 평균 평당가는 묶음 내 (거래금액 합계 ÷ 면적 합계) — 면적 가중 평균.
  // options: { bounds: { minLat, maxLat, minLng, maxLng } } 이면 안쪽 거래만 본다.
  const aggregateNrgDeals = (deals, zoom, options) => {
    const list = Array.isArray(deals) ? deals : [];
    const o = options || {};
    const bounds = o.bounds || null;
    const grid = nrgGridSizeForZoom(zoom);
    const individual = grid <= 0;
    const groups = new Map();
    let visible = 0;
    for (let idx = 0; idx < list.length; idx++) {
      const d = list[idx];
      if (!d) continue;
      const lat = Number(d.lat), lng = Number(d.lng);
      if (!isFinite(lat) || !isFinite(lng)) continue;
      if (bounds && (lat < bounds.minLat || lat > bounds.maxLat || lng < bounds.minLng || lng > bounds.maxLng)) continue;
      visible++;
      // 0.025 같은 격자 크기는 부동소수 오차로 37.5/0.025 가 1499.999… 가 될 수 있어 아주 작은 값을 더한다
      const key = individual
        ? ('i' + idx)
        : (Math.floor(lat / grid + 1e-9) + ':' + Math.floor(lng / grid + 1e-9));
      let g = groups.get(key);
      if (!g) {
        g = { key: 'nrg:' + key, sumAmt: 0, sumArPy: 0, sumLat: 0, sumLng: 0, count: 0, min: Infinity, max: -Infinity, deals: [], precMin: 3 };
        groups.set(key, g);
      }
      const py = Number(d.ar) * SQM_TO_PYUNG;
      g.sumAmt += Number(d.amt) || 0;
      g.sumArPy += py;
      g.sumLat += lat; g.sumLng += lng; g.count += 1;
      if (d.pp) {
        if (d.pp < g.min) g.min = d.pp;
        if (d.pp > g.max) g.max = d.pp;
      }
      const prec = Number(d.prec) || 3;
      if (prec < g.precMin) g.precMin = prec;
      if (individual || g.deals.length < 100) g.deals.push(d);
    }
    const clusters = [];
    for (const g of groups.values()) {
      const avg = g.sumArPy > 0 ? g.sumAmt / g.sumArPy : 0;
      clusters.push({
        key: g.key,
        lat: round(g.sumLat / g.count, 5),
        lng: round(g.sumLng / g.count, 5),
        count: g.count,
        avg: Math.round(avg), // 만원/평
        sumAmt: g.sumAmt,
        sumArPy: g.sumArPy,
        min: isFinite(g.min) ? Math.round(g.min) : null,
        max: isFinite(g.max) ? Math.round(g.max) : null,
        precMin: g.precMin,
        deals: g.deals
      });
    }
    clusters.sort((a, b) => (b.count - a.count) || String(a.key).localeCompare(String(b.key)));
    let sumAmt = 0, sumArPy = 0;
    for (const c of clusters) { sumAmt += c.sumAmt; sumArPy += c.sumArPy; }
    return {
      clusters: clusters, grid: grid, individual: individual, total: visible,
      avg: sumArPy > 0 ? Math.round(sumAmt / sumArPy) : 0
    };
  };

  // 평당가 표시: 마커에는 짧게('2,450만' / '1.2억'), 상세에는 단위까지('2,450만원/평')
  const nrgFormatPrice = (wonPerPyung, withUnit) => {
    const v = Number(wonPerPyung);
    if (!isFinite(v) || v <= 0) return '-';
    const suffix = withUnit ? '원/평' : '';
    if (v >= 10000) {
      const eok = v / 10000;
      const txt = eok >= 10 ? String(Math.round(eok).toLocaleString('ko-KR')) : eok.toFixed(1).replace(/\.0$/, '');
      return txt + '억' + suffix;
    }
    return Math.round(v).toLocaleString('ko-KR') + '만' + suffix;
  };

  // 거래금액 표시: 만원 → 억/만원
  const nrgAmountLabel = (amtWon) => {
    const amt = Number(amtWon);
    if (!isFinite(amt) || amt <= 0) return '-';
    if (amt >= 10000) {
      const eok = amt / 10000;
      const txt = eok >= 100 ? Math.round(eok).toLocaleString('ko-KR') : (Math.round(eok * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
      return txt + '억원';
    }
    return Math.round(amt).toLocaleString('ko-KR') + '만원';
  };

  const nrgDateLabel = (dateNum) => {
    const n = Number(dateNum) || 0;
    if (n < 10000101) return '';
    const y = Math.floor(n / 10000), m = Math.floor((n % 10000) / 100), d = n % 100;
    return y + '.' + String(m).padStart(2, '0') + '.' + String(d).padStart(2, '0');
  };

  const nrgDealLabel = (deal) => {
    const d = deal || {};
    return [d.dong, d.jibun].filter(Boolean).join(' ') || '[지번 없음]';
  };

  return {
    COLUMNS: COLUMNS,
    SQM_TO_PYUNG: SQM_TO_PYUNG,
    PYUNG_TO_SQM: PYUNG_TO_SQM,
    ACTIVITY_TYPES: ACTIVITY_TYPES,
    ACTIVITY_TYPE_KEYS: ACTIVITY_TYPE_KEYS,
    WORK_MODES: WORK_MODES,
    WORK_MODE_KEYS: WORK_MODE_KEYS,
    workModeMeta: workModeMeta,
    normalizeWorkMode: normalizeWorkMode,
    GRADES: GRADES,
    GRADE_COLORS: GRADE_COLORS,
    GRADE_BADGES: GRADE_BADGES,
    gradeColor: gradeColor,
    TEAM_MEMBERS: TEAM_MEMBERS,
    teamMemberByEmail: teamMemberByEmail,
    teamMemberByName: teamMemberByName,
    teamMemberFromValue: teamMemberFromValue,
    reconcileManagedManager: reconcileManagedManager,
    managedManagerEmail: managedManagerEmail,
    isManagedByEmail: isManagedByEmail,
    activityUserName: activityUserName,
    userNameForEmail: userNameForEmail,
    validateManagedInput: validateManagedInput,
    DEFAULT_IMAGE_CATEGORIES: DEFAULT_IMAGE_CATEGORIES,
    IMAGE_CATEGORY_MAX_LEN: IMAGE_CATEGORY_MAX_LEN,
    validateImageCategoryName: validateImageCategoryName,
    groupImagesByCategory: groupImagesByCategory,
    ensureSingleCover: ensureSingleCover,
    SORT_OPTIONS: SORT_OPTIONS,
    sqmToPyung: sqmToPyung,
    pyungToSqm: pyungToSqm,
    round: round,
    formatNumber: formatNumber,
    formatSqm: formatSqm,
    formatPyung: formatPyung,
    decodeRow: decodeRow,
    parseDistrictFile: parseDistrictFile,
    buildSearchText: buildSearchText,
    queryTokens: queryTokens,
    filterBuildings: filterBuildings,
    sortBuildings: sortBuildings,
    pageBuildings: pageBuildings,
    paginate: paginate,
    isProposalActivity: isProposalActivity,
    summarizeActivities: summarizeActivities,
    activitiesForBuilding: activitiesForBuilding,
    activityTypeLabel: activityTypeLabel,
    ACTIVITY_LOG_TABS: ACTIVITY_LOG_TABS,
    activityMatchesType: activityMatchesType,
    activityTypeCounts: activityTypeCounts,
    sortActivities: sortActivities,
    filterActivities: filterActivities,
    todayString: todayString,
    nowTimeString: nowTimeString,
    isValidDateString: isValidDateString,
    isValidTimeString: isValidTimeString,
    activityTime: activityTime,
    activityDateTimeLabel: activityDateTimeLabel,
    validateActivityInput: validateActivityInput,
    buildActivityRecord: buildActivityRecord,
    buildDashboardUrl: buildDashboardUrl,
    detectDistrictFromQuery: detectDistrictFromQuery,
    districtFileUrl: districtFileUrl,
    geocodeQueryFor: geocodeQueryFor,
    normalizeBranchAddress: normalizeBranchAddress,
    normalizeAddressKey: normalizeAddressKey,
    SEOUL_DISTRICTS: SEOUL_DISTRICTS,
    districtOfAddress: districtOfAddress,
    dongOfAddress: dongOfAddress,
    proposalSlugOf: proposalSlugOf,
    proposalBuildingKey: proposalBuildingKey,
    proposalFloorSummary: proposalFloorSummary,
    mapProposalToManaged: mapProposalToManaged,
    virtualCoverPrompt: virtualCoverPrompt,
    proposalFileSlugKey: proposalFileSlugKey,
    managedDuplicateMatch: managedDuplicateMatch,
    mergeManagedExtras: mergeManagedExtras,
    compareProposalVersion: compareProposalVersion,
    latestProposalProjects: latestProposalProjects,
    NRG_INDIVIDUAL_ZOOM: NRG_INDIVIDUAL_ZOOM,
    NRG_PREC_LABEL: NRG_PREC_LABEL,
    nrgPricePerPyung: nrgPricePerPyung,
    parseNrgFile: parseNrgFile,
    nrgGridSizeForZoom: nrgGridSizeForZoom,
    filterNrgDeals: filterNrgDeals,
    NRG_SIZE_BANDS: NRG_SIZE_BANDS,
    aggregateNrgDeals: aggregateNrgDeals,
    nrgFormatPrice: nrgFormatPrice,
    nrgAmountLabel: nrgAmountLabel,
    nrgDateLabel: nrgDateLabel,
    nrgDealLabel: nrgDealLabel
  };
});
