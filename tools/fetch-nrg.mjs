#!/usr/bin/env node
// 서울 25개 구 · 최근 24개월 상업업무용(근린생활) 매매 실거래가 수집 → 좌표 매핑 → web/leads/nrg-deals.json
//
// 사용법:
//   node tools/fetch-nrg.mjs                           # 최근 24개월(현재 KST 월 포함) 수집 → web/leads/nrg-deals.json
//   node tools/fetch-nrg.mjs --to 202612 --months 24  # 기준 월 지정
//   node tools/fetch-nrg.mjs --refresh-osm             # OSM(Overpass) 주소→좌표 인덱스(tools/data/osm-seoul-addr.json) 새로 받기
//   node tools/fetch-nrg.mjs --districts 강남구,송파구  # 일부 구만 (디버그용)
//   NRG_API_KEY=... node tools/fetch-nrg.mjs            # 키를 직접 줄 때 (기본: web/src/app.jsx 내장 키)
//
// ■ 데이터 원천
//   국토교통부 상업업무용(근린생활) 매매 실거래가 — getRTMSDataSvcNrgTrade (XML)
//   https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade?serviceKey=..&LAWD_CD=..&DEAL_YMD=YYYYMM&numOfRows=1000&pageNo=1
//   · 계약 해제(cdealType='O') 행은 평균에서 뺀다. 지분(shareDealingType='지분') 거래는 가격·면적이 비례해 함께 보고되므로 포함한다.
//   · 좌표 필드가 없다 → 아래 3단계로 좌표를 붙인다.
//     1) 거래의 구·동·지번 → 건축물대장 표제부(web/leads/서울_<구>.json)에서 도로명주소 매칭.
//        지번이 마스킹('4**')된 거래는 같은 동의 후보 건물을 면적·대지면적·용도·층수·사용승인연도로 점수화해 고른다
//        (상업용건물_모니터 bestJibun 로직 계열, 후보 동점이면 단정하지 않는다).
//     2) 도로명주소(도로명 + 건물번호) → OSM 주소→좌표 인덱스(tools/data/osm-seoul-addr.json, Overpass addr:street+addr:housenumber).
//        정확히 없으면 같은 도로의 인접 번지 좌표로 보간한다(prec=2).
//     3) 도로를 못 찾으면 동 중심점(OSM addr:subdistrict 평균)으로 둔다(prec=3).
//   precision: prec 1 = 도로명주소 정확(gps), 2 = 같은 도로 인접 번지 보간·추정, 3 = 동 중심(근사).
//
// ■ 출력 (web/leads/nrg-deals.json)
//   { generatedAt, source, months, monthCounts, count, districts, dongs, uses, columns, stats, items:[[...]] }
//   columns: lat, lng, prec, amt(만원), ar(건물면적㎡), land(대지면적㎡), date(YYYYMMDD), gu(구 idx), dong(동 idx),
//            jibun, use(용도 idx), btype(0 일반/1 집합), floor, deal(0 중개/1 직거래/2 기타), name(건물명), road(매칭 도로명주소)
//
// 사용 예:
//   npm run fetch:nrg
//   node tools/fetch-nrg.mjs --districts 강남구 --out /tmp/nrg-test
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveApiKey } from './fetch-bldrgst.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

export const NRG_API_URL = 'https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade';
export const COLUMNS = [
  'lat', 'lng', 'prec', 'amt', 'ar', 'land', 'date', 'gu', 'dong', 'jibun',
  'use', 'btype', 'floor', 'deal', 'name', 'road'
];
export const OSM_INDEX_FILE = path.join(HERE, 'data', 'osm-seoul-addr.json');
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors (ODbL) — Overpass API addr:street + addr:housenumber';

const OVERPASS_ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter'
];
const REQUEST_TIMEOUT_MS = 40000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const s = (v) => (v === undefined || v === null ? '' : String(v).trim());
const round = (v, d) => {
  const x = Number(v);
  if (!isFinite(x)) return null;
  const p = Math.pow(10, d === undefined ? 1 : d);
  return Math.round(x * p) / p;
};
const numOf = (v) => {
  const t = s(v).replace(/,/g, '');
  if (!t) return null;
  const x = Number(t);
  return isFinite(x) ? x : null;
};

