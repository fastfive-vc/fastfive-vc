#!/usr/bin/env node
// 서울 25개 구 · 법정동 전체 건축물대장 표제부 수집 → 구별 JSON (web/leads/서울_<구>.json) + index.json
//
// 사용법:
//   node tools/fetch-bldrgst.mjs                          # 서울 전체 (이미 만든 구 JSON 은 건너뜀)
//   node tools/fetch-bldrgst.mjs --force                  # 전체 다시 받기
//   node tools/fetch-bldrgst.mjs --districts 강남구,송파구
//   node tools/fetch-bldrgst.mjs --out web/leads --concurrency 3 --max-pages 0
//   BLDG_API_KEY=... node tools/fetch-bldrgst.mjs         # 키를 직접 줄 때 (기본: web/src/app.jsx 내장 키)
//
// ■ 데이터 원천
//   국토교통부 건축HUB 건축물대장 정보 서비스 — 표제부 조회(getBrTitleInfo)
//   https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo?serviceKey=..&sigunguCd=..&bjdongCd=..&numOfRows=1000&pageNo=N&_type=json
//   · sigunguCd(5)=시도2+시군구3, bjdongCd(5)=읍면동3+리2 — tools/data/seoul-bjdong.json 의 서울 법정동 목록 사용
//     (행정안전부 법정동코드 현행 자료에서 시도 11 · 말소일자 없음 · 읍면동명 있음 · 리 코드 00 만 추출)
//   · 법정동 하나가 1000행을 넘으면 pageNo 를 올려 totalCount 까지 페이지네이션한다 (numOfRows=1000).
//   · 게이트웨이 타임아웃(HTTP 503 / OpenAPI_ServiceResponse returnReasonCode 05), 빈 응답, 파싱 실패,
//     기타 비정상 resultCode 는 지수 백오프(1s→2s→4s … 최대 15s)로 최대 8회 재시도한다.
//     resultCode 03(NODATA)은 재시도하지 않고 빈 결과로 본다.
//   · 표제부 중복 정리: 관리번호(mgmBldrgstPk) 기준 첫 행만 남긴다. 관리번호가 빈 행은
//     sigunguCd-bjdongCd-bun-ji-동명 조합을 키로 보정한다. 구별로 정리 후 (법정동, 주소, 건물명, 키) 순으로 정렬한다.
//   · ※ 2022년 이후 새 대장의 관리번호는 22자리 큰 정수(예 1000000000000000060121)로 내려온다.
//     JSON.parse 로 그냥 읽으면 IEEE-754 정밀도(2^53)를 넘어 1e+21 등으로 뭉개져 서로 다른 건물의 키가 충돌하므로,
//     parseApiResponse 가 응답 원문에서 ("mgmBldrgstPk": <16자리 이상 숫자>) 를 문자열로 감싸 정확한 값을 보존한다.
//     (1차 수집은 이 처리가 없어 큰 키가 충돌 → 일부 신규 건물 행이 중복 제거로 누락됐다. §수리 노트 참고)
//   · 좌표는 이 API 에 없다 — 이번 버전에는 비워 두고, 나중에 좌표 소스(지오코딩 등)를 붙일 수 있게만 한다.
//
// ■ 출력 (web/leads/)
//   서울_<구>.json  { district, sigunguCd, generatedAt, source, columns, count, purposes, dongs, items:[[...]] }
//     items 행은 columns 순서의 배열: key(관리번호), name(건물명), road(도로명주소), jibun(지번주소),
//     dong(법정동), bldDong(동명), use(주용도), totArea(연면적), platArea(대지면적), archArea(건축면적),
//     floorsAbove(지상층), floorsBelow(지하층), approved(사용승인일 YYYY-MM-DD), height(높이 m), households(가구수)
//   index.json      { generatedAt, source, columns, totalCount, totalBytes, districts:[{ name, sigunguCd, file, count, bytes, dongs, purposes }] }
//
// 사용 예:
//   npm run fetch:leads            (package.json 스크립트)
//   node tools/fetch-bldrgst.mjs --districts 강남구 --force
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

