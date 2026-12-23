/**
 * FASTFIVE 밸류애드 사업성검토 — Google 드라이브 JSON 저장소
 * Google Apps Script 웹 앱 (새 서버 없이 웹 페이지가 드라이브의 구(區) 폴더에 있는 JSON 파일을 읽고/쓰게 함)
 *
 * ■ 저장 구조 (확정)
 *   저장 루트 폴더 ID: 1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg  (공유드라이브 0AE74UKX7RvtVUk9PVA 소속)
 *     ├─ 강남구/  강동구/  …  송파구/  중랑구/    ← 서울 25개 자치구 폴더 (이미 생성; 없는 구는 자동 생성)
 *     │     ├─ 서울시_송파구_석촌동_286-1_261223_v1.json     ← 첫 저장
 *     │     ├─ 서울시_송파구_석촌동_286-1_261223_v1.1.json   ← 같은 날 다시 저장
 *     │     └─ 서울시_송파구_석촌동_286-1_261224_v1.json     ← 다음 날은 그 날의 v1 부터
 *
 * ■ 파일명 규칙
 *   · 형식: <주소슬러그>_<YYMMDD>_v<버전>.json
 *       - 주소슬러그: 데이터의 address (비어 있으면 projectTitle). 파일명에 못 쓰는 문자 제거, 공백은 '_', 최대 60자
 *       - YYMMDD: 저장 시점의 한국 시간(Asia/Seoul) 날짜. 예 2026-12-23 → 261223
 *       - 버전: 그 구·그 슬러그·그 날짜의 첫 파일은 v1. 다시 저장하면 v1.1 → v1.2 → … 순으로 올라간다.
 *               (가장 높은 기존 버전의 major 유지, minor +1. 날짜가 바뀌면 그 날 v1 부터 다시 시작)
 *   · **기존 파일을 덮어쓰지 않는다.** 저장할 때마다 새 버전 파일을 만든다(이력은 날짜·버전 파일로 남는다).
 *   · 구 폴더: address 에서 구(예: 송파구)를 뽑아 루트 아래 같은 이름 폴더에 저장. 없으면 자동 생성. 못 찾으면 '구미지정'
 *   · 불러오기(load): 해당 구 폴더에서
 *       1) 현재 address 와 같은 슬러그의 파일이 있으면 그중 가장 최근 날짜·가장 높은 버전 파일,
 *       2) 없으면 그 구 폴더 전체에서 가장 최근 날짜·가장 높은 버전 파일.
 *     address 없이 불러오면 루트 아래 모든 구 폴더에서 가장 최근 날짜·가장 높은 버전 파일.
 *     (날짜 파일이 없으면 이전 고정 이름 fastfive_project.json 을 확인)
 *
 * ■ 준비 (1회)
 *   1) https://script.google.com → 새 프로젝트 → 이 파일 전체 붙여넣기 (파일명 Code.gs)
 *   2) 프로젝트 설정 → 스크립트 속성 에 아래를 추가
 *        TOKEN = 아무 길고 무작위한 문자열 (예: 32자 이상)
 *        (선택) ROOT_FOLDER_ID = 다른 루트 폴더를 쓸 때만. 기본은 위 1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg
 *        (선택) FALLBACK_DISTRICT = 구미지정
 *   3) 배포 → 새 배포 → 유형: 웹 앱 / 실행 계정: 나 / 액세스 권한: 모든 사용자 (Anyone)
 *      → 웹 앱 URL https://script.google.com/macros/s/…/exec 복사
 *   4) 웹 페이지 [드라이브] → 웹 앱 주소 + TOKEN 입력 → [드라이브에 저장]
 *
 * ■ API (모두 JSON 응답 { ok, ... })
 *   GET  ?action=ping&token=…&address=서울시 송파구 석촌동 286-1     연결 확인
 *   GET  ?action=info&token=…&address=…                            저장 파일 정보 (구·파일명·버전·수정 시각)
 *   GET  ?action=load&token=…&address=…                            위 규칙에 따른 최신 파일 불러오기 → { ok, data, district, fileName, version, matched, … }
 *   POST (본문 JSON) { action:'save', token, data:{…} }            data.address 의 구 폴더에 <슬러그>_<YYMMDD>_v<버전>.json 새 파일 저장
 */