// ── XML 파싱 ─────────────────────────────────────────────────────
const unescapeXml = (t) => String(t)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// 응답 XML → { ok, resultCode, resultMsg, totalCount, items:[{field:value}] }
export const parseNrgXml = (text) => {
  const raw = String(text || '');
  if (!raw.trim()) return { ok: false, retryable: true, reason: 'empty-response', resultCode: '', items: [], totalCount: 0 };
  const rc = raw.match(/<resultCode>\s*([^<]*?)\s*<\/resultCode>/);
  const rm = raw.match(/<resultMsg>\s*([^<]*?)\s*<\/resultMsg>/);
  const tc = raw.match(/<totalCount>\s*([^<]*?)\s*<\/totalCount>/);
  const resultCode = rc ? s(rc[1]) : '';
  const resultMsg = rm ? s(rm[1]) : '';
  if (!rc) {
    // 오류 봉투(JSON/HTML) 또는 예상 밖 응답
    if (/OpenAPI_ServiceResponse|cmmMsgHeader/.test(raw)) {
      const code = (raw.match(/returnReasonCode["']?\s*[:>]\s*["']?(\d+)/) || [])[1] || '';
      return { ok: false, retryable: true, reason: 'gateway:' + code, resultCode: code, items: [], totalCount: 0 };
    }
    return { ok: false, retryable: true, reason: 'unexpected-shape', resultCode: '', items: [], totalCount: 0 };
  }
  if (resultCode !== '000' && resultCode !== '00') {
    if (resultCode === '03') return { ok: true, resultCode, resultMsg, items: [], totalCount: 0 };
    return { ok: false, retryable: true, reason: 'resultCode:' + resultCode + ' ' + resultMsg, resultCode, items: [], totalCount: 0 };
  }
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(raw))) {
    const obj = {};
    const fre = /<([A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g;
    let f;
    while ((f = fre.exec(m[1]))) obj[f[1]] = unescapeXml(s(f[2]));
    items.push(obj);
  }
  return { ok: true, resultCode, resultMsg, totalCount: tc ? Number(tc[1]) || 0 : items.length, items };
};

// 최근 N개월 YYYYMM 목록(기준 월 포함, 오름차순)
export const recentMonths = (count, endYyyymm) => {
  const n = Math.max(1, Number(count) || 12);
  let end = s(endYyyymm);
  if (!/^\d{6}$/.test(end)) {
    const d = new Date(Date.now() + 9 * 3600 * 1000); // KST
    end = String(d.getUTCFullYear()) + String(d.getUTCMonth() + 1).padStart(2, '0');
  }
  let y = Number(end.slice(0, 4)), mo = Number(end.slice(4, 6));
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(String(y) + String(mo).padStart(2, '0'));
    mo -= 1;
    if (mo < 1) { mo = 12; y -= 1; }
  }
  return out.reverse();
};

// ── 지번·도로명 정규화 ───────────────────────────────────────────
// '724' → {kind:'exact', san:false, bun:'724', ji:'0'} / '7*' → {kind:'mask', san:false, prefix:'7', len:2}
export const parseJibunMask = (raw) => {
  let t = s(raw).replace(/\s/g, '');
  if (!t) return null;
  const san = t.startsWith('산');
  if (san) t = t.slice(1);
  if (t.indexOf('*') >= 0) {
    const head = t.split('-')[0];
    const stars = (head.match(/\*/g) || []).length;
    const prefix = head.replace(/\*/g, '');
    if (!stars || !/^\d+$/.test(prefix)) return null;
    return { kind: 'mask', san, prefix, len: prefix.length + stars };
  }
  const m = t.match(/^(\d+)(?:-(\d+))?$/);
  if (!m) return null;
  return { kind: 'exact', san, bun: m[1], ji: m[2] || '0' };
};

export const normalizeLotKey = (lot) => {
  let t = s(lot).replace(/\s/g, '');
  if (!t) return '';
  const san = t.startsWith('산');
  if (san) t = t.slice(1);
  const m = t.match(/^(\d+)(?:-(\d+))?$/);
  if (!m) return '';
  return (san ? '산' : '') + String(Number(m[1])) + '-' + String(Number(m[2] || 0));
};

// 도로명주소 '테헤란로 406' → { street:'테헤란로', num:'406' }
export const roadKeyOf = (road) => {
  const t = s(road).replace(/\s+/g, ' ');
  if (!t) return null;
  const m = t.match(/^(.+?)\s+(\d[\d-]*)$/);
  if (!m) return null;
  return { street: s(m[1]), num: normalizeRoadNumber(m[2]) };
};

export const normalizeRoadNumber = (no) => {
  const t = s(no);
  if (!t) return '';
  const parts = t.split('-').map((p) => p.replace(/[^0-9]/g, ''));
  if (!parts[0]) return t;
  return parts.map((p, i) => (p === '' ? '' : String(Number(p)))).filter((p) => p !== '').join('-');
};

export const useFamily = (use) => {
  let t = s(use).replace(/시설$/, '');
  return t;
};

export const areaScore = (target, api) => {
  const a = Number(target), b = Number(api);
  if (!(a > 0) || !(b > 0)) return 0;
  const diff = Math.abs(b - a), rel = diff / a;
  if (diff <= 0.5) return 45;
  if (diff <= 3 || rel <= 0.015) return 32;
  if (diff <= 15 || rel <= 0.05) return 18;
  return 0;
};

const maskHitBun = (mask, lot) => {
  if (!mask || mask.kind !== 'mask' || !lot) return false;
  if (lot.san !== !!mask.san) return false;
  const t = String(lot.bun);
  const padded = t.length < mask.len ? '0'.repeat(mask.len - t.length) + t : t;
  return padded.length === mask.len && padded.indexOf(mask.prefix) === 0;
};

// 후보 건물들 점수화 → 최선 후보. { candidate, score, extra, gap, count }
export const pickCandidate = (deal, candidates) => {
  const ar = numOf(deal.buildingAr), pl = numOf(deal.plottageAr), by = numOf(deal.buildYear);
  const fl = numOf(deal.floor);
  const isAgg = s(deal.buildingType) === '집합';
  const dfam = useFamily(deal.buildingUse);
  const seen = new Set();
  const scored = [];
  for (const r of candidates || []) {
    if (!r) continue;
    const dk = [r.road, r.name, r.bldDong, r.tot, r.use, r.lot || ''].join('|');
    if (seen.has(dk)) continue;
    seen.add(dk);
    let score = 0, extra = 0;
    if (fl !== null && fl >= 0 && Number(r.fa) > 0) {
      if (fl > Number(r.fa)) continue; // 지상층수를 넘는 층은 그 건물이 아니다
      if (fl === Number(r.fa)) { score += 14; extra += 14; }
      else { score += 8; extra += 8; }
    }
    if (dfam && r.use) {
      const rf = useFamily(r.use);
      if (rf === dfam) { score += 25; extra += 25; }
      else if (dfam.indexOf('근린생활') >= 0 && rf.indexOf('근린생활') >= 0) { score += 15; extra += 15; }
    }
    if (!isAgg) {
      const a = Math.max(areaScore(ar, r.tot), areaScore(ar, r.arch));
      if (a >= 18) { score += a; extra += a; }
    }
    const p = areaScore(pl, r.plat);
    if (p >= 18) { score += p; extra += p; }
    try {
      const yr = r.approved ? Number(String(r.approved).slice(0, 4)) : 0;
      if (by && yr && yr === by) { score += 20; extra += 20; }
    } catch (e) {}
    scored.push({ r, score, extra });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const runner = scored.length > 1 ? scored[1].score : 0;
  return {
    candidate: best.r, score: best.score, extra: best.extra, gap: best.score - runner, count: scored.length,
    top: scored.slice(0, 3).map((x) => x.r)
  };
};

// 건축물대장 인덱스 만들기 (구 파일 하나)
export const buildRegisterIndex = (districtJson) => {
  const dongs = districtJson.dongs || [];
  const purposes = districtJson.purposes || [];
  const byKey = new Map();
  const byDong = new Map();
  for (const row of districtJson.items || []) {
    const key = row[0], name = row[1], road = row[2], jibun = row[3];
    const dongName = dongs[row[4] - 1] || '';
    // jibun "개포동 12-2" → dong/lot
    let dong = dongName, lot = '';
    const parts = s(jibun).split(' ');
    if (parts.length >= 2) { dong = parts[0]; lot = parts.slice(1).join(''); }
    else lot = s(jibun);
    lot = lot.replace(/번지$/, '');
    const rec = {
      key: String(key), name: s(name), road: s(road), jibun: s(jibun), dong, lot,
      use: purposes[row[6] - 1] || '', tot: Number(row[7]) || 0, plat: Number(row[8]) || 0,
      arch: Number(row[9]) || 0, fa: Number(row[10]) || 0, fb: Number(row[11]) || 0,
      approved: s(row[12]), bldDong: s(row[5])
    };
    const lk = normalizeLotKey(lot);
    if (lk) {
      const k = dong + '|' + lk;
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(rec);
    }
    if (!byDong.has(dong)) byDong.set(dong, []);
    byDong.get(dong).push(rec);
  }
  return { byKey, byDong };
};

// 거래 1건 → 도로명주소(매칭된 건물 후보)
// regIndex: buildRegisterIndex 결과
export const matchRegisterRoad = (deal, regIndex) => {
  const dong = s(deal.umdNm);
  const pj = parseJibunMask(deal.jibun);
  if (!pj) return { road: '', name: '', how: 'no-jibun' };
  let cands = [];
  let how = '';
  if (pj.kind === 'exact') {
    const lk = normalizeLotKey((pj.san ? '산' : '') + pj.bun + '-' + pj.ji);
    cands = regIndex.byKey.get(dong + '|' + lk) || [];
    how = 'exact';
  } else {
    for (const [dongKey, rows] of regIndex.byKey.entries()) {
      const sep = dongKey.indexOf('|');
      if (dongKey.slice(0, sep) !== dong) continue;
      const lot = normalizeLotKey(dongKey.slice(sep + 1));
      if (!lot) continue;
      const lm = lot.match(/^(산?)(\d+)-(\d+)$/);
      if (!lm) continue;
      const lotObj = { san: lm[1] === '산', bun: lm[2], ji: lm[3] };
      if (!maskHitBun(pj, lotObj)) continue;
      for (const r of rows) cands.push(r);
    }
    how = 'mask';
  }
  if (!cands.length) return { road: '', name: '', how: 'nomatch' };
  const roads = new Set(cands.map((r) => r.road).filter(Boolean));
  if (roads.size === 1) {
    const road = Array.from(roads)[0];
    const named = cands.find((r) => r.name) || cands[0];
    return { road, name: named ? named.name : '', how: how + '-unique' };
  }
  const picked = pickCandidate(deal, cands);
  if (picked && picked.candidate && picked.candidate.road) {
    const ok = picked.count === 1 || picked.gap >= 6 || (picked.score >= 45 && picked.gap >= 5);
    if (ok) return { road: picked.candidate.road, name: picked.candidate.name || '', how: how + '-scored' };
    // 동점이라도 상위 후보들이 같은 도로면 그 도로를 쓴다
    const topRoads = new Set((picked.top || []).map((r) => r && r.road).filter(Boolean));
    if (topRoads.size === 1) {
      const road = Array.from(topRoads)[0];
      return { road, name: picked.candidate.name || '', how: how + '-tie-road' };
    }
    return { road: '', name: '', how: how + '-ambig' };
  }
  return { road: '', name: '', how: how + '-ambig' };
};

// 마스킹·지번 미매칭 거래를 같은 동 전체 건물에서 강한 근거(대지·연면적 일치)로 구조
export const rescueFromDong = (deal, regIndex) => {
  const dong = s(deal.umdNm);
  const pj = parseJibunMask(deal.jibun);
  const rows = regIndex.byDong.get(dong) || [];
  if (!rows.length) return { road: '', name: '' };
  const filtered = rows.filter((r) => {
    if (!pj || pj.kind !== 'mask') return true;
    const lk = normalizeLotKey(r.lot);
    if (!lk) return false;
    const lm = lk.match(/^(산?)(\d+)-(\d+)$/);
    if (!lm) return false;
    return maskHitBun(pj, { san: lm[1] === '산', bun: lm[2], ji: lm[3] });
  });
  // 지번 전체가 마스킹('*')이면 같은 동 전체를 본다
  const list = (pj && pj.kind === 'mask') ? filtered : rows;
  const picked = pickCandidate(deal, list);
  if (!picked || !picked.candidate || !picked.candidate.road) return { road: '', name: '' };
  if (picked.extra >= 45 && picked.score >= 65 && picked.gap >= 10) return { road: picked.candidate.road, name: picked.candidate.name || '' };
  if (picked.extra >= 32 && picked.score >= 50 && picked.gap >= 6) return { road: picked.candidate.road, name: picked.candidate.name || '' };
  return { road: '', name: '' };
};

// ── OSM 주소 인덱스 ─────────────────────────────────────────────
// Overpass elements → { streets: { street: { num: [lat,lng] } }, dongCentroids: { dong: [lat,lng] } }
export const buildOsmDistrictIndex = (elements) => {
  const acc = new Map(); // street|num → [sumLat, sumLng, n]
  const dongAcc = new Map();
  for (const e of elements || []) {
    const t = (e && e.tags) || {};
    const street = s(t['addr:street']);
    const num = normalizeRoadNumber(t['addr:housenumber']);
    const lat = e.lat !== undefined ? Number(e.lat) : (e.center ? Number(e.center.lat) : NaN);
    const lng = e.lon !== undefined ? Number(e.lon) : (e.center ? Number(e.center.lon) : NaN);
    if (!isFinite(lat) || !isFinite(lng)) continue;
    if (street && num) {
      const k = street + '|' + num;
      const a = acc.get(k) || [0, 0, 0];
      a[0] += lat; a[1] += lng; a[2] += 1;
      acc.set(k, a);
    }
    const sub = s(t['addr:subdistrict']);
    if (sub) {
      const a = dongAcc.get(sub) || [0, 0, 0];
      a[0] += lat; a[1] += lng; a[2] += 1;
      dongAcc.set(sub, a);
    }
  }
  const streets = {};
  for (const [k, a] of acc.entries()) {
    const i = k.lastIndexOf('|');
    const street = k.slice(0, i), num = k.slice(i + 1);
    if (!streets[street]) streets[street] = {};
    streets[street][num] = [round(a[0] / a[2], 5), round(a[1] / a[2], 5)];
  }
  const dongCentroids = {};
  for (const [d, a] of dongAcc.entries()) dongCentroids[d] = [round(a[0] / a[2], 5), round(a[1] / a[2], 5)];
  return { streets, dongCentroids };
};

// 도로명주소 → 좌표. { lat, lng, prec } 또는 null
// prec 1 = 같은 도로·같은 번지, 2 = 같은 번지대·인접 번지 보간
export const streetPointFor = (streets, road) => {
  const rk = roadKeyOf(road);
  if (!rk || !streets) return null;
  const street = streets[rk.street];
  if (!street) return null;
  if (street[rk.num]) {
    const p = street[rk.num];
    return { lat: p[0], lng: p[1], prec: 1 };
  }
  const base = Number(rk.num.split('-')[0]);
  if (!isFinite(base)) return null;
  const pts = [];
  for (const [num, p] of Object.entries(street)) {
    const b = Number(num.split('-')[0]);
    if (isFinite(b)) pts.push({ base: b, num, lat: p[0], lng: p[1] });
  }
  if (!pts.length) return null;
  const sameBase = pts.filter((x) => x.base === base);
  if (sameBase.length) {
    const lat = sameBase.reduce((n, x) => n + x.lat, 0) / sameBase.length;
    const lng = sameBase.reduce((n, x) => n + x.lng, 0) / sameBase.length;
    return { lat: round(lat, 5), lng: round(lng, 5), prec: 2 };
  }
  let lo = null, hi = null;
  for (const x of pts) {
    if (x.base < base && (!lo || x.base > lo.base)) lo = x;
    if (x.base > base && (!hi || x.base < hi.base)) hi = x;
  }
  if (lo && hi) {
    const w = (base - lo.base) / (hi.base - lo.base);
    return { lat: round(lo.lat + (hi.lat - lo.lat) * w, 5), lng: round(lo.lng + (hi.lng - lo.lng) * w, 5), prec: 2 };
  }
  const near = lo || hi;
  return { lat: near.lat, lng: near.lng, prec: 2 };
};

// ── 네트워크 ────────────────────────────────────────────────────
const fetchText = async (url, opts) => {
  const o = opts || {};
  const fetchImpl = o.fetchImpl || fetch;
  let lastErr = null;
  for (let attempt = 1; attempt <= (o.retries || 5); attempt++) {
    let res = null, text = '';
    try {
      const ctrl = (typeof AbortController !== 'undefined' && !o.fetchImpl) ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), o.timeoutMs || REQUEST_TIMEOUT_MS) : null;
      res = await fetchImpl(url, ctrl ? { signal: ctrl.signal, headers: o.headers } : { headers: o.headers });
      text = res && typeof res.text === 'function' ? await res.text() : '';
      if (timer) clearTimeout(timer);
      if (res && res.status >= 200 && res.status < 300) return text;
      lastErr = new Error('HTTP ' + res.status);
    } catch (e) {
      lastErr = e;
    }
    if (attempt < (o.retries || 5)) await sleep(Math.min(8000, 800 * Math.pow(2, attempt - 1)));
  }
  throw lastErr || new Error('request failed');
};

const nrgMonthUrl = (serviceKey, lawdCd, dealYmd, pageNo, numRows) => (
  NRG_API_URL + '?serviceKey=' + String(serviceKey || '') +
  '&LAWD_CD=' + encodeURIComponent(lawdCd) +
  '&DEAL_YMD=' + encodeURIComponent(dealYmd) +
  '&numOfRows=' + (numRows || 1000) +
  '&pageNo=' + (pageNo || 1)
);

export const fetchNrgMonth = async (opts) => {
  const o = opts || {};
  const fetchImpl = o.fetchImpl || fetch;
  const sleepImpl = o.sleep || sleep;
  const retries = o.retries || 5;
  const pages = [];
  let page = 1, totalCount = 0, items = [];
  while (true) {
    const url = nrgMonthUrl(o.serviceKey, o.lawdCd, o.dealYmd, page, 1000);
    let last = null;
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const res = await fetchImpl(url);
        const text = typeof res.text === 'function' ? await res.text() : '';
        const parsed = parseNrgXml(text);
        if (parsed.ok) { last = parsed; break; }
        last = parsed;
        if (!parsed.retryable) break;
      } catch (e) {
        last = { ok: false, retryable: true, reason: 'network:' + ((e && e.message) || e) };
      }
      if (attempt < retries) await sleepImpl(Math.min(8000, 1000 * Math.pow(2, attempt - 1)));
    }
    if (!last || !last.ok) throw new Error('NRG API ' + o.lawdCd + ' ' + o.dealYmd + ': ' + ((last && last.reason) || 'failed'));
    if (page === 1) totalCount = last.totalCount || last.items.length;
    items = items.concat(last.items || []);
    pages.push(page);
    if (items.length >= totalCount || !(last.items || []).length || page >= 20) break;
    page += 1;
  }
  return { items, totalCount, pages: pages.length };
};