export const COLUMNS = [
  'key', 'name', 'road', 'jibun', 'dong', 'bldDong', 'use',
  'totArea', 'platArea', 'archArea', 'floorsAbove', 'floorsBelow',
  'approved', 'height', 'households'
];

export const API_URL = 'https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo';
export const NUM_ROWS = 1000;
export const DEFAULT_RETRIES = 8;
const REQUEST_TIMEOUT_MS = 30000;

let totalRetries = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const s = (v) => (v === undefined || v === null ? '' : String(v).trim());
const num = (v) => {
  if (v === undefined || v === null || v === '') return 0;
  const x = Number(v);
  if (!isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
};

export const formatApproved = (v) => {
  const d = s(v).replace(/[^0-9]/g, '');
  if (d.length !== 8) return '';
  return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8);
};

// 표제부 item → 최소 필드 배열 (COLUMNS 순서). 관리번호가 비면 주소 조합으로 보정한다.
export const compactRow = (item, dongName) => {
  if (!item || typeof item !== 'object') return null;
  const sigunguCd = s(item.sigunguCd);
  const bjdongCd = s(item.bjdongCd);
  let key = s(item.mgmBldrgstPk);
  if (!key) {
    const bun = s(item.bun);
    const ji = s(item.ji);
    const dong = s(item.dongNm);
    if (!sigunguCd && !bjdongCd && !bun && !ji && !dong) return null;
    key = [sigunguCd, bjdongCd, bun, ji, dong].filter(Boolean).join('-');
  }
  return [
    key,
    s(item.bldNm),
    s(item.newPlatPlc),
    s(item.platPlc),
    s(dongName),
    s(item.dongNm),
    s(item.mainPurpsCdNm),
    num(item.totArea),
    num(item.platArea),
    num(item.archArea),
    num(item.grndFlrCnt),
    num(item.ugrndFlrCnt),
    formatApproved(item.useAprDay),
    num(item.heit),
    num(item.hhldCnt)
  ];
};

// 표제부 중복 정리 — 관리번호(키) 첫 행 우선
export const dedupeRows = (rows) => {
  const seen = new Set();
  const out = [];
  let removed = 0;
  for (const r of rows || []) {
    if (!r || !r[0]) { removed++; continue; }
    if (seen.has(r[0])) { removed++; continue; }
    seen.add(r[0]);
    out.push(r);
  }
  return { rows: out, removed };
};

// 건축물대장 응답 파싱 — { ok, items, totalCount, retryable, reason }
export const parseApiResponse = (text, status) => {
  const raw = s(text);
  if (!raw) return { ok: false, retryable: true, reason: 'empty-response', items: [], totalCount: 0 };
  let json;
  try {
    // 22자리 관리번호(mgmBldrgstPk)를 문자열로 감싸 정밀도 손실 없이 보존한다
    const safeRaw = raw.replace(/("mgmBldrgstPk"\s*:\s*)(\d{16,})/g, '$1"$2"');
    json = JSON.parse(safeRaw);
  } catch (e) {
    return { ok: false, retryable: true, reason: 'invalid-json(HTTP ' + status + ')', items: [], totalCount: 0 };
  }
  if (json && json.OpenAPI_ServiceResponse) {
    const h = (json.OpenAPI_ServiceResponse.cmmMsgHeader) || {};
    const code = s(h.returnReasonCode);
    const msg = s(h.returnAuthMsg || h.errMsg);
    // 05: 게이트웨이트 타임아웃, 22: 일일 호출 한도 초과 등 — 재시도/대기 대상
    return { ok: false, retryable: true, reason: 'gateway:' + (code || '?') + (msg ? ' ' + msg : ''), reasonCode: code, items: [], totalCount: 0 };
  }
  const resp = json && json.response;
  if (!resp || !resp.header) return { ok: false, retryable: true, reason: 'unexpected-shape(HTTP ' + status + ')', items: [], totalCount: 0 };
  const resultCode = s(resp.header.resultCode);
  if (resultCode !== '00') {
    if (resultCode === '03') return { ok: true, items: [], totalCount: 0, reason: 'nodata' };
    return {
      ok: false, retryable: true,
      reason: 'resultCode:' + resultCode + ' ' + s(resp.header.resultMsg),
      reasonCode: resultCode, items: [], totalCount: 0
    };
  }
  const body = resp.body || {};
  const totalCount = Number(body.totalCount) || 0;
  // API 는 numOfRows 를 100 으로 제한한다(1000 을 보내도 응답 numOfRows=100). 실제 페이지 크기는 응답 값으로 판단한다.
  const numRows = Number(body.numOfRows) || 0;
  let items = (body.items && body.items.item) || [];
  if (!Array.isArray(items)) items = items ? [items] : [];
  return { ok: true, items: items, totalCount: totalCount, numRows: numRows, reason: '' };
};