var CFG = {
  // 확정된 저장 루트 (서울 25개 자치구 폴더의 상위 폴더)
  ROOT_FOLDER_ID: '1vhIitLiBKfFpWCoMYOZKYbR4Zgwhrbsg',
  FALLBACK_DISTRICT: '구미지정',
  FALLBACK_SLUG: '제목없음',
  LEGACY_FILE_NAME: 'fastfive_project.json',
  DATE_TZ: 'Asia/Seoul',
  MAX_SLUG_LENGTH: 60,
  MAX_TEXT_LENGTH: 5 * 1024 * 1024, // 5MB (JSON 글자 수)
  PROP_TOKEN: 'TOKEN',
  PROP_ROOT_ID: 'ROOT_FOLDER_ID'
};

// 서울특별시 25개 자치구 (주소 문자열에서 우선 탐색)
var SEOUL_GU = [
  '종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구', '도봉구',
  '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구', '영등포구', '동작구',
  '관악구', '서초구', '강남구', '송파구', '강동구'
];

// <슬러그>_<YYMMDD>_v<정수>[.<증가번호>].json
var VERSION_FILE_RE = /^(.+)_(\d{6})_v(\d+)(?:\.(\d+))?\.json$/i;

function doGet(e) {
  return respond_(handle_(e && e.parameter ? e.parameter : {}, null));
}

function doPost(e) {
  var payload = null;
  try {
    payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return respond_({ ok: false, error: '요청 본문이 JSON 이 아닙니다.' });
  }
  return respond_(handle_(e && e.parameter ? e.parameter : {}, payload));
}

function respond_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function handle_(query, payload) {
  try {
    var props = PropertiesService.getScriptProperties();
    var expected = props.getProperty(CFG.PROP_TOKEN);
    if (!expected) {
      throw new Error('스크립트 속성 TOKEN 이 없습니다. Apps Script 프로젝트 설정 → 스크립트 속성에 TOKEN 을 추가해 주세요.');
    }
    var given = (query && query.token) || (payload && payload.token) || '';
    if (String(given) !== String(expected)) {
      throw new Error('액세스 토큰이 올바르지 않습니다.');
    }

    var action = String((payload && payload.action) || (query && query.action) || 'ping').toLowerCase();
    var req = {
      address: (query && query.address) || (payload && payload.address) || '',
      district: (query && query.district) || ''
    };

    if (action === 'ping') return ping_(req);
    if (action === 'info') return info_(req);
    if (action === 'load' || action === 'get') return load_(req);
    if (action === 'save' || action === 'put') {
      if (!payload) throw new Error('저장은 POST + JSON 본문으로 호출해 주세요.');
      return save_(payload.data, req);
    }
    throw new Error('알 수 없는 action 입니다: ' + action);
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

// ── 구 추출·파일명 규칙 ────────────────────────────────────────
function districtOf_(address) {
  var raw = String(address || '');
  var compact = raw.replace(/\s+/g, '');
  if (!compact) return CFG.FALLBACK_DISTRICT;
  // 1) 서울 25개 자치구 이름이 주소에 있으면 그것 (공백 유무와 무관하게 정확히 찾는다)
  for (var i = 0; i < SEOUL_GU.length; i++) {
    if (compact.indexOf(SEOUL_GU[i]) >= 0) return SEOUL_GU[i];
  }
  // 2) 서울 외: 공백·숫자·끝에 붙은 '○○구' (예: 경기도 성남시 분당구 판교동)
  var m = raw.match(/([가-힣]{1,4}구)(?=\s|[0-9]|$)/);
  if (m && m[1] && m[1].length >= 2) return m[1];
  return CFG.FALLBACK_DISTRICT;
}

function cleanDistrictParam_(district) {
  var d = String(district || '').trim();
  if (!d) return '';
  if (d === CFG.FALLBACK_DISTRICT) return d;
  if (/^[가-힣]{1,6}구$/.test(d)) return d;
  return '';
}

// 주소 → 슬러그 (주소가 없으면 프로젝트명)
function slugOfData_(data) {
  var s = String((data && data.address) || '').trim();
  if (!s) s = String((data && data.projectTitle) || '').trim();
  return sanitizeSlug_(s);
}

function slugOfAddress_(address) {
  return sanitizeSlug_(String(address || '').trim());
}

function sanitizeSlug_(s) {
  s = String(s || '').trim();
  if (!s) return CFG.FALLBACK_SLUG;
  s = s.replace(/[\\\/:*?"<>|]/g, ' ').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  if (!s) s = CFG.FALLBACK_SLUG;
  if (s.length > CFG.MAX_SLUG_LENGTH) s = s.slice(0, CFG.MAX_SLUG_LENGTH).replace(/_+$/g, '');
  return s;
}

function dateStamp_(date) {
  return Utilities.formatDate(date || new Date(), CFG.DATE_TZ, 'yyMMdd');
}

function versionFileName_(slug, date, major, minor) {
  return slug + '_' + date + '_v' + major + (minor > 0 ? ('.' + minor) : '') + '.json';
}

// 파일 이름에서 슬러그·날짜·버전 파싱 (규칙에 맞지 않으면 null)
function parseVersionFile_(name) {
  var m = VERSION_FILE_RE.exec(String(name || ''));
  if (!m) return null;
  var major = parseInt(m[3], 10);
  var minor = m[4] !== undefined ? parseInt(m[4], 10) : 0;
  return {
    slug: m[1], date: m[2], major: major, minor: minor,
    version: 'v' + major + (minor > 0 ? ('.' + minor) : '')
  };
}

// 버전 파일 목록: 날짜 내림차순 → major 내림차순 → minor 내림차순 → 수정 시각 내림차순
function listVersionFiles_(folder) {
  var out = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    var p = parseVersionFile_(f.getName());
    if (!p) continue;
    out.push({
      file: f, slug: p.slug, date: p.date, major: p.major, minor: p.minor, version: p.version,
      updated: f.getLastUpdated().getTime()
    });
  }
  out.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.major !== b.major) return b.major - a.major;
    if (a.minor !== b.minor) return b.minor - a.minor;
    return b.updated - a.updated;
  });
  return out;
}