export const fetchOsmDistrict = async (districtName, opts) => {
  const o = opts || {};
  const q = '[out:json][timeout:120];area["name"="' + districtName + '"]["boundary"="administrative"]->.a;' +
    'nwr(area.a)["addr:street"]["addr:housenumber"];out center;';
  const body = 'data=' + encodeURIComponent(q);
  let lastErr = null;
  const endpoints = o.endpoints || OVERPASS_ENDPOINTS;
  for (let attempt = 0; attempt < 10; attempt++) {
    const ep = endpoints[attempt % endpoints.length];
    try {
      const fetchImpl = o.fetchImpl || fetch;
      const res = await fetchImpl(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0 fastfive-geo/1.0' },
        body
      });
      const text = await res.text();
      const json = JSON.parse(text);
      if (json && Array.isArray(json.elements)) return json.elements;
      lastErr = new Error('unexpected overpass response');
    } catch (e) {
      lastErr = e;
    }
    await sleep(Math.min(10000, 1500 * (attempt + 1)));
  }
  throw new Error('Overpass ' + districtName + ': ' + ((lastErr && lastErr.message) || 'failed'));
};

// ── OSM 인덱스 파일 ─────────────────────────────────────────────
export const buildOsmIndexFile = async (table, opts) => {
  const o = opts || {};
  const districts = {};
  const dongCentroids = {};
  for (const district of table.districts) {
    const els = await fetchOsmDistrict(district.name, o);
    const idx = buildOsmDistrictIndex(els);
    districts[district.name] = idx.streets;
    dongCentroids[district.name] = idx.dongCentroids;
    if (typeof o.log === 'function') o.log('  [osm] ' + district.name + ' elements=' + els.length + ' streets=' + Object.keys(idx.streets).length);
  }
  return {
    source: 'OpenStreetMap Overpass API — nwr["addr:street"]["addr:housenumber"] (서울 구별)',
    attribution: OSM_ATTRIBUTION,
    fetchedAt: new Date().toISOString(),
    districts,
    dongCentroids
  };
};