const buildPageUrl = (serviceKey, sigunguCd, bjdongCd, pageNo, numOfRows) => {
  const params = new URLSearchParams({
    serviceKey: serviceKey,
    sigunguCd: sigunguCd,
    bjdongCd: bjdongCd,
    numOfRows: String(numOfRows || NUM_ROWS),
    pageNo: String(pageNo || 1),
    _type: 'json'
  });
  // URLSearchParams 는 serviceKey 의 '+' 를 %2B 로, 이미 인코딩된 키의 '%' 를 %25 로 바꾼다.
  // serviceKey 만 원문 그대로 이어 붙인다(기존 대시보드 호출 방식과 동일).
  const q = params.toString().replace(/^serviceKey=[^&]*/, 'serviceKey=' + String(serviceKey || ''));
  return API_URL + '?' + q;
};

const backoffMs = (attempt, reasonCode) => {
  if (String(reasonCode) === '22') return Math.min(30000, 5000 * attempt);
  const base = Math.min(15000, 1000 * Math.pow(2, Math.max(0, attempt - 1)));
  return base + Math.floor(Math.random() * Math.min(500, base));
};

// 한 페이지 요청 — 재시도 포함. fetchImpl/sleepImpl 은 테스트용 주입.
export const fetchPage = async (opts) => {
  const o = opts || {};
  const fetchImpl = o.fetchImpl || fetch;
  const sleepImpl = o.sleep || sleep;
  const retries = o.retries !== undefined ? o.retries : DEFAULT_RETRIES;
  const url = buildPageUrl(o.serviceKey, o.sigunguCd, o.bjdongCd, o.pageNo, o.numOfRows);
  let lastReason = '';
  for (let attempt = 1; attempt <= retries; attempt++) {
    let res = null;
    let text = '';
    let status = 0;
    try {
      const ctrl = (typeof AbortController !== 'undefined' && !o.fetchImpl) ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), o.timeoutMs || REQUEST_TIMEOUT_MS) : null;
      res = await fetchImpl(url, ctrl ? { signal: ctrl.signal } : undefined);
      status = res && res.status !== undefined ? res.status : 200;
      text = res && typeof res.text === 'function' ? await res.text() : '';
      if (timer) clearTimeout(timer);
    } catch (e) {
      lastReason = 'network:' + ((e && e.message) || String(e));
      if (attempt < retries) {
        totalRetries++;
        await sleepImpl(backoffMs(attempt));
        continue;
      }
      break;
    }
    const parsed = parseApiResponse(text, status);
    if (parsed.ok) return parsed;
    lastReason = parsed.reason + ' (HTTP ' + status + ')';
    if (!parsed.retryable) return { ok: false, retryable: false, reason: lastReason, items: [], totalCount: 0 };
    if (attempt < retries) {
      totalRetries++;
      await sleepImpl(backoffMs(attempt, parsed.reasonCode));
    }
  }
  return { ok: false, retryable: true, reason: lastReason || 'failed', items: [], totalCount: 0 };
};