// 같은 슬러그·같은 날짜의 다음 버전 (첫 저장 v1, 다음 v1.1 → v1.2 → …)
function nextVersion_(parsedList, slug, date) {
  var top = null;
  for (var i = 0; i < parsedList.length; i++) {
    var e = parsedList[i];
    if (e.slug !== slug || e.date !== date) continue;
    if (!top || e.major > top.major || (e.major === top.major && e.minor > top.minor)) top = e;
  }
  if (!top) return { major: 1, minor: 0, version: 'v1', fileName: versionFileName_(slug, date, 1, 0) };
  var major = top.major;
  var minor = top.minor + 1;
  return { major: major, minor: minor, version: 'v' + major + '.' + minor, fileName: versionFileName_(slug, date, major, minor) };
}

// ── 드라이브 탐색 ─────────────────────────────────────────────
function rootFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(CFG.PROP_ROOT_ID) || CFG.ROOT_FOLDER_ID;
  try {
    return DriveApp.getFolderById(id);
  } catch (err) {
    throw new Error('저장 루트 폴더에 접근할 수 없습니다 (ID ' + id + '). 폴더 권한 또는 스크립트 속성 ROOT_FOLDER_ID 를 확인해 주세요.');
  }
}

function childFolder_(parent, name, create) {
  var it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  if (!create) return null;
  return parent.createFolder(name);
}

function districtFolder_(root, district, create) {
  return childFolder_(root, district, create);
}

function findFileByName_(folder, name) {
  var it = folder.getFilesByName(name);
  return it.hasNext() ? it.next() : null;
}

// 구 폴더에서 최신 항목: 같은 슬러그(주소) 우선 → 없으면 구 폴더 전체 최신
function resolveInFolder_(folder, slug) {
  var list = listVersionFiles_(folder);
  if (list.length) {
    if (slug) {
      var same = [];
      for (var i = 0; i < list.length; i++) if (list[i].slug === slug) same.push(list[i]);
      if (same.length) {
        return { file: same[0].file, slug: same[0].slug, date: same[0].date, version: same[0].version, source: 'version', matched: 'address' };
      }
    }
    return { file: list[0].file, slug: list[0].slug, date: list[0].date, version: list[0].version, source: 'version', matched: 'district' };
  }
  // 이전 고정 이름 호환
  var legacy = findFileByName_(folder, CFG.LEGACY_FILE_NAME);
  if (legacy) return { file: legacy, slug: null, date: null, version: null, source: 'legacy', matched: 'district' };
  return null;
}