// 구별 OSM 인덱스 조회 (파일 문서 → { streets, dongCentroids })
export const osmForDistrict = (osmDoc, districtName) => ({
  streets: (osmDoc && osmDoc.districts && osmDoc.districts[districtName]) || {},
  dongCentroids: (osmDoc && osmDoc.dongCentroids && osmDoc.dongCentroids[districtName]) || {}
});

// ── 좌표 확정 (구 단위) ──────────────────────────────────────────
// deals: 파싱된 원시 거래 배열, ctx: { regIndex, osm, districtName }
// 반환: [{ deal, lat, lng, prec, road, name, matchHow }]
export const resolveDistrictDeals = (deals, ctx) => {
  const regIndex = ctx.regIndex;
  const osm = ctx.osm || { streets: {}, dongCentroids: {} };
  const out = [];
  const dongSum = new Map(); // dong → [sumLat, sumLng, n] (해석된 거래 좌표)
  for (const deal of deals) {
    let m = matchRegisterRoad(deal, regIndex);
    if (!m.road) {
      const rescue = rescueFromDong(deal, regIndex);
      if (rescue.road) m = { road: rescue.road, name: rescue.name, how: 'rescue' };
    }
    let pt = null;
    if (m.road) {
      pt = streetPointFor(osm.streets, m.road);
    }
    let lat = null, lng = null, prec = 0;
    if (pt) { lat = pt.lat; lng = pt.lng; prec = pt.prec; }
    out.push({ deal, lat, lng, prec, road: m.road || '', name: m.name || '', matchHow: m.how });
    if (lat !== null) {
      const d = s(deal.umdNm);
      const a = dongSum.get(d) || [0, 0, 0];
      a[0] += lat; a[1] += lng; a[2] += 1;
      dongSum.set(d, a);
    }
  }
  // 동 중심 폴백: OSM subdistrict 중심 → 해석된 거래 평균 → 구 중심
  for (const rec of out) {
    if (rec.lat !== null) continue;
    const d = s(rec.deal.umdNm);
    const c = osm.dongCentroids[d];
    if (c) { rec.lat = c[0]; rec.lng = c[1]; rec.prec = 3; continue; }
    const agg = dongSum.get(d);
    if (agg) { rec.lat = round(agg[0] / agg[2], 5); rec.lng = round(agg[1] / agg[2], 5); rec.prec = 3; continue; }
  }
  // 그래도 좌표가 없는 거래(OSM에 그 동 정보도, 해석된 거래도 없음) → 구 전체 중심
  const unresolved = out.filter((r) => r.lat === null);
  if (unresolved.length) {
    const resolvedPts = out.filter((r) => r.lat !== null);
    let lat = null, lng = null;
    if (resolvedPts.length) {
      lat = round(resolvedPts.reduce((n, r) => n + r.lat, 0) / resolvedPts.length, 5);
      lng = round(resolvedPts.reduce((n, r) => n + r.lng, 0) / resolvedPts.length, 5);
    } else {
      const cen = Object.values(osm.dongCentroids || {});
      if (cen.length) {
        lat = round(cen.reduce((n, p) => n + p[0], 0) / cen.length, 5);
        lng = round(cen.reduce((n, p) => n + p[1], 0) / cen.length, 5);
      }
    }
    if (lat !== null) {
      for (const rec of unresolved) { rec.lat = lat; rec.lng = lng; rec.prec = 3; }
    }
  }
  return out;
};