// 법정동 하나 전체(페이지네이션) — { rows, pages, totalCount, ok, failures }
export const fetchDong = async (opts) => {
  const o = opts || {};
  const numRows = o.numOfRows || NUM_ROWS;
  const maxPages = Number(o.maxPages) > 0 ? Number(o.maxPages) : 0;
  const dongName = o.dongName || '';
  const first = await fetchPage(Object.assign({}, o, { pageNo: 1, numOfRows: numRows }));
  if (!first.ok) {
    return { ok: false, rows: [], pages: 0, totalCount: 0, failure: first.reason, dongName: dongName };
  }
  const totalCount = first.totalCount;
  let pages = 1;
  const items = first.items.slice();
  // 응답의 numOfRows 를 실제 페이지 크기로 쓴다 (API 상한 100행). 응답에 없으면 요청값 사용.
  const pageSize = (first.numRows && first.numRows > 0) ? first.numRows : numRows;
  const totalPages = Math.ceil(totalCount / pageSize);
  const limitPages = maxPages > 0 ? Math.min(totalPages, maxPages) : totalPages;
  let failedPage = '';
  for (let p = 2; p <= limitPages; p++) {
    const r = await fetchPage(Object.assign({}, o, { pageNo: p, numOfRows: numRows }));
    pages++;
    if (!r.ok) { failedPage = 'page ' + p + ': ' + r.reason; break; }
    r.items.forEach((it) => items.push(it));
  }
  const rows = [];
  items.forEach((it) => {
    const row = compactRow(it, dongName);
    if (row) rows.push(row);
  });
  return {
    ok: !failedPage, rows: rows, pages: pages, totalCount: totalCount,
    failure: failedPage, dongName: dongName
  };
};

