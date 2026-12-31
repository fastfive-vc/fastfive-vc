#!/usr/bin/env node
// web/drive.js — Google 드라이브 직접 저장소 로직 검증 (Node 목/스텁 테스트)
//
// 사용법: node tools/test-drive.mjs
//
// · 순수 함수: 구 추출, 슬러그, 날짜(YYMMDD), 파일명·버전 산정, 정렬, ID 토큰 이메일, 도메인 검사
// · Drive API 스텁(fetch 가짜 구현)으로 save/load 흐름과 요청 파라미터(공유드라이브 대응)를 검증
// · 실제 Google 로그인·실제 Drive 저장은 여기서 검증하지 않는다(NOT TESTED).
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const drive = require(path.join(here, '..', 'web', 'drive.js'));

let total = 0;
let failed = 0;
function check(name, ok, detail) {
  total++;
  if (!ok) failed++;
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined && detail !== '' ? ' | ' + String(detail) : ''));
}

const FOLDER_MIME = drive.CFG.FOLDER_MIME;
const ROOT_ID = drive.CFG.ROOT_FOLDER_ID;

// ── base64url JWT 도우미 ──
const b64url = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const fakeJwt = (payload) => b64url({ alg: 'RS256', typ: 'JWT' }) + '.' + b64url(payload) + '.sig';

// ── Drive API v3 목 서버 (fetch 스텁) ──
function createMockDrive() {
  const folders = new Map(); // id -> folder
  const files = new Map();   // id -> file (content 포함)
  const calls = [];
  let seq = 0;
  let forceStatus = null;
  let forceConflict = false;

  const nowIso = () => '2026-12-23T09:00:00.000Z';
  const addFolder = (name, parentId) => {
    const id = 'folder-' + (++seq);
    folders.set(id, { id, name, parents: [parentId || ROOT_ID], mimeType: FOLDER_MIME, modifiedTime: nowIso() });
    return id;
  };
  const addFile = (parentId, name, content, modifiedTime) => {
    const id = 'file-' + (++seq);
    files.set(id, {
      id, name, parents: [parentId], mimeType: 'application/json',
      modifiedTime: modifiedTime || nowIso(), content, rev: 1
    });
    return id;
  };
  const unescape = (s) => String(s || '').replace(/\\(.)/g, '$1');
  const jsonRes = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

  const mockFetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = String(init.method || 'GET').toUpperCase();
    const headers = init.headers || {};
    const params = {};
    u.searchParams.forEach((v, k) => { params[k] = v; });
    calls.push({ url: String(url), path: u.pathname, method, params, headers, body: init.body || '' });

    if (forceStatus) {
      const s = forceStatus;
      forceStatus = null;
      return jsonRes(s, { error: { message: 'forced ' + s, status: s === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN' } });
    }
    if (!headers.Authorization || !/^Bearer .+/.test(headers.Authorization)) {
      return jsonRes(401, { error: { message: 'Invalid Credentials' } });
    }

    // files.list
    if (u.hostname === 'www.googleapis.com' && u.pathname === '/drive/v3/files' && method === 'GET') {
      const q = String(params.q || '');
      const mp = q.match(/^'((?:[^'\\]|\\.)*)' in parents/);
      if (!mp) return jsonRes(400, { error: { message: 'invalid q' } });
      const parentId = unescape(mp[1]);
      const mContains = q.match(/name contains '((?:[^'\\]|\\.)*)'/);
      const mName = q.match(/name = '((?:[^'\\]|\\.)*)'/);
      const mType = q.match(/mimeType = '([^']+)'/);
      const wantFolder = mType && mType[1] === FOLDER_MIME;
      let pool = wantFolder ? Array.from(folders.values()) : Array.from(files.values());
      pool = pool.filter((x) => x.parents && x.parents.indexOf(parentId) >= 0);
      if (mContains) {
        const needle = unescape(mContains[1]).toLowerCase();
        pool = pool.filter((x) => String(x.name || '').toLowerCase().indexOf(needle) >= 0);
      }
      if (mName) {
        const exact = unescape(mName[1]);
        pool = pool.filter((x) => x.name === exact);
      }
      if (mType && mType[1] !== FOLDER_MIME) pool = pool.filter((x) => x.mimeType === mType[1]);
      const out = pool.map((x) => ({ id: x.id, name: x.name, parents: x.parents, modifiedTime: x.modifiedTime }));
      return jsonRes(200, { files: out });
    }

    // folders.create (POST /drive/v3/files)
    if (u.hostname === 'www.googleapis.com' && u.pathname === '/drive/v3/files' && method === 'POST') {
      const meta = JSON.parse(String(init.body || '{}'));
      if (meta.mimeType !== FOLDER_MIME) return jsonRes(400, { error: { message: 'unsupported create' } });
      const id = 'folder-' + (++seq);
      const folder = { id, name: meta.name, parents: meta.parents || [ROOT_ID], mimeType: FOLDER_MIME, modifiedTime: nowIso() };
      folders.set(id, folder);
      return jsonRes(200, { id, name: folder.name, parents: folder.parents, modifiedTime: folder.modifiedTime });
    }

    // files.create multipart (POST /upload/drive/v3/files?uploadType=multipart)
    if (u.hostname === 'www.googleapis.com' && u.pathname === '/upload/drive/v3/files' && method === 'POST') {
      const ctype = String(headers['Content-Type'] || '');
      const bm = ctype.match(/boundary=([^;]+)/);
      if (!bm) return jsonRes(400, { error: { message: 'no boundary' } });
      const boundary = bm[1];
      let bodyStr = init.body;
      if (bodyStr && typeof bodyStr !== 'string') {
        if (typeof bodyStr.arrayBuffer === 'function') bodyStr = Buffer.from(await bodyStr.arrayBuffer()).toString('latin1');
        else bodyStr = String(bodyStr);
      }
      const sections = String(bodyStr || '').split('--' + boundary)
        .filter((s) => s.trim() !== '' && s.trim() !== '--');
      const parts = sections.map((s) => {
        const raw = s.replace(/^\r\n/, '').replace(/\r\n$/, '');
        const idx = raw.indexOf('\r\n\r\n');
        return { head: raw.slice(0, idx), body: raw.slice(idx + 4) };
      });
      if (parts.length !== 2) return jsonRes(400, { error: { message: 'expected 2 parts, got ' + parts.length } });
      const meta = JSON.parse(parts[0].body);
      const media = parts[1].body;
      const id = 'file-' + (++seq);
      const file = {
        id, name: meta.name, parents: meta.parents || [ROOT_ID], mimeType: meta.mimeType || 'application/json',
        modifiedTime: nowIso(), content: media, rev: 1
      };
      files.set(id, file);
      return jsonRes(200, { id, name: file.name, parents: file.parents, modifiedTime: file.modifiedTime });
    }

    // files.get?alt=media / 메타데이터(ETag 헤더 포함)
    if (u.hostname === 'www.googleapis.com' && u.pathname.startsWith('/drive/v3/files/') && method === 'GET') {
      const id = decodeURIComponent(u.pathname.slice('/drive/v3/files/'.length));
      const f = files.get(id);
      if (!f) return jsonRes(404, { error: { message: 'File not found: ' + id } });
      if (params.alt === 'media') {
        if (String(f.mimeType || '').indexOf('image/') === 0) {
          return new Response(Buffer.from(String(f.content || ''), 'latin1'), { status: 200, headers: { 'Content-Type': f.mimeType, ETag: '"' + (f.rev || 1) + '"' } });
        }
        return new Response(f.content, { status: 200, headers: { 'Content-Type': 'application/json', ETag: '"' + (f.rev || 1) + '"' } });
      }
      return new Response(JSON.stringify({
        id: f.id, name: f.name, parents: f.parents, modifiedTime: f.modifiedTime,
        version: String(f.rev || 1), size: String((f.content || '').length)
      }), { status: 200, headers: { 'Content-Type': 'application/json', ETag: '"' + (f.rev || 1) + '"' } });
    }

    // files.update — uploadType=media (PATCH /upload/drive/v3/files/{id}) + If-Match 검사
    if (u.hostname === 'www.googleapis.com' && u.pathname.startsWith('/upload/drive/v3/files/') && method === 'PATCH') {
      const id = decodeURIComponent(u.pathname.slice('/upload/drive/v3/files/'.length));
      const f = files.get(id);
      if (!f) return jsonRes(404, { error: { message: 'File not found: ' + id } });
      if (forceConflict) {
        forceConflict = false;
        return jsonRes(412, { error: { message: 'Precondition Failed', code: 412 } });
      }
      const ifMatch = headers['If-Match'] || headers['if-match'] || '';
      if (ifMatch && ifMatch !== '"' + (f.rev || 1) + '"') {
        return jsonRes(412, { error: { message: 'Precondition Failed (etag mismatch)' } });
      }
      f.content = String(init.body || '');
      f.rev = (f.rev || 1) + 1;
      f.modifiedTime = nowIso();
      return jsonRes(200, { id: f.id, name: f.name, parents: f.parents, modifiedTime: f.modifiedTime });
    }

    return jsonRes(404, { error: { message: 'unhandled ' + method + ' ' + u.pathname } });
  };

  const api = (opts) => drive.createApi(Object.assign({
    accessToken: 'test-access-token',
    fetch: mockFetch,
    now: () => new Date('2026-12-23T10:00:00Z') // 서울 19:00 → 261223
  }, opts || {}));

  return {
    folders, files, calls, addFolder, addFile, api,
    setNow: (d) => d,
    failNext: (status) => { forceStatus = status; },
    conflictNext: () => { forceConflict = true; },
    resetCalls: () => { calls.length = 0; }
  };
}

// ═══════════════════════════════════════════════════════════════
// 1. 순수 함수 — 구 추출·슬러그·파일명·버전
// ═══════════════════════════════════════════════════════════════
check('CFG 루트 폴더 ID', drive.CFG.ROOT_FOLDER_ID === '1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg', drive.CFG.ROOT_FOLDER_ID);
check('CFG 공유드라이브 ID', drive.CFG.SHARED_DRIVE_ID === '0AE74UKX7RvtVUk9PVA', drive.CFG.SHARED_DRIVE_ID);
check('CFG 도메인 fastfive.co.kr', drive.CFG.ALLOWED_DOMAIN === 'fastfive.co.kr');
check('CFG OAuth 스코프에 Drive + openid + email 포함',
  drive.CFG.OAUTH_SCOPES.indexOf('https://www.googleapis.com/auth/drive') >= 0 &&
  /\bopenid\b/.test(drive.CFG.OAUTH_SCOPES) && /\bemail\b/.test(drive.CFG.OAUTH_SCOPES),
  drive.CFG.OAUTH_SCOPES);
check('서울 자치구 25개', drive.SEOUL_GU.length === 25 && drive.SEOUL_GU.indexOf('강남구') >= 0 && drive.SEOUL_GU.indexOf('송파구') >= 0, drive.SEOUL_GU.length);