// ── 전국 구 단위 처리 ───────────────────────────────────────────
export const parseDeal = (item) => {
  if (!item) return null;
  if (s(item.cdealType).toUpperCase() === 'O') return null; // 계약 해제 제외
  const amt = numOf(item.dealAmount);
  const ar = numOf(item.buildingAr);
  if (!(amt > 0) || !(ar > 0)) return null;
  const y = Number(item.dealYear) || 0, mo = Number(item.dealMonth) || 0, d = Number(item.dealDay) || 0;
  if (!y || !mo) return null;
  const date = y * 10000 + mo * 100 + d;
  const active = Number(date) <= 20991231;
  const btypeRaw = s(item.buildingType);
  const btype = btypeRaw === '집합' ? 1 : 0;
  const dealGbn = s(item.dealingGbn);
  const deal = dealGbn === '중개거래' ? 0 : (dealGbn === '직거래' ? 1 : 2);
  const floor = numOf(item.floor);
  return {
    sggCd: s(item.sggCd), sggNm: s(item.sggNm), umdNm: s(item.umdNm), jibun: s(item.jibun),
    dealAmount: amt, buildingAr: ar, plottageAr: numOf(item.plottageAr),
    buildYear: numOf(item.buildYear), floor: floor === null ? null : Math.trunc(floor),
    buildingType: btypeRaw, buildingUse: s(item.buildingUse), dealingGbn: dealGbn,
    shareDealingType: s(item.shareDealingType), date, btype, deal, active
  };
};