// 루트 아래 모든 구 폴더에서 가장 최근 날짜·가장 높은 버전 찾기 (address 없이 불러올 때)
function resolveAcrossDistricts_(root) {
  var candidates = [];
  var folders = root.getFolders();
  while (folders.hasNext()) {
    var folder = folders.next();
    var name = folder.getName();
    if (name === '_백업') continue;
    var list = listVersionFiles_(folder);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      candidates.push({ folder: folder, district: name, file: e.file, slug: e.slug, date: e.date, major: e.major, minor: e.minor, version: e.version, updated: e.updated, source: 'version' });
    }
    if (list.length === 0) {
      var legacy = findFileByName_(folder, CFG.LEGACY_FILE_NAME);
      if (legacy) {
        candidates.push({ folder: folder, district: name, file: legacy, slug: null, date: null, major: 0, minor: 0, version: null, updated: legacy.getLastUpdated().getTime(), source: 'legacy' });
      }
    }
  }
  if (!candidates.length) return null;
  candidates.sort(function (a, b) {
    var da = a.date || '', db = b.date || '';
    if (da !== db) return da < db ? 1 : -1;
    if (a.major !== b.major) return b.major - a.major;
    if (a.minor !== b.minor) return b.minor - a.minor;
    return b.updated - a.updated;
  });
  return candidates[0];
}

// ── API 구현 ──────────────────────────────────────────────────
function ping_(req) {
  var root = rootFolder_();
  var address = String((req && req.address) || '').trim();
  var district = cleanDistrictParam_(req && req.district) || (address ? districtOf_(address) : '');
  var base = {
    ok: true, action: 'ping',
    rootFolderId: root.getId(), rootFolderName: root.getName(), rootFolderUrl: root.getUrl()
  };
  if (district) {
    var folder = districtFolder_(root, district, false);
    var hit = folder ? resolveInFolder_(folder, address ? slugOfAddress_(address) : '') : null;
    return extend_(base, {
      district: district, folderExists: !!folder,
      exists: !!hit, fileName: hit ? hit.file.getName() : null, fileUrl: hit ? hit.file.getUrl() : null,
      version: hit ? hit.version : null, updatedAt: hit ? hit.file.getLastUpdated().toISOString() : null,
      message: hit ? ('연결됨 (' + district + ' 폴더에 저장된 데이터 있음 · ' + hit.file.getName() + ')')
                   : ('연결됨 (' + district + ' 폴더에 저장된 데이터 없음)')
    });
  }
  return extend_(base, {
    district: null, folderExists: false, exists: false,
    message: '연결됨 (저장 루트 접근 OK. 불러오기는 현재 주소의 구 폴더에서 가장 최근 날짜·가장 높은 버전 파일을 읽습니다)'
  });
}

function info_(req) {
  var root = rootFolder_();
  var base = {
    ok: true, action: 'info',
    rootFolderId: root.getId(), rootFolderName: root.getName(), rootFolderUrl: root.getUrl()
  };
  var address = String((req && req.address) || '').trim();
  var district = cleanDistrictParam_(req && req.district) || (address ? districtOf_(address) : '');
  var folder = null, hit = null;
  if (district) {
    folder = districtFolder_(root, district, false);
    hit = folder ? resolveInFolder_(folder, address ? slugOfAddress_(address) : '') : null;
  } else {
    var best = resolveAcrossDistricts_(root);
    if (best) {
      district = best.district; folder = best.folder;
      hit = { file: best.file, slug: best.slug, date: best.date, version: best.version, source: best.source, matched: 'scan' };
    }
  }
  if (!hit) {
    return extend_(base, { district: district || null, folderExists: !!folder, exists: false, fileName: null, updatedAt: null });
  }
  return extend_(base, {
    district: district, folderName: district, folderUrl: folder ? folder.getUrl() : null, folderExists: !!folder,
    exists: true, fileName: hit.file.getName(), fileId: hit.file.getId(), fileUrl: hit.file.getUrl(),
    updatedAt: hit.file.getLastUpdated().toISOString(), size: hit.file.getSize(),
    date: hit.date || null, version: hit.version || null, slug: hit.slug || null, source: hit.source, matched: hit.matched
  });
}