export const mapLimit = async (arr, limit, fn) => {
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

// 구 하나 수집 — 모든 법정동 → 중복 정리 → 정렬
export const fetchDistrict = async (district, opts) => {
  const o = opts || {};
  const log = o.log || (() => {});
  const concurrency = o.concurrency || 3;
  const dongs = (district && district.dongs) || [];
  const beforeRetries = totalRetries;
  let dongDone = 0;
  const results = await mapLimit(dongs, concurrency, async (d) => {
    const res = await fetchDong({
      serviceKey: o.serviceKey,
      sigunguCd: district.sigunguCd,
      bjdongCd: d.code,
      dongName: d.name,
      numOfRows: o.numOfRows,
      maxPages: o.maxPages,
      fetchImpl: o.fetchImpl,
      sleep: o.sleep,
      retries: o.retries
    });
    dongDone++;
    if (o.progress) o.progress({ district: district.name, dong: d.name, done: dongDone, total: dongs.length, count: res.rows.length });
    if (!res.ok) log('  ! ' + district.name + ' ' + d.name + ' 실패: ' + res.failure);
    return res;
  });
  const all = [];
  let pages = 0;
  let totalCount = 0;
  let failedDongs = [];
  results.forEach((r) => {
    r.rows.forEach((row) => all.push(row));
    pages += r.pages;
    totalCount += r.totalCount;
    if (!r.ok) failedDongs.push(r.dongName || '(동)');
  });
  const deduped = dedupeRows(all);
  const cmp = (a, b) => String(a).localeCompare(String(b), 'ko', { numeric: true });
  deduped.rows.sort((a, b) => cmp(a[4], b[4]) || cmp(a[3] || a[2], b[3] || b[2]) || cmp(a[1], b[1]) || cmp(a[0], b[0]));
  return {
    rows: deduped.rows,
    stats: {
      district: district.name, dongs: dongs.length, pages: pages, totalCount: totalCount,
      rawRows: all.length, duplicatesRemoved: deduped.removed,
      failedDongs: failedDongs, retries: totalRetries - beforeRetries
    }
  };
};

// 라벨 형식(compactRow 결과) → 저장용 압축 형식.
//  · 구 이름·법정동 접두/접미는 행마다 반복되므로 떼고, 화면에서 다시 조합한다.
//    road  : '서울특별시 <구> ' 와 끝의 ' (<법정동>)' 를 떼어 '테헤란로 123' 형태로
//    jibun : '서울특별시 <구> ' 와 끝의 '번지' 를 떼어 '역삼동 123-4' 형태로
//  · dong(법정동)은 dongs 배열의 1-based 인덱스, use(주용도)는 purposes 배열의 1-based 인덱스(0=빈 값)
//  · bldDong 이 건물명과 같으면 빈 값, 관리번호가 숫자면 숫자로(따옴표 제거)
export const encodeDistrictPayload = (payload) => {
  const district = String(payload.district || '');
  const rows = Array.isArray(payload.items) ? payload.items : [];
  const alreadyEncoded = rows.length > 0 && rows.every((r) => typeof r[4] === 'number');
  if (alreadyEncoded) return payload;
  const dongs = Array.isArray(payload.dongs) ? payload.dongs.slice() : [];
  const purposes = Array.isArray(payload.purposes) ? payload.purposes.slice() : [];
  const dongIndex = new Map(dongs.map((n, i) => [n, i + 1]));
  const purposeIndex = new Map(purposes.map((n, i) => [n, i + 1]));
  rows.forEach((r) => {
    const dn = s(r[4]);
    if (dn && !dongIndex.has(dn)) { dongs.push(dn); dongIndex.set(dn, dongs.length); }
    const ul = s(r[6]);
    if (ul && !purposeIndex.has(ul)) { purposes.push(ul); purposeIndex.set(ul, purposes.length); }
  });
  const prefix = '서울특별시 ' + district + ' ';
  const items = rows.map((r) => {
    const dongName = s(r[4]);
    const name = s(r[1]);
    const roadRaw = s(r[2]);
    let road = roadRaw;
    if (roadRaw.indexOf(prefix) === 0) {
      road = roadRaw.slice(prefix.length);
      const suf = ' (' + dongName + ')';
      if (dogNameSafe(dongName) && road.slice(-suf.length) === suf) road = road.slice(0, -suf.length);
    }
    const jibunRaw = s(r[3]);
    let jibun = jibunRaw;
    if (jibunRaw.indexOf(prefix) === 0) {
      jibun = jibunRaw.slice(prefix.length);
      if (jibun.slice(-2) === '번지') jibun = jibun.slice(0, -2);
    }
    let bldDong = s(r[5]);
    if (bldDong && bldDong === name) bldDong = '';
    let key = s(r[0]);
    if (/^\d{1,15}$/.test(key)) key = Number(key);
    return [
      key, name, road, jibun,
      dongIndex.get(dongName) || 0, bldDong, purposeIndex.get(s(r[6])) || 0,
      num(r[7]), num(r[8]), num(r[9]), num(r[10]), num(r[11]),
      s(r[12]), num(r[13]), num(r[14])
    ];
  });
  return Object.assign({}, payload, {
    columns: COLUMNS,
    count: items.length,
    dongs: dongs,
    purposes: purposes,
    items: items
  });
};
const dogNameSafe = (dn) => !!(dn && dn.indexOf('(') < 0 && dn.indexOf(')') < 0);

export const buildDistrictPayload = (district, rows, generatedAt) => {
  const purposes = [];
  const purposeSeen = new Set();
  rows.forEach((r) => {
    const u = r[6];
    if (u && !purposeSeen.has(u)) { purposeSeen.add(u); purposes.push(u); }
  });
  purposes.sort((a, b) => String(a).localeCompare(String(b), 'ko'));
  return encodeDistrictPayload({
    district: district.name,
    sigunguCd: district.sigunguCd,
    generatedAt: generatedAt || new Date().toISOString(),
    source: '국토교통부 건축물대장 표제부 (BldRgstHubService/getBrTitleInfo)',
    columns: COLUMNS,
    count: rows.length,
    dongs: (district.dongs || []).map((d) => d.name),
    purposes: purposes,
    items: rows
  });
};

// 기존 라벨 형식 파일을 압축 형식으로 다시 쓰기 (재수집 없이 용량 줄이기)
export const reencodeDistrictFile = (outDir, districtName) => {
  const file = path.join(outDir, districtFileName(districtName));
  if (!existsSync(file)) return null;
  const payload = JSON.parse(readFileSync(file, 'utf8'));
  const enc = encodeDistrictPayload(payload);
  writeFileSync(file, JSON.stringify(enc), 'utf8');
  return { file: file, bytes: statSync(file).size, count: enc.count };
};

export const districtFileName = (districtName) => '서울_' + districtName + '.json';

export const writeDistrictFile = (outDir, payload) => {
  const file = path.join(outDir, districtFileName(payload.district));
  writeFileSync(file, JSON.stringify(payload), 'utf8');
  return { file: file, bytes: statSync(file).size };
};

// index.json — 구별 파일 요약(개수·용량·법정동·주용도). 이미 있는 구 파일을 모두 읽어 다시 만든다.
export const buildIndex = (outDir, table, generatedAt) => {
  const districts = [];
  let totalCount = 0;
  let totalBytes = 0;
  (table.districts || []).forEach((d) => {
    const file = path.join(outDir, districtFileName(d.name));
    if (!existsSync(file)) return;
    let json = null;
    try { json = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { return; }
    const bytes = statSync(file).size;
    const count = Number(json.count) || (Array.isArray(json.items) ? json.items.length : 0);
    const purposes = Array.isArray(json.purposes) ? json.purposes : [];
    const dongs = Array.isArray(json.dongs) ? json.dongs : d.dongs.map((x) => x.name);
    districts.push({
      name: d.name, sigunguCd: d.sigunguCd,
      file: districtFileName(d.name), count: count, bytes: bytes,
      generatedAt: json.generatedAt || null,
      dongs: dongs, purposes: purposes
    });
    totalCount += count;
    totalBytes += bytes;
  });
  const index = {
    generatedAt: generatedAt || new Date().toISOString(),
    source: '국토교통부 건축물대장 표제부 (BldRgstHubService/getBrTitleInfo)',
    columns: COLUMNS,
    totalCount: totalCount,
    totalBytes: totalBytes,
    districtCount: districts.length,
    districts: districts
  };
  writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index), 'utf8');
  return index;
};