const loadDistrictTable = (file) => JSON.parse(readFileSync(file || path.join(HERE, 'data', 'seoul-bjdong.json'), 'utf8'));

const buildPayload = (records, meta) => {
  const districts = meta.districts;
  const dongs = [];
  const dongIdx = new Map();
  const uses = [];
  const useIdx = new Map();
  const items = [];
  for (const r of records) {
    const d = r.deal;
    const dk = d.sggNm + '|' + d.umdNm;
    if (!dongIdx.has(dk)) { dongIdx.set(dk, dongs.length); dongs.push(d.umdNm); }
    if (!useIdx.has(d.buildingUse)) { useIdx.set(d.buildingUse, uses.length); uses.push(d.buildingUse); }
    const gu = districts.indexOf(d.sggNm);
    if (gu < 0) continue;
    items.push([
      r.lat !== null ? round(r.lat, 5) : null,
      r.lng !== null ? round(r.lng, 5) : null,
      r.prec,
      Math.round(d.dealAmount),
      round(d.buildingAr, 1),
      d.plottageAr !== null ? round(d.plottageAr, 1) : null,
      d.date,
      gu,
      dongIdx.get(dk),
      d.jibun,
      useIdx.get(d.buildingUse),
      d.btype,
      d.floor,
      d.deal,
      r.name || '',
      r.road || ''
    ]);
  }
  items.sort((a, b) => (a[7] - b[7]) || (a[6] - b[6]) || String(a[9]).localeCompare(String(b[9])));
  return {
    generatedAt: new Date().toISOString(),
    source: '국토교통부 상업업무용(근린생활) 매매 실거래가 (getRTMSDataSvcNrgTrade)',
    attribution: OSM_ATTRIBUTION,
    months: meta.months,
    monthCounts: meta.monthCounts,
    note: meta.note || '',
    count: items.length,
    districts,
    dongs,
    uses,
    columns: COLUMNS,
    stats: meta.stats || {},
    items
  };
};