function load_(req) {
  var root = rootFolder_();
  var address = String((req && req.address) || '').trim();
  var district = cleanDistrictParam_(req && req.district) || (address ? districtOf_(address) : '');

  if (!district) {
    // 주소 없이 불러오기 → 루트 아래 모든 구 폴더에서 가장 최근 날짜·가장 높은 버전
    var best = resolveAcrossDistricts_(root);
    if (!best) {
      return { ok: true, action: 'load', exists: false, data: null, district: null, message: '저장 루트에 저장된 JSON 데이터가 없습니다. 먼저 [드라이브에 저장]을 눌러 주세요.' };
    }
    return readLoadFrom_(best.file, best.district, best, true);
  }

  var folder = districtFolder_(root, district, false);
  if (!folder) {
    return { ok: true, action: 'load', exists: false, data: null, district: district, message: "'" + district + "' 폴더에 저장된 데이터가 없습니다. 먼저 [드라이브에 저장]을 눌러 주세요." };
  }
  var hit = resolveInFolder_(folder, address ? slugOfAddress_(address) : '');
  if (!hit) {
    return { ok: true, action: 'load', exists: false, data: null, district: district, message: "'" + district + "' 폴더에 저장된 데이터가 없습니다. 먼저 [드라이브에 저장]을 눌러 주세요." };
  }
  return readLoadFrom_(hit.file, district, hit, false);
}

function readLoadFrom_(file, district, meta, scanned) {
  var text = file.getBlob().getDataAsString('UTF-8');
  var data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error('드라이브 파일의 JSON 형식이 올바르지 않습니다 (' + file.getName() + '): ' + err);
  }
  return {
    ok: true, action: 'load', exists: true, data: data,
    district: district, folderName: district,
    fileName: file.getName(), fileId: file.getId(), fileUrl: file.getUrl(),
    updatedAt: file.getLastUpdated().toISOString(), size: text.length,
    date: meta.date || null, version: meta.version || null, slug: meta.slug || null,
    source: meta.source || 'version', matched: scanned ? 'scan' : (meta.matched || 'district')
  };
}

function save_(data, req) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('data 는 JSON 객체여야 합니다.');
  }
  var text = JSON.stringify(data, null, 2);
  if (text.length > CFG.MAX_TEXT_LENGTH) {
    throw new Error('데이터가 너무 큽니다 (' + text.length + '자). 위치도 이미지 등 큰 값은 저장 대상에서 빼고 다시 시도해 주세요.');
  }

  var address = (data.address !== undefined && data.address !== null) ? String(data.address) : '';
  var district = districtOf_(address);
  var root = rootFolder_();
  var folder = districtFolder_(root, district, true); // 없으면 자동 생성
  var slug = slugOfData_(data);
  var date = dateStamp_(new Date());
  var parsed = listVersionFiles_(folder);
  var next = nextVersion_(parsed, slug, date);

  // 안전장치: 같은 이름의 파일이 이미 있으면 버전을 더 올린다 (덮어쓰지 않는다)
  var tries = 0;
  while (findFileByName_(folder, next.fileName) && tries < 50) {
    parsed.push({ slug: slug, date: date, major: next.major, minor: next.minor });
    next = nextVersion_(parsed, slug, date);
    tries++;
  }

  var file = folder.createFile(next.fileName, text, 'application/json');
  try { file.setDescription('FASTFIVE 밸류애드 사업성검토 JSON (' + district + ' · ' + date + ' · ' + next.version + ')'); } catch (e) {}

  return {
    ok: true,
    action: 'save',
    district: district,
    folderName: district,
    folderId: folder.getId(),
    folderUrl: folder.getUrl(),
    fileName: next.fileName,
    fileId: file.getId(),
    fileUrl: file.getUrl(),
    updatedAt: file.getLastUpdated().toISOString(),
    size: text.length,
    date: date,
    version: next.version,
    slug: slug,
    created: true,
    overwritten: false,
    message: district + ' / ' + next.fileName + ' (새 버전 ' + next.version + ') 으로 저장했습니다.'
  };
}

function extend_(base, extra) {
  var out = {};
  var k;
  for (k in base) out[k] = base[k];
  for (k in extra) out[k] = extra[k];
  return out;
}