check('districtOf 서울 송파구', drive.districtOf('서울시 송파구 석촌동 286-1') === '송파구', drive.districtOf('서울시 송파구 석촌동 286-1'));
check('districtOf 서울특별시 중구', drive.districtOf('서울특별시 중구 을지로 100') === '중구');
check('districtOf 서울 강남구', drive.districtOf('서울시 강남구 역삼동 831-36') === '강남구');
check('districtOf 경기도 성남시 분당구', drive.districtOf('경기도 성남시 분당구 판교동 1') === '분당구');
check('districtOf 부산 해운대구', drive.districtOf('부산광역시 해운대구 우동 1') === '해운대구');
check('districtOf 빈 주소 → 구미지정', drive.districtOf('') === '구미지정' && drive.districtOf('   ') === '구미지정');
check('districtOf 구 없는 주소 → 구미지정', drive.districtOf('서울시 어딘가 123') === '구미지정');

check('cleanDistrictParam 유효/무효', drive.cleanDistrictParam('송파구') === '송파구' && drive.cleanDistrictParam('구미지정') === '구미지정' && drive.cleanDistrictParam('../x') === '' && drive.cleanDistrictParam('') === '');

check('sanitizeSlug 공백→_', drive.sanitizeSlug('서울시 송파구 석촌동 286-1') === '서울시_송파구_석촌동_286-1', drive.sanitizeSlug('서울시 송파구 석촌동 286-1'));
check('sanitizeSlug 금지문자 제거', drive.sanitizeSlug('a/b:c*?"<>|d') === 'a_b_c_d', drive.sanitizeSlug('a/b:c*?"<>|d'));
check('sanitizeSlug 앞뒤 _ 제거·중복 _ 축약', drive.sanitizeSlug('  __a   b__  ') === 'a_b', drive.sanitizeSlug('  __a   b__  '));
check('sanitizeSlug 빈 값 → 제목없음', drive.sanitizeSlug('') === '제목없음' && drive.sanitizeSlug('  ') === '제목없음');
check('sanitizeSlug 60자 제한·끝 _ 없음', (() => { const s = drive.sanitizeSlug('가'.repeat(80)); return s.length === 60; })(), drive.sanitizeSlug('가'.repeat(80)).length);

check('slugOfData 주소 우선', drive.slugOfData({ address: '서울시 송파구 석촌동 286-1', projectTitle: '제목' }) === '서울시_송파구_석촌동_286-1');
check('slugOfData 주소 없으면 projectTitle', drive.slugOfData({ address: '', projectTitle: '석촌역 프로젝트' }) === '석촌역_프로젝트');
check('slugOfAddress 공백 주소 → 제목없음', drive.slugOfAddress('') === '제목없음');

check('dateStamp KST 2026-12-23 14:59:59Z → 261223', drive.dateStamp(new Date('2026-12-23T14:59:59Z')) === '261223', drive.dateStamp(new Date('2026-12-23T14:59:59Z')));
check('dateStamp KST 2026-12-23 15:00:00Z → 261224 (한국 자정)', drive.dateStamp(new Date('2026-12-23T15:00:00Z')) === '261224', drive.dateStamp(new Date('2026-12-23T15:00:00Z')));
check('dateStamp 2026-01-05 03:00Z → 260105', drive.dateStamp(new Date('2026-01-05T03:00:00Z')) === '260105');

check('versionFileName v1', drive.versionFileName('서울시_송파구_석촌동_286-1', '261223', 1, 0) === '서울시_송파구_석촌동_286-1_261223_v1.json');
check('versionFileName v2.1', drive.versionFileName('A', '261223', 2, 1) === 'A_261223_v2.1.json');

const p1 = drive.parseVersionFile('서울시_송파구_석촌동_286-1_261223_v1.json');
check('parseVersionFile v1', p1 && p1.slug === '서울시_송파구_석촌동_286-1' && p1.date === '261223' && p1.major === 1 && p1.minor === 0 && p1.version === 'v1', JSON.stringify(p1));
const p11 = drive.parseVersionFile('서울시_송파구_석촌동_286-1_261223_v1.1.json');
check('parseVersionFile v1.1', p11 && p11.major === 1 && p11.minor === 1 && p11.version === 'v1.1', JSON.stringify(p11));
check('parseVersionFile 규칙 외 null', drive.parseVersionFile('fastfive_project.json') === null && drive.parseVersionFile('서울시_261223.json') === null && drive.parseVersionFile('a_261223_v1.txt') === null);

check('nextVersion 첫 저장 → v1', (() => { const n = drive.nextVersion([], 'A', '261223'); return n.version === 'v1' && n.fileName === 'A_261223_v1.json'; })());
check('nextVersion 같은 날 재저장 → v1.1', (() => { const n = drive.nextVersion([{ slug: 'A', date: '261223', major: 1, minor: 0 }], 'A', '261223'); return n.version === 'v1.1' && n.fileName === 'A_261223_v1.1.json'; })(), JSON.stringify(drive.nextVersion([{ slug: 'A', date: '261223', major: 1, minor: 0 }], 'A', '261223')));
check('nextVersion v1·v1.1 있으면 v1.2', (() => { const n = drive.nextVersion([{ slug: 'A', date: '261223', major: 1, minor: 0 }, { slug: 'A', date: '261223', major: 1, minor: 1 }], 'A', '261223'); return n.version === 'v1.2'; })());
check('nextVersion major 유지(v2 → v2.1)', (() => { const n = drive.nextVersion([{ slug: 'A', date: '261223', major: 2, minor: 0 }], 'A', '261223'); return n.version === 'v2.1' && n.major === 2 && n.minor === 1; })());
check('nextVersion 날짜 바뀌면 v1', (() => { const n = drive.nextVersion([{ slug: 'A', date: '261223', major: 1, minor: 5 }], 'A', '261224'); return n.version === 'v1' && n.fileName === 'A_261224_v1.json'; })());
check('nextVersion 다른 슬러그 무시', (() => { const n = drive.nextVersion([{ slug: 'B', date: '261223', major: 3, minor: 2 }], 'A', '261223'); return n.version === 'v1'; })());

const sorted = drive.sortVersionFiles([
  { slug: 'A', date: '261223', major: 1, minor: 0, version: 'v1', updated: 1 },
  { slug: 'A', date: '261223', major: 1, minor: 1, version: 'v1.1', updated: 2 },
  { slug: 'A', date: '261224', major: 1, minor: 0, version: 'v1', updated: 3 },
  { slug: 'A', date: '261223', major: 2, minor: 0, version: 'v2', updated: 4 }
]);
check('sortVersionFiles 날짜→major→minor 내림차순',
  sorted.map((e) => e.date + ':' + e.version).join(',') === '261224:v1,261223:v2,261223:v1.1,261223:v1',
  sorted.map((e) => e.date + ':' + e.version).join(','));

// ═══════════════════════════════════════════════════════════════
// 2. ID 토큰(JWT) 이메일·도메인 검사
// ═══════════════════════════════════════════════════════════════
const jwt = fakeJwt({ email: 'Kim.Minji@FastFive.co.kr', email_verified: true, sub: '12345' });
check('parseIdTokenEmail JWT payload 이메일 소문자 정규화', drive.parseIdTokenEmail(jwt) === 'kim.minji@fastfive.co.kr', drive.parseIdTokenEmail(jwt));
check('parseIdTokenEmail 잘못된 토큰 → 빈 문자열', drive.parseIdTokenEmail('') === '' && drive.parseIdTokenEmail('not.a.jwt') === '');
check('parseIdTokenEmail email 없는 토큰 → 빈 문자열', drive.parseIdTokenEmail(fakeJwt({ sub: 'x' })) === '');

const okAcc = drive.checkAccount('kim@fastfive.co.kr');
check('checkAccount @fastfive.co.kr 허용', okAcc.ok === true && okAcc.message === '');
const gmailAcc = drive.checkAccount('kim@gmail.com');
check('checkAccount @gmail.com 차단 + 회사 계정 안내', gmailAcc.ok === false && gmailAcc.message.indexOf('회사 계정만 사용할 수 있습니다') >= 0, gmailAcc.message);
// 정확히 @fastfive.co.kr 만 허용 — sub.fastfive.co.kr 는 차단이어야 한다
check('checkAccount sub.fastfive.co.kr 차단', drive.checkAccount('kim@sub.fastfive.co.kr').ok === false, drive.checkAccount('kim@sub.fastfive.co.kr').message);
check('checkAccount @fastfive.co.kr.evil.com 차단', drive.checkAccount('kim@fastfive.co.kr.evil.com').ok === false);
check('checkAccount 빈 이메일 차단', drive.checkAccount('').ok === false && drive.checkAccount('fastfive.co.kr').ok === false);

// sortSavedItemsByName — 주소 가나다순 → 날짜·버전 오름차순
{
  const arr = [
    { addressLabel: '서울시 송파구 석촌동 286-1', district: '송파구', date: '261223', major: 1, minor: 1, fileName: 'b_v1.1.json' },
    { addressLabel: '서울시 강남구 역삼동 1', district: '강남구', date: '261226', major: 2, minor: 0, fileName: 'a.json' },
    { addressLabel: '서울시 송파구 가락동 100', district: '송파구', date: '261224', major: 1, minor: 0, fileName: 'g.json' },
    { addressLabel: '서울시 송파구 석촌동 286-1', district: '송파구', date: '261223', major: 1, minor: 0, fileName: 'c.json' }
  ];
  const sorted = drive.sortSavedItemsByName(arr);
  check('sortSavedItemsByName 주소 가나다 → 같은 주소는 날짜·버전 오름차순',
    sorted.map((x) => x.fileName).join(',') === 'a.json,g.json,c.json,b_v1.1.json',
    sorted.map((x) => x.fileName).join(','));
}

// hasDriveScope — 부여된 스코프에 Drive 범위가 있는지
check('hasDriveScope drive 포함 → true', drive.hasDriveScope('https://www.googleapis.com/auth/drive openid email') === true);
check('hasDriveScope drive.file 만 있음 → false', drive.hasDriveScope('https://www.googleapis.com/auth/drive.file openid email') === false, drive.hasDriveScope('https://www.googleapis.com/auth/drive.file openid email'));
check('hasDriveScope scope 없음 → 통과(true)', drive.hasDriveScope('') === true && drive.hasDriveScope(undefined) === true);