const parseArgs = (argv) => {
  const out = {
    outDir: path.join(REPO_ROOT, 'web', 'leads'),
    districts: null, months: 24, to: '', key: '',
    refreshOsm: false, osmIndex: OSM_INDEX_FILE, concurrency: 4, help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--refresh-osm') out.refreshOsm = true;
    else if (a === '--out') out.outDir = path.resolve(argv[++i] || out.outDir);
    else if (a === '--districts') out.districts = String(argv[++i] || '').split(',').map((x) => x.trim()).filter(Boolean);
    else if (a === '--months') out.months = Math.max(1, Number(argv[++i]) || 12);
    else if (a === '--to') out.to = String(argv[++i] || '').trim();
    else if (a === '--key') out.key = String(argv[++i] || '');
    else if (a === '--osm-index') out.osmIndex = path.resolve(argv[++i] || out.osmIndex);
    else if (a === '--concurrency') out.concurrency = Math.max(1, Number(argv[++i]) || 4);
  }
  return out;
};

const helpText = () => [
  '서울 상업업무용(근린생활) 매매 실거래가 수집 → 좌표 매핑 → web/leads/nrg-deals.json',
  '',
  '  --out <dir>          출력 폴더 (기본 web/leads)',
  '  --months <n>         최근 N개월 (기본 24, 기준 월 포함)',
  '  --to <YYYYMM>        기준 월 (기본: 현재 KST 월)',
  '  --districts a,b      일부 구만 수집 (기본 서울 25개 구 전체)',
  '  --key <serviceKey>   인증키 (기본 NRG_API_KEY 환경변수 → web/src/app.jsx 내장 키)',
  '  --osm-index <file>   OSM 주소→좌표 인덱스 (기본 tools/data/osm-seoul-addr.json)',
  '  --refresh-osm        Overpass 에서 OSM 인덱스를 다시 받아 --osm-index 에 저장',
  '  --concurrency <n>    동시에 조회할 구 수 (기본 4)'
].join('\n');

export const mapLimit = async (arr, limit, fn) => {
  const out = new Array(arr.length);
  let i = 0;
  const worker = async () => {
    while (i < arr.length) {
      const idx = i++;
      out[idx] = await fn(arr[idx], idx);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit || 1, arr.length) }, () => worker()));
  return out;
};