export const loadSeoulDongTable = (file) => {
  const p = file || path.join(HERE, 'data', 'seoul-bjdong.json');
  return JSON.parse(readFileSync(p, 'utf8'));
};

export const resolveApiKey = (explicit) => {
  const fromEnv = process.env.BLDG_API_KEY || process.env.BLDG_KEY || '';
  if (explicit) return String(explicit).trim();
  if (fromEnv) return String(fromEnv).trim();
  try {
    const src = readFileSync(path.join(REPO_ROOT, 'web', 'src', 'app.jsx'), 'utf8');
    const m = src.match(/EMBEDDED_SITE_API_KEYS\s*=\s*\{[^}]*bldg:\s*'([^']+)'/);
    if (m && m[1] && m[1] !== '__BLDG_API_KEY__') return m[1];
  } catch (e) {}
  return '';
};

const parseArgs = (argv) => {
  const out = { outDir: path.join(REPO_ROOT, 'web', 'leads'), districts: null, force: false, concurrency: 3, maxPages: 0, retries: undefined, key: '', help: false, reencode: false, allowPartial: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') out.force = true;
    else if (a === '--reencode') out.reencode = true;
    else if (a === '--allow-partial') out.allowPartial = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--out') out.outDir = path.resolve(argv[++i] || out.outDir);
    else if (a === '--districts') out.districts = String(argv[++i] || '').split(',').map((x) => x.trim()).filter(Boolean);
    else if (a === '--concurrency') out.concurrency = Math.max(1, Number(argv[++i]) || 3);
    else if (a === '--max-pages') out.maxPages = Math.max(0, Number(argv[++i]) || 0);
    else if (a === '--retries') out.retries = Math.max(1, Number(argv[++i]) || 8);
    else if (a === '--key') out.key = String(argv[++i] || '');
  }
  return out;
};

const helpText = () => [
  '서울 건축물대장 표제부 수집 → web/leads/서울_<구>.json + index.json',
  '',
  '  --out <dir>            출력 폴더 (기본 web/leads)',
  '  --districts a,b        일부 구만 수집 (기본 서울 25개 구 전체)',
  '  --force                이미 있는 구 파일도 다시 받기',
  '  --reencode             이미 받은 구 파일을 압축 형식으로 다시 쓰고 index.json 재생성',
  '  --allow-partial        실패한 동이 있어도 파일을 저장 (기본: 기존 파일이 있으면 덮어쓰지 않음)',
  '  --concurrency <n>      동시에 조회할 법정동 수 (기본 3)',
  '  --max-pages <n>        법정동당 최대 페이지 수 제한 (디버그용, 0=제한 없음)',
  '  --retries <n>          페이지 요청 최대 시도 횟수 (기본 8)',
  '  --key <serviceKey>     건축물대장 인증키 (기본: BLDG_API_KEY 환경변수 → web/src/app.jsx 내장 키)'
].join('\n');