// fetchUserEmail — GIS 토큰 응답에 id_token 이 없을 때 액세스 토큰으로 userinfo 조회
{
  const calls = [];
  const mk = (status, body) => async (url, init) => {
    calls.push({ url: String(url), auth: (init && init.headers && init.headers.Authorization) || '' });
    return new Response(body === null ? '' : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
  const e1 = await drive.fetchUserEmail('tok-1', mk(200, { email: 'Kim.Minji@FastFive.co.kr', hd: 'fastfive.co.kr' }));
  check('fetchUserEmail userinfo 이메일 소문자 정규화', e1 === 'kim.minji@fastfive.co.kr', e1);
  check('fetchUserEmail userinfo 요청 URL·Bearer 토큰', calls[0] && calls[0].url === drive.CFG.USERINFO_URL && calls[0].auth === 'Bearer tok-1', JSON.stringify(calls[0]));
  const e2 = await drive.fetchUserEmail('tok-2', mk(401, { error: 'invalid_token' }));
  check('fetchUserEmail 401 → 빈 문자열', e2 === '', e2);
  const e3 = await drive.fetchUserEmail('tok-3', async () => { throw new Error('network'); });
  check('fetchUserEmail 네트워크 오류 → 빈 문자열', e3 === '', e3);
  const e4 = await drive.fetchUserEmail('', mk(200, { email: 'a@fastfive.co.kr' }));
  check('fetchUserEmail 토큰 없음 → 빈 문자열', e4 === '', e4);
  const e5 = await drive.fetchUserEmail('tok-5', mk(200, { sub: 'x' }));
  check('fetchUserEmail email 없음 → 빈 문자열', e5 === '', e5);
}

// ═══════════════════════════════════════════════════════════════
// 3. Drive API 스텁 — 저장 흐름
// ═══════════════════════════════════════════════════════════════
{
  const mock = createMockDrive();
  const songpaId = mock.addFolder('송파구', ROOT_ID);
  mock.addFolder('강남구', ROOT_ID);
  mock.addFolder('중구', ROOT_ID);
  let currentNow = new Date('2026-12-23T10:00:00Z'); // 서울 19:00 → 261223
  const makeApi = () => mock.api({ now: () => currentNow });

  const data1 = { projectTitle: '석촌역 신축', address: '서울시 송파구 석촌동 286-1', landAreaSqm: 434.8, alts: [{ name: 'ALT1' }] };
  const save1 = await makeApi().save(data1);
  check('save1 반환 구·파일명·버전', save1.district === '송파구' && save1.fileName === '서울시_송파구_석촌동_286-1_261223_v1.json' && save1.version === 'v1' && save1.date === '261223', JSON.stringify({ district: save1.district, fileName: save1.fileName, version: save1.version }));
  const folder1 = mock.folders.get(songpaId);
  const file1 = Array.from(mock.files.values())[0];
  check('save1 파일이 송파구 폴더에 생성됨', file1.parents[0] === songpaId && file1.name === '서울시_송파구_석촌동_286-1_261223_v1.json' && !!folder1);
  check('save1 파일 내용이 JSON 그대로', JSON.stringify(JSON.parse(file1.content)) === JSON.stringify(data1));
  check('save1 반환 fileUrl', /^https:\/\/drive\.google\.com\/file\/d\/.+\/view$/.test(save1.fileUrl), save1.fileUrl);

  const save2 = await makeApi().save(data1);
  check('같은 날 두 번째 저장 → v1.1', save2.version === 'v1.1' && save2.fileName === '서울시_송파구_석촌동_286-1_261223_v1.1.json', save2.fileName);
  check('덮어쓰지 않고 v1 파일 유지', mock.files.size === 2 && Array.from(mock.files.values()).some((f) => f.name === '서울시_송파구_석촌동_286-1_261223_v1.json'));

  const save3 = await makeApi().save(data1);
  check('같은 날 세 번째 저장 → v1.2', save3.version === 'v1.2', save3.fileName);

  // 날짜가 바뀌면 v1 부터
  currentNow = new Date('2026-12-23T16:00:00Z'); // 서울 2026-12-24 01:00 → 261224
  const saveNextDay = await makeApi().save(data1);
  check('다음 날 저장 → 261224 v1', saveNextDay.date === '261224' && saveNextDay.version === 'v1' && saveNextDay.fileName === '서울시_송파구_석촌동_286-1_261224_v1.json', saveNextDay.fileName);

  // 없는 구 폴더 자동 생성
  mock.resetCalls();
  const dataGangseo = { projectTitle: '마곡 프로젝트', address: '서울시 강서구 마곡동 1', alts: [] };
  const saveGangseo = await makeApi().save(dataGangseo);
  const gangseoFolder = Array.from(mock.folders.values()).find((f) => f.name === '강서구');
  check('없는 구 폴더 자동 생성 후 저장', saveGangseo.district === '강서구' && !!gangseoFolder && saveGangseo.folderId === gangseoFolder.id, JSON.stringify({ district: saveGangseo.district, folderId: saveGangseo.folderId }));
  const folderCreateCall = mock.calls.find((c) => c.method === 'POST' && c.path === '/drive/v3/files');
  check('folders.create 호출 파라미터(supportsAllDrives, mimeType folder, parents, 이름)',
    !!folderCreateCall && folderCreateCall.params.supportsAllDrives === 'true' &&
    JSON.parse(folderCreateCall.body).mimeType === FOLDER_MIME &&
    JSON.parse(folderCreateCall.body).name === '강서구' &&
    JSON.parse(folderCreateCall.body).parents[0] === ROOT_ID,
    folderCreateCall ? folderCreateCall.url : 'no call');

  // 주소가 없으면 projectTitle 슬러그·구미지정
  const dataNoAddr = { projectTitle: '신규 프로젝트', address: '', alts: [] };
  const saveNoAddr = await makeApi().save(dataNoAddr);
  check('주소 없음 → 구미지정 폴더 + projectTitle 슬러그',
    saveNoAddr.district === '구미지정' && saveNoAddr.slug === '신규_프로젝트' && saveNoAddr.fileName === '신규_프로젝트_261224_v1.json',
    JSON.stringify({ district: saveNoAddr.district, fileName: saveNoAddr.fileName }));

  // 요청 파라미터: files.list 공유드라이브 대응
  const listCalls = mock.calls.filter((c) => c.method === 'GET' && c.path === '/drive/v3/files');
  check('files.list 호출 있음', listCalls.length > 0, listCalls.length);
  check('모든 files.list 에 supportsAllDrives/includeItemsFromAllDrives/corpora=drive/driveId',
    listCalls.every((c) => c.params.supportsAllDrives === 'true' && c.params.includeItemsFromAllDrives === 'true' &&
      c.params.corpora === 'drive' && c.params.driveId === '0AE74UKX7RvtVUk9PVA'),
    listCalls.length + ' calls');
  check('files.list fields 에 id,name,parents,modifiedTime 포함',
    listCalls.every((c) => /files\(([^)]*)\)/.test(c.params.fields || '') &&
      ['id', 'name', 'parents', 'modifiedTime'].every((f) => c.params.fields.indexOf(f) >= 0)),
    listCalls[0] ? listCalls[0].params.fields : '');
  check('files.list q 에 parents·name contains·trashed=false 사용',
    listCalls.every((c) => /' in parents/.test(c.params.q || '') && /name contains '/.test(c.params.q || '') && /trashed = false/.test(c.params.q || '')),
    listCalls[0] ? listCalls[0].params.q : '');
  check('모든 요청에 Bearer 액세스 토큰', mock.calls.every((c) => c.headers.Authorization === 'Bearer test-access-token'));

  const uploadCalls = mock.calls.filter((c) => c.method === 'POST' && c.path === '/upload/drive/v3/files');
  check('files.create multipart 업로드 호출(uploadType=multipart,supportsAllDrives=true)',
    uploadCalls.length === 2 && uploadCalls.every((c) => c.params.uploadType === 'multipart' && c.params.supportsAllDrives === 'true'),
    uploadCalls.length + ' calls' + (uploadCalls[0] ? ' | ' + uploadCalls[0].url : ''));
  check('multipart Content-Type 에 boundary', /^multipart\/related; boundary=/.test(uploadCalls[0].headers['Content-Type'] || ''));
}

// ═══════════════════════════════════════════════════════════════
// 4. Drive API 스텁 — 불러오기 규칙
// ═══════════════════════════════════════════════════════════════
{
  const mock = createMockDrive();
  const songpaId = mock.addFolder('송파구', ROOT_ID);
  const gangnamId = mock.addFolder('강남구', ROOT_ID);
  const jungguId = mock.addFolder('중구', ROOT_ID);
  const backupId = mock.addFolder('_백업', ROOT_ID);

  // 송파구: 같은 슬러그 여러 날짜·버전 + 다른 주소 최신 파일
  mock.addFile(songpaId, '서울시_송파구_석촌동_286-1_261223_v1.json', JSON.stringify({ address: '서울시 송파구 석촌동 286-1', tag: 'v1' }), '2026-12-23T01:00:00Z');
  mock.addFile(songpaId, '서울시_송파구_석촌동_286-1_261223_v1.1.json', JSON.stringify({ address: '서울시 송파구 석촌동 286-1', tag: 'v1.1' }), '2026-12-23T02:00:00Z');
  mock.addFile(songpaId, '서울시_송파구_석촌동_286-1_261224_v1.json', JSON.stringify({ address: '서울시 송파구 석촌동 286-1', tag: '261224_v1' }), '2026-12-24T01:00:00Z');
  mock.addFile(songpaId, '서울시_송파구_가락동_100_261225_v1.json', JSON.stringify({ address: '서울시 송파구 가락동 100', tag: 'other' }), '2026-12-25T01:00:00Z');
  mock.addFile(songpaId, 'fastfive_project.json', JSON.stringify({ tag: 'legacy-songpa' }), '2026-12-01T00:00:00Z');

  // 강남구: 더 최신 날짜 파일
  mock.addFile(gangnamId, '서울시_강남구_역삼동_831-36_261226_v2.json', JSON.stringify({ address: '서울시 강남구 역삼동 831-36', tag: 'gangnam' }), '2026-12-26T01:00:00Z');
  // 중구: 레거시 고정 이름만
  mock.addFile(jungguId, 'fastfive_project.json', JSON.stringify({ tag: 'legacy-junggu' }), '2026-12-20T00:00:00Z');
  // _백업: 스캔에서 제외돼야 함
  mock.addFile(backupId, '서울시_송파구_석촌동_999_261231_v1.json', JSON.stringify({ tag: 'backup' }), '2026-12-31T00:00:00Z');

  const api = mock.api();

  const loadAddress = await api.load({ address: '서울시 송파구 석촌동 286-1' });
  check('load 같은 주소 → 최근 날짜·같은 슬러그', loadAddress.exists === true && loadAddress.data.tag === '261224_v1' && loadAddress.matched === 'address' && loadAddress.version === 'v1' && loadAddress.district === '송파구', JSON.stringify({ tag: loadAddress.data && loadAddress.data.tag, matched: loadAddress.matched, fileName: loadAddress.fileName }));
  check('load 반환 파일명·URL·크기', loadAddress.fileName === '서울시_송파구_석촌동_286-1_261224_v1.json' && /drive\.google\.com\/file\/d\//.test(loadAddress.fileUrl) && loadAddress.size > 0);

  const loadSlugOlder = await api.load({ address: '서울시 송파구 석촌동 286-1' });
  // (같은 테스트) 같은 슬러그가 최신 날짜 파일보다 오래돼도 같은 슬러그를 우선한다
  check('load 같은 슬러그 우선(다른 주소 최신 파일 무시)', loadSlugOlder.slug === '서울시_송파구_석촌동_286-1' && loadSlugOlder.matched === 'address');

  const loadOtherInSongpa = await api.load({ address: '서울시 송파구 신천동 1' });
  check('load 구 폴더에 같은 주소 없음 → 구 폴더 최신(district)', loadOtherInSongpa.exists && loadOtherInSongpa.matched === 'district' && loadOtherInSongpa.data.tag === 'other', JSON.stringify({ matched: loadOtherInSongpa.matched, tag: loadOtherInSongpa.data && loadOtherInSongpa.data.tag }));

  const loadNoAddress = await api.load({ address: '' });
  check('load 주소 없음 → 전체 구 폴더 최신(_백업 제외)', loadNoAddress.exists && loadNoAddress.matched === 'scan' && loadNoAddress.district === '강남구' && loadNoAddress.data.tag === 'gangnam', JSON.stringify({ district: loadNoAddress.district, matched: loadNoAddress.matched, tag: loadNoAddress.data && loadNoAddress.data.tag }));

  const loadLegacy = await api.load({ address: '서울시 중구 을지로 100' });
  check('load 버전 파일 없고 fastfive_project.json 있음 → legacy', loadLegacy.exists && loadLegacy.source === 'legacy' && loadLegacy.data.tag === 'legacy-junggu' && loadLegacy.matched === 'district', JSON.stringify({ source: loadLegacy.source, tag: loadLegacy.data && loadLegacy.data.tag }));

  const loadMissingDistrict = await api.load({ address: '서울시 도봉구 창동 1' });
  check('load 폴더 없는 구 → exists false + 안내', loadMissingDistrict.exists === false && loadMissingDistrict.data === null && /도봉구/.test(loadMissingDistrict.message || '') && /폴더에 저장된 데이터가 없습니다/.test(loadMissingDistrict.message || ''), loadMissingDistrict.message);

  const loadExplicitDistrict = await api.load({ address: '', district: '송파구' });
  check('load district 명시 → 그 구 최신', loadExplicitDistrict.exists && loadExplicitDistrict.district === '송파구' && loadExplicitDistrict.matched === 'district' && loadExplicitDistrict.data.tag === 'other');

  // 미디어 조회 파라미터 확인
  const mediaCalls = mock.calls.filter((c) => c.method === 'GET' && /^\/drive\/v3\/files\/file-/.test(c.path));
  check('load 미디어 조회에 alt=media & supportsAllDrives=true',
    mediaCalls.length > 0 && mediaCalls.every((c) => c.params.alt === 'media' && c.params.supportsAllDrives === 'true'),
    mediaCalls.length + ' calls');
}

// ═══════════════════════════════════════════════════════════════
// 5. 오류 처리
// ═══════════════════════════════════════════════════════════════
{
  const mock = createMockDrive();
  const songpaId = mock.addFolder('송파구', ROOT_ID);
  mock.addFile(songpaId, '서울시_송파구_석촌동_286-1_261223_v1.json', '{ broken json', '2026-12-23T01:00:00Z');
  const api = mock.api();

  let err401 = null;
  mock.failNext(401);
  try { await api.load({ address: '서울시 송파구 석촌동 286-1' }); } catch (e) { err401 = e; }
  check('401 → AUTH_EXPIRED 오류 메시지', !!err401 && err401.code === 'AUTH_EXPIRED' && /로그인이 만료/.test(err401.message), err401 && err401.message);

  let err403 = null;
  mock.failNext(403);
  try { await api.save({ address: '서울시 송파구 석촌동 286-1' }); } catch (e) { err403 = e; }
  check('403 → Drive 권한/공유드라이브 안내', !!err403 && err403.status === 403 && /권한/.test(err403.message) && /공유드라이브/.test(err403.message), err403 && err403.message);

  let errJson = null;
  try { await api.load({ address: '서울시 송파구 석촌동 286-1' }); } catch (e) { errJson = e; }
  check('깨진 JSON 파일 → 형식 오류 메시지', !!errJson && /JSON 형식이 올바르지 않습니다/.test(errJson.message), errJson && errJson.message);

  let errData = null;
  try { await api.save(null); } catch (e) { errData = e; }
  check('data 가 객체가 아니면 저장 거부', !!errData && /JSON 객체/.test(errData.message));

  // data 없음(빈 드라이브)
  const emptyMock = createMockDrive();
  const emptyApi = emptyMock.api();
  const loadEmpty = await emptyApi.load({ address: '' });
  check('저장된 데이터 없는 루트 → exists false 안내', loadEmpty.exists === false && /저장 루트에 저장된 JSON 데이터가 없습니다/.test(loadEmpty.message || ''), loadEmpty.message);
}

// ═══════════════════════════════════════════════════════════════
// 6. 저장된 프로젝트 목록 조회 · 정렬 · 클릭 로드
// ═══════════════════════════════════════════════════════════════
check('slugToAddressLabel _ → 공백', drive.slugToAddressLabel('서울시_송파구_석촌동_286-1') === '서울시 송파구 석촌동 286-1', drive.slugToAddressLabel('서울시_송파구_석촌동_286-1'));
check('versionDateLabel 261226 → 2026-12-26', drive.versionDateLabel('261226') === '2026-12-26', drive.versionDateLabel('261226'));
check('versionDateLabel 형식 외 값은 그대로', drive.versionDateLabel('') === '' && drive.versionDateLabel('abc') === 'abc');
{
  const mock = createMockDrive();
  const songpaId = mock.addFolder('송파구', ROOT_ID);
  const gangnamId = mock.addFolder('강남구', ROOT_ID);
  const jungguId = mock.addFolder('중구', ROOT_ID);
  const backupId = mock.addFolder('_백업', ROOT_ID);

  const songpaV1 = mock.addFile(songpaId, '서울시_송파구_석촌동_286-1_261223_v1.json', JSON.stringify({ address: '서울시 송파구 석촌동 286-1', tag: 'songpa-v1' }), '2026-12-23T01:00:00Z');
  const songpaV11 = mock.addFile(songpaId, '서울시_송파구_석촌동_286-1_261223_v1.1.json', JSON.stringify({ address: '서울시 송파구 석촌동 286-1', tag: 'songpa-v1.1' }), '2026-12-23T02:00:00Z');
  const songpaGarak = mock.addFile(songpaId, '서울시_송파구_가락동_100_261224_v1.json', JSON.stringify({ address: '서울시 송파구 가락동 100', tag: 'garak-v1' }), '2026-12-24T01:00:00Z');
  mock.addFile(songpaId, 'fastfive_project.json', JSON.stringify({ tag: 'legacy' }), '2026-12-01T00:00:00Z');
  mock.addFile(songpaId, '메모_261223_v1.txt', 'not json', '2026-12-23T00:00:00Z');
  const gangnamV2 = mock.addFile(gangnamId, '서울시_강남구_역삼동_831-36_261226_v2.json', JSON.stringify({ address: '서울시 강남구 역삼동 831-36', tag: 'gangnam-v2' }), '2026-12-26T01:00:00Z');
  mock.addFile(jungguId, 'fastfive_project.json', JSON.stringify({ tag: 'legacy-junggu' }), '2026-12-20T00:00:00Z');
  mock.addFile(backupId, '서울시_송파구_석촌동_999_261231_v1.json', JSON.stringify({ tag: 'backup' }), '2026-12-31T00:00:00Z');

  const api = mock.api();
  mock.resetCalls();
  const listed = await api.listSavedProjects();
  const names = listed.items.map((e) => e.district + '/' + e.fileName);
  check('listSavedProjects: 버전 파일만·_백업 제외', listed.ok === true && listed.action === 'list' && listed.count === 4 && listed.items.length === 4, names.join(', '));
  check('listSavedProjects: 주소 가나다순 정렬(같은 주소는 v1 → v1.1)',
    names.join(',') === [
      '강남구/서울시_강남구_역삼동_831-36_261226_v2.json',
      '송파구/서울시_송파구_가락동_100_261224_v1.json',
      '송파구/서울시_송파구_석촌동_286-1_261223_v1.json',
      '송파구/서울시_송파구_석촌동_286-1_261223_v1.1.json'
    ].join(','), names.join(','));
  const top = listed.items[0];
  check('listSavedProjects 행 필드: 구·주소라벨·날짜·버전·파일명·파일ID·URL',
    top.district === '강남구' && top.addressLabel === '서울시 강남구 역삼동 831-36' &&
    top.date === '261226' && top.dateLabel === '2026-12-26' && top.version === 'v2' &&
    top.fileName === '서울시_강남구_역삼동_831-36_261226_v2.json' && top.fileId === gangnamV2 &&
    top.slug === '서울시_강남구_역삼동_831-36' && /^https:\/\/drive\.google\.com\/file\/d\/.+\/view$/.test(top.fileUrl || ''),
    JSON.stringify({ district: top.district, addressLabel: top.addressLabel, dateLabel: top.dateLabel, version: top.version, fileId: top.fileId }));

  const listCalls = mock.calls.filter((c) => c.method === 'GET' && c.path === '/drive/v3/files');
  check('listSavedProjects: 모든 files.list 공유드라이브 파라미터·Bearer 토큰',
    listCalls.length > 0 &&
    listCalls.every((c) => c.params.supportsAllDrives === 'true' && c.params.includeItemsFromAllDrives === 'true' &&
      c.params.corpora === 'drive' && c.params.driveId === '0AE74UKX7RvtVUk9PVA' &&
      c.headers.Authorization === 'Bearer test-access-token'),
    listCalls.length + ' calls');
  check('listSavedProjects: 루트 폴더의 구 폴더 목록 조회 q', /^'1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg' in parents/.test(listCalls[0].params.q || '') && listCalls[0].params.fields.indexOf('mimeType') < 0 && /mimeType = 'application\/vnd\.google-apps\.folder'/.test(listCalls[0].params.q || ''), listCalls[0].params.q);

  // 목록에서 한 항목을 클릭해 열기 = 그 파일 읽기 → data 반환
  const songpaItem = listed.items.find((e) => e.fileName === '서울시_송파구_석촌동_286-1_261223_v1.1.json');
  mock.resetCalls();
  const opened = await api.loadSavedProject(songpaItem);
  check('loadSavedProject: 고른 파일 내용을 data 로 반환',
    opened.ok === true && opened.exists === true && opened.data && opened.data.tag === 'songpa-v1.1' && opened.data.address === '서울시 송파구 석촌동 286-1',
    JSON.stringify({ tag: opened.data && opened.data.tag, fileName: opened.fileName }));
  check('loadSavedProject: 구·파일명·버전·파일ID·URL 반환',
    opened.district === '송파구' && opened.fileName === '서울시_송파구_석촌동_286-1_261223_v1.1.json' &&
    opened.version === 'v1.1' && opened.date === '261223' && opened.slug === '서울시_송파구_석촌동_286-1' &&
    opened.fileId === songpaV11 && opened.matched === 'list' && !!opened.fileUrl,
    JSON.stringify({ district: opened.district, version: opened.version, matched: opened.matched, fileId: opened.fileId }));
  const openMediaCalls = mock.calls.filter((c) => c.method === 'GET' && c.path === '/drive/v3/files/' + songpaV11);
  check('loadSavedProject: 미디어 조회 alt=media & supportsAllDrives=true · Bearer',
    openMediaCalls.length === 1 && openMediaCalls[0].params.alt === 'media' && openMediaCalls[0].params.supportsAllDrives === 'true' &&
    openMediaCalls[0].headers.Authorization === 'Bearer test-access-token',
    openMediaCalls.length + ' calls');

  // 최소 정보(fileId + fileName 만)로도 같은 경로로 열린다
  const openedMinimal = await api.loadSavedProject({ fileId: songpaV1, fileName: '서울시_송파구_석촌동_286-1_261223_v1.json' });
  check('loadSavedProject: 최소 항목(fileId·fileName)으로도 열기',
    openedMinimal.ok === true && openedMinimal.data && openedMinimal.data.tag === 'songpa-v1' && openedMinimal.version === 'v1',
    JSON.stringify({ tag: openedMinimal.data && openedMinimal.data.tag, version: openedMinimal.version }));

  let errNoId = null;
  try { await api.loadSavedProject({}); } catch (e) { errNoId = e; }
  check('loadSavedProject: 파일 ID 없으면 거부', !!errNoId && /파일 정보가 없습니다/.test(errNoId.message || ''), errNoId && errNoId.message);

  // 목록 조회 오류 처리
  let err401 = null;
  mock.failNext(401);
  try { await api.listSavedProjects(); } catch (e) { err401 = e; }
  check('listSavedProjects 401 → AUTH_EXPIRED', !!err401 && err401.code === 'AUTH_EXPIRED' && /로그인이 만료/.test(err401.message || ''), err401 && err401.message);

  let err403 = null;
  mock.failNext(403);
  try { await api.listSavedProjects(); } catch (e) { err403 = e; }
  check('listSavedProjects 403 → Drive 권한·공유드라이브 안내', !!err403 && err403.status === 403 && /권한/.test(err403.message || '') && /공유드라이브/.test(err403.message || ''), err403 && err403.message);

  // 깨진 JSON 파일을 목록에서 열면 형식 오류 안내
  const badId = mock.addFile(songpaId, '서울시_송파구_신천동_1_261227_v1.json', '{ broken json', '2026-12-27T01:00:00Z');
  let errJson = null;
  try { await api.loadSavedProject({ fileId: badId, fileName: '서울시_송파구_신천동_1_261227_v1.json', district: '송파구' }); } catch (e) { errJson = e; }
  check('loadSavedProject 깨진 JSON → 형식 오류 메시지', !!errJson && /JSON 형식이 올바르지 않습니다/.test(errJson.message || ''), errJson && errJson.message);

  // 빈 루트 → 빈 목록
  const emptyList = await createMockDrive().api().listSavedProjects();
  check('listSavedProjects 빈 루트 → items [] count 0', emptyList.ok === true && Array.isArray(emptyList.items) && emptyList.items.length === 0 && emptyList.count === 0, JSON.stringify(emptyList));
}

// ═══════════════════════════════════════════════════════════════
// 7. 폴더 탐색(구 폴더 목록·폴더별 파일 목록) · 검색
// ═══════════════════════════════════════════════════════════════
check('isDistrictFolderName 구 폴더/구미지정만 허용',
  drive.isDistrictFolderName('강남구') === true && drive.isDistrictFolderName('송파구') === true &&
  drive.isDistrictFolderName('구미지정') === true && drive.isDistrictFolderName('분당구') === true &&
  drive.isDistrictFolderName('_백업') === false && drive.isDistrictFolderName('임시폴더') === false &&
  drive.isDistrictFolderName('문서') === false && drive.isDistrictFolderName('') === false);
check('filterSavedProjects 빈 검색어 → []',
  Array.isArray(drive.filterSavedProjects([{ fileName: 'A_261223_v1.json', district: '송파구' }], '   ')) &&
  drive.filterSavedProjects([{ fileName: 'A_261223_v1.json', district: '송파구' }], '   ').length === 0);
check('filterSavedProjects 여러 낱말 모두 일치',
  drive.filterSavedProjects([
    { fileName: '서울시_송파구_석촌동_286-1_261223_v1.json', addressLabel: '서울시 송파구 석촌동 286-1', slug: '서울시_송파구_석촌동_286-1', district: '송파구', folderName: '송파구' },
    { fileName: '서울시_강남구_역삼동_831-36_261226_v2.json', addressLabel: '서울시 강남구 역삼동 831-36', slug: '서울시_강남구_역삼동_831-36', district: '강남구', folderName: '강남구' }
  ], '송파 286-1').length === 1);

{
  const mock = createMockDrive();
  const songpa = mock.addFolder('송파구', ROOT_ID);
  const gangnam = mock.addFolder('강남구', ROOT_ID);
  const junggu = mock.addFolder('중구', ROOT_ID);
  const backup = mock.addFolder('_백업', ROOT_ID);
  const temp = mock.addFolder('임시폴더', ROOT_ID);
  mock.addFile(ROOT_ID, '루트파일_261223_v1.json', JSON.stringify({ tag: 'root' }), '2026-12-23T00:00:00Z');

  const s1 = mock.addFile(songpa, '서울시_송파구_석촌동_286-1_261223_v1.json', JSON.stringify({ address: '서울시 송파구 석촌동 286-1', tag: 'seokchon-v1' }), '2026-12-23T01:00:00Z');
  const s11 = mock.addFile(songpa, '서울시_송파구_석촌동_286-1_261223_v1.1.json', JSON.stringify({ address: '서울시 송파구 석촌동 286-1', tag: 'seokchon-v1.1' }), '2026-12-23T02:00:00Z');
  const g1 = mock.addFile(songpa, '서울시_송파구_가락동_100_261224_v1.json', JSON.stringify({ address: '서울시 송파구 가락동 100', tag: 'garak-v1' }), '2026-12-24T01:00:00Z');
  mock.addFile(songpa, 'fastfive_project.json', JSON.stringify({ tag: 'legacy' }), '2026-12-01T00:00:00Z');
  const n2 = mock.addFile(gangnam, '서울시_강남구_역삼동_831-36_261226_v2.json', JSON.stringify({ address: '서울시 강남구 역삼동 831-36', tag: 'yeoksam-v2' }), '2026-12-26T01:00:00Z');
  mock.addFile(backup, '서울시_송파구_석촌동_999_261231_v1.json', JSON.stringify({ tag: 'backup' }), '2026-12-31T00:00:00Z');
  mock.addFile(temp, '서울시_송파구_임시_1_261225_v1.json', JSON.stringify({ tag: 'temp' }), '2026-12-25T00:00:00Z');

  const api = mock.api();
  mock.resetCalls();

  // 구 폴더 목록
  const folderRes = await api.listDistrictFolders();
  const folderNames = folderRes.folders.map((f) => f.name);
  check('listDistrictFolders: 구 폴더만·빈 구 폴더(중구)·구 폴더 아닌 항목/_백업 제외',
    folderRes.ok === true && folderRes.action === 'folders' && folderRes.count === 2 &&
    folderNames.join(',') === '강남구,송파구', folderNames.join(','));
  const fSongpa = folderRes.folders.find((f) => f.name === '송파구');
  const fGangnam = folderRes.folders.find((f) => f.name === '강남구');
  const fJunggu = folderRes.folders.find((f) => f.name === '중구');
  check('listDistrictFolders: 저장 파일 없는 빈 구 폴더(중구) 목록에서 제외', !fJunggu && folderNames.indexOf('중구') < 0, folderNames.join(','));
  check('listDistrictFolders: 폴더명 가나다순 정렬', folderNames.join(',') === ['강남구', '송파구'].join(','), folderNames.join(','));
  check('listDistrictFolders: 폴더별 파일 개수·전체 파일 수',
    fSongpa && fSongpa.count === 3 && fGangnam && fGangnam.count === 1 &&
    folderRes.totalFiles === 4,
    JSON.stringify(folderRes.folders.map((f) => [f.name, f.count])));
  check('listDistrictFolders: 폴더 행 필드(폴더 ID·최근 저장 날짜·버전·주소)',
    fSongpa.folderId === songpa && fSongpa.district === '송파구' &&
    fSongpa.latestDate === '261224' && fSongpa.latestDateLabel === '2026-12-24' &&
    fSongpa.latestVersion === 'v1' && fSongpa.latestAddressLabel === '서울시 송파구 가락동 100' &&
    /folders\//.test(fSongpa.folderUrl || ''),
    JSON.stringify({ folderId: fSongpa.folderId, latestDate: fSongpa.latestDate, latestVersion: fSongpa.latestVersion }));

  const folderListCalls = mock.calls.filter((c) => c.method === 'GET' && c.path === '/drive/v3/files');
  check('listDistrictFolders: 모든 files.list 공유드라이브 파라미터·Bearer 토큰',
    folderListCalls.length > 0 &&
    folderListCalls.every((c) => c.params.supportsAllDrives === 'true' && c.params.includeItemsFromAllDrives === 'true' &&
      c.params.corpora === 'drive' && c.params.driveId === '0AE74UKX7RvtVUk9PVA' &&
      c.headers.Authorization === 'Bearer test-access-token'),
    folderListCalls.length + ' calls');
  check('listDistrictFolders: 루트 폴더의 구 폴더 조회 q',
    /^'1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg' in parents/.test(folderListCalls[0].params.q || '') &&
    /mimeType = 'application\/vnd\.google-apps\.folder'/.test(folderListCalls[0].params.q || ''),
    folderListCalls[0].params.q);

  // 검색 캐시용 전체 파일 목록이 폴더 목록 응답에 함께 온다(가나다순 · listSavedProjects 와 동일)
  const listedForSearch = await api.listSavedProjects();
  check('listDistrictFolders: 검색용 전체 파일 items 동반(가나다순 · listSavedProjects 와 동일)',
    Array.isArray(folderRes.items) && folderRes.items.length === 4 &&
    folderRes.items.map((e) => e.fileId).join(',') === listedForSearch.items.map((e) => e.fileId).join(','),
    JSON.stringify((folderRes.items || []).map((e) => e.fileName)));
  check('listDistrictFolders: items 에 _백업·루트 파일 제외',
    folderRes.items.every((e) => e.district !== '_백업' && e.district !== '임시폴더' && ['강남구', '송파구'].indexOf(e.district) >= 0),
    JSON.stringify(Array.from(new Set(folderRes.items.map((e) => e.district)))));

  // mapLimit — 입력 순서 보존 + 동시 실행 수 제한
  {
    let active = 0, peak = 0;
    const out = await api.mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      active++; if (active > peak) peak = active;
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return n * 10;
    });
    check('mapLimit: 순서 보존·동시 3개 제한', out.join(',') === '10,20,30,40,50,60,70' && peak <= 3 && peak >= 2, out.join(',') + ' peak=' + peak);
  }

  // 폴더 하나의 파일 목록
  mock.resetCalls();
  const songpaRes = await api.listFolderProjects({ folderId: songpa, district: '송파구' });
  const songpaNames = songpaRes.items.map((e) => e.fileName);
  check('listFolderProjects: 그 폴더의 버전 파일만·주소 가나다순 정렬(같은 주소는 v1 → v1.1)',
    songpaRes.ok === true && songpaRes.action === 'folder' && songpaRes.count === 3 &&
    songpaRes.folder.id === songpa && songpaRes.folder.name === '송파구' && songpaRes.folder.count === 3 &&
    songpaNames.join(',') === [
      '서울시_송파구_가락동_100_261224_v1.json',
      '서울시_송파구_석촌동_286-1_261223_v1.json',
      '서울시_송파구_석촌동_286-1_261223_v1.1.json'
    ].join(','), songpaNames.join(','));
  check('listFolderProjects: 파일 행 필드(구·폴더 ID·주소라벨·날짜·버전·URL)',
    songpaRes.items[0].district === '송파구' && songpaRes.items[0].folderName === '송파구' &&
    songpaRes.items[0].folderId === songpa && songpaRes.items[0].fileId === g1 &&
    songpaRes.items[0].addressLabel === '서울시 송파구 가락동 100' &&
    songpaRes.items[0].dateLabel === '2026-12-24' && songpaRes.items[0].version === 'v1' &&
    /^https:\/\/drive\.google\.com\/file\/d\/.+\/view$/.test(songpaRes.items[0].fileUrl || ''),
    JSON.stringify(songpaRes.items[0]));
  check('listFolderProjects: 구 이름이 없으면 루트 폴더 목록에서 찾는다',
    (await api.listFolderProjects(gangnam)).items[0].district === '강남구');
  const jungguRes = await api.listFolderProjects({ folderId: junggu, district: '중구' });
  check('listFolderProjects: 빈 구 폴더 → items [] count 0',
    jungguRes.ok === true && jungguRes.count === 0 && jungguRes.items.length === 0, JSON.stringify(jungguRes));
  let errNoFolder = null;
  try { await api.listFolderProjects({}); } catch (e) { errNoFolder = e; }
  check('listFolderProjects: 폴더 정보 없으면 거부', !!errNoFolder && /구 폴더 정보가 없습니다/.test(errNoFolder.message || ''), errNoFolder && errNoFolder.message);
  const folderFileCalls = mock.calls.filter((c) => c.method === 'GET' && c.path === '/drive/v3/files');
  check('listFolderProjects: files.list 공유드라이브 파라미터·Bearer 유지',
    folderFileCalls.length > 0 &&
    folderFileCalls.every((c) => c.params.supportsAllDrives === 'true' && c.params.includeItemsFromAllDrives === 'true' &&
      c.params.corpora === 'drive' && c.params.driveId === '0AE74UKX7RvtVUk9PVA' &&
      c.headers.Authorization === 'Bearer test-access-token'));

  // 검색
  const bySeokchon = await api.searchSavedProjects('석촌');
  check('searchSavedProjects: 주소(석촌) 일치 파일만·구 폴더명 포함',
    bySeokchon.ok === true && bySeokchon.action === 'search' && bySeokchon.query === '석촌' &&
    bySeokchon.count === 2 &&
    bySeokchon.items.every((e) => e.district === '송파구' && e.folderName === '송파구') &&
    bySeokchon.items.map((e) => e.fileId).sort().join(',') === [s1, s11].sort().join(','),
    JSON.stringify(bySeokchon.items.map((e) => e.district + '/' + e.fileName)));
  const byGangnam = await api.searchSavedProjects('강남');
  check('searchSavedProjects: 구 이름(강남) 일치', byGangnam.count === 1 && byGangnam.items[0].fileId === n2 && byGangnam.items[0].district === '강남구', JSON.stringify(byGangnam.items.map((e) => e.fileName)));
  const byGarak = await api.searchSavedProjects('가락동');
  check('searchSavedProjects: 주소(가락동) 일치', byGarak.count === 1 && byGarak.items[0].fileId === g1);
  const bySeoul = await api.searchSavedProjects('서울시');
  check('searchSavedProjects: 전체 구 폴더 합쳐 검색(서울시 → 4개)', bySeoul.count === 4, String(bySeoul.count));
  const byTokens = await api.searchSavedProjects('송파 286-1');
  check('searchSavedProjects: 여러 낱말(송파 286-1 → 2개)', byTokens.count === 2, String(byTokens.count));
  const byDate = await api.searchSavedProjects('261226');
  check('searchSavedProjects: 파일명의 날짜(261226 → 강남 1개)', byDate.count === 1 && byDate.items[0].fileId === n2);
  const byBackup = await api.searchSavedProjects('999');
  check('searchSavedProjects: _백업 폴더 파일은 검색 대상 제외', byBackup.count === 0, String(byBackup.count));
  const byTemp = await api.searchSavedProjects('임시');
  check('searchSavedProjects: 구 폴더 아닌 폴더는 검색 대상 제외', byTemp.count === 0, String(byTemp.count));
  mock.resetCalls();
  const byGangnamGu = await api.searchSavedProjects('강남구');
  check('searchSavedProjects 구 이름+구(강남구) → 구 폴더만 조회(districtHint·scanned 1)',
    byGangnamGu.count === 1 && byGangnamGu.districtHint === '강남구' && byGangnamGu.scanned === 1 &&
    byGangnamGu.items[0].fileId === n2 && mock.calls.filter((c) => c.method === 'GET' && c.path === '/drive/v3/files').length <= 2,
    JSON.stringify({ count: byGangnamGu.count, hint: byGangnamGu.districtHint, scanned: byGangnamGu.scanned, calls: mock.calls.length }));
  mock.resetCalls();
  const byNoGu = await api.searchSavedProjects('강남');
  check('searchSavedProjects 구 이름이 아닌 강남(구 없음) 은 전체 폴더 검색(districtHint 없음)',
    byNoGu.count === 1 && byNoGu.districtHint === '' && byNoGu.items[0].fileId === n2, JSON.stringify({ hint: byNoGu.districtHint, scanned: byNoGu.scanned }));
  const byNone = await api.searchSavedProjects('없는검색어');
  check('searchSavedProjects: 일치 없음 → items [] count 0', byNone.ok === true && byNone.count === 0 && byNone.items.length === 0);
  mock.resetCalls();
  const byEmpty = await api.searchSavedProjects('   ');
  check('searchSavedProjects: 빈 검색어 → 결과 없음·API 호출 없음', byEmpty.count === 0 && byEmpty.items.length === 0 && mock.calls.length === 0, mock.calls.length + ' calls');
  check('searchSavedProjects: 검색 결과의 파일을 loadSavedProject 로 열 수 있다',
    (await api.loadSavedProject(byGangnam.items[0])).data.tag === 'yeoksam-v2');

  // 오류 처리
  let errFolder401 = null;
  mock.failNext(401);
  try { await api.listDistrictFolders(); } catch (e) { errFolder401 = e; }
  check('listDistrictFolders 401 → AUTH_EXPIRED', !!errFolder401 && errFolder401.code === 'AUTH_EXPIRED' && /로그인이 만료/.test(errFolder401.message || ''), errFolder401 && errFolder401.message);
  let errFolder403 = null;
  mock.failNext(403);
  try { await api.listFolderProjects({ folderId: songpa, district: '송파구' }); } catch (e) { errFolder403 = e; }
  check('listFolderProjects 403 → Drive 권한·공유드라이브 안내', !!errFolder403 && errFolder403.status === 403 && /권한/.test(errFolder403.message || '') && /공유드라이브/.test(errFolder403.message || ''), errFolder403 && errFolder403.message);
  let errSearch401 = null;
  mock.failNext(401);
  try { await api.searchSavedProjects('석촌'); } catch (e) { errSearch401 = e; }
  check('searchSavedProjects 401 → AUTH_EXPIRED', !!errSearch401 && errSearch401.code === 'AUTH_EXPIRED');

  // 빈 루트
  const emptyFolders = await createMockDrive().api().listDistrictFolders();
  check('listDistrictFolders 빈 루트 → folders [] count 0 totalFiles 0',
    emptyFolders.ok === true && emptyFolders.count === 0 && emptyFolders.folders.length === 0 && emptyFolders.totalFiles === 0,
    JSON.stringify(emptyFolders));
}