export const runCli = async (argv) => {
  const args = parseArgs(argv);
  if (args.help) { console.log(helpText()); return; }
  const table = loadDistrictTable();
  if (args.refreshOsm) {
    console.log('[osm] Overpass 에서 서울 25개 구 주소 좌표를 받습니다…');
    const doc = await buildOsmIndexFile(table, { log: (m) => console.log(m) });
    mkdirSync(path.dirname(args.osmIndex), { recursive: true });
    writeFileSync(args.osmIndex, JSON.stringify(doc));
    console.log('[osm] 저장 ' + args.osmIndex + ' (' + (JSON.stringify(doc).length / 1024 / 1024).toFixed(1) + ' MB)');
    return;
  }
  const serviceKey = process.env.NRG_API_KEY || resolveApiKey(args.key);
  if (!serviceKey) {
    console.error('상업용건물 실거래 API 키가 없습니다. --key 또는 NRG_API_KEY 로 주세요.');
    process.exitCode = 1;
    return;
  }
  if (!existsSync(args.osmIndex)) {
    console.error('OSM 주소 인덱스가 없습니다: ' + args.osmIndex + ' — 먼저 --refresh-osm 으로 받아 주세요.');
    process.exitCode = 1;
    return;
  }
  const osmDoc = JSON.parse(readFileSync(args.osmIndex, 'utf8'));
  const months = recentMonths(args.months, args.to);
  const wanted = args.districts ? table.districts.filter((d) => args.districts.indexOf(d.name) >= 0) : table.districts;
  if (args.districts && wanted.length !== args.districts.length) {
    console.error('알 수 없는 구 이름: ' + args.districts.filter((n) => !wanted.some((d) => d.name === n)).join(', '));
  }
  mkdirSync(args.outDir, { recursive: true });
  const started = Date.now();
  const monthCounts = {};
  months.forEach((m) => { monthCounts[m] = 0; });

  const perDistrict = await mapLimit(wanted, args.concurrency, async (district) => {
    const t0 = Date.now();
    const raw = [];
    for (const ym of months) {
      try {
        const r = await fetchNrgMonth({ serviceKey, lawdCd: district.sigunguCd, dealYmd: ym });
        raw.push(...r.items);
        monthCounts[ym] += r.items.length;
      } catch (e) {
        console.error('[warn] ' + district.name + ' ' + ym + ' 조회 실패: ' + e.message);
      }
    }
    const deals = raw.map(parseDeal).filter(Boolean);
    const regFile = path.join(args.outDir, '서울_' + district.name + '.json');
    if (!existsSync(regFile)) throw new Error('건축물대장 파일이 없습니다: ' + regFile);
    const regIndex = buildRegisterIndex(JSON.parse(readFileSync(regFile, 'utf8')));
    const osm = osmForDistrict(osmDoc, district.name);
    const resolved = resolveDistrictDeals(deals, { regIndex, osm, districtName: district.name });
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    const n = resolved.length;
    const c1 = resolved.filter((r) => r.prec === 1).length;
    const c2 = resolved.filter((r) => r.prec === 2).length;
    const c3 = resolved.filter((r) => r.prec === 3).length;
    console.log('[done] ' + district.name + ' raw=' + raw.length + ' deals=' + n +
      ' prec1=' + c1 + ' prec2=' + c2 + ' prec3=' + c3 + ' (' + sec + 's)');
    return resolved;
  });
  const records = [].concat(...perDistrict);
  const stats = { rawResolved: records.length, prec: { 1: 0, 2: 0, 3: 0 } };
  records.forEach((r) => { stats.prec[r.prec] = (stats.prec[r.prec] || 0) + 1; });
  // 마지막 달이 이번 달(진행 중)이면 부분 집계라고 남긴다
  const kstNow = new Date(Date.now() + 9 * 3600 * 1000);
  const curMonth = String(kstNow.getUTCFullYear()) + String(kstNow.getUTCMonth() + 1).padStart(2, '0');
  const today = kstNow.getUTCFullYear() + '.' + String(kstNow.getUTCMonth() + 1).padStart(2, '0') + '.' + String(kstNow.getUTCDate()).padStart(2, '0');
  const lastMonth = months[months.length - 1];
  const note = lastMonth === curMonth ? (lastMonth.slice(0, 4) + '.' + lastMonth.slice(4, 6) + '은 월 진행 중 부분 집계(' + today + ' 기준)') : '';
  const payload = buildPayload(records, {
    districts: wanted.map((d) => d.name),
    months,
    monthCounts,
    note,
    stats
  });
  const outFile = path.join(args.outDir, 'nrg-deals.json');
  const text = JSON.stringify(payload);
  writeFileSync(outFile, text);
  console.log('[saved] ' + outFile + ' — ' + payload.count + '건, ' + (text.length / 1024 / 1024).toFixed(2) + ' MB, ' +
    'prec=' + JSON.stringify(stats.prec) + ', ' + ((Date.now() - started) / 1000).toFixed(1) + 's');
  console.log('months=' + months.join(',') + ' counts=' + JSON.stringify(monthCounts));
};

const isDirectRun = (() => {
  try {
    return process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
  } catch (e) { return false; }
})();

if (isDirectRun) {
  runCli(process.argv.slice(2)).catch((err) => {
    console.error('수집 실패:', (err && err.stack) || err);
    process.exitCode = 1;
  });
}