const cli = async () => {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(helpText()); return; }
  const table = loadSeoulDongTable();
  if (args.reencode) {
    let total = 0;
    for (const district of table.districts) {
      const r = reencodeDistrictFile(args.outDir, district.name);
      if (r) { total += r.bytes; console.log('[reencode] ' + district.name + ' rows=' + r.count + ' bytes=' + r.bytes); }
    }
    const index = buildIndex(args.outDir, table, new Date().toISOString());
    console.log('[index] ' + path.join(args.outDir, 'index.json') + ' — 구 ' + index.districtCount + '개, 총 ' + index.totalCount + '건, ' +
      (index.totalBytes / 1024 / 1024).toFixed(1) + ' MB');
    return;
  }
  const serviceKey = resolveApiKey(args.key);
  if (!serviceKey) {
    console.error('건축물대장 API 키가 없습니다. --key 또는 BLDG_API_KEY 로 주세요.');
    process.exitCode = 1;
    return;
  }
  mkdirSync(args.outDir, { recursive: true });
  const wanted = args.districts
    ? table.districts.filter((d) => args.districts.indexOf(d.name) >= 0)
    : table.districts;
  if (args.districts && wanted.length !== args.districts.length) {
    const found = new Set(wanted.map((d) => d.name));
    const missing = args.districts.filter((n) => !found.has(n));
    console.error('알 수 없는 구 이름: ' + missing.join(', '));
  }
  const startedAll = Date.now();
  for (const district of wanted) {
    const outFile = path.join(args.outDir, districtFileName(district.name));
    if (!args.force && existsSync(outFile)) {
      console.log('[skip] ' + district.name + ' — ' + path.basename(outFile) + ' 이미 있음 (--force 로 다시 받기)');
      continue;
    }
    const t0 = Date.now();
    console.log('[fetch] ' + district.name + ' (' + district.sigunguCd + ', 법정동 ' + district.dongs.length + '개)');
    const res = await fetchDistrict(district, {
      serviceKey: serviceKey,
      concurrency: args.concurrency,
      maxPages: args.maxPages,
      retries: args.retries,
      progress: (p) => {
        if (p.done % 10 === 0 || p.done === p.total) {
          console.log('  ' + p.district + ' ' + p.done + '/' + p.total + ' 동 (' + p.count + '행)');
        }
      },
      log: (m) => console.log(m)
    });
    const generatedAt = new Date().toISOString();
    const payload = buildDistrictPayload(district, res.rows, generatedAt);
    if (res.stats.failedDongs.length > 0 && !args.allowPartial && existsSync(outFile)) {
      console.error('[abort] ' + district.name + ' — 실패한 동이 있어 기존 파일을 덮어쓰지 않습니다: ' + res.stats.failedDongs.join(',') + ' (부분 저장하려면 --allow-partial)');
      process.exitCode = 2;
      continue;
    }
    const written = writeDistrictFile(args.outDir, payload);
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log('[done] ' + district.name + ' rows=' + res.rows.length +
      ' pages=' + res.stats.pages + ' raw=' + res.stats.rawRows + ' dupRemoved=' + res.stats.duplicatesRemoved +
      ' failedDongs=' + res.stats.failedDongs.length + (res.stats.failedDongs.length ? ' (' + res.stats.failedDongs.join(',') + ')' : '') +
      ' retries=' + res.stats.retries + ' bytes=' + written.bytes + ' (' + sec + 's)');
  }
  const index = buildIndex(args.outDir, table, new Date().toISOString());
  console.log('[index] ' + path.join(args.outDir, 'index.json') + ' — 구 ' + index.districtCount + '개, 총 ' + index.totalCount + '건, ' +
    (index.totalBytes / 1024 / 1024).toFixed(1) + ' MB, ' + ((Date.now() - startedAll) / 1000).toFixed(1) + 's');
};

const isDirectRun = (() => {
  try {
    return process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
  } catch (e) { return false; }
})();

if (isDirectRun) {
  cli().catch((err) => {
    console.error('수집 실패:', (err && err.stack) || err);
    process.exitCode = 1;
  });
}