// ═══════════════════════════════════════════════════════════════
// 8. 영업활동 — 공유드라이브 '영업활동/활동기록.json' 읽기·추가(동시 수정 재시도)
// ═══════════════════════════════════════════════════════════════
{
  check('CFG 활동 폴더·파일 이름', drive.CFG.ACTIVITY_FOLDER_NAME === '영업활동' && drive.CFG.ACTIVITY_FILE_NAME === '활동기록.json', drive.CFG.ACTIVITY_FOLDER_NAME + '/' + drive.CFG.ACTIVITY_FILE_NAME);
  const normArr = drive.normalizeActivitiesData([{ id: 'x' }]);
  check('normalizeActivitiesData: 배열도 허용', normArr.version === 1 && normArr.activities.length === 1);
  const normEmpty = drive.normalizeActivitiesData(null);
  check('normalizeActivitiesData: 빈 값 → 빈 목록', normEmpty.activities.length === 0 && normEmpty.version === 1);
  let normBad = null;
  try { drive.normalizeActivitiesData({ version: 1 }); } catch (e) { normBad = e; }
  check('normalizeActivitiesData: activities 배열 없으면 오류', !!normBad && /형식이 올바르지/.test(normBad.message || ''), normBad && normBad.message);

  const mock = createMockDrive();
  const nowAct = new Date('2026-12-24T05:00:00Z');
  const makeApi = () => mock.api({ now: () => nowAct });

  // 첫 조회 → '영업활동' 폴더와 '활동기록.json' 자동 생성
  const r0 = await makeApi().readActivities();
  const actFolder = Array.from(mock.folders.values()).filter((f) => f.name === '영업활동')[0];
  check('readActivities 빈 상태 → 영업활동 폴더·활동기록.json 자동 생성', r0.ok === true && r0.count === 0 && !!r0.folderId && !!r0.fileId, JSON.stringify({ folderId: r0.folderId, fileId: r0.fileId }));
  check('영업활동 폴더가 저장 루트 아래에 생성됨', !!actFolder && actFolder.parents[0] === ROOT_ID && r0.folderId === actFolder.id);
  const initFile = mock.files.get(r0.fileId);
  const initJson = JSON.parse(initFile.content);
  check('활동기록.json 초기 내용 {version:1, updatedAt, activities:[]}', initJson.version === 1 && Array.isArray(initJson.activities) && initJson.activities.length === 0);

  const filesAfterInit = mock.files.size;
  const foldersAfterInit = mock.folders.size;
  await makeApi().readActivities();
  check('다시 읽어도 폴더·파일을 새로 만들지 않음', mock.files.size === filesAfterInit && mock.folders.size === foldersAfterInit, mock.files.size + '/' + mock.folders.size);

  // 첫 활동(통화)
  const rec1 = {
    id: 'act_1', buildingKey: '1024113220', address: '서울특별시 강남구 역삼동 109-16번지',
    buildingName: '테스트빌딩', district: '강남구', type: 'call', content: '임대 조건 통화',
    date: '2026-12-24', userEmail: 'kim@fastfive.co.kr', userName: '김민지', createdAt: '2026-12-24T04:00:00.000Z'
  };
  mock.resetCalls();
  const a1 = await makeApi().addActivity(rec1);
  check('addActivity 첫 기록 → count 1 · attempts 1', a1.ok === true && a1.action === 'activity-add' && a1.count === 1 && a1.attempts === 1, JSON.stringify({ count: a1.count, attempts: a1.attempts }));
  const putCall = mock.calls.filter((c) => c.method === 'PATCH' && c.path.indexOf('/upload/drive/v3/files/') === 0).slice(-1)[0];
  check('활동 저장 PATCH: uploadType=media · supportsAllDrives=true · If-Match ETag',
    !!putCall && putCall.params.uploadType === 'media' && putCall.params.supportsAllDrives === 'true' && /^".+"$/.test(String(putCall.headers['If-Match'] || '')) && /^Bearer /.test(String(putCall.headers.Authorization || '')),
    putCall ? JSON.stringify({ uploadType: putCall.params.uploadType, supports: putCall.params.supportsAllDrives, ifMatch: putCall.headers['If-Match'] }) : 'no PATCH call');
  check('미디어 갱신은 PUT 이 아닌 PATCH (Drive API v3)',
    mock.calls.filter((c) => c.method === 'PUT').length === 0);
  const saved1 = JSON.parse(mock.files.get(r0.fileId).content);
  check('활동기록.json에 첫 레코드 저장', saved1.activities.length === 1 && saved1.activities[0].id === 'act_1' && saved1.activities[0].type === 'call' && saved1.activities[0].content === '임대 조건 통화' && saved1.version === 1 && !!saved1.updatedAt);

  // 두 번째 활동(제안서 — 연결 파일 포함)
  const rec2 = {
    id: 'act_2', buildingKey: '1024113220', address: '서울특별시 강남구 역삼동 109-16번지',
    buildingName: '테스트빌딩', district: '강남구', type: 'proposal', content: '제안서 발송',
    date: '2026-12-22', userEmail: 'kim@fastfive.co.kr', userName: '김민지', createdAt: '2026-12-24T04:30:00.000Z',
    proposalFile: { fileId: 'file-999', fileName: '서울시_강남구_역삼동_109-16_261224_v1.json', district: '강남구', addressLabel: '서울시 강남구 역삼동 109-16' }
  };
  mock.resetCalls();
  const a2 = await makeApi().addActivity(rec2);
  const saved2 = JSON.parse(mock.files.get(r0.fileId).content);
  check('두 번째 기록(제안서) 추가 → count 2 · 기존 기록 유지 · proposalFile 보존',
    a2.count === 2 && saved2.activities.length === 2 && saved2.activities[0].id === 'act_1' &&
    saved2.activities[1].proposalFile && saved2.activities[1].proposalFile.fileId === 'file-999' &&
    saved2.activities[1].proposalFile.fileName === rec2.proposalFile.fileName);
  const listCalls2 = mock.calls.filter((c) => c.method === 'GET' && c.path === '/files').length;
  const allCalls2 = mock.calls.length;
  check('두 번째 저장은 폴더·파일 재검색 없이(캐시) 읽기 1롤 + 저장 1롤만', listCalls2 === 0 && allCalls2 <= 3, JSON.stringify({ listCalls2, allCalls2, calls: mock.calls.map((c) => c.method + ' ' + c.path) }));

  // 같은 id 다시 추가 → 중복 없음
  const a3 = await makeApi().addActivity(rec1);
  const saved3 = JSON.parse(mock.files.get(r0.fileId).content);
  check('같은 id 재추가 → 중복 추가 없음(count 2 유지)', a3.count === 2 && saved3.activities.filter((a) => a.id === 'act_1').length === 1, String(a3.count));

  // readActivities
  const r1 = await makeApi().readActivities();
  check('readActivities → 2건 반환', r1.ok === true && r1.count === 2 && r1.data.activities.length === 2 && r1.fileId === r0.fileId);

  // id·createdAt 자동 생성
  const a4 = await makeApi().addActivity({ buildingKey: '999', type: 'note', content: '메모만', date: '2026-12-24', userEmail: 'lee@fastfive.co.kr' });
  check('id·createdAt 없으면 자동 생성', !!a4.record.id && /^act_/.test(a4.record.id) && !!a4.record.createdAt && a4.record.createdAt.indexOf('2026-12-24') === 0, JSON.stringify({ id: a4.record.id, createdAt: a4.record.createdAt }));

  // 동시 수정(412 CONFLICT) → 최신 내용 다시 읽어 재시도
  mock.conflictNext();
  const a5 = await makeApi().addActivity({ id: 'act_conflict', buildingKey: '777', type: 'meeting', content: '충돌 후 저장', date: '2026-12-23' });
  const saved5 = JSON.parse(mock.files.get(r0.fileId).content);
  check('412 CONFLICT → 최신 내용 다시 읽어 재시도 성공(attempts 2)', a5.ok === true && a5.attempts === 2 && a5.count === 4, JSON.stringify({ attempts: a5.attempts, count: a5.count }));
  check('충돌 재시도 후에도 기존 기록 모두 유지',
    saved5.activities.length === 4 && ['act_1', 'act_2', 'act_conflict'].every((id) => saved5.activities.some((a) => a.id === id)));

  // 깨진 JSON → 덮어쓰지 않고 오류
  mock.files.get(r0.fileId).content = '{broken json';
  let eBad = null;
  try { await makeApi().readActivities(); } catch (e) { eBad = e; }
  check('활동기록.json 깨진 JSON → 형식 오류 안내', !!eBad && /형식이 올바르지/.test(eBad.message || ''), eBad && eBad.message);
  let eBadAdd = null;
  try { await makeApi().addActivity({ buildingKey: '1', type: 'note', content: 'x', date: '2026-12-24' }); } catch (e) { eBadAdd = e; }
  check('깨진 파일에는 덮어쓰지 않고 오류', !!eBadAdd && /형식이 올바르지/.test(eBadAdd.message || '') && mock.files.get(r0.fileId).content === '{broken json');

  // 401 → AUTH_EXPIRED
  mock.files.get(r0.fileId).content = JSON.stringify({ version: 1, updatedAt: '', activities: [] });
  mock.failNext(401);
  let e401 = null;
  try { await makeApi().readActivities(); } catch (e) { e401 = e; }
  check('readActivities 401 → AUTH_EXPIRED', !!e401 && e401.code === 'AUTH_EXPIRED');

  // 잘못된 입력
  let eKey = null;
  try { await makeApi().addActivity({ type: 'note', content: 'x', date: '2026-12-24' }); } catch (e) { eKey = e; }
  check('addActivity buildingKey 없음 → 오류', !!eKey && /buildingKey/.test(eKey.message || ''), eKey && eKey.message);
  let eObj = null;
  try { await makeApi().addActivity(null); } catch (e) { eObj = e; }
  check('addActivity null → 오류', !!eObj);

  // 기존 파일 재사용 (영업활동/활동기록.json 이 이미 있을 때)
  const mock2 = createMockDrive();
  const actFolder2 = mock2.addFolder('영업활동', ROOT_ID);
  mock2.addFile(actFolder2, '활동기록.json', JSON.stringify({
    version: 1, updatedAt: '2026-12-23T00:00:00.000Z',
    activities: [{ id: 'old_1', buildingKey: '1', type: 'note', content: '기존', date: '2026-12-23' }]
  }));
  const rOld = await mock2.api().readActivities();
  check('기존 영업활동/활동기록.json 재사용(폴더·파일 추가 생성 없음)',
    rOld.count === 1 && rOld.data.activities[0].id === 'old_1' && mock2.folders.size === 1 && mock2.files.size === 1,
    JSON.stringify({ folders: mock2.folders.size, files: mock2.files.size, count: rOld.count }));
  const aOld = await mock2.api().addActivity({ id: 'new_1', buildingKey: '1', type: 'call', content: '추가', date: '2026-12-24' });
  check('기존 파일에 이어서 기록 추가', aOld.count === 2 && JSON.parse(mock2.files.get(rOld.fileId).content).activities.length === 2);
}

// ═══════════════════════════════════════════════════════════════
// 8. 물건관리(물건목록.json + 이미지)
// ═══════════════════════════════════════════════════════════════
{
  const mock = createMockDrive();
  const api = mock.api();
  const r0 = await api.readManagedProperties();
  check('물건목록.json 최초 생성·0건',
    r0.count === 0 && r0.data.properties.length === 0 &&
    Array.from(mock.folders.values()).some((f) => f.name === '물건관리') &&
    Array.from(mock.files.values()).some((f) => f.name === '물건목록.json'),
    JSON.stringify({ folders: mock.folders.size, files: mock.files.size, count: r0.count }));

  const rec = {
    buildingKey: '102413230', name: '강남4호점', buildingName: '테스트빌딩',
    address: '서울특별시 강남구 테헤란로 1', jibun: '서울특별시 강남구 역삼동 1번지', district: '강남구', dong: '역삼동',
    grade: 'A', workMode: '작업중', manager: '김담당', note: '메모',
    snapshot: { use: '업무시설', totArea: 1000, floorsAbove: 10 }, proposalFile: null, images: [],
    createdBy: 'kim@fastfive.co.kr', updatedBy: 'kim@fastfive.co.kr'
  };
  const s1 = await api.saveManagedProperty(rec);
  check('물건 등록 저장(+구 이름 작업중→상담중 정규화)', s1.count === 1 && !!s1.record.id && s1.data.properties[0].name === '강남4호점' && s1.data.properties[0].workMode === '상담중', JSON.stringify(s1.record).slice(0, 120));
  const id1 = s1.record.id;

  const s2 = await api.saveManagedProperty({ buildingKey: '102413230', name: '강남4호점', grade: 'B', workMode: '입점완료', updatedBy: 'kim@fastfive.co.kr',
    imageCategories: ['조감도', '평면도', '투시도'],
    images: [
      { fileId: 'img1', name: 'aero.png', category: '조감도', isCover: false },
      { fileId: 'img2', name: 'plan.png', category: '평면도', isCover: true }
    ] });
  check('같은 건물 재저장 → 수정(중복 없음)',
    s2.count === 1 && s2.record.id === id1 && s2.data.properties[0].workMode === '입점완료' && s2.data.properties[0].grade === 'B' && s2.data.properties[0].createdBy === 'kim@fastfive.co.kr',
    JSON.stringify(s2.data.properties[0]).slice(0, 160));
  check('물건 저장 시 이미지 항목·분류·대표 저장',
    s2.data.properties[0].imageCategories.join(',') === '조감도,평면도,투시도' &&
    s2.data.properties[0].images.length === 2 && s2.data.properties[0].images[0].category === '조감도' &&
    s2.data.properties[0].images[1].category === '평면도' && s2.data.properties[0].images[1].isCover === true &&
    s2.data.properties[0].images[0].isCover === false,
    JSON.stringify(s2.data.properties[0].images));

  mock.conflictNext();
  const s3 = await api.saveManagedProperty({ buildingKey: '200000001', name: '역삼2호점', address: '서울특별시 강남구 역삼동 2', district: '강남구', workMode: '설계중' });
  check('저장 중 ETag 충돌(412) → 재시도 후 반영', s3.count === 2 && s3.attempts === 2 && s3.data.properties.some((p) => p.name === '역삼2호점'), JSON.stringify({ count: s3.count, attempts: s3.attempts }));

  const r1 = await api.readManagedProperties();
  check('물건 목록 다시 읽기', r1.count === 2 && r1.data.properties.length === 2);

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5]);
  const imgBlob = new Blob([png], { type: 'image/png' });
  Object.defineProperty(imgBlob, 'name', { value: 'test.png' });
  const up = await api.uploadManagedImage(imgBlob);
  const imgFolder = Array.from(mock.folders.values()).find((f) => f.name === '이미지');
  check('이미지 업로드 → 물건관리/이미지 폴더',
    !!up.fileId && up.name === 'test.png' && up.mimeType === 'image/png' && !!imgFolder &&
    mock.files.get(up.fileId).parents[0] === imgFolder.id && mock.files.get(up.fileId).mimeType === 'image/png',
    JSON.stringify({ id: up.fileId, name: up.name, mimeType: up.mimeType }));
  const blob = await api.fetchFileBlob(up.fileId);
  const buf = Buffer.from(await blob.arrayBuffer());
  check('이미지 본문 조회(바이트 일치)', buf.equals(png), buf.length + ' bytes');

  // 가상 조감도 생성 요청 기록 — 물건관리/가상조감도요청 폴더에 새 JSON 파일
  mock.resetCalls();
  const vreq = await api.saveVirtualCoverRequest({
    buildingKey: 'proposal:서울시_강남구_논현동_66-3', name: '논현동 66-3 신축', address: '서울시 강남구 논현동 66-3',
    district: '강남구', proposalFile: { fileId: 'pf1', fileName: '서울시_강남구_논현동_66-3_261231_v1.json' },
    summary: { floorsAbove: 7, floorsBelow: 1, totArea: 1045 }, prompt: '실사형 가상 조감도 프롬프트 4:3', requestedBy: 'kim@fastfive.co.kr'
  });
  const reqFolder = Array.from(mock.folders.values()).find((f) => f.name === '가상조감도요청');
  const reqFile = vreq.fileId ? mock.files.get(vreq.fileId) : null;
  const reqBody = reqFile ? JSON.parse(reqFile.content) : {};
  check('가상 조감도 요청 저장: 물건관리/가상조감도요청 폴더·파일명·내용',
    vreq.ok === true && vreq.folderName === '물건관리/가상조감도요청' && !!reqFolder && !!reqFile &&
    reqFile.parents[0] === reqFolder.id && /^가상조감도요청_서울시_강남구_논현동_66-3_\d{6}_\d{4}\.json$/.test(vreq.fileName || '') &&
    reqBody.status === 'pending' && reqBody.buildingKey === 'proposal:서울시_강남구_논현동_66-3' && reqBody.prompt === '실사형 가상 조감도 프롬프트 4:3' &&
    reqBody.summary && reqBody.summary.totArea === 1045 && reqBody.requestedBy === 'kim@fastfive.co.kr' && !!reqBody.requestedAt,
    JSON.stringify({ ok: vreq.ok, folder: vreq.folderName, name: vreq.fileName, status: reqBody.status }));
  let vreqErr = null;
  try { await api.saveVirtualCoverRequest({ buildingKey: 'x', prompt: '   ' }); } catch (e) { vreqErr = e; }
  check('가상 조감도 요청: 프롬프트 없으면 오류', !!vreqErr && /프롬프트/.test(vreqErr.message || ''), vreqErr && vreqErr.message);

  const d1 = await api.deleteManagedProperty(id1);
  check('물건 삭제', d1.count === 1 && d1.data.properties.every((p) => p.id !== id1) && d1.data.properties[0].name === '역삼2호점', d1.count);
  let e1 = null;
  try { await api.saveManagedProperty({ name: 'x' }); } catch (e) { e1 = e; }
  check('물건 저장 buildingKey 없음 → 오류', !!e1 && /buildingKey/.test(e1.message || ''), e1 && e1.message);
  let e2 = null;
  try { await api.deleteManagedProperty(''); } catch (e) { e2 = e; }
  check('물건 삭제 id 없음 → 오류', !!e2);

  // 일괄 등록(saveManagedProperties) — 한 번의 쓰기로 여러 물건 추가 + ETag 충돌 재시도
  mock.conflictNext();
  const bulk = await api.saveManagedProperties([
    { buildingKey: 'proposal:a', name: '제안서 물건 A', address: '서울시 송파구 석촌동 286-1', district: '송파구', workMode: '작업중',
      proposalFile: { fileId: 'pf1', fileName: '서울시_송파구_석촌동_286-1_261224_v1.1.json', district: '송파구', addressLabel: '서울시 송파구 석촌동 286-1' },
      imageCategories: ['조감도', '평면도'], images: [] },
    { buildingKey: 'proposal:b', name: '제안서 물건 B', address: '서울시 강남구 역삼동 1', district: '강남구', workMode: '상담중' }
  ]);
  check('물건 일괄 등록(한 번에 추가)·작업중→상담중 정규화·제안서 연결 유지',
    bulk.added === 2 && bulk.updated === 0 && bulk.count === 3 && bulk.attempts === 2 &&
    bulk.records.length === 2 && bulk.records[0].workMode === '상담중' &&
    bulk.records[0].proposalFile && bulk.records[0].proposalFile.fileId === 'pf1' &&
    bulk.records[0].imageCategories.join(',') === '조감도,평면도' &&
    !!bulk.records[0].id && bulk.data.properties.some((p) => p.buildingKey === 'proposal:b'),
    JSON.stringify({ added: bulk.added, updated: bulk.updated, count: bulk.count, attempts: bulk.attempts }));
  const bulkUp = await api.saveManagedProperties([
    { buildingKey: 'proposal:a', name: '제안서 물건 A(수정)', grade: 'B' }
  ]);
  check('물건 일괄 등록: 같은 buildingKey 는 수정(중복 없음)',
    bulkUp.added === 0 && bulkUp.updated === 1 && bulkUp.count === 3 &&
    bulkUp.data.properties.filter((p) => p.buildingKey === 'proposal:a').length === 1 &&
    bulkUp.records[0].name === '제안서 물건 A(수정)' && bulkUp.records[0].grade === 'B',
    JSON.stringify({ added: bulkUp.added, updated: bulkUp.updated, count: bulkUp.count }));
  let eBulk = null;
  try { await api.saveManagedProperties([]); } catch (e) { eBulk = e; }
  check('물건 일괄 등록: 빈 목록 → 오류', !!eBulk);
  let e3 = false;
  try { drive.normalizeManagedData({ foo: 1 }); } catch (e) { e3 = true; }
  check('normalizeManagedData 배열·빈값·형식 오류',
    drive.normalizeManagedData([{ id: 'a' }]).properties.length === 1 && drive.normalizeManagedData(null).properties.length === 0 && drive.normalizeManagedData({ properties: [{ id: 'z' }] }).properties.length === 1 && e3);

  // 기존 데이터(category·imageCategories 없음)도 기본 항목으로 깨지지 않게 정리
  const legacy = drive.normalizeManagedData({
    properties: [{
      id: 'legacy', name: '옛 물건',
      images: [
        { fileId: 'f1', name: 'old1.png', role: 'highlight' },
        { fileId: 'f2', name: 'old2.png', role: 'extra' }
      ]
    }]
  }).properties[0];
  check('기존 물건목록(category·imageCategories 없음) → 기본 항목·대표 유지',
    legacy.imageCategories.join(',') === '조감도,평면도' &&
    legacy.images.length === 2 && legacy.images[0].category === '조감도' && legacy.images[1].category === '조감도' &&
    legacy.images[0].isCover === true && legacy.images[1].isCover === false && legacy.images[0].role === undefined,
    JSON.stringify(legacy.images));
  const mixed = drive.normalizeManagedData({
    properties: [{
      id: 'p2',
      imageCategories: ['조감도', '평면도', '투시도', '투시도', ' '],
      images: [
        { fileId: 'x1', name: 'a.png', category: '평면도' },
        { fileId: 'x2', name: 'b.png', category: '없는항목', isCover: true },
        { fileId: 'x3', name: 'c.png', category: '평면도', isCover: true },
        { fileId: '', name: 'ghost.png', category: '평면도' }
      ]
    }]
  }).properties[0];
  check('이미지 항목 목록·분류 정리(중복/빈값 제거, 없는 항목 추가, 대표 1장, fileId 없는 이미지 제외)',
    mixed.imageCategories.join(',') === '조감도,평면도,투시도,없는항목' &&
    mixed.images.length === 3 && mixed.images[1].category === '없는항목' &&
    mixed.images[1].isCover === true && mixed.images[2].isCover === false,
    JSON.stringify({ cats: mixed.imageCategories, imgs: mixed.images }));
  check('drive 기본 이미지 항목 상수 노출', drive.DEFAULT_IMAGE_CATEGORIES.join(',') === '조감도,평면도');
}

console.log('\nchecks=' + total + ' fails=' + failed);
if (failed > 0) process.exit(1);
