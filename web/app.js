/* Generated from web/src/app.jsx by tools/build-app.mjs. 직접 수정하지 말고 src/app.jsx 를 고친 뒤 빌드하세요. */
const {
  useState,
  useMemo,
  useEffect,
  useRef
} = React;
const {
  ResponsiveContainer,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  Line,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  ComposedChart
} = window.Recharts || {};

// 로고 이미지는 web/img/ 에서 부팅 시 내려받아 data URI 로 준비한다 (bootstrap 참고)
let DEFAULT_LOGO_DATA_URI = '';
let DEFAULT_LOGO_PATH = '';
let WHITE_LOGO_DATA_URI = '';
const {
  SQM_TO_PYUNG,
  getFloorLevel,
  sortFloorsList,
  roundManwon,
  COST_UNIT,
  computeAltMetrics
} = window.FastFiveCalc;

// 기본값(data.json) — mount 전에 bootstrap 이 채운다
let DEFAULTS = {};
let INITIAL_ALTS = [];
const defaultSite = () => {
  const d = DEFAULTS || {};
  return {
    projectTitle: typeof d.projectTitle === 'string' ? d.projectTitle : '석촌역 신축 및 패스트파이브 입점 프로젝트',
    address: typeof d.address === 'string' ? d.address : '서울시 송파구 석촌동 286-1',
    zoning: Array.isArray(d.zoning) ? d.zoning : typeof d.zoning === 'string' ? [d.zoning] : ['제2종일반주거지역', '준주거지역'],
    legalBcr: d.legalBcr !== undefined ? d.legalBcr : 60,
    legalFar: d.legalFar !== undefined ? d.legalFar : 250,
    isDistrictPlan: d.isDistrictPlan !== undefined ? !!d.isDistrictPlan : false,
    districtPlanNote: typeof d.districtPlanNote === 'string' ? d.districtPlanNote : '',
    landAreaSqm: d.landAreaSqm !== undefined ? d.landAreaSqm : 434.80
  };
};

// Google 드라이브 직접 저장 설정(Google OAuth 클라이언트 ID) — 이 브라우저 localStorage 에만 저장
const DRIVE_CFG_STORE = 'fastfive_drive_cfg';
const DRIVE_AUTH_STORE = 'fastfive_drive_auth';
const readDriveCfg = () => {
  try {
    const raw = localStorage.getItem(DRIVE_CFG_STORE);
    const o = raw ? JSON.parse(raw) : null;
    return {
      clientId: o && typeof o.clientId === 'string' ? o.clientId : ''
    };
  } catch (e) {
    return {
      clientId: ''
    };
  }
};
const writeDriveCfg = cfg => {
  try {
    localStorage.setItem(DRIVE_CFG_STORE, JSON.stringify({
      clientId: cfg && cfg.clientId || ''
    }));
  } catch (e) {}
};
// 액세스 토큰·이메일은 이 탭(sessionStorage)에만 보관한다. 탭을 닫으면 사라진다.
const readDriveAuth = () => {
  try {
    const raw = sessionStorage.getItem(DRIVE_AUTH_STORE);
    const o = raw ? JSON.parse(raw) : null;
    if (!o || typeof o.accessToken !== 'string' || !o.accessToken) return null;
    return {
      accessToken: o.accessToken,
      email: typeof o.email === 'string' ? o.email : '',
      expiresAt: Number(o.expiresAt) || 0
    };
  } catch (e) {
    return null;
  }
};
const writeDriveAuth = auth => {
  try {
    if (auth && auth.accessToken) sessionStorage.setItem(DRIVE_AUTH_STORE, JSON.stringify({
      accessToken: auth.accessToken,
      email: auth.email || '',
      expiresAt: auth.expiresAt || 0
    }));else sessionStorage.removeItem(DRIVE_AUTH_STORE);
  } catch (e) {}
};

// 위치도 이미지 비율 자동 맞춤 — 업로드한 이미지의 원본 크기를 읽어 정사각형 슬롯 안에 잘리거나 늘어나지 않게 맞춘다
const loadImageNaturalSize = src => new Promise(resolve => {
  try {
    const img = new Image();
    img.onload = () => resolve({
      w: img.naturalWidth || img.width || 0,
      h: img.naturalHeight || img.height || 0
    });
    img.onerror = () => resolve(null);
    img.src = src;
  } catch (e) {
    resolve(null);
  }
});
const squareImageFit = (boxX, boxY, boxSize, dims) => {
  const r = dims && dims.w > 0 && dims.h > 0 ? dims.w / dims.h : 1;
  const w = r >= 1 ? boxSize : boxSize * r;
  const h = r >= 1 ? boxSize / r : boxSize;
  return {
    x: Number((boxX + (boxSize - w) / 2).toFixed(3)),
    y: Number((boxY + (boxSize - h) / 2).toFixed(3)),
    w: Number(w.toFixed(3)),
    h: Number(h.toFixed(3))
  };
};
const Icon = ({
  name,
  size = 18,
  className = ""
}) => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = '';
    const iconPascal = String(name || '').split('-').filter(Boolean).map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('');
    const iconDef = window.lucide && window.lucide.icons ? window.lucide.icons[name] || window.lucide.icons[iconPascal] : null;
    if (window.lucide && typeof window.lucide.createElement === 'function' && iconDef) {
      try {
        const svgEl = window.lucide.createElement(iconDef);
        svgEl.setAttribute('width', String(size));
        svgEl.setAttribute('height', String(size));
        if (className) {
          className.split(' ').filter(Boolean).forEach(cls => svgEl.classList.add(cls));
        }
        el.appendChild(svgEl);
      } catch (e) {}
    }
  }, [name, size, className]);
  return /*#__PURE__*/React.createElement("span", {
    ref: ref,
    style: {
      width: size,
      height: size
    },
    className: "inline-flex justify-center items-center shrink-0"
  });
};
const NumberInput = ({
  value,
  onChange,
  className,
  placeholder,
  isFloat = false,
  disabled = false,
  snapManwon = false
}) => {
  const [str, setStr] = useState(value !== undefined && value !== null && value !== 0 ? value.toString() : '');
  useEffect(() => {
    const numStr = parseFloat(str.replace(/,/g, ''));
    if (numStr !== value && !(isNaN(numStr) && value === 0)) {
      setStr(value !== undefined && value !== null && value !== 0 ? value.toString() : '');
    }
  }, [value]);
  const handleChange = e => {
    let raw = e.target.value.replace(/[^0-9.]/g, '');
    if (!isFloat) raw = raw.replace(/\./g, '');
    const parts = raw.split('.');
    if (parts.length > 2) raw = parts[0] + '.' + parts.slice(1).join('');
    setStr(raw);
    const num = parseFloat(raw);
    onChange(isNaN(num) ? 0 : num);
  };
  let displayVal = str;
  if (str) {
    const parts = str.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    displayVal = parts.join('.');
  }
  const handleBlur = () => {
    if (!snapManwon) return;
    const num = parseFloat(String(str).replace(/,/g, '')) || 0;
    const snapped = Math.round(num / 10000) * 10000;
    if (snapped !== value) onChange(snapped);
    setStr(snapped ? snapped.toString() : '');
  };
  return /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: displayVal,
    onChange: handleChange,
    onBlur: handleBlur,
    disabled: disabled,
    className: className,
    placeholder: placeholder || '0'
  });
};
const ToggleSwitch = ({
  checked,
  onChange,
  size = 'md'
}) => /*#__PURE__*/React.createElement("button", {
  type: "button",
  role: "switch",
  "aria-checked": checked,
  onClick: e => {
    e.stopPropagation();
    onChange(!checked);
  },
  className: "inline-flex items-center gap-1.5 focus:outline-none group shrink-0"
}, /*#__PURE__*/React.createElement("span", {
  className: `text-[10px] font-extrabold tabular-nums ${checked ? 'text-fastfive-main' : 'text-slate-400'}`
}, checked ? 'ON' : 'OFF'), /*#__PURE__*/React.createElement("span", {
  className: `relative inline-flex ${size === 'sm' ? 'h-4 w-7' : 'h-5 w-9'} shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${checked ? 'bg-fastfive-main' : 'bg-slate-300'}`
}, /*#__PURE__*/React.createElement("span", {
  className: `pointer-events-none inline-block ${size === 'sm' ? 'h-3 w-3' : 'h-4 w-4'} transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${checked ? size === 'sm' ? 'translate-x-3' : 'translate-x-4' : 'translate-x-0'}`
})));
const ZONING_OPTIONS = ['제1종일반주거지역', '제2종일반주거지역', '제3종일반주거지역', '준주거지역', '준공업지역', '일반상업지역', '근린상업지역'];

/* ==========================================================================
   주소 → 대지정보 자동조회 (도로명주소 API + VWorld 국가공간정보 API)
   - 인증키는 이 브라우저의 localStorage 에만 저장되며 외부로 전송되지 않습니다.
   ========================================================================== */
// 대시보드 파트별 입력 내비게이션
const DASH_PARTS = [{
  key: 'basic',
  no: 1,
  label: '대지·기본'
}, {
  key: 'compare',
  no: 2,
  label: '대안 비교'
}, {
  key: 'arch',
  no: 3,
  label: '건축개요·기간'
}, {
  key: 'floor',
  no: 4,
  label: '층별 현황'
}, {
  key: 'cost',
  no: 5,
  label: '사업비·자금조달'
}, {
  key: 'rev',
  no: 6,
  label: '임대·매각·의견'
}];
const SITE_KEY_STORE = 'fastfive_site_api_keys';
const SAMPLE_PNU = '1168010100108310036'; // 서울 강남구 역삼동 831-36 (연결 테스트용)

// 파일에 내장되는 기본 키 — 브라우저에 저장된 값이 있으면 그 값이 우선합니다.
const EMBEDDED_SITE_API_KEYS = {
  juso: 'U01TX0FVVEgyMDI2MTIwODE2NTkyMTEyMTU0NDk=',
  vworld: '1E83E16F-1400-4A93-8F73-040BF324E131',
  bldg: 'b9572773f36d98034022452bcc6607c890cdb42f88aa6163b5a20a3144b9e528'
};
const readSiteApiKeys = () => {
  let stored = {};
  try {
    const raw = localStorage.getItem(SITE_KEY_STORE);
    stored = raw ? JSON.parse(raw) || {} : {};
  } catch (e) {
    stored = {};
  }
  return {
    juso: String(stored.juso || '').trim() || EMBEDDED_SITE_API_KEYS.juso,
    vworld: String(stored.vworld || '').trim() || EMBEDDED_SITE_API_KEYS.vworld,
    bldg: String(stored.bldg || '').trim() || (EMBEDDED_SITE_API_KEYS.bldg && EMBEDDED_SITE_API_KEYS.bldg !== '__BLDG_API_KEY__' ? EMBEDDED_SITE_API_KEYS.bldg : '')
  };
};
const writeSiteApiKeys = keys => {
  try {
    localStorage.setItem(SITE_KEY_STORE, JSON.stringify(keys || {}));
  } catch (e) {}
};
const fmtSqm = n => new Intl.NumberFormat('ko-KR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
}).format(Number(n) || 0);

/* ---- 브라우저 직접 호출이 막히는 API를 위한 JSONP / 이미지 로더 ---- */
let __jsonpSeq = 0;
const jsonpRequest = (url, timeoutMs) => new Promise((resolve, reject) => {
  const cbName = '__vworldCb' + ++__jsonpSeq + '_' + String(Date.now()).slice(-6);
  const script = document.createElement('script');
  let settled = false;
  const cleanup = () => {
    try {
      if (script.parentNode) script.parentNode.removeChild(script);
    } catch (e) {}
    try {
      delete window[cbName];
    } catch (e) {
      window[cbName] = undefined;
    }
  };
  const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    cleanup();
    reject(new Error('TIMEOUT'));
  }, timeoutMs || 20000);
  window[cbName] = data => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    cleanup();
    resolve(data);
  };
  script.onerror = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    cleanup();
    reject(new Error('NETWORK'));
  };
  script.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'callback=' + cbName;
  document.head.appendChild(script);
});
const jusoSearchUrl = (keyword, key) => 'https://business.juso.go.kr/addrlink/addrLinkApi.do?confmKey=' + encodeURIComponent(key || '') + '&currentPage=1&countPerPage=10&keyword=' + encodeURIComponent(keyword || '') + '&resultType=json';
const padNum4 = v => String(v == null ? '0' : v).replace(/[^0-9]/g, '').padStart(4, '0').slice(-4);

// 법정동코드(10) + 산여부(1: 1=일반, 2=산) + 본번(4) + 부번(4) = PNU 19자리
const pnuFromJuso = juso => {
  const admCd = String(juso && juso.admCd || '').trim();
  if (admCd.length < 10) return '';
  const mt = String(juso.mtYn) === '1' ? '2' : '1';
  return admCd.padStart(10, '0') + mt + padNum4(juso.lnbrMnnm) + padNum4(juso.lnbrSlno);
};
const requestJuso = async (keyword, key) => {
  if (!key) throw new Error('도로명주소 승인키가 없습니다.');
  const res = await fetch(jusoSearchUrl(keyword, key));
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    data = null;
  }
  if (!data) throw new Error('도로명주소 API 응답을 읽지 못했습니다. 승인키를 확인해 주세요.');
  const common = data.results && data.results.common || {};
  if (String(common.errorCode == null ? '0' : common.errorCode) !== '0') {
    throw new Error((common.errorMessage || '도로명주소 API 오류') + ' (코드 ' + common.errorCode + ')');
  }
  return data.results && data.results.juso || [];
};
const vworldNedUrl = (path, params, key) => {
  const q = Object.keys(params || {}).map(k => k + '=' + encodeURIComponent(params[k])).join('&');
  return 'https://api.vworld.kr/ned/data/' + path + '?format=json&key=' + encodeURIComponent(key || '') + (q ? '&' + q : '');
};
const flattenObject = (obj, out, depth) => {
  const acc = out || {};
  const d = depth || 0;
  if (!obj || typeof obj !== 'object' || d > 8) return acc;
  Object.keys(obj).forEach(k => {
    const v = obj[k];
    if (v === null || v === undefined) return;
    const lk = String(k).toLowerCase();
    if (typeof v === 'object') flattenObject(v, acc, d + 1);else if (!(lk in acc)) acc[lk] = v;
  });
  return acc;
};
const collectRecords = (node, test, acc, depth) => {
  const out = acc || [];
  const d = depth || 0;
  if (!node || typeof node !== 'object' || d > 8) return out;
  if (Array.isArray(node)) {
    node.forEach(n => collectRecords(n, test, out, d + 1));
    return out;
  }
  try {
    if (test(node)) out.push(node);
  } catch (e) {}
  Object.keys(node).forEach(k => {
    const v = node[k];
    if (v && typeof v === 'object') collectRecords(v, test, out, d + 1);
  });
  return out;
};
const xmlFieldMap = text => {
  try {
    const doc = new DOMParser().parseFromString(text, 'text/xml');
    if (!doc || doc.getElementsByTagName('parsererror').length) return null;
    const map = {};
    const walk = el => {
      Array.prototype.forEach.call(el.children || [], ch => {
        if (ch.children && ch.children.length) walk(ch);
        const k = String(ch.tagName || '').toLowerCase();
        if (!k || k === 'parsererror') return;
        if (!(k in map)) map[k] = (ch.textContent || '').trim();
      });
    };
    if (doc.documentElement) walk(doc.documentElement);
    return map;
  } catch (e) {
    return null;
  }
};
const pickField = (map, candidates) => {
  if (!map) return '';
  for (let i = 0; i < candidates.length; i += 1) {
    const v = map[String(candidates[i]).toLowerCase()];
    if (v != null && String(v).trim() !== '') return String(v).trim();
  }
  return '';
};
const parseVworldPayload = (text, requiredKeys) => {
  if (!text) return null;
  let json = null;
  if (typeof text === 'object') json = text;else {
    try {
      json = JSON.parse(text);
    } catch (e) {
      json = null;
    }
  }
  if (json && json.error) {
    const err = json.error;
    throw new Error('VWorld: ' + (err.message || err.text || JSON.stringify(err)).toString().slice(0, 140));
  }
  if (json) {
    const wanted = (requiredKeys || []).map(k => String(k).toLowerCase());
    const recs = collectRecords(json, o => Object.keys(o).some(k => wanted.indexOf(String(k).toLowerCase()) >= 0));
    if (recs.length) return flattenObject(recs[0]);
  }
  const map = typeof text === 'string' ? xmlFieldMap(text) : null;
  if (map) {
    const hasField = (requiredKeys || []).some(k => map[String(k).toLowerCase()] != null);
    if (hasField) return map;
    const errMsg = map.message || map.errmsg || map.errormessage || map.code;
    if (errMsg) throw new Error('VWorld: ' + String(errMsg).slice(0, 140));
  }
  return null;
};

// PNU 한 건으로 대지면적·용도지역·지구단위계획구역·공시지가 조회
const lookupParcel = async (pnu, key) => {
  if (!key) throw new Error('VWorld 인증키가 없습니다.');
  const charUrl = vworldNedUrl('getLandCharacteristics', {
    pnu: pnu,
    numOfRows: 10,
    pageNo: 1
  }, key);
  let charText = null;
  try {
    charText = await jsonpRequest(charUrl);
  } catch (e) {
    charText = await (await fetch(charUrl)).text();
  }
  const rec = parseVworldPayload(charText, ['lndpclAr', 'lndcgrCodeNm', 'prposArea1Nm']);
  if (!rec) throw new Error('VWorld 응답에 토지특성 정보가 없습니다. 인증키 또는 PNU를 확인해 주세요.');
  const area = Number(String(pickField(rec, ['lndpclAr'])).replace(/[^0-9.]/g, '')) || 0;
  const zoning = [pickField(rec, ['prposArea1Nm']), pickField(rec, ['prposArea2Nm'])].filter(Boolean);
  const jimok = pickField(rec, ['lndcgrCodeNm']);
  const price = pickField(rec, ['pblntfPclnd']);
  const stdr = pickField(rec, ['lastUpdtDt', 'stdrYear']);
  let district = [];
  try {
    const useUrl = vworldNedUrl('getLandUseAttr', {
      pnu: pnu,
      numOfRows: 100,
      pageNo: 1
    }, key);
    let useText = null;
    try {
      useText = JSON.stringify(await jsonpRequest(useUrl));
    } catch (e) {
      useText = await (await fetch(useUrl)).text();
    }
    const names = [];
    let json = null;
    try {
      json = JSON.parse(useText);
    } catch (e) {
      json = null;
    }
    if (json) {
      collectRecords(json, o => Object.keys(o).some(k => /prposareadstrccodenm/i.test(k))).forEach(r => {
        Object.keys(r).forEach(k => {
          if (/prposareadstrccodenm/i.test(k) && typeof r[k] === 'string') names.push(r[k].trim());
        });
      });
    } else {
      (useText.match(/>([^<>]*(?:지역|지구|구역)[^<>]*)</g) || []).forEach(t => names.push(t.replace(/[<>]/g, '').trim()));
    }
    const uniq = names.filter((n, i) => n && names.indexOf(n) === i);
    district = uniq.filter(n => n.indexOf('지구단위') >= 0);
    if (!district.length && /지구단위계획구역/.test(useText)) district = ['지구단위계획구역'];
  } catch (e) {
    district = [];
  }
  return {
    pnu: pnu,
    area: area,
    zoning: zoning,
    jimok: jimok,
    price: price,
    stdr: stdr,
    district: district
  };
};

// 건축HUB 건축물대장(표제부 getBrTitleInfo) — 같은 지번의 기존 건물 연면적·층수·사용승인일 조회
// 인증키는 공공데이터포털(data.go.kr) 건축HUB 건축물대장정보 서비스 활용신청 키 (선택)
const lookupExistingBuilding = async (pnu, key) => {
  if (!key) return null;
  const p = String(pnu || '');
  if (p.length < 19) throw new Error('PNU가 올바르지 않습니다.');
  const sigunguCd = p.slice(0, 5);
  const bjdongCd = p.slice(5, 10);
  const platGbCd = p.charAt(10) === '2' ? '1' : '0';
  const bun = p.slice(11, 15);
  const ji = p.slice(15, 19);
  const keyParam = String(key).indexOf('%') >= 0 ? String(key) : encodeURIComponent(String(key));
  const url = 'https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo' + '?serviceKey=' + keyParam + '&sigunguCd=' + sigunguCd + '&bjdongCd=' + bjdongCd + '&platGbCd=' + platGbCd + '&bun=' + bun + '&ji=' + ji + '&numOfRows=100&pageNo=1&_type=json';
  // 공공데이터포털 게이트웨이가 간헐적으로 SERVICETIMEOUT_ERROR(코드 05)를 돌려주므로 몇 번 재시도한다
  const fetchBldgJson = async u => {
    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const res = await fetch(u);
        const txt = await res.text();
        let json = null;
        try {
          json = JSON.parse(txt);
        } catch (e) {
          json = null;
        }
        if (json && json.response) return json;
        const gwMsg = json && json.OpenAPI_ServiceResponse && json.OpenAPI_ServiceResponse.cmmMsgHeader ? json.OpenAPI_ServiceResponse.cmmMsgHeader.returnAuthMsg || json.OpenAPI_ServiceResponse.cmmMsgHeader.errMsg || '' : '';
        lastErr = new Error(gwMsg ? '공공데이터포털 응답 오류: ' + gwMsg : '건축물대장 응답을 읽지 못했습니다. 인증키를 확인해 주세요.');
        if (!gwMsg) break;
      } catch (e) {
        lastErr = e;
      }
      await new Promise(resolve => setTimeout(resolve, 700 * (attempt + 1)));
    }
    throw lastErr || new Error('건축물대장 조회에 실패했습니다.');
  };
  const data = await fetchBldgJson(url);
  const head = data.response.header || {};
  const code = String(head.resultCode == null ? '00' : head.resultCode);
  if (code !== '00' && code !== '0') throw new Error((head.resultMsg || '건축물대장 조회 오류') + ' (코드 ' + code + ')');
  const rawItems = data.response.body && data.response.body.items && data.response.body.items.item || [];
  const items = (Array.isArray(rawItems) ? rawItems : [rawItems]).filter(it => it && Number(it.totArea) > 0);
  if (!items.length) return {
    found: false
  };
  const totAreaSqm = Math.round(items.reduce((s, it) => s + (Number(it.totArea) || 0), 0) * 100) / 100;
  const main = items.slice().sort((a, b) => (Number(b.totArea) || 0) - (Number(a.totArea) || 0))[0];
  const grndCnt = Number(main.grndFlrCnt) || 0;
  const ugrndCnt = Number(main.ugrndFlrCnt) || 0;

  // 지상층 면적 — 층별개요(getBrFlrOulnInfo)에서 지하가 아닌 층 area 합계를 우선 사용
  let aboveAreaSqm = 0;
  let aboveBasis = '';
  try {
    const flrUrl = 'https://apis.data.go.kr/1613000/BldRgstHubService/getBrFlrOulnInfo' + '?serviceKey=' + keyParam + '&sigunguCd=' + sigunguCd + '&bjdongCd=' + bjdongCd + '&platGbCd=' + platGbCd + '&bun=' + bun + '&ji=' + ji + '&numOfRows=300&pageNo=1&_type=json';
    let fdata = null;
    try {
      fdata = await fetchBldgJson(flrUrl);
    } catch (e) {
      fdata = null;
    }
    const fraw = fdata && fdata.response && fdata.response.body && fdata.response.body.items && fdata.response.body.items.item;
    const fitems = fraw ? Array.isArray(fraw) ? fraw : [fraw] : [];
    let sumAbove = 0;
    fitems.forEach(it => {
      if (!it || typeof it !== 'object') return;
      const keys = Object.keys(it);
      const pick = re => {
        const k = keys.find(kk => re.test(kk));
        return k ? it[k] : null;
      };
      const areaRaw = pick(/^area$/i) != null ? it.area : pick(/area/i);
      const areaVal = Number(String(areaRaw == null ? '' : areaRaw).replace(/[^0-9.\-]/g, ''));
      if (!(areaVal > 0)) return;
      const flrName = String(pick(/^flrNoNm$/i) || pick(/flr.*nm/i) || pick(/flrNo$/i) || '');
      const flrNum = Number(String(pick(/^flrNo$/i) || '').replace(/[^0-9.\-]/g, ''));
      const gbn = String(pick(/gbn/i) || '');
      const isBelow = /지하/.test(flrName) || /지하/.test(gbn) || isFinite(flrNum) && flrNum < 0 || /^b/i.test(flrName.trim());
      if (!isBelow) sumAbove += areaVal;
    });
    if (sumAbove > 0 && sumAbove <= totAreaSqm * 1.3) {
      aboveAreaSqm = Math.round(sumAbove * 100) / 100;
      aboveBasis = '층별개요';
    }
  } catch (e) {}
  if (!aboveAreaSqm) {
    if (!(ugrndCnt > 0)) {
      aboveAreaSqm = totAreaSqm;
      aboveBasis = '지하층 없음(연면적)';
    } else if (grndCnt > 0) {
      aboveAreaSqm = Math.round(totAreaSqm * (grndCnt / (grndCnt + ugrndCnt)) * 100) / 100;
      aboveBasis = '층수 비례 추정';
    }
  }
  return {
    found: true,
    count: items.length,
    totAreaSqm: totAreaSqm,
    aboveAreaSqm: aboveAreaSqm,
    aboveBasis: aboveBasis,
    grndFlrCnt: grndCnt,
    ugrndFlrCnt: ugrndCnt,
    useAprDay: String(main.useAprDay || ''),
    bldNm: String(main.bldNm || ''),
    mainPurps: String(main.mainPurpsCdNm || ''),
    platArea: Number(main.platArea) || 0
  };
};

/* ============================================================
   3D 매스 — 외부 라이브러리 없이 직접 투영
    · 화면: 원근 투영 + 마우스 드래그(요우, 약한 피치)
    · 장표 캡처: 정투영 고정 카메라(수평 35° · 앙각 22°, 세로선 수직 유지)
    · 축척(px/m) 하나로 도로 띠·건물·1.7m 사람·10m 막대를 함께 그린다
   ============================================================ */
const MASS_D2R = Math.PI / 180;
const MASS_CAM_CAPTURE = {
  az: 35,
  el: 22
};
const MASS_CANVAS = {
  w: 1340,
  h: 800
};
const MASS_REGION = {
  mass: {
    x: 14,
    y: 62,
    w: 736,
    h: 690
  },
  strip: {
    x: 766,
    y: 62,
    w: 558,
    h: 690
  }
};
const MASS_C = {
  front: '#E9F1EC',
  side: '#CFDFD5',
  top: '#F6FAF7',
  ground: '#FAFBFA',
  road: '#E4EBE6',
  edge: '#10543D',
  ink: '#2F3E37',
  sub: '#6B7A74',
  dim: '#8B9993'
};
const MASS_FONT = 'Pretendard, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
const massFmt = (v, d) => {
  const n = Number(v) || 0;
  const dec = d === undefined ? 1 : d;
  const p = Math.pow(10, dec);
  const r = Math.round(n * p) / p;
  return r.toLocaleString('ko-KR', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec
  });
};
const massNum = (v, d) => {
  const n = Number(v);
  const p = Math.pow(10, d === undefined ? 1 : d);
  const r = isFinite(n) ? Math.round(n * p) / p : 0;
  return String(r);
};

// 층명에서 층수(정렬 키) 추출 — 1층, 1층(주차) 등 동일 층은 묶어서 합산
const massFloorLevel = name => {
  const str = (name || '').replace(/\s/g, '').toLowerCase();
  const match = str.match(/\d+/);
  const num = match ? parseInt(match[0], 10) : 0;
  if (str.includes('지하') || str.includes('b')) return -num;
  if (str.includes('옥상') || str.includes('루프탑') || str.includes('탑')) return 1000 + num;
  return num;
};

// 도로 접촉 면 — 'S'(전면) 'N'(후면) 'E'(우측) 'W'(좌측). 비면 기본값 전면.
const MASS_ROAD_SIDES = ['S', 'N', 'E', 'W'];
const MASS_ROAD_SIDE_NAMES = {
  S: '전면',
  N: '후면',
  E: '우측',
  W: '좌측'
};
const massNormalizeSides = sides => {
  const list = Array.isArray(sides) ? sides : typeof sides === 'string' ? sides.split(',') : [];
  const uniq = MASS_ROAD_SIDES.filter(s => list.indexOf(s) >= 0);
  return uniq.length ? uniq : ['S'];
};
const massRoadWidthOf = (g, side) => {
  const rws = g.roadWidths || {};
  const v = Number(rws[side]);
  return isFinite(v) && v > 0 ? v : Number(g.roadW) || 0.5;
};
// 도로 띠와 여유(pad)까지 넣은 평면 범위
const massExtentBox = (g, pad) => {
  const p = Number(pad) || 0;
  const rs = g.roadSides || ['S'];
  return {
    x0: (rs.indexOf('W') >= 0 ? -massRoadWidthOf(g, 'W') : 0) - p,
    x1: g.frontW + (rs.indexOf('E') >= 0 ? massRoadWidthOf(g, 'E') : 0) + p,
    y0: (rs.indexOf('S') >= 0 ? -massRoadWidthOf(g, 'S') : 0) - p,
    y1: g.depth + (rs.indexOf('N') >= 0 ? massRoadWidthOf(g, 'N') : 0) + p
  };
};
// 도로 접촉 면 요약 — "전면 6m · 우측 8m"
const massRoadSummary = g => {
  const rs = g && g.roadSides || ['S'];
  return rs.map(s => (MASS_ROAD_SIDE_NAMES[s] || s) + ' ' + massFmt(massRoadWidthOf(g, s), 0) + 'm').join(' · ');
};

// 건물 = 지상 각 층별 바닥면적(areaSqm) ÷ 전면길이(frontW) 로 개별 블록을 적층
const massGeom = o => {
  const q = o || {};
  const roadW = Math.max(0.5, Number(q.roadW) || 0);
  const roadSides = massNormalizeSides(q.roadSides);
  // 면별 도로 폭 — q.roadWidths = { S, N, E, W }, 없으면 roadW 공통
  const rawRoadWidths = q.roadWidths && typeof q.roadWidths === 'object' ? q.roadWidths : {};
  const roadWidths = {};
  MASS_ROAD_SIDES.forEach(s => {
    const w = Number(rawRoadWidths[s]);
    roadWidths[s] = Math.max(0.5, isFinite(w) && w > 0 ? w : roadW);
  });
  const primarySide = roadSides.indexOf('S') >= 0 ? 'S' : roadSides[0];
  const primaryRoadW = roadWidths[primarySide] || roadW;
  const area = Math.max(0, Number(q.area) || 0);
  const floorH = Math.max(2, Number(q.floorH) || 3.3);
  const rawFloorList = Array.isArray(q.floorList) ? q.floorList.filter(f => f && f.isAboveGround) : [];

  // 지상층을 층수 오름차순(1층 → 최상층)으로 정리하고, 같은 층 번호(예: 1층 + 1층(주차))는 면적 합산
  let grouped = [];
  if (rawFloorList.length > 0) {
    const byKey = new Map();
    rawFloorList.forEach((f, idx) => {
      const lv = massFloorLevel(f.name);
      const key = lv > 0 ? 'lv_' + lv : 'raw_' + idx;
      const a = Math.max(0, Number(f.areaSqm) || 0);
      const nm = String(f.name || '').trim() || idx + 1 + '층';
      if (!byKey.has(key)) {
        byKey.set(key, {
          level: lv > 0 ? lv : idx + 1,
          name: nm,
          areaSqm: a
        });
      } else {
        const cur = byKey.get(key);
        cur.areaSqm += a;
        if (nm.length > 0 && nm.length < cur.name.length) cur.name = nm;
      }
    });
    grouped = Array.from(byKey.values()).sort((a, b) => a.level - b.level);
  }
  const maxFloorArea = grouped.length > 0 ? Math.max.apply(null, grouped.map(b => b.areaSqm).concat([area, 1])) : Math.max(area, 1);
  const rawFrontW = Number(q.frontW);
  const frontW = rawFrontW > 0 ? Math.max(1, rawFrontW) : Math.max(1, Math.sqrt(maxFloorArea));
  let floorBlocks = [];
  if (grouped.length > 0) {
    floorBlocks = grouped.map((b, i) => {
      const aSqm = b.areaSqm > 0 ? b.areaSqm : area;
      const d = aSqm > 0 ? aSqm / frontW : frontW;
      return {
        index: i,
        name: b.name,
        areaSqm: b.areaSqm,
        depth: d,
        z0: i * floorH,
        z1: (i + 1) * floorH
      };
    });
  } else {
    const floorsCount = Math.max(1, Math.round(Number(q.floors) || 0));
    const d = area > 0 ? area / frontW : frontW;
    for (let i = 0; i < floorsCount; i += 1) {
      floorBlocks.push({
        index: i,
        name: i + 1 + '층',
        areaSqm: area,
        depth: d,
        z0: i * floorH,
        z1: (i + 1) * floorH
      });
    }
  }
  const floors = Math.max(1, floorBlocks.length);
  const depths = floorBlocks.map(b => b.depth);
  const maxDepth = Math.max.apply(null, depths.concat([0.5]));
  const minDepth = Math.min.apply(null, depths.concat([maxDepth]));
  return {
    roadW: primaryRoadW,
    roadWidths: roadWidths,
    roadSides: roadSides,
    frontW: frontW,
    area: area,
    floors: floors,
    floorH: floorH,
    depth: maxDepth,
    maxDepth: maxDepth,
    minDepth: minDepth,
    height: floors * floorH,
    floorBlocks: floorBlocks
  };
};

// 카메라 기저 — 세로선이 화면에서 수직으로 유지되는 정투영/원근 공용
const massBasis = (azDeg, elDeg) => {
  const a = azDeg * MASS_D2R;
  const e = elDeg * MASS_D2R;
  return {
    a: a,
    e: e,
    r: [Math.cos(a), Math.sin(a), 0],
    u: [-Math.sin(e) * Math.sin(a), Math.sin(e) * Math.cos(a), Math.cos(e)],
    f: [-Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), -Math.sin(e)]
  };
};

// 지면 여유(도로·라벨 포함)까지 넣은 투영 범위 — px/m 산정에 쓴다
const massCamExtent = (g, cam, pad) => {
  const b = massExtentBox(g, pad || 0);
  const xs = [b.x0, b.x1];
  const ys = [b.y0, b.y1];
  const zs = [0, g.height];
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (let i = 0; i < 2; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      for (let k = 0; k < 2; k += 1) {
        const x = xs[i],
          y = ys[j],
          z = zs[k];
        const X = x * cam.r[0] + y * cam.r[1];
        const Y = -(x * cam.u[0] + y * cam.u[1] + z * cam.u[2]);
        if (X < minX) minX = X;
        if (X > maxX) maxX = X;
        if (Y < minY) minY = Y;
        if (Y > maxY) maxY = Y;
      }
    }
  }
  return {
    minX: minX,
    maxX: maxX,
    minY: minY,
    maxY: maxY,
    w: maxX - minX,
    h: maxY - minY
  };
};

// 모든 ALT가 같은 px/m 을 쓰도록 "가장 큰 ALT" 기준으로 하나만 계산한다
const massCaptureScale = geoms => {
  const cam = massBasis(MASS_CAM_CAPTURE.az, MASS_CAM_CAPTURE.el);
  const ce = Math.cos(cam.e);
  let s = Infinity;
  (geoms || []).forEach(g => {
    if (!g) return;
    const ext = massCamExtent(g, cam, 2.5);
    s = Math.min(s, (MASS_REGION.mass.w - 50) / Math.max(0.001, ext.w), MASS_REGION.mass.h / Math.max(0.001, ext.h));
    // 단면 띠는 세로 1m가 매스의 세로 1m와 같다 (도로 폭 + 건물 깊이 폭)
    s = Math.min(s, MASS_REGION.strip.w / Math.max(0.001, (g.roadW + g.depth + 2.5) * ce), MASS_REGION.strip.h / Math.max(0.001, (g.height + 2.5) * ce));
  });
  if (!isFinite(s) || s <= 0) return 18;
  return Math.max(3, Math.floor(s * 10) / 10);
};

/* 3D 매스 그리기
   o = { geom, mode:'ortho'|'persp', s(px/m), az, el, W, H, region, labels, bg } */
const massPaint = (ctx, o) => {
  const g = o.geom;
  const cam = massBasis(o.az, o.el);
  const W = o.W,
    H = o.H;
  const region = o.region || {
    x: 0,
    y: 0,
    w: W,
    h: H
  };
  const persp = o.mode === 'persp';
  const labels = o.labels !== false;
  const u = Math.max(0.6, Math.min(1, W / MASS_CANVAS.w));
  ctx.fillStyle = o.bg || '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';

  // ---- 투영기 (정투영은 s 고정, 원근은 배치 후 s 산정)
  const target = [g.frontW / 2, Math.max(0, (g.depth - massRoadWidthOf(g, 'S')) / 2), g.height * 0.45];
  const dist = 3.2 * Math.max(g.height * 1.15, (g.frontW + g.depth + g.roadW) * 0.85);
  const eye = [target[0] - cam.f[0] * dist, target[1] - cam.f[1] * dist, target[2] - cam.f[2] * dist];
  const raw = p => {
    if (!persp) {
      return [p[0] * cam.r[0] + p[1] * cam.r[1], -(p[0] * cam.u[0] + p[1] * cam.u[1] + p[2] * cam.u[2]), p[0] * cam.f[0] + p[1] * cam.f[1] + p[2] * cam.f[2]];
    }
    const qx = p[0] - eye[0],
      qy = p[1] - eye[1],
      qz = p[2] - eye[2];
    const d = Math.max(0.001, qx * cam.f[0] + qy * cam.f[1] + qz * cam.f[2]);
    const kx = dist / d;
    return [(qx * cam.r[0] + qy * cam.r[1]) * kx, -(qx * cam.u[0] + qy * cam.u[1] + qz * cam.u[2]) * kx, d];
  };
  const padM = 2.5;
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  const fbox = massExtentBox(g, padM);
  const bx = [fbox.x0, fbox.x1];
  const by = [fbox.y0, fbox.y1];
  const bz = [0, g.height];
  for (let i = 0; i < 2; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      for (let k = 0; k < 2; k += 1) {
        const r = raw([bx[i], by[j], bz[k]]);
        if (r[0] < minX) minX = r[0];
        if (r[0] > maxX) maxX = r[0];
        if (r[1] < minY) minY = r[1];
        if (r[1] > maxY) maxY = r[1];
      }
    }
  }
  const spanX = Math.max(0.001, maxX - minX);
  const spanY = Math.max(0.001, maxY - minY);
  const gut = (o.gutter || 0) * u;
  const rightGut = (labels && g.floorBlocks && g.floorBlocks.length > 0 ? persp ? 92 : 112 : 0) * u;
  const availW = Math.max(40, region.w - gut - rightGut);
  const fitS = persp ? Math.min(availW / spanX, region.h / spanY) : Math.max(1, Number(o.s) || 12);
  const ox = region.x + gut + Math.max(0, (availW - fitS * spanX) / 2) - fitS * minX;
  const oy = region.y + (region.h - fitS * spanY) / 2 - fitS * minY;
  const project = p => {
    const r = raw(p);
    return [ox + fitS * r[0], oy + fitS * r[1]];
  };
  const faceDepth = pts => {
    let d = 0;
    for (let i = 0; i < pts.length; i += 1) d += raw(pts[i])[2];
    return d / pts.length;
  };
  const poly = (pts, fill, stroke, lw) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      const q = project(pts[i]);
      if (i === 0) ctx.moveTo(q[0], q[1]);else ctx.lineTo(q[0], q[1]);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  };
  const line3 = (a, b) => {
    const p = project(a);
    const q = project(b);
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
    ctx.stroke();
  };
  const text = (str, x, y, opt) => {
    const t = opt || {};
    const size = (t.size || 26) * u;
    ctx.font = (t.weight || 'bold') + ' ' + size + 'px ' + MASS_FONT;
    ctx.textAlign = t.align || 'left';
    ctx.textBaseline = 'middle';
    if (t.bg) {
      const tw = ctx.measureText(str).width;
      const padX = size * 0.36;
      let bx0 = x - padX;
      if (t.align === 'center') bx0 = x - tw / 2 - padX;
      if (t.align === 'right') bx0 = x - tw - padX;
      ctx.fillStyle = t.bg;
      ctx.fillRect(bx0, y - size * 0.86, tw + padX * 2, size * 1.72);
    }
    ctx.fillStyle = t.color || MASS_C.ink;
    ctx.fillText(str, x, y);
  };

  // ---- 지면 · 도로 (도로에 접한 면까지 확장, 면별 도로 폭 적용)
  const rsList = g.roadSides || ['S'];
  const wS = massRoadWidthOf(g, 'S');
  const wN = massRoadWidthOf(g, 'N');
  const wE = massRoadWidthOf(g, 'E');
  const wW = massRoadWidthOf(g, 'W');
  const gbox = massExtentBox(g, 7);
  poly([[gbox.x0, gbox.y0, 0], [gbox.x1, gbox.y0, 0], [gbox.x1, gbox.y1, 0], [gbox.x0, gbox.y1, 0]], MASS_C.ground, null, 0);
  const rpad = 7;
  rsList.forEach(side => {
    if (side === 'S') poly([[-rpad, -wS, 0], [g.frontW + rpad, -wS, 0], [g.frontW + rpad, 0, 0], [-rpad, 0, 0]], MASS_C.road, null, 0);
    if (side === 'N') poly([[-rpad, g.depth, 0], [g.frontW + rpad, g.depth, 0], [g.frontW + rpad, g.depth + wN, 0], [-rpad, g.depth + wN, 0]], MASS_C.road, null, 0);
    if (side === 'E') poly([[g.frontW, -rpad, 0], [g.frontW + wE, -rpad, 0], [g.frontW + wE, g.depth + rpad, 0], [g.frontW, g.depth + rpad, 0]], MASS_C.road, null, 0);
    if (side === 'W') poly([[-wW, -rpad, 0], [0, -rpad, 0], [0, g.depth + rpad, 0], [-wW, g.depth + rpad, 0]], MASS_C.road, null, 0);
  });
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2, fitS * 0.17);
  rsList.forEach(side => {
    if (side === 'S' || side === 'N') {
      const yy = side === 'S' ? -wS / 2 : g.depth + wN / 2;
      for (let x = -rpad + 1; x < g.frontW + rpad; x += 4.2) {
        const xe = Math.min(g.frontW + rpad - 0.4, x + 2.2);
        line3([x, yy, 0.02], [xe, yy, 0.02]);
      }
    } else {
      const xx = side === 'E' ? g.frontW + wE / 2 : -wW / 2;
      for (let y = -rpad + 1; y < g.depth + rpad; y += 4.2) {
        const ye = Math.min(g.depth + rpad - 0.4, y + 2.2);
        line3([xx, y, 0.02], [xx, ye, 0.02]);
      }
    }
  });

  // ---- 층별 개별 건물 블록 (지상 1층부터 최상층까지 아래→위 순으로 적층, 뒷면 컬링)
  const blocks = g.floorBlocks && g.floorBlocks.length > 0 ? g.floorBlocks : [{
    index: 0,
    name: '1층',
    areaSqm: g.area,
    depth: g.depth,
    z0: 0,
    z1: g.height
  }];
  const edgeW = Math.max(1.2, fitS * 0.08);
  for (let bi = 0; bi < blocks.length; bi += 1) {
    const b = blocks[bi];
    const d = Math.max(0.2, b.depth);
    const z0 = b.z0;
    const z1 = b.z1;
    const bFaces = [{
      key: 'front',
      n: [0, -1, 0],
      pts: [[0, 0, z0], [g.frontW, 0, z0], [g.frontW, 0, z1], [0, 0, z1]],
      fill: MASS_C.front
    }, {
      key: 'right',
      n: [1, 0, 0],
      pts: [[g.frontW, 0, z0], [g.frontW, d, z0], [g.frontW, d, z1], [g.frontW, 0, z1]],
      fill: MASS_C.side
    }, {
      key: 'left',
      n: [-1, 0, 0],
      pts: [[0, d, z0], [0, 0, z0], [0, 0, z1], [0, d, z1]],
      fill: MASS_C.side
    }, {
      key: 'back',
      n: [0, 1, 0],
      pts: [[g.frontW, d, z0], [0, d, z0], [0, d, z1], [g.frontW, d, z1]],
      fill: MASS_C.side
    }, {
      key: 'top',
      n: [0, 0, 1],
      pts: [[0, 0, z1], [g.frontW, 0, z1], [g.frontW, d, z1], [0, d, z1]],
      fill: MASS_C.top
    }].filter(fc => fc.n[0] * cam.f[0] + fc.n[1] * cam.f[1] + fc.n[2] * cam.f[2] < -0.001);
    bFaces.sort((fa, fb) => faceDepth(fb.pts) - faceDepth(fa.pts));
    bFaces.forEach(fc => poly(fc.pts, fc.fill, MASS_C.edge, edgeW));
  }

  // ---- 1.7m 사람 (도로 위)
  const pxs = g.frontW * 0.6;
  let pys = g.depth + wN * 0.45;
  if (rsList.indexOf('S') >= 0) pys = -wS * 0.9;else if (rsList.indexOf('N') >= 0) pys = g.depth + wN * 0.45;else if (rsList.indexOf('E') >= 0) pys = g.depth / 2;
  const foot = project([pxs, pys, 0]);
  const head = project([pxs, pys, 1.7]);
  const ph = Math.max(6, Math.abs(foot[1] - head[1]));
  ctx.fillStyle = '#6F7F78';
  ctx.beginPath();
  ctx.arc(foot[0], foot[1] - ph * 0.9, ph * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(foot[0] - ph * 0.115, foot[1] - ph * 0.76, ph * 0.23, ph * 0.4);
  ctx.fillRect(foot[0] - ph * 0.12, foot[1] - ph * 0.38, ph * 0.1, ph * 0.38);
  ctx.fillRect(foot[0] + ph * 0.02, foot[1] - ph * 0.38, ph * 0.1, ph * 0.38);

  // ---- 10m 축척 막대 (같은 3D 공간의 지면)
  const barY = massExtentBox(g, 0).y0 - 3.4;
  const barX = massExtentBox(g, 0).x0 + 1.5;
  const b0 = project([barX, barY, 0]);
  const b1 = project([barX + 10, barY, 0]);
  ctx.strokeStyle = MASS_C.edge;
  ctx.lineWidth = Math.max(2.5, fitS * 0.1);
  ctx.beginPath();
  ctx.moveTo(b0[0], b0[1]);
  ctx.lineTo(b1[0], b1[1]);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(b0[0], b0[1] - 7 * u);
  ctx.lineTo(b0[0], b0[1] + 7 * u);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(b1[0], b1[1] - 7 * u);
  ctx.lineTo(b1[0], b1[1] + 7 * u);
  ctx.stroke();
  if (labels) text('10m', (b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2 - 26 * u, {
    size: 19,
    color: MASS_C.edge,
    align: 'center'
  });
  if (labels) {
    // ---- 범례 (좌상단)
    text('지상 ' + g.floors + '층 · 층고 ' + massNum(g.floorH) + 'm 가정', region.x + 6 * u, region.y + 6 * u, {
      size: 20,
      weight: 'bold',
      color: MASS_C.sub
    });
    text('사람 1.7m · 축척 막대 10m', region.x + 6 * u, region.y + 36 * u, {
      size: 18,
      color: MASS_C.dim
    });
    if (persp) {
      // 원근 뷰: 각도가 바뀌어도 글자가 매스에 겹치지 않도록 화면 기준으로 붙인다
      const bx0 = ox + fitS * minX;
      const by0 = oy + fitS * minY;
      const by1 = oy + fitS * maxY;
      text(massNum(g.height) + 'm', bx0 - 14 * u, (by0 + by1) / 2, {
        size: 23,
        align: 'right',
        bg: '#FFFFFF'
      });
      if (rsList.indexOf('S') >= 0) {
        const rc = project([g.frontW * 0.92, -wS - 1.4, 0]);
        text('도로 ' + massNum(wS) + 'm', rc[0], rc[1] + 12 * u, {
          size: 21,
          align: 'center',
          color: MASS_C.sub
        });
      }
    } else {
      // ---- 높이 치수 (건물 앞 왼쪽 모서리 바깥)
      const hx = massExtentBox(g, 0).x0 - 1.5;
      const h0 = project([hx, 0, 0]);
      const h1 = project([hx, 0, g.height]);
      ctx.strokeStyle = MASS_C.dim;
      ctx.lineWidth = Math.max(1, fitS * 0.035);
      ctx.beginPath();
      ctx.moveTo(h0[0], h0[1]);
      ctx.lineTo(h1[0], h1[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(h0[0] - 7 * u, h0[1]);
      ctx.lineTo(h0[0] + 7 * u, h0[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(h1[0] - 7 * u, h1[1]);
      ctx.lineTo(h1[0] + 7 * u, h1[1]);
      ctx.stroke();
      text(massNum(g.height) + 'm', h0[0] - 10 * u, (h0[1] + h1[1]) / 2, {
        size: 23,
        align: 'right',
        bg: '#FFFFFF'
      });

      // ---- 도로 폭 (전면 도로 띠 왼쪽 끝)
      const dimX = massExtentBox(g, 0).x0 - 0.6;
      if (rsList.indexOf('S') >= 0) {
        const q0 = project([dimX, 0, 0]);
        const q1 = project([dimX, -wS, 0]);
        const qc = project([dimX, -wS / 2, 0]);
        ctx.strokeStyle = MASS_C.dim;
        ctx.lineWidth = Math.max(1, fitS * 0.035);
        ctx.beginPath();
        ctx.moveTo(q0[0] - 6 * u, q0[1]);
        ctx.lineTo(q1[0] - 6 * u, q1[1]);
        ctx.stroke();
        text('도로 ' + massNum(wS) + 'm', qc[0] - 14 * u, qc[1], {
          size: 21,
          align: 'right',
          bg: '#FFFFFF'
        });
      }
    }

    // ---- 층별 층명 · 바닥면적(㎡) 라벨 (매스 우측)
    if (blocks.length > 0) {
      let bldRightX = -Infinity;
      for (let bi = 0; bi < blocks.length; bi += 1) {
        const b = blocks[bi];
        const pts = [[0, 0, b.z0], [g.frontW, 0, b.z0], [g.frontW, b.depth, b.z0], [0, b.depth, b.z0], [0, 0, b.z1], [g.frontW, 0, b.z1], [g.frontW, b.depth, b.z1], [0, b.depth, b.z1]];
        for (let pi = 0; pi < pts.length; pi += 1) {
          const px = project(pts[pi])[0];
          if (px > bldRightX) bldRightX = px;
        }
      }
      const labelX = Math.min(region.x + region.w - 4 * u, bldRightX + 14 * u);
      const pZ0 = project([g.frontW, 0, 0]);
      const pZ1 = project([g.frontW, 0, g.floorH]);
      const pxPerFloor = Math.abs(pZ0[1] - pZ1[1]);
      const fontSize = Math.max(10.5, Math.min(persp ? 14 : 16, pxPerFloor / Math.max(0.6, u) * 0.62));
      const minGap = fontSize * u * 1.18;
      let lastDrawnY = Infinity;
      for (let bi = 0; bi < blocks.length; bi += 1) {
        const b = blocks[bi];
        const zMid = (b.z0 + b.z1) / 2;
        const c0 = project([0, 0, zMid]);
        const c1 = project([g.frontW, 0, zMid]);
        const c2 = project([g.frontW, b.depth, zMid]);
        const c3 = project([0, b.depth, zMid]);
        const anchor = [c0, c1, c2, c3].reduce((best, cur) => cur[0] > best[0] ? cur : best, c0);
        const isEdgeFloor = bi === 0 || bi === blocks.length - 1;
        const isChanged = bi > 0 && Math.abs(b.areaSqm - blocks[bi - 1].areaSqm) > 0.5;
        if (!isEdgeFloor && !isChanged && lastDrawnY - anchor[1] < minGap) continue;
        if (lastDrawnY - anchor[1] < minGap * 0.72 && !isEdgeFloor) continue;
        lastDrawnY = anchor[1];
        ctx.strokeStyle = 'rgba(16,84,61,0.32)';
        ctx.lineWidth = Math.max(1, 1.1 * u);
        ctx.beginPath();
        ctx.moveTo(anchor[0] + 2 * u, anchor[1]);
        ctx.lineTo(labelX - 4 * u, anchor[1]);
        ctx.stroke();
        const areaTxt = b.areaSqm > 0 ? massNum(b.areaSqm, 0) + '㎡' : '-';
        text(b.name + ' · ' + areaTxt, labelX, anchor[1], {
          size: fontSize,
          weight: isChanged || isEdgeFloor ? 'bold' : '600',
          color: MASS_C.ink,
          align: 'left',
          bg: 'rgba(255,255,255,0.88)'
        });
      }
    }
  }
};

/* 같은 축척 단면 띠 — 세로 1m가 매스의 세로 1m와 같다 */
const massPaintSection = (ctx, o) => {
  const g = o.geom;
  const region = o.region;
  const u = Math.max(0.6, Math.min(1, (o.W || MASS_CANVAS.w) / MASS_CANVAS.w));
  const k = Math.max(1, (Number(o.s) || 18) * Math.cos((o.el === undefined ? MASS_CAM_CAPTURE.el : o.el) * MASS_D2R));
  const totalW = (g.roadW + g.depth) * k;
  const totalH = g.height * k;
  const x0 = region.x + Math.max(0, (region.w - totalW) / 2);
  const baseY = region.y + region.h - 66 * u;
  const topY = baseY - totalH;
  const roadX1 = x0 + g.roadW * k;
  const bldX1 = x0 + totalW;

  // 지면선
  ctx.strokeStyle = MASS_C.dim;
  ctx.lineWidth = Math.max(1, 1.4 * u);
  ctx.beginPath();
  ctx.moveTo(x0 - 8 * u, baseY);
  ctx.lineTo(bldX1 + 8 * u, baseY);
  ctx.stroke();

  // 도로 단면 (지면 아래 포장 띠)
  ctx.fillStyle = '#D9E3DD';
  ctx.fillRect(x0, baseY, g.roadW * k, 13 * u);
  ctx.strokeStyle = '#B9C9C0';
  ctx.lineWidth = Math.max(1, 1.2 * u);
  ctx.beginPath();
  ctx.moveTo(x0, baseY + 13 * u);
  ctx.lineTo(x0 + g.roadW * k, baseY + 13 * u);
  ctx.stroke();

  // 건물 단면 (층별 깊이에 따라 개별 블록 적층 — 셋백/면적 차이 반영)
  const secBlocks = g.floorBlocks && g.floorBlocks.length > 0 ? g.floorBlocks : [{
    depth: g.depth,
    z0: 0,
    z1: g.height
  }];
  for (let i = 0; i < secBlocks.length; i += 1) {
    const b = secBlocks[i];
    const yBot = baseY - b.z0 * k;
    const yTop = baseY - b.z1 * k;
    const bw = Math.max(2, b.depth * k);
    ctx.fillStyle = MASS_C.front;
    ctx.fillRect(roadX1, yTop, bw, yBot - yTop);
    ctx.strokeStyle = MASS_C.edge;
    ctx.lineWidth = Math.max(1.2, 1.9 * u);
    ctx.strokeRect(roadX1, yTop, bw, yBot - yTop);
  }
  const text = (str, x, y, opt) => {
    const t = opt || {};
    const size = (t.size || 18) * u;
    ctx.font = (t.weight || 'bold') + ' ' + size + 'px ' + MASS_FONT;
    ctx.textAlign = t.align || 'left';
    ctx.textBaseline = 'middle';
    if (t.bg) {
      const tw = ctx.measureText(str).width;
      ctx.fillStyle = t.bg;
      ctx.fillRect(x - tw / 2 - size * 0.3, y - size * 0.85, tw + size * 0.6, size * 1.7);
    }
    ctx.fillStyle = t.color || MASS_C.ink;
    ctx.fillText(str, x, y);
  };
  const depthTxt = g.minDepth !== undefined && Math.abs(g.maxDepth - g.minDepth) > 0.05 ? massNum(g.minDepth, 1) + '~' + massNum(g.maxDepth, 1) + 'm' : massNum(g.depth, 2) + 'm';
  text('단면 · 같은 축척', x0, topY - 26 * u, {
    size: 20,
    color: MASS_C.sub
  });
  text(massNum(g.height) + 'm', bldX1 + 11 * u, (topY + baseY) / 2, {
    size: 20,
    align: 'left'
  });
  const rsList = g.roadSides || ['S'];
  const sideTxt = rsList.length > 1 ? ' · 도로 ' + rsList.length + '면(' + rsList.map(s => (MASS_ROAD_SIDE_NAMES[s] || s) + ' ' + massNum(massRoadWidthOf(g, s)) + 'm').join('·') + ')' : '';
  text('도로 ' + massNum(g.roadW) + 'm · 깊이 ' + depthTxt + sideTxt, x0 + totalW / 2, baseY + 36 * u, {
    size: 18,
    align: 'center',
    color: MASS_C.sub
  });
};

/* 장표용 캡처 — 고정 카메라(정투영). 같은 입력이면 항상 같은 그림 */
const massCapture = o => {
  const g = o.geom;
  const s = Math.max(2, Number(o.s) || massCaptureScale([g]));
  const W = MASS_CANVAS.w,
    H = MASS_CANVAS.h;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  massPaint(ctx, {
    mode: 'ortho',
    geom: g,
    s: s,
    az: MASS_CAM_CAPTURE.az,
    el: MASS_CAM_CAPTURE.el,
    W: W,
    H: H,
    region: MASS_REGION.mass,
    labels: true,
    gutter: 44
  });
  massPaintSection(ctx, {
    geom: g,
    s: s,
    el: MASS_CAM_CAPTURE.el,
    region: MASS_REGION.strip,
    W: W
  });
  return {
    url: cv.toDataURL('image/png'),
    w: W,
    h: H,
    s: s
  };
};

/* 대시보드 3D 뷰 — 드래그로 회전(원근 투영) */
const Mass3DView = props => {
  const roadSidesKey = Array.isArray(props.roadSides) ? props.roadSides.join(',') : 'S';
  const roadWidthsKey = JSON.stringify(props.roadWidths || {});
  const ref = useRef(null);
  const [ang, setAng] = useState({
    az: MASS_CAM_CAPTURE.az,
    el: MASS_CAM_CAPTURE.el
  });
  const drag = useRef(null);
  const floorKey = useMemo(() => Array.isArray(props.floorList) ? props.floorList.filter(f => f && f.isAboveGround).map(f => `${f.id || ''}:${f.name || ''}:${Number(f.areaSqm) || 0}`).join('|') : '', [props.floorList]);
  const geom = useMemo(() => massGeom({
    roadW: props.roadW,
    frontW: props.frontW,
    area: props.area,
    floors: props.floors,
    floorH: props.floorH,
    floorList: props.floorList,
    roadSides: props.roadSides,
    roadWidths: props.roadWidths
  }), [props.roadW, props.frontW, props.area, props.floors, props.floorH, floorKey, roadSidesKey, roadWidthsKey]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(240, cv.clientWidth || 520);
    const cssH = Math.round(cssW * 0.62);
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    cv.style.height = cssH + 'px';
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    massPaint(ctx, {
      mode: 'persp',
      geom: geom,
      az: ang.az,
      el: ang.el,
      W: cssW,
      H: cssH,
      region: {
        x: 18,
        y: 16,
        w: cssW - 36,
        h: cssH - 32
      },
      labels: true
    });
  }, [geom, ang]);
  const onDown = e => {
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      az: ang.az,
      el: ang.el
    };
    if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = e => {
    const d = drag.current;
    if (!d) return;
    const az = d.az + (e.clientX - d.x) * 0.45;
    const el = Math.max(4, Math.min(52, d.el - (e.clientY - d.y) * 0.3));
    setAng({
      az: az,
      el: el
    });
  };
  const onUp = () => {
    drag.current = null;
  };
  return /*#__PURE__*/React.createElement("canvas", {
    ref: ref,
    onPointerDown: onDown,
    onPointerMove: onMove,
    onPointerUp: onUp,
    onPointerLeave: onUp,
    className: "w-full rounded-xl border border-slate-200 bg-white cursor-grab active:cursor-grabbing select-none",
    style: {
      touchAction: 'none'
    }
  });
};
window.__mass3d = {
  geom: massGeom,
  scale: massCaptureScale,
  capture: massCapture,
  paint: massPaint,
  section: massPaintSection,
  cam: MASS_CAM_CAPTURE
};

/* ---- 위치도(정적 지도) 자동 생성 : VWorld Static Map ---- */
/* ---- OSM 타일 지도 캡처 (VWorld 없이 동작) ---- */
const makeTileLayer = kind => kind === 'ESRI_IMG' ? window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
  maxZoom: 19
}) : window.L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
  maxZoom: 19
});
const captureOsmMap = (centerLat, centerLng, zoom, W, H, kind) => new Promise((resolve, reject) => {
  const mode = kind === 'ESRI_IMG' ? 'ESRI_IMG' : 'OSMDE';
  const tileUrl = (z, x, y) => mode === 'ESRI_IMG' ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x : 'https://tile.openstreetmap.de/' + z + '/' + x + '/' + y + '.png';
  const credit = mode === 'ESRI_IMG' ? '© Esri, Maxar, Earthstar Geographics' : '© OpenStreetMap contributors';
  const TILE = 256;
  const n = Math.pow(2, zoom);
  const proj = (lat, lon) => {
    const s = Math.sin(Math.max(-0.9999, Math.min(0.9999, lat * Math.PI / 180)));
    return {
      x: (lon + 180) / 360 * n * TILE,
      y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n * TILE
    };
  };
  const c = proj(centerLat, centerLng);
  const left = c.x - W / 2;
  const top = c.y - H / 2;
  const x0 = Math.floor(left / TILE),
    x1 = Math.floor((left + W) / TILE);
  const y0 = Math.floor(top / TILE),
    y1 = Math.floor((top + H) / TILE);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eef1ee';
  ctx.fillRect(0, 0, W, H);
  const jobs = [];
  for (let tx = x0; tx <= x1; tx += 1) {
    for (let ty = y0; ty <= y1; ty += 1) {
      if (tx < 0 || ty < 0 || ty >= n) continue;
      const px = tx * TILE - left;
      const py = ty * TILE - top;
      jobs.push(new Promise(res => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            ctx.drawImage(img, px, py);
          } catch (e) {}
          res();
        };
        img.onerror = () => res();
        img.src = tileUrl(zoom, tx, ty);
      }));
    }
  }
  Promise.all(jobs).then(() => {
    const mx = W / 2,
      my = H / 2;
    ctx.beginPath();
    ctx.arc(mx, my, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#e11d48';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    const creditW = mode === 'ESRI_IMG' ? 232 : 186;
    ctx.fillStyle = 'rgba(17,24,39,0.65)';
    ctx.fillRect(W - creditW, H - 20, creditW, 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px sans-serif';
    ctx.fillText(credit, W - creditW + 6, H - 6);
    try {
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    } catch (err) {
      reject(new Error('지도를 저장할 권한이 없습니다(브라우저 보안 정책).'));
    }
  });
});

/* ---- 주소 → 좌표(VWorld) → 네이버 지도 타일 캡처 : 위치도 자동 생성 ---- */
const geocodeAddressVworld = async (rawAddress, key) => {
  const raw = String(rawAddress || '').split(' / ')[0].trim();
  if (!raw) throw new Error('주소가 비어 있습니다.');
  if (!key) throw new Error('VWorld 인증키가 없습니다.');
  const base = raw.replace(/\s*\([^)]*\)\s*$/, '').replace(/번지\s*$/, '').trim();
  const variants = [];
  if (base) variants.push(base);
  if (base && !/특별시|광역시|도\s/.test(base)) variants.push('서울특별시 ' + base);
  const tryType = async (type, text) => {
    const url = 'https://api.vworld.kr/req/address?service=address&request=getcoord&version=2.0&crs=epsg:4326&format=json&type=' + type + '&address=' + encodeURIComponent(text) + '&key=' + encodeURIComponent(key);
    const data = await jsonpRequest(url, 15000);
    const r = data && data.response;
    if (r && r.status === 'OK' && r.result && r.result.point) {
      const lat = Number(r.result.point.y),
        lng = Number(r.result.point.x);
      if (isFinite(lat) && isFinite(lng) && lat !== 0 && lng !== 0) return {
        lat: lat,
        lng: lng
      };
    }
    throw new Error(r && r.error && (r.error.text || r.error.message) || '주소를 찾지 못했습니다.');
  };
  let lastErr = null;
  for (let vi = 0; vi < variants.length; vi += 1) {
    const text = variants[vi];
    const order = /(로|길|대로)\s*\d/.test(text) ? ['ROAD', 'PARCEL'] : ['PARCEL', 'ROAD'];
    for (let oi = 0; oi < order.length; oi += 1) {
      try {
        return await tryType(order[oi], text);
      } catch (e) {
        lastErr = e;
      }
    }
  }
  throw lastErr || new Error('주소를 좌표로 바꾸지 못했습니다.');
};

// 네이버 지도 타일(배경+라벨)을 캔버스에 이어 붙여 위치도 JPEG(dataURL) 로 만든다. (타일 CORS 허용 확인됨)
const captureNaverMap = async (centerLat, centerLng, zoom, W, H) => {
  const styleRes = await fetch('https://nrbe.pstatic.net/styles/basic.json');
  if (!styleRes.ok) throw new Error('네이버 지도 스타일을 불러오지 못했습니다.');
  const style = await styleRes.json();
  const tpl = style && Array.isArray(style.tiles) && style.tiles[0] || 'https://nrbe.pstatic.net/styles/basic/{z}/{x}/{y}.png';
  const tileUrl = (z, x, y) => tpl.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)) + '?mt=bg.ol.sw.ar.lko';
  const TILE = 256;
  const n = Math.pow(2, zoom);
  const proj = (lat, lon) => {
    const s = Math.sin(Math.max(-0.9999, Math.min(0.9999, lat * Math.PI / 180)));
    return {
      x: (lon + 180) / 360 * n * TILE,
      y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n * TILE
    };
  };
  const c = proj(centerLat, centerLng);
  const left = c.x - W / 2;
  const top = c.y - H / 2;
  const x0 = Math.floor(left / TILE),
    x1 = Math.floor((left + W) / TILE);
  const y0 = Math.floor(top / TILE),
    y1 = Math.floor((top + H) / TILE);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eef1ee';
  ctx.fillRect(0, 0, W, H);
  const jobs = [];
  let loaded = 0;
  for (let tx = x0; tx <= x1; tx += 1) {
    for (let ty = y0; ty <= y1; ty += 1) {
      if (tx < 0 || ty < 0 || ty >= n) continue;
      const px = tx * TILE - left;
      const py = ty * TILE - top;
      jobs.push(new Promise(res => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            ctx.drawImage(img, px, py);
            loaded += 1;
          } catch (e) {}
          res();
        };
        img.onerror = () => res();
        img.src = tileUrl(zoom, tx, ty);
      }));
    }
  }
  await Promise.all(jobs);
  if (!loaded) throw new Error('네이버 지도를 받지 못했습니다.');
  const mx = W / 2,
    my = H / 2;
  ctx.beginPath();
  ctx.arc(mx, my, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#e11d48';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  const credit = '© NAVER Corp.';
  ctx.fillStyle = 'rgba(17,24,39,0.65)';
  ctx.fillRect(W - 130, H - 20, 130, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px sans-serif';
  ctx.fillText(credit, W - 124, H - 6);
  return canvas.toDataURL('image/jpeg', 0.85);
};
function App() {
  const [viewMode, setViewMode] = useState('dashboard');
  const [dashPart, setDashPart] = useState(() => {
    try {
      const v = localStorage.getItem('fastfive_dash_part');
      return v === 'all' || DASH_PARTS.some(p => p.key === v) ? v : 'basic';
    } catch (e) {
      return 'basic';
    }
  });
  const selectDashPart = k => {
    setDashPart(k);
    try {
      localStorage.setItem('fastfive_dash_part', k);
    } catch (e) {}
  };
  const dashPartIdx = DASH_PARTS.findIndex(p => p.key === dashPart);
  const goPrevDashPart = () => {
    const i = dashPartIdx < 0 ? 0 : Math.max(0, dashPartIdx - 1);
    selectDashPart(DASH_PARTS[i].key);
  };
  const goNextDashPart = () => {
    const i = dashPartIdx < 0 ? 0 : Math.min(DASH_PARTS.length - 1, dashPartIdx + 1);
    selectDashPart(DASH_PARTS[i].key);
  };
  const dashPartLabel = dashPart === 'all' ? '전체' : dashPartIdx >= 0 ? `${dashPartIdx + 1} / ${DASH_PARTS.length}` : '';
  // 상단 헤더 높이를 재서 '파트별 입력' 고정 바가 헤더에 가리지 않게 top 을 맞춘다(좁은 화면에서 헤더가 두 줄로 늘어남)
  const headerBarRef = useRef(null);
  const [headerBarH, setHeaderBarH] = useState(71);
  useEffect(() => {
    const el = headerBarRef.current;
    if (!el) return undefined;
    const measure = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) setHeaderBarH(Math.round(h));
    };
    measure();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      if (ro) ro.disconnect();
    };
  }, [viewMode]);
  const [coverLogoSrc, setCoverLogoSrc] = useState(() => {
    try {
      return localStorage.getItem('fastfive_cover_logo_cmyk_gr') || DEFAULT_LOGO_PATH;
    } catch (e) {
      return DEFAULT_LOGO_PATH;
    }
  });
  const [logoLoadError, setLogoLoadError] = useState(false);
  const [projectTitle, setProjectTitle] = useState(() => defaultSite().projectTitle);
  const [address, setAddress] = useState(() => defaultSite().address);
  const [zoning, setZoning] = useState(() => defaultSite().zoning);
  const [legalBcr, setLegalBcr] = useState(() => defaultSite().legalBcr);
  const [legalFar, setLegalFar] = useState(() => defaultSite().legalFar);
  const [isDistrictPlan, setIsDistrictPlan] = useState(() => defaultSite().isDistrictPlan);
  const [districtPlanNote, setDistrictPlanNote] = useState(() => defaultSite().districtPlanNote);
  const [landAreaSqm, setLandAreaSqm] = useState(() => defaultSite().landAreaSqm);
  // 규모도 입력 — 도로 폭·전면 길이·층고 (브라우저에 저장)
  const readNum = (k, d) => {
    try {
      const v = localStorage.getItem(k);
      if (v !== null && v !== '' && !isNaN(Number(v))) return Number(v);
    } catch (e) {}
    return d;
  };
  const [massingRoad, setMassingRoad] = useState(() => readNum('fastfive_massing_road', 6));
  const [massingFront, setMassingFront] = useState(() => readNum('fastfive_massing_front', 16));
  const [massingFloorH, setMassingFloorH] = useState(() => readNum('fastfive_massing_floorh', 3.3));
  // 도로 접촉 면 — 전면(S) 후면(N) 우측(E) 좌측(W) 중 켠 면만 도로로 그린다
  const [massingRoadSides, setMassingRoadSides] = useState(() => {
    try {
      const raw = localStorage.getItem('fastfive_massing_roadsides');
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          const list = ['S', 'N', 'E', 'W'].filter(s => arr.indexOf(s) >= 0);
          if (list.length) return list;
        }
      }
    } catch (e) {}
    return ['S'];
  });
  const setRoadSides = sides => {
    const list = ['S', 'N', 'E', 'W'].filter(s => sides.indexOf(s) >= 0);
    if (!list.length) return; // 도로는 최소 한 면 유지
    setMassingRoadSides(list);
    try {
      localStorage.setItem('fastfive_massing_roadsides', JSON.stringify(list));
    } catch (e) {}
  };
  const toggleRoadSide = side => {
    const cur = massingRoadSides;
    setRoadSides(cur.indexOf(side) >= 0 ? cur.filter(s => s !== side) : cur.concat([side]));
  };
  const MASS_ROAD_PRESETS = [{
    key: 'one',
    label: '한면',
    sides: ['S']
  }, {
    key: 'corner',
    label: '코너',
    sides: ['S', 'E']
  }, {
    key: 'both',
    label: '양면',
    sides: ['S', 'N']
  }, {
    key: 'cornerBoth',
    label: '코너+양면',
    sides: ['S', 'N', 'E']
  }];
  // 전면 외 도로(N/E/W)는 면마다 폭을 따로 저장한다
  const [massingRoadOther, setMassingRoadOther] = useState(() => {
    try {
      const raw = localStorage.getItem('fastfive_massing_road_other');
      if (raw) {
        const o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          const f0 = readNum('fastfive_massing_road', 6);
          return {
            N: Number(o.N) > 0 ? Number(o.N) : f0,
            E: Number(o.E) > 0 ? Number(o.E) : f0,
            W: Number(o.W) > 0 ? Number(o.W) : f0
          };
        }
      }
    } catch (e) {}
    const f = readNum('fastfive_massing_road', 6);
    return {
      N: f,
      E: f,
      W: f
    };
  });
  const setRoadOtherValue = (side, v) => {
    const n = Number(v) || 0;
    const next = Object.assign({}, massingRoadOther, {
      [side]: n
    });
    setMassingRoadOther(next);
    try {
      localStorage.setItem('fastfive_massing_road_other', JSON.stringify(next));
    } catch (e) {}
  };
  const massingRoadWidths = useMemo(() => ({
    S: massingRoad,
    N: massingRoadOther.N,
    E: massingRoadOther.E,
    W: massingRoadOther.W
  }), [massingRoad, massingRoadOther]);
  // 규모도 on/off — OFF면 대시보드 규모도와 PPT 제안서·매각자료의 규모도 장표를 모두 뺀다
  const [massingEnabled, setMassingEnabled] = useState(() => {
    try {
      const raw = localStorage.getItem('fastfive_massing_enabled');
      return raw === null ? true : raw === '1';
    } catch (e) {
      return true;
    }
  });
  const toggleMassingEnabled = v => {
    setMassingEnabled(!!v);
    try {
      localStorage.setItem('fastfive_massing_enabled', v ? '1' : '0');
    } catch (e) {}
  };
  const setMassingValue = (setter, key, v) => {
    const n = Number(v) || 0;
    setter(n);
    try {
      localStorage.setItem(key, String(n));
    } catch (e) {}
  };

  // ── 주소로 대지정보 자동조회 ──
  const [apiKeys, setApiKeys] = useState(() => readSiteApiKeys());
  const [showApiModal, setShowApiModal] = useState(false);
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [driveCfg, setDriveCfg] = useState(() => readDriveCfg());
  const [driveAuth, setDriveAuth] = useState(() => readDriveAuth());
  const [driveBusy, setDriveBusy] = useState(null);
  const [driveLoggingIn, setDriveLoggingIn] = useState(false);
  const [driveMsg, setDriveMsg] = useState(null);
  // 저장된 프로젝트 — 구 폴더 목록 → 폴더 안 파일 목록으로 탐색하고, 검색어로 전체 구 폴더의 파일을 거른다
  const [driveFolders, setDriveFolders] = useState([]);
  const [driveFoldersLoaded, setDriveFoldersLoaded] = useState(false);
  const [driveFoldersTotalFiles, setDriveFoldersTotalFiles] = useState(0);
  const [driveFolder, setDriveFolder] = useState(null);
  const [driveFolderItems, setDriveFolderItems] = useState([]);
  const [driveFolderLoaded, setDriveFolderLoaded] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  // 검색용 전체 저장 파일 목록([목록불러오기] 때 한 번 불러와 재사용). null = 아직 없음
  const [driveAllItems, setDriveAllItems] = useState(null);
  const [driveOpenId, setDriveOpenId] = useState(null);
  const driveTokenClientRef = useRef(null);
  const drivePendingRef = useRef(null);
  // ?driveFile=<fileId>&district=<구>&fileName=<파일명> — 물건관리(leads.html)의 [제안서 열기]로 들어올 때
  const readDriveFileParam = () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fileId = (params.get('driveFile') || '').trim();
      if (!fileId) return null;
      return {
        fileId: fileId,
        district: (params.get('district') || '').trim(),
        fileName: (params.get('fileName') || '').trim()
      };
    } catch (e) {
      return null;
    }
  };
  const clearDriveFileParams = () => {
    try {
      const u = new URL(window.location.href);
      ['driveFile', 'district', 'fileName'].forEach(k => u.searchParams.delete(k));
      const qs = u.searchParams.toString();
      window.history.replaceState(null, '', u.pathname + (qs ? '?' + qs : '') + (u.hash || ''));
    } catch (e) {}
  };
  const [addrQuery, setAddrQuery] = useState('');
  const [addrResults, setAddrResults] = useState([]);
  const [addrLoading, setAddrLoading] = useState(false);
  // 브라우저가 던진 네트워크 오류(Failed to fetch)를 그대로 보여주지 않고, 원인과 대처를 안내한다
  const explainNetError = (e, fallback, where) => {
    const raw = e && e.message ? String(e.message) : '';
    const tag = where ? where + ': ' : '';
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw)) {
      return tag + '외부 API 응답을 받지 못했습니다. 브라우저가 요청을 막았거나(도메인 미등록) 네트워크가 끊긴 상태입니다. 수동 입력값으로도 자료는 그대로 만들어집니다.';
    }
    return tag + (raw || fallback);
  };
  const [addrMsg, setAddrMsg] = useState(null);
  const [addrInfo, setAddrInfo] = useState(null);
  const [addrPrevArea, setAddrPrevArea] = useState(null);

  // ── 여러 필지 동시 검토 — 필지별 주소 조회·면적·용도지역을 합산해 공통 대지 조건에 반영 ──
  const emptyParcel = id => ({
    id: id,
    query: '',
    address: '',
    area: 0,
    zoning: [],
    district: [],
    pnu: '',
    jimok: '',
    price: '',
    stdr: '',
    results: [],
    loading: false,
    msg: null,
    applied: false,
    building: null,
    aboveAreaSqm: 0
  });
  const [parcels, setParcels] = useState(() => [emptyParcel(1)]);
  const parcelSeq = useRef(2);
  // 기존 건물 지상층 면적(㎡) — 철거비 자동 계산 기준. 필지 건축물대장 조회 시 자동 입력, 직접 수정 가능
  const [existingBldgAboveSqm, setExistingBldgAboveSqm] = useState(0);
  const updateParcel = (pid, patch) => setParcels(prev => prev.map(p => p.id === pid ? {
    ...p,
    ...patch
  } : p));
  const addParcel = () => {
    const id = parcelSeq.current;
    parcelSeq.current += 1;
    setParcels(prev => prev.concat([emptyParcel(id)]));
  };
  const removeParcel = pid => {
    if (parcels.length <= 1) return;
    const next = parcels.filter(p => p.id !== pid);
    setParcels(next);
    applyParcelTotals(next);
    setExistingBldgAboveSqm(next.reduce((s, p) => s + (Number(p.aboveAreaSqm) || 0), 0));
  };
  const applyParcelTotals = list => {
    const withArea = list.filter(p => Number(p.area) > 0);
    if (withArea.length) {
      const total = Math.round(withArea.reduce((s, p) => s + Number(p.area), 0) * 100) / 100;
      setLandAreaSqm(total);
    }
    const zs = [];
    list.forEach(p => (p.zoning || []).forEach(x => {
      if (x && zs.indexOf(x) < 0) zs.push(x);
    }));
    if (zs.length) setZoning(zs);
    if (list.some(p => p.applied)) {
      const ds = [];
      list.forEach(p => (p.district || []).forEach(x => {
        if (x && ds.indexOf(x) < 0) ds.push(x);
      }));
      setIsDistrictPlan(ds.length > 0);
      setDistrictPlanNote(ds.join(', '));
    }
    const labels = list.map(p => p.address).filter(Boolean);
    if (labels.length) {
      setAddress(labels.join(' / '));
      autoSiteMap(labels[0]);
    }
  };
  const setParcelArea = (pid, value) => {
    const next = parcels.map(p => p.id === pid ? {
      ...p,
      area: value
    } : p);
    setParcels(next);
    applyParcelTotals(next);
  };
  const runParcelSearch = async pid => {
    const target = parcels.find(p => p.id === pid);
    const keyword = String(target && target.query || '').trim();
    if (!keyword) {
      updateParcel(pid, {
        msg: {
          type: 'warn',
          text: '주소나 지번을 먼저 입력해 주세요.'
        },
        results: []
      });
      return;
    }
    if (!apiKeys.juso) {
      updateParcel(pid, {
        msg: {
          type: 'warn',
          text: '주소 검색에는 도로명주소 승인키가 필요합니다. [API 연결 설정]에서 한 번만 넣어 주세요.'
        }
      });
      setApiTest(null);
      setShowApiModal(true);
      return;
    }
    updateParcel(pid, {
      loading: true,
      msg: null,
      results: []
    });
    try {
      const list = await requestJuso(keyword, apiKeys.juso);
      if (!list.length) {
        updateParcel(pid, {
          loading: false,
          msg: {
            type: 'warn',
            text: '검색 결과가 없습니다. 지번(예: 역삼동 831-36)으로 다시 시도해 보세요.'
          }
        });
      } else {
        updateParcel(pid, {
          loading: false,
          results: list
        });
      }
    } catch (e) {
      updateParcel(pid, {
        loading: false,
        msg: {
          type: 'error',
          text: explainNetError(e, '주소 조회에 실패했습니다.', '주소 검색')
        }
      });
    }
  };
  const applyParcelCandidate = async (pid, item) => {
    const pnu = pnuFromJuso(item);
    const label = item.roadAddrPart1 || item.roadAddr || item.jibunAddr || '';
    if (!pnu) {
      updateParcel(pid, {
        results: [],
        msg: {
          type: 'warn',
          text: '이 주소의 지번을 확인하지 못해 토지정보를 조회할 수 없습니다. 지번 주소로 다시 검색해 주세요.'
        }
      });
      return;
    }
    const patch = {
      results: [],
      query: label,
      address: label,
      pnu: pnu,
      loading: true,
      msg: null
    };
    updateParcel(pid, {
      ...patch
    });
    try {
      if (!apiKeys.vworld) {
        patch.applied = true;
        patch.msg = {
          type: 'warn',
          text: '주소만 적용했습니다. 대지면적·용도지역은 VWorld 인증키를 넣으면 자동으로 채워집니다.'
        };
      } else {
        const info = await lookupParcel(pnu, apiKeys.vworld);
        patch.area = info.area > 0 ? Math.round(info.area * 100) / 100 : 0;
        patch.zoning = info.zoning || [];
        patch.district = info.district || [];
        patch.jimok = info.jimok || '';
        patch.price = info.price || '';
        patch.stdr = info.stdr || '';
        patch.applied = true;
        patch.msg = {
          type: 'ok',
          text: '대지 정보를 불러왔습니다. 필요하면 직접 수정하세요.'
        };
        setAddrInfo(info);
        setAddrPrevArea(null);
      }
      if (apiKeys.bldg) {
        try {
          const bld = await lookupExistingBuilding(pnu, apiKeys.bldg);
          patch.building = bld;
          patch.aboveAreaSqm = bld && bld.found && bld.aboveAreaSqm > 0 ? bld.aboveAreaSqm : 0;
          if (bld && bld.found) {
            patch.msg = {
              type: patch.area > 0 ? 'ok' : 'warn',
              text: (patch.area > 0 ? '대지 정보와 기존 건물 지상층 연면적' : '기존 건물 지상층 연면적') + '을 불러왔습니다.'
            };
          }
        } catch (be) {
          patch.building = null;
          patch.msg = {
            type: 'warn',
            text: (patch.msg ? patch.msg.text + ' · ' : '') + '건축물대장 조회 실패: ' + (be && be.message || '오류')
          };
        }
      }
      patch.loading = false;
      const next = parcels.map(p => p.id === pid ? {
        ...p,
        ...patch
      } : p);
      setParcels(next);
      applyParcelTotals(next);
      setExistingBldgAboveSqm(next.reduce((s, p) => s + (Number(p.aboveAreaSqm) || 0), 0));
    } catch (e) {
      updateParcel(pid, {
        loading: false,
        msg: {
          type: 'error',
          text: explainNetError(e, '토지정보 조회에 실패했습니다.', '대지정보 조회')
        }
      });
    }
  };
  const [apiTest, setApiTest] = useState(null);
  const apiReady = !!(apiKeys && apiKeys.juso && apiKeys.vworld);
  const handleApiKeyChange = (kind, value) => {
    setApiKeys(prev => Object.assign({}, prev, {
      [kind]: String(value || '').trim()
    }));
  };
  const saveSiteApiKeys = () => {
    writeSiteApiKeys(apiKeys);
    setAddrMsg({
      type: 'ok',
      text: 'API 키를 이 브라우저에 저장했습니다.'
    });
    setShowApiModal(false);
  };
  const runAddrSearch = async () => {
    const keyword = String(addrQuery || address || '').trim();
    if (!keyword) {
      setAddrMsg({
        type: 'warn',
        text: '주소나 지번을 먼저 입력해 주세요.'
      });
      return;
    }
    if (!apiKeys.juso) {
      setAddrMsg({
        type: 'warn',
        text: '주소 검색에는 도로명주소 승인키가 필요합니다. [API 연결 설정]에서 한 번만 넣어 주세요.'
      });
      setApiTest(null);
      setShowApiModal(true);
      return;
    }
    setAddrLoading(true);
    setAddrMsg(null);
    setAddrResults([]);
    try {
      const list = await requestJuso(keyword, apiKeys.juso);
      if (!list.length) {
        setAddrMsg({
          type: 'warn',
          text: '검색 결과가 없습니다. 지번(예: 역삼동 831-36)으로 다시 시도해 보세요.'
        });
      } else {
        setAddrResults(list);
      }
    } catch (e) {
      setAddrMsg({
        type: 'error',
        text: explainNetError(e, '주소 조회에 실패했습니다.', '주소 검색')
      });
    } finally {
      setAddrLoading(false);
    }
  };
  const applyAddrCandidate = async item => {
    const pnu = pnuFromJuso(item);
    const label = item.roadAddrPart1 || item.roadAddr || item.jibunAddr || '';
    setAddrResults([]);
    if (label) {
      setAddress(label);
      setAddrQuery(label);
      autoSiteMap(label);
    }
    if (!pnu) {
      setAddrMsg({
        type: 'warn',
        text: '이 주소의 지번을 확인하지 못해 토지정보를 조회할 수 없습니다. 지번 주소로 다시 검색해 주세요.'
      });
      return;
    }
    if (!apiKeys.vworld) {
      setAddrMsg({
        type: 'warn',
        text: '주소만 적용했습니다. 대지면적·용도지역·지구단위는 VWorld 인증키를 넣으면 자동으로 채워집니다.'
      });
      return;
    }
    setAddrLoading(true);
    setAddrMsg(null);
    try {
      const info = await lookupParcel(pnu, apiKeys.vworld);
      if (info.area > 0) {
        const next = Math.round(info.area * 100) / 100;
        setAddrPrevArea(Math.abs(Number(landAreaSqm) - next) > 0.005 ? Number(landAreaSqm) : null);
        setLandAreaSqm(next);
      }
      if (info.zoning && info.zoning.length) setZoning(info.zoning.slice(0, 3));
      if (info.district && info.district.length) {
        setIsDistrictPlan(true);
        setDistrictPlanNote(info.district.join(', '));
      } else {
        setIsDistrictPlan(false);
        setDistrictPlanNote('');
      }
      setAddrInfo(info);
      setAddrMsg({
        type: 'ok',
        text: '대지 정보를 불러와 입력값에 반영했습니다. 필요하면 직접 수정하세요.'
      });
    } catch (e) {
      setAddrMsg({
        type: 'error',
        text: explainNetError(e, '토지정보 조회에 실패했습니다.', '대지정보 조회')
      });
    } finally {
      setAddrLoading(false);
    }
  };
  const testSiteApis = async () => {
    const result = {};
    try {
      const list = await requestJuso('역삼동 831-36', apiKeys.juso);
      result.juso = list.length ? {
        ok: true,
        text: '정상 · 검색 ' + list.length + '건'
      } : {
        ok: false,
        text: '응답은 정상이나 결과가 0건입니다. 승인키를 확인해 주세요.'
      };
    } catch (e) {
      result.juso = {
        ok: false,
        text: e && e.message || '실패'
      };
    }
    try {
      const info = await lookupParcel(SAMPLE_PNU, apiKeys.vworld);
      result.vworld = info && info.area > 0 ? {
        ok: true,
        text: '정상 · 샘플 필지 ' + fmtSqm(info.area) + '㎡ / ' + (info.zoning.join(' ') || '용도지역 미확인')
      } : {
        ok: false,
        text: '응답에 토지정보가 없습니다. 인증키를 확인해 주세요.'
      };
    } catch (e) {
      result.vworld = {
        ok: false,
        text: e && e.message || '실패'
      };
    }
    if (apiKeys.bldg) {
      try {
        const bld = await lookupExistingBuilding(SAMPLE_PNU, apiKeys.bldg);
        result.bldg = bld && bld.found ? {
          ok: true,
          text: '정상 · 샘플 기존 건물 지상층 연면적 ' + fmtSqm(bld.aboveAreaSqm) + '㎡'
        } : {
          ok: false,
          text: '응답은 정상이나 해당 지번의 건축물대장 정보가 없습니다.'
        };
      } catch (e) {
        result.bldg = {
          ok: false,
          text: e && e.message || '실패'
        };
      }
    }
    setApiTest(result);
  };
  const [mapMsg, setMapMsg] = useState(null);

  // ── OSM 지도에서 위치 선택 ──
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapPickerMsg, setMapPickerMsg] = useState(null);
  const [mapKind, setMapKind] = useState(() => {
    try {
      return localStorage.getItem('fastfive_map_kind') === 'ESRI_IMG' ? 'ESRI_IMG' : 'OSMDE';
    } catch (e) {
      return 'OSMDE';
    }
  });
  const mapPickerElRef = useRef(null);
  const mapPickerObjRef = useRef(null);
  const mapLayerRef = useRef(null);
  const mapKindRef = useRef('OSMDE');
  useEffect(() => {
    mapKindRef.current = mapKind;
    try {
      localStorage.setItem('fastfive_map_kind', mapKind);
    } catch (e) {}
  }, [mapKind]);
  const applyMapKind = kind => {
    setMapKind(kind);
    mapKindRef.current = kind;
    const map = mapPickerObjRef.current;
    if (map && window.L) {
      if (mapLayerRef.current) {
        try {
          map.removeLayer(mapLayerRef.current);
        } catch (e) {}
      }
      mapLayerRef.current = makeTileLayer(kind);
      mapLayerRef.current.addTo(map);
    }
  };
  const openMapPicker = () => {
    setMapPickerMsg(null);
    setShowMapPicker(true);
  };
  useEffect(() => {
    if (!showMapPicker) return undefined;
    const el = mapPickerElRef.current;
    if (!el) return undefined;
    if (!window.L) {
      const retry = setTimeout(() => {
        if (!window.L) {
          setMapPickerMsg({
            type: 'error',
            text: '지도 프로그램을 불러오지 못했습니다. 인터넷 연결을 확인하시고, 안 되면 위 [위치도 이미지]로 캡처한 파일을 넣어 주세요.'
          });
        } else {
          setMapPickerMsg(null);
          setShowMapPicker(false);
          setTimeout(() => setShowMapPicker(true), 60);
        }
      }, 1500);
      return () => clearTimeout(retry);
    }
    let start = {
      lat: 37.5445,
      lng: 127.0360
    };
    try {
      const saved = JSON.parse(localStorage.getItem('fastfive_map_picker_center') || 'null');
      if (saved && isFinite(saved.lat)) start = saved;
    } catch (e) {}
    const map = window.L.map(el, {
      zoomControl: true,
      attributionControl: false
    }).setView([start.lat, start.lng], 16);
    let layer = makeTileLayer(mapKindRef.current);
    let tileErrs = 0;
    let tileOk = 0;
    let switched = false;
    layer.on('tileload', () => {
      tileOk += 1;
    });
    const switchKind = () => {
      if (switched) return;
      switched = true;
      try {
        map.removeLayer(layer);
      } catch (e) {}
      const next = mapKindRef.current === 'ESRI_IMG' ? 'OSMDE' : 'ESRI_IMG';
      layer = makeTileLayer(next);
      layer.addTo(map);
      mapLayerRef.current = layer;
      mapKindRef.current = next;
      setMapKind(next);
      setMapPickerMsg({
        type: 'warn',
        text: '지도를 못 받아 다른 지도로 표시했습니다. 위치는 그대로 맞추시면 됩니다.'
      });
    };
    setTimeout(() => {
      if (tileOk === 0) switchKind();
    }, 3000);
    layer.on('tileerror', () => {
      tileErrs += 1;
      if (tileErrs >= 3) switchKind();
    });
    layer.addTo(map);
    mapLayerRef.current = layer;
    mapPickerObjRef.current = map;
    setTimeout(() => {
      try {
        map.invalidateSize();
      } catch (e) {}
    }, 200);
    setTimeout(() => {
      try {
        map.invalidateSize();
      } catch (e) {}
    }, 700);
    return () => {
      try {
        map.remove();
      } catch (e) {}
      mapPickerObjRef.current = null;
    };
  }, [showMapPicker]);
  const savePickedMap = async () => {
    const map = mapPickerObjRef.current;
    if (!map) return;
    const c = map.getCenter();
    const z = map.getZoom();
    setMapPickerMsg(null);
    try {
      const url = await captureOsmMap(c.lat, c.lng, z, 1420, 600, mapKindRef.current);
      setSiteMapImg(url);
      setMapSource('OSM');
      try {
        localStorage.setItem('fastfive_sale_map_img', url);
        localStorage.setItem('fastfive_map_source', 'OSM');
        localStorage.setItem('fastfive_map_picker_center', JSON.stringify({
          lat: c.lat,
          lng: c.lng
        }));
      } catch (e) {}
      setMapMsg({
        type: 'ok',
        text: '선택한 위치를 위치도로 저장했습니다. 매각자료 입지 장표에 반영됩니다.'
      });
      setShowMapPicker(false);
    } catch (e) {
      setMapPickerMsg({
        type: 'error',
        text: e && e.message || '지도를 저장하지 못했습니다.'
      });
    }
  };
  const [alts, setAlts] = useState(INITIAL_ALTS);
  const [selectedAltId, setSelectedAltId] = useState('alt1');
  const [saleMode, setSaleMode] = useState('project');
  const [siteMapImg, setSiteMapImg] = useState(() => {
    try {
      return localStorage.getItem('fastfive_sale_map_img') || '';
    } catch (e) {
      return '';
    }
  });
  const [mapSource, setMapSource] = useState(() => {
    try {
      return localStorage.getItem('fastfive_map_source') || 'VWORLD';
    } catch (e) {
      return 'VWORLD';
    }
  });
  // 자동 생성한 위치도의 기준 주소(같은 주소면 다시 만들지 않는다) / 직접 올린 위치도는 자동 생성으로 덮어쓰지 않는다
  const siteMapAddrRef = useRef((() => {
    try {
      return localStorage.getItem('fastfive_sale_map_addr') || '';
    } catch (e) {
      return '';
    }
  })());
  const siteMapManualRef = useRef((() => {
    try {
      return localStorage.getItem('fastfive_map_source') === 'UPLOAD';
    } catch (e) {
      return false;
    }
  })());
  const siteMapBusyRef = useRef(false);
  const [siteMapMsg, setSiteMapMsg] = useState(null);
  const mapCaption = '위치도 · ' + (mapSource === 'OSM' ? 'OpenStreetMap' : mapSource === 'NAVER' ? '네이버' : mapSource === 'UPLOAD' ? '직접 업로드' : 'VWorld');
  const siteMapAddrNorm = v => String(v === undefined || v === null ? '' : v).split(' / ')[0].trim().replace(/\s*\([^)]*\)\s*$/, '').replace(/번지\s*$/, '').trim();
  const applySiteMap = (url, source, addr, manual) => {
    setSiteMapImg(url || '');
    setMapSource(source || 'VWORLD');
    siteMapAddrRef.current = addr || '';
    siteMapManualRef.current = !!manual;
    try {
      if (url) localStorage.setItem('fastfive_sale_map_img', url);else localStorage.removeItem('fastfive_sale_map_img');
      localStorage.setItem('fastfive_map_source', source || 'VWORLD');
      if (addr) localStorage.setItem('fastfive_sale_map_addr', addr);else localStorage.removeItem('fastfive_sale_map_addr');
    } catch (err) {}
  };
  // 주소 → VWorld 좌표 → 네이버 지도 타일 캡처. force=false 면 직접 올린 이미지·같은 주소는 그대로 둔다.
  const autoSiteMap = async (addrInput, force) => {
    const raw = String(addrInput === undefined ? address || '' : addrInput || '').split(' / ')[0].trim();
    if (!raw) return '';
    if (siteMapBusyRef.current) return '';
    if (!force && siteMapManualRef.current) return '';
    if (!/(특별시|광역시|구|동|로|길|번지)/.test(raw)) return '';
    const norm = siteMapAddrNorm(raw);
    if (!force && siteMapImg && siteMapAddrRef.current === norm) {
      // 제안서 위치도 칸은 정사각형 — 예전에 가로로(1200×560) 만든 자동 위치도는 정사각형으로 다시 만든다
      const dims = await loadImageNaturalSize(siteMapImg);
      if (dims && dims.w > 0 && dims.h > 0 && Math.abs(dims.w - dims.h) <= Math.max(dims.w, dims.h) * 0.03) return siteMapImg;
    }
    siteMapBusyRef.current = true;
    setSiteMapMsg({
      type: 'info',
      text: '주소로 위치도(네이버 지도)를 만드는 중…'
    });
    try {
      const key = apiKeys && apiKeys.vworld || EMBEDDED_SITE_API_KEYS.vworld;
      const pt = await geocodeAddressVworld(raw, key);
      // 제안서·매각자료의 위치도 슬롯(정사각형)에 꽉 차게 정사각형으로 캡처한다
      const url = await captureNaverMap(pt.lat, pt.lng, 16, 1000, 1000);
      applySiteMap(url, 'NAVER', norm, false);
      setSiteMapMsg({
        type: 'ok',
        text: '주소로 위치도를 자동 생성했습니다 (네이버 지도).'
      });
      return url;
    } catch (err) {
      setSiteMapMsg({
        type: 'warn',
        text: '위치도를 자동 생성하지 못했습니다: ' + (err && err.message || err)
      });
      return '';
    } finally {
      siteMapBusyRef.current = false;
    }
  };
  const clearSiteMap = () => {
    applySiteMap('', 'VWORLD', '', false);
    setSiteMapMsg(null);
  };
  // 저장본을 불러왔거나 이전에 저장된 자동 생성 위치도가 정사각형(제안서·대시보드 카드 비율)이 아니면
  // 예전 가로(1200×560) 캡처라도 같은 주소로 정사각형 위치도를 자동으로 다시 만든다. 직접 올린 이미지(UPLOAD)는 그대로 둔다.
  useEffect(() => {
    if (!siteMapImg || mapSource === 'UPLOAD') return undefined;
    let cancelled = false;
    (async () => {
      const dims = await loadImageNaturalSize(siteMapImg);
      if (cancelled || !dims || !dims.w || !dims.h) return;
      if (Math.abs(dims.w - dims.h) <= Math.max(dims.w, dims.h) * 0.03) return;
      const addr = siteMapAddrRef.current || address;
      if (addr) autoSiteMap(addr, true);
    })();
    return () => {
      cancelled = true;
    };
  }, [siteMapImg, mapSource]);
  // 준공 자산 매각자료의 순운영수익(NOI) 계산에 쓰는 운영비율(연 임대수익 대비 %)
  const [opexRate, setOpexRate] = useState(() => {
    try {
      const v = localStorage.getItem('fastfive_sale_opex_rate');
      if (v !== null && v !== '' && !isNaN(Number(v))) return Number(v);
    } catch (e) {}
    return 12;
  });
  const handleOpexRate = e => {
    const v = Math.max(0, Math.min(60, Number(e.target.value) || 0));
    setOpexRate(v);
    try {
      localStorage.setItem('fastfive_sale_opex_rate', String(v));
    } catch (err) {}
  };
  const handleSiteImage = e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = ev.target.result;
      applySiteMap(dataUrl, 'UPLOAD', '', true);
      setSiteMapMsg({
        type: 'ok',
        text: '위치도 이미지를 직접 올렸습니다 (주소 자동 생성으로 덮어쓰지 않음).'
      });
    };
    reader.readAsDataURL(file);
    e.target.value = null;
  };
  const fileInputRef = useRef(null);
  const logoInputRef = useRef(null);
  const handleLogoUpload = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      const dataUrl = event.target.result;
      setCoverLogoSrc(dataUrl);
      setLogoLoadError(false);
      try {
        localStorage.setItem('fastfive_cover_logo_cmyk_gr', dataUrl);
      } catch (err) {}
    };
    reader.readAsDataURL(file);
    e.target.value = null;
  };
  const toggleZoning = option => {
    if (zoning.includes(option)) {
      if (zoning.length > 1) setZoning(zoning.filter(item => item !== option));
    } else {
      setZoning([...zoning, option]);
    }
  };
  const updateAlt = (altId, patch) => {
    setAlts(prev => prev.map(a => a.id === altId ? {
      ...a,
      ...patch
    } : a));
  };
  const toggleAltEnabled = (altId, nextVal) => {
    if (!nextVal) {
      const enabledCount = alts.filter(a => a.enabled).length;
      if (enabledCount <= 1) {
        alert('최소 1개 이상의 대안(ALT)은 활성화되어 있어야 합니다.');
        return;
      }
    }
    updateAlt(altId, {
      enabled: nextVal
    });
    if (nextVal) setSelectedAltId(altId);
  };
  const copyFromAlt = (sourceId, targetId) => {
    if (sourceId === targetId) return;
    const src = alts.find(a => a.id === sourceId);
    if (!src) return;
    const clonedFloors = src.floors.map((f, i) => ({
      ...f,
      id: Date.now() + i
    }));
    updateAlt(targetId, {
      buildingAreaSqm: src.buildingAreaSqm,
      parkingLegal: src.parkingLegal,
      parkingPlanned: src.parkingPlanned,
      elevatorCount: src.elevatorCount,
      floors: clonedFloors,
      periodDemolition: src.periodDemolition,
      periodDesign: src.periodDesign,
      periodConstruction: src.periodConstruction,
      periodInterior: src.periodInterior,
      usePurchase: src.usePurchase,
      useLoan: src.useLoan !== false,
      purchasePrice: src.purchasePrice,
      demolitionCost: src.demolitionCost,
      constructionCost: src.constructionCost,
      tiCost: src.tiCost,
      consultingCost: src.consultingCost,
      otherCost: src.otherCost,
      purchaseLoanRatio: src.purchaseLoanRatio,
      purchaseInterestRate: src.purchaseInterestRate,
      constructionLoanRatio: src.constructionLoanRatio,
      constructionInterestRate: src.constructionInterestRate,
      includeTiInConstructionLoan: src.includeTiInConstructionLoan,
      bizType: src.bizType || 'office',
      costAuto: src.costAuto ? {
        ...src.costAuto
      } : {
        demolition: true,
        construction: true,
        ti: true,
        consulting: true
      },
      useMarket: src.useMarket !== false,
      rentMarket: src.rentMarket,
      useFixed: src.useFixed,
      rentFixed: src.rentFixed,
      useMG: src.useMG,
      rentMG: src.rentMG,
      useConsign: src.useConsign,
      rentConsign: src.rentConsign,
      capRate: src.capRate,
      customOpinion: src.customOpinion || ''
    });
  };
  const toggleScenarioField = (altItem, field, nextVal) => {
    if (!nextVal) {
      const nextState = {
        useMarket: altItem.useMarket !== false,
        useFixed: !!altItem.useFixed,
        useMG: !!altItem.useMG,
        useConsign: !!altItem.useConsign,
        [field]: false
      };
      if (!nextState.useMarket && !nextState.useFixed && !nextState.useMG && !nextState.useConsign) {
        alert('최소 1개 이상의 임대 수익 시나리오는 활성화(ON)되어야 합니다.');
        return;
      }
    }
    updateAlt(altItem.id, {
      [field]: nextVal
    });
  };
  const currentAlt = useMemo(() => alts.find(a => a.id === selectedAltId) || alts[0], [alts, selectedAltId]);
  const handleSortCurrentFloors = () => updateAlt(currentAlt.id, {
    floors: sortFloorsList(currentAlt.floors)
  });
  const addFloorToCurrent = () => {
    const curFloors = currentAlt.floors;
    const nextId = curFloors.length > 0 ? Math.max(...curFloors.map(f => f.id)) + 1 : 1;
    const countAbove = curFloors.filter(f => f.isAboveGround).length + 1;
    updateAlt(currentAlt.id, {
      floors: [...curFloors, {
        id: nextId,
        name: `${countAbove}층`,
        isAboveGround: true,
        excludeFromFar: false,
        areaSqm: 250,
        exclusiveAreaSqm: 200,
        usage: '업무시설(사무소)',
        note: '-'
      }]
    });
  };
  const duplicateFloorInCurrent = floorId => {
    const curFloors = currentAlt.floors;
    const idx = curFloors.findIndex(f => f.id === floorId);
    if (idx === -1) return;
    const target = curFloors[idx];
    const nextId = curFloors.length > 0 ? Math.max(...curFloors.map(f => f.id)) + 1 : 1;
    const existingNames = new Set(curFloors.map(f => f.name.replace(/\s/g, '')));
    let newName = `${target.name} (복사)`;
    const numMatch = (target.name || '').match(/(\d+)/);
    if (numMatch) {
      let nextNum = parseInt(numMatch[1], 10) + 1;
      let candidate = target.name.replace(/(\d+)/, String(nextNum));
      while (existingNames.has(candidate.replace(/\s/g, '')) && nextNum < 300) {
        nextNum += 1;
        candidate = target.name.replace(/(\d+)/, String(nextNum));
      }
      newName = candidate;
    }
    const duplicatedFloor = {
      ...target,
      id: nextId,
      name: newName
    };
    const nextFloors = [...curFloors];
    nextFloors.splice(idx + 1, 0, duplicatedFloor);
    updateAlt(currentAlt.id, {
      floors: nextFloors
    });
  };
  const removeFloorFromCurrent = floorId => {
    if (currentAlt.floors.length <= 1) return alert('최소 1개 이상의 층 정보가 필요합니다.');
    updateAlt(currentAlt.id, {
      floors: currentAlt.floors.filter(f => f.id !== floorId)
    });
  };
  const updateCurrentFloor = (floorId, field, value) => {
    const nextFloors = currentAlt.floors.map(f => {
      if (f.id === floorId) {
        const updated = {
          ...f,
          [field]: value
        };
        if (field === 'isAboveGround' && !value) updated.excludeFromFar = false;
        if (field === 'areaSqm') {
          updated.areaSqm = value || 0;
          if (!f.exclusiveManuallyEdited) updated.exclusiveAreaSqm = parseFloat(((value || 0) * 0.75).toFixed(1));
        }
        if (field === 'exclusiveAreaSqm') {
          updated.exclusiveAreaSqm = value || 0;
          updated.exclusiveManuallyEdited = true;
        }
        return updated;
      }
      return f;
    });
    updateAlt(currentAlt.id, {
      floors: nextFloors
    });
  };
  const altsWithMetrics = useMemo(() => alts.map(alt => ({
    ...alt,
    metrics: computeAltMetrics(alt, landAreaSqm, existingBldgAboveSqm)
  })), [alts, landAreaSqm, existingBldgAboveSqm]);
  const enabledAlts = useMemo(() => altsWithMetrics.filter(a => a.enabled), [altsWithMetrics]);
  const currentAltFull = useMemo(() => altsWithMetrics.find(a => a.id === currentAlt.id) || altsWithMetrics[0], [altsWithMetrics, currentAlt.id]);
  const m = currentAltFull.metrics;

  // 사업비 자동 반영 — 연면적·전용면적·사업유형·기존 지상층 면적이 바뀌면 자동(ON) 항목을 다시 계산한다
  useEffect(() => {
    setAlts(prev => {
      let dirty = false;
      const next = prev.map(a => {
        const autoFlags = a.costAuto || {};
        const biz = a.bizType || 'office';
        const grossPy = (a.floors || []).reduce((s, f) => s + (Number(f.areaSqm) || 0), 0) * SQM_TO_PYUNG;
        const exclPy = (a.floors || []).reduce((s, f) => s + (Number(f.exclusiveAreaSqm) || 0), 0) * SQM_TO_PYUNG;
        const want = {};
        if (autoFlags.demolition !== false && existingBldgAboveSqm > 0) want.demolitionCost = roundManwon(existingBldgAboveSqm * SQM_TO_PYUNG * COST_UNIT.demolition);
        if (autoFlags.construction !== false) want.constructionCost = roundManwon(grossPy * COST_UNIT.construction);
        if (autoFlags.consulting !== false) want.consultingCost = roundManwon(grossPy * COST_UNIT.consulting);
        if (biz === 'office' && autoFlags.ti !== false) want.tiCost = roundManwon(exclPy * COST_UNIT.tiOffice);
        const patch = {};
        Object.keys(want).forEach(k => {
          if (Math.abs((Number(a[k]) || 0) - want[k]) > 0.5) patch[k] = want[k];
        });
        if (Object.keys(patch).length) {
          dirty = true;
          return {
            ...a,
            ...patch
          };
        }
        return a;
      });
      return dirty ? next : prev;
    });
  }, [alts, existingBldgAboveSqm]);
  const costAutoState = currentAltFull.costAuto || {
    demolition: true,
    construction: true,
    ti: true,
    consulting: true
  };
  const costBizType = currentAltFull.bizType || 'office';
  const setCostManual = (key, field, v) => {
    const nextAuto = {
      demolition: costAutoState.demolition !== false,
      construction: costAutoState.construction !== false,
      ti: costAutoState.ti !== false,
      consulting: costAutoState.consulting !== false
    };
    // 공유주거 TI는 '별도 기입' — 수동 입력이어도 자동 플래그는 유지해 공유오피스로 되돌리면 다시 자동 계산
    if (!(key === 'ti' && costBizType !== 'office')) nextAuto[key] = false;
    updateAlt(currentAltFull.id, {
      [field]: v,
      costAuto: nextAuto
    });
  };
  const resetCostAuto = (key, field) => {
    const sug = m.autoCostSuggestion || {};
    const val = key === 'construction' ? sug.construction || 0 : key === 'ti' ? sug.ti || 0 : key === 'consulting' ? sug.consulting || 0 : roundManwon(existingBldgAboveSqm * SQM_TO_PYUNG * COST_UNIT.demolition);
    updateAlt(currentAltFull.id, {
      [field]: val,
      costAuto: {
        demolition: costAutoState.demolition !== false,
        construction: costAutoState.construction !== false,
        ti: costAutoState.ti !== false,
        consulting: costAutoState.consulting !== false,
        [key]: true
      }
    });
  };

  // 모든 ALT 캡처가 같은 px/m 을 쓴다 — 가장 큰 ALT 기준, 매각자료·제안서 동일 값
  const massPxPerM = useMemo(() => {
    try {
      const list = altsWithMetrics.filter(a => a.enabled || a.id === currentAltFull.id);
      return massCaptureScale(list.map(a => massGeom({
        roadW: massingRoad,
        frontW: massingFront,
        area: a.metrics.buildingAreaSqm,
        floors: a.metrics.aboveCount,
        floorH: massingFloorH,
        floorList: a.floors,
        roadSides: massingRoadSides,
        roadWidths: massingRoadWidths
      })));
    } catch (e) {
      return 18;
    }
  }, [altsWithMetrics, massingRoad, massingRoadWidths, massingFront, massingFloorH, massingRoadSides, currentAltFull.id]);
  const altComparisonChartData = useMemo(() => {
    return enabledAlts.map(a => ({
      name: a.code,
      fullTitle: `${a.code} (${a.title})`,
      totalCostEuk: parseFloat((a.metrics.totalProjectCost / 100000000).toFixed(2)),
      salePriceEuk: parseFloat((a.metrics.primaryScenario.salePrice / 100000000).toFixed(2)),
      yieldRate: parseFloat(a.metrics.primaryScenario.yieldRate.toFixed(2))
    }));
  }, [enabledAlts]);
  const currentRevenueChartData = useMemo(() => {
    return m.activeScenarios.map(sc => ({
      name: sc.shortLabel,
      rent: Math.round(sc.monthly / 10000),
      yieldRate: parseFloat(sc.yieldRate.toFixed(2)),
      salePrice: parseFloat((sc.salePrice / 100000000).toFixed(2)),
      barColor: sc.barColor,
      saleBarColor: sc.saleBarColor
    }));
  }, [m.activeScenarios]);
  const formatFloorNote = floor => {
    const tags = [];
    if (floor.isAboveGround && floor.excludeFromFar) tags.push('[용적률 제외]');
    if (floor.note && floor.note !== '-') tags.push(floor.note);
    return tags.length > 0 ? tags.join(' ') : '-';
  };
  const formatNum = num => new Intl.NumberFormat('ko-KR').format(Math.round(num || 0));
  const formatNum2 = num => new Intl.NumberFormat('ko-KR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(num || 0);
  const formatMoneyEuk = amount => {
    if (!amount) return '0원';
    const sign = amount < 0 ? '-' : '';
    const abs = Math.abs(amount);
    const euk = Math.floor(abs / 100000000);
    const remainder = abs % 100000000;
    const man = Math.round(remainder / 10000);
    if (euk > 0 && man > 0) return `${sign}${euk}억 ${formatNum(man)}만원`;
    if (euk > 0) return `${sign}${euk}억원`;
    return `${sign}${formatNum(man)}만원`;
  };
  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }, []);
  const landAreaPyung = landAreaSqm * SQM_TO_PYUNG;
  const bestSaleAlt = useMemo(() => {
    if (enabledAlts.length === 0) return null;
    return [...enabledAlts].sort((a, b) => b.metrics.primaryScenario.salePrice - a.metrics.primaryScenario.salePrice)[0];
  }, [enabledAlts]);
  const bestYieldAlt = useMemo(() => {
    if (enabledAlts.length === 0) return null;
    return [...enabledAlts].sort((a, b) => b.metrics.primaryScenario.yieldRate - a.metrics.primaryScenario.yieldRate)[0];
  }, [enabledAlts]);

  // 외부 스크립트 동적 로더 (ExcelJS 백업 로드용)
  const loadExternalScript = src => new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) return resolve();
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });

  // 1. PPT 제안서 생성 (A4 감성 와이드 리디자인 + Pretendard 고정 + 여백 최적화 + 엑셀 연동 네이티브 차트)
  const handleGeneratePPTX = async () => {
    try {
      if (!window.PptxGenJS) {
        alert('PPT 라이브러리가 로드되지 않았습니다.');
        return;
      }
      const pptx = new window.PptxGenJS();
      pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 inch (여백 확보용 표준 16:9 와이드)
      const F = 'Pretendard';
      pptx.theme = {
        headFontFace: F,
        bodyFontFace: F
      };
      const C = {
        main: '10543D',
        light: '1B8C66',
        dark: '0B3A2A',
        bg: 'F2F6F4',
        thBg: 'F4F7F6',
        altRow: 'FAFBFB',
        slate900: '0F172A',
        slate700: '334155',
        slate500: '64748B',
        slate400: '94A3B8',
        border: 'E2E8F0',
        borderStrong: 'CBD5E1',
        amberBg: 'FEF3C7',
        amberText: '92400E',
        rose: 'E11D48',
        white: 'FFFFFF'
      };

      // A4 제안서 스타일 테두리 (세로선 제거, 정갈한 상하 라인)
      const bHeader = [{
        pt: 1.5,
        color: C.main
      }, {
        type: 'none'
      }, {
        pt: 1.0,
        color: C.borderStrong
      }, {
        type: 'none'
      }];
      const bBody = [{
        pt: 0.5,
        color: C.border
      }, {
        type: 'none'
      }, {
        pt: 0.5,
        color: C.border
      }, {
        type: 'none'
      }];
      const bHighlight = [{
        pt: 1.2,
        color: C.main
      }, {
        type: 'none'
      }, {
        pt: 1.2,
        color: C.main
      }, {
        type: 'none'
      }];
      const bPrimary = [{
        pt: 1.0,
        color: C.main
      }, {
        type: 'none'
      }, {
        pt: 1.0,
        color: C.main
      }, {
        type: 'none'
      }];
      const thCell = (text, align = 'center') => ({
        text,
        options: {
          fill: {
            color: C.thBg
          },
          color: C.slate900,
          bold: true,
          align,
          fontFace: F,
          fontSize: 8.2,
          border: bHeader,
          valign: 'middle'
        }
      });
      const tdCell = (text, opts = {}) => ({
        text: String(text ?? '-'),
        options: {
          fill: {
            color: opts.bg || C.white
          },
          color: opts.color || C.slate700,
          bold: !!opts.bold,
          align: opts.align || 'center',
          fontFace: F,
          fontSize: opts.fontSize || 8.0,
          border: opts.border || bBody,
          valign: 'middle'
        }
      });

      // 마스터 슬라이드 정의 (넉넉한 좌우 0.65인치 여백)
      pptx.defineSlideMaster({
        title: 'FF_MASTER',
        background: {
          color: C.white
        },
        objects: [{
          rect: {
            x: 0,
            y: 0,
            w: '100%',
            h: 0.05,
            fill: {
              color: C.main
            }
          }
        }, {
          text: {
            text: 'FASTFIVE',
            options: {
              x: 0.65,
              y: 0.22,
              w: 1.1,
              h: 0.25,
              fontSize: 10.5,
              bold: true,
              color: C.main,
              fontFace: F
            }
          }
        }, {
          text: {
            text: 'BUILDING SOLUTION',
            options: {
              x: 1.58,
              y: 0.23,
              w: 2.5,
              h: 0.25,
              fontSize: 8.5,
              bold: true,
              color: C.slate400,
              fontFace: F
            }
          }
        }, {
          text: {
            text: `${projectTitle}  ·  ${address}`,
            options: {
              x: 6.0,
              y: 0.23,
              w: 6.68,
              h: 0.25,
              fontSize: 8.2,
              color: C.slate500,
              align: 'right',
              fontFace: F
            }
          }
        }, {
          rect: {
            x: 0.65,
            y: 0.54,
            w: 12.03,
            h: 0.01,
            fill: {
              color: C.border
            }
          }
        }, {
          rect: {
            x: 0.65,
            y: 7.06,
            w: 12.03,
            h: 0.01,
            fill: {
              color: C.border
            }
          }
        }, {
          text: {
            text: 'CONFIDENTIAL · FASTFIVE VALUE CONSULTING PROPOSAL',
            options: {
              x: 0.65,
              y: 7.13,
              w: 6.0,
              h: 0.22,
              fontSize: 7.5,
              color: C.slate400,
              fontFace: F
            }
          }
        }],
        slideNumber: {
          x: 12.18,
          y: 7.13,
          w: 0.5,
          h: 0.22,
          color: C.slate500,
          fontSize: 8,
          align: 'right',
          fontFace: F
        }
      });
      const addSlideHeader = (slide, codeTag, title, subtitle) => {
        slide.addText(codeTag, {
          x: 0.65,
          y: 0.68,
          w: 8.0,
          h: 0.2,
          fontSize: 8.5,
          bold: true,
          color: C.light,
          fontFace: F
        });
        slide.addText(title, {
          x: 0.65,
          y: 0.88,
          w: 9.5,
          h: 0.34,
          fontSize: 16,
          bold: true,
          color: C.slate900,
          fontFace: F
        });
        slide.addText(subtitle, {
          x: 0.65,
          y: 1.22,
          w: 11.5,
          h: 0.22,
          fontSize: 8.8,
          color: C.slate500,
          fontFace: F
        });
      };
      const addSectionLabel = (slide, x, y, text, rightNote = '', w = 5.5) => {
        slide.addShape(pptx.ShapeType.rect, {
          x,
          y: y + 0.04,
          w: 0.06,
          h: 0.16,
          fill: {
            color: C.main
          }
        });
        slide.addText(text, {
          x: x + 0.12,
          y,
          w: w - 0.12,
          h: 0.24,
          fontSize: 9.8,
          bold: true,
          color: C.main,
          fontFace: F
        });
        if (rightNote) {
          slide.addText(rightNote, {
            x: x + w - 2.3,
            y: y + 0.02,
            w: 2.3,
            h: 0.2,
            fontSize: 7.8,
            color: C.slate400,
            align: 'right',
            fontFace: F
          });
        }
      };
      const addKpiCard = (slide, x, y, w, h, label, value, sub, theme = 'white') => {
        const bgMap = {
          white: C.white,
          soft: C.bg,
          primary: C.main
        };
        const lineMap = {
          white: C.border,
          soft: 'CBE0D8',
          primary: C.main
        };
        const labelColor = theme === 'primary' ? 'A7F3D0' : theme === 'soft' ? C.main : C.slate500;
        const valColor = theme === 'primary' ? C.white : theme === 'soft' ? C.main : C.slate900;
        const subColor = theme === 'primary' ? 'D1FAE5' : C.slate500;
        slide.addShape(pptx.ShapeType.roundRect, {
          x,
          y,
          w,
          h,
          rectRadius: 0.06,
          fill: {
            color: bgMap[theme]
          },
          line: {
            color: lineMap[theme],
            pt: 0.75
          }
        });
        slide.addText(label, {
          x: x + 0.14,
          y: y + 0.09,
          w: w - 0.28,
          h: 0.18,
          fontSize: 7.8,
          bold: true,
          color: labelColor,
          fontFace: F
        });
        slide.addText(value, {
          x: x + 0.14,
          y: y + 0.28,
          w: w - 0.28,
          h: 0.28,
          fontSize: 12.2,
          bold: true,
          color: valColor,
          fontFace: F
        });
        if (sub) {
          slide.addText(sub, {
            x: x + 0.14,
            y: y + 0.56,
            w: w - 0.28,
            h: 0.18,
            fontSize: 7.3,
            color: subColor,
            fontFace: F
          });
        }
      };
      const zoningText = Array.isArray(zoning) ? zoning.join(', ') : zoning;
      const activeAltCodes = enabledAlts.map(a => a.code).join(' · ');

      // =========================================================================
      // [표지] 좌측 그린바 제거 + 중앙 밸런스 정렬 + 회사 로고 비율 최적화 반영
      // =========================================================================
      const slide0 = pptx.addSlide();
      slide0.background = {
        color: C.white
      };
      const activeLogoSrc = !logoLoadError && coverLogoSrc && coverLogoSrc.startsWith('data:image') ? coverLogoSrc : DEFAULT_LOGO_DATA_URI;
      if (activeLogoSrc && activeLogoSrc.startsWith('data:image')) {
        let logoW = 1.724;
        let logoH = 0.796;
        if (activeLogoSrc !== DEFAULT_LOGO_DATA_URI) {
          try {
            const dims = await new Promise(resolve => {
              const img = new Image();
              img.onload = () => resolve({
                w: img.naturalWidth,
                h: img.naturalHeight
              });
              img.onerror = () => resolve(null);
              img.src = activeLogoSrc;
            });
            if (dims && dims.w > 0 && dims.h > 0) {
              const ratio = dims.w / dims.h;
              // 기본 패스트파이브 빌딩솔루션 로고 비율(~2.40)인 경우 지정 규격(1.724 x 0.796) 유지, 타 로고 업로드 시 비율 자동 보정
              if (Math.abs(ratio - 2.4036) > 0.15) {
                logoH = 0.796;
                logoW = Number(Math.min(3.2, logoH * ratio).toFixed(3));
                logoH = Number((logoW / ratio).toFixed(3));
              }
            }
          } catch (e) {}
        }
        slide0.addImage({
          data: activeLogoSrc,
          x: 0.914,
          y: 0.596,
          w: logoW,
          h: logoH
        });
      } else {
        slide0.addText('FASTFIVE', {
          x: 0.914,
          y: 0.74,
          w: 1.5,
          h: 0.3,
          fontSize: 14,
          bold: true,
          color: C.main,
          fontFace: F
        });
        slide0.addText('BUILDING SOLUTION', {
          x: 2.134,
          y: 0.76,
          w: 3.0,
          h: 0.28,
          fontSize: 11,
          bold: true,
          color: C.slate400,
          fontFace: F
        });
      }
      slide0.addShape(pptx.ShapeType.roundRect, {
        x: 9.264,
        y: 0.72,
        w: 2.85,
        h: 0.34,
        rectRadius: 0.05,
        fill: {
          color: C.bg
        },
        line: {
          type: 'none'
        }
      });
      slide0.addText('VALUE CONSULTING PROPOSAL', {
        x: 9.264,
        y: 0.72,
        w: 2.85,
        h: 0.34,
        fontSize: 8.2,
        bold: true,
        color: C.main,
        align: 'center',
        valign: 'middle',
        fontFace: F
      });
      slide0.addText('VALUE-ADD (YOUR) BUILDING.', {
        x: 0.914,
        y: 2.05,
        w: 8.0,
        h: 0.26,
        fontSize: 10,
        bold: true,
        color: C.light,
        charSpacing: 1.2,
        fontFace: F
      });
      slide0.addText(projectTitle, {
        x: 0.914,
        y: 2.36,
        w: 10.6,
        h: 0.9,
        fontSize: 25,
        bold: true,
        color: C.slate900,
        valign: 'top',
        fontFace: F
      });
      slide0.addShape(pptx.ShapeType.rect, {
        x: 0.914,
        y: 3.42,
        w: 0.75,
        h: 0.05,
        fill: {
          color: C.main
        }
      });

      // 대상지 요약 카드 (클릭 수정 가능한 독립 도형)
      slide0.addShape(pptx.ShapeType.roundRect, {
        x: 0.914,
        y: 3.78,
        w: 11.2,
        h: 1.82,
        rectRadius: 0.06,
        fill: {
          color: 'F6F9F8'
        },
        line: {
          color: 'DCE7E3',
          pt: 0.75
        }
      });
      slide0.addShape(pptx.ShapeType.rect, {
        x: 0.914,
        y: 3.78,
        w: 0.07,
        h: 1.82,
        fill: {
          color: C.main
        }
      });
      slide0.addText('SITE LOCATION · 대상지 주소', {
        x: 1.234,
        y: 3.96,
        w: 5.0,
        h: 0.2,
        fontSize: 8,
        bold: true,
        color: C.main,
        fontFace: F
      });
      slide0.addText(address || '대지 위치를 입력해주세요', {
        x: 1.234,
        y: 4.18,
        w: 10.5,
        h: 0.34,
        fontSize: 14.5,
        bold: true,
        color: C.slate900,
        fontFace: F
      });
      slide0.addShape(pptx.ShapeType.rect, {
        x: 1.234,
        y: 4.65,
        w: 10.6,
        h: 0.01,
        fill: {
          color: C.border
        }
      });
      const coverMeta = [{
        label: '용도지역',
        val: zoningText,
        x: 1.234,
        w: 3.2
      }, {
        label: '대지면적',
        val: `${formatNum2(landAreaSqm)}㎡ (${formatNum2(landAreaPyung)}평)`,
        x: 4.614,
        w: 2.5
      }, {
        label: '법정 건폐율 / 용적률',
        val: `${formatNum2(legalBcr)}% / ${formatNum2(legalFar)}%`,
        x: 7.314,
        w: 2.2
      }, {
        label: '검토 대안 구성',
        val: activeAltCodes,
        x: 9.714,
        w: 2.2,
        highlight: true
      }];
      coverMeta.forEach(item => {
        slide0.addText(item.label, {
          x: item.x,
          y: 4.82,
          w: item.w,
          h: 0.2,
          fontSize: 7.8,
          color: C.slate500,
          fontFace: F
        });
        slide0.addText(item.val, {
          x: item.x,
          y: 5.04,
          w: item.w,
          h: 0.35,
          fontSize: 9.2,
          bold: true,
          color: item.highlight ? C.main : C.slate900,
          fontFace: F
        });
      });
      slide0.addShape(pptx.ShapeType.rect, {
        x: 0.914,
        y: 6.42,
        w: 11.2,
        h: 0.01,
        fill: {
          color: C.border
        }
      });
      slide0.addText('패스트파이브(주) 밸류컨설팅그룹', {
        x: 0.914,
        y: 6.55,
        w: 5.0,
        h: 0.22,
        fontSize: 9.2,
        bold: true,
        color: C.slate900,
        fontFace: F
      });
      slide0.addText('건물의 잠재력을 발견하고, 새로운 가치를 설계합니다.', {
        x: 0.914,
        y: 6.77,
        w: 5.0,
        h: 0.2,
        fontSize: 8,
        color: C.slate400,
        fontFace: F
      });
      slide0.addText(`DATE OF ISSUE  ·  ${todayStr}`, {
        x: 8.514,
        y: 6.62,
        w: 3.6,
        h: 0.24,
        fontSize: 8.5,
        bold: true,
        color: C.slate700,
        align: 'right',
        fontFace: F
      });

      // =========================================================================
      // [종합 비교] 대안별 비교 테이블 + 내장 엑셀 연동 차트 + 검토 의견 카드
      // =========================================================================
      const slideComp = pptx.addSlide({
        masterName: 'FF_MASTER'
      });
      addSlideHeader(slideComp, '00  EXECUTIVE SUMMARY & ALTERNATIVES', '대안별(ALT) 사업성 종합 비교', `공통 대지면적 ${formatNum2(landAreaSqm)}㎡ (${formatNum2(landAreaPyung)}평)  ·  법정 건폐율 ${formatNum2(legalBcr)}% / 용적률 ${formatNum2(legalFar)}%${isDistrictPlan ? `  ·  지구단위계획(${districtPlanNote || '확인'})` : ''}`);

      // 좌측 비교 표 (폭 7.45인치, 폰트 7.8~8.2pt로 슬림화)
      addSectionLabel(slideComp, 0.65, 1.56, '00-1. 대안별 핵심 지표 비교', `활성 대안 ${enabledAlts.length}개`, 7.45);
      const altColW = Number((5.85 / enabledAlts.length).toFixed(2));
      const compColW = [1.6, ...enabledAlts.map(() => altColW)];
      const compRows = [[thCell('검토 항목'), ...enabledAlts.map(a => thCell(`${a.code}\n${a.title}`))], [tdCell('전체 사업기간', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(`총 ${a.metrics.totalPeriodMonths}개월 (설계${a.metrics.periodDesign}[철거${a.metrics.periodDemolition}병행]·건축${a.metrics.periodConstruction}·TI ${a.metrics.periodInterior})`, {
        align: 'right',
        fontSize: 7.6
      }))], [tdCell('건축 규모 (층수)', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(`지상 ${a.metrics.aboveCount}층 / 지하 ${a.metrics.belowCount}층 (전체 ${a.metrics.aboveCount + a.metrics.belowCount}개층)`, {
        bg: C.altRow,
        align: 'right',
        fontSize: 7.8
      }))], [tdCell('건폐율 / 용적률', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(`건폐 ${formatNum2(a.metrics.bcr)}% / 용적 ${formatNum2(a.metrics.far)}%`, {
        align: 'right',
        bold: true
      }))], [tdCell('연면적 / 전용면적', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(`연 ${formatNum2(a.metrics.totalGrossAreaPyung)}평 / 전용 ${formatNum2(a.metrics.totalExclusiveAreaPyung)}평`, {
        bg: C.altRow,
        align: 'right'
      }))], [tdCell('순공사비 (건축+TI)', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(`${formatMoneyEuk(a.metrics.pureConstructionCost)} (${formatNum(Math.round(a.metrics.units.pureConstruction / 10000))}만/평)`, {
        align: 'right',
        color: C.main,
        bold: true
      }))], [tdCell('총 사업비 합계', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(`${formatMoneyEuk(a.metrics.totalProjectCost)}${a.usePurchase ? ' [매입포함]' : ''}`, {
        bg: C.altRow,
        align: 'right',
        bold: true,
        color: C.slate900
      }))], [tdCell('[총 대출금 / 월 이자]', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(a.metrics.loanEnabled === false ? '대출 없음' : `[${formatMoneyEuk(a.metrics.totalLoanAmount)} / ${formatMoneyEuk(a.metrics.totalMonthlyInterest)}]`, {
        align: 'right',
        bold: true,
        fontSize: 7.6
      }))], [tdCell('대출 세부 (매입/공사)', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(a.metrics.loanEnabled === false ? '대출 없음 (전액 자기자금)' : `매입 ${formatMoneyEuk(a.metrics.purchaseLoanAmount)} · 공사 ${formatMoneyEuk(a.metrics.constructionLoanAmount)}`, {
        bg: C.altRow,
        align: 'right',
        fontSize: 7.4,
        color: C.slate500
      }))], [tdCell('목표 월/연 임대수익', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(`월 ${formatMoneyEuk(a.metrics.primaryScenario.monthly)} (연 ${formatMoneyEuk(a.metrics.primaryScenario.annual)})`, {
        align: 'right',
        bold: true,
        fontSize: 7.6
      }))], [tdCell('총사업비 대비 수익률', {
        bg: C.bg,
        bold: true,
        color: C.main,
        border: bHighlight
      }), ...enabledAlts.map(a => tdCell(`${formatNum2(a.metrics.primaryScenario.yieldRate)}% (${a.metrics.primaryScenario.shortLabel})`, {
        bg: C.bg,
        align: 'right',
        bold: true,
        color: C.main,
        border: bHighlight
      }))], [tdCell('예상 매각가 (Exit)', {
        bg: C.main,
        bold: true,
        color: C.white,
        border: bPrimary
      }), ...enabledAlts.map(a => tdCell(`${formatMoneyEuk(a.metrics.primaryScenario.salePrice)} (Cap ${formatNum2(a.capRate)}%)`, {
        bg: C.main,
        align: 'right',
        bold: true,
        color: C.white,
        border: bPrimary
      }))], [tdCell('예상 개발이익', {
        bg: C.thBg,
        bold: true
      }), ...enabledAlts.map(a => tdCell(formatMoneyEuk(a.metrics.primaryScenario.devProfit), {
        bg: C.altRow,
        align: 'right',
        bold: true,
        color: a.metrics.primaryScenario.devProfit >= 0 ? C.main : C.rose
      }))]];
      slideComp.addTable(compRows, {
        x: 0.65,
        y: 1.88,
        w: 7.45,
        colW: compColW,
        rowH: 0.37
      });

      // 우측 상단: 엑셀 데이터 편집 가능한 네이티브 비교 차트
      addSectionLabel(slideComp, 8.35, 1.56, '00-2. 총사업비 vs 예상 매각가 (억원)', '우클릭 → 데이터 편집 가능', 4.33);
      slideComp.addShape(pptx.ShapeType.roundRect, {
        x: 8.35,
        y: 1.88,
        w: 4.33,
        h: 3.18,
        rectRadius: 0.06,
        fill: {
          color: C.white
        },
        line: {
          color: C.border,
          pt: 0.75
        }
      });
      slideComp.addChart(pptx.ChartType.bar, [{
        name: '총 사업비 (억원)',
        labels: enabledAlts.map(a => a.code),
        values: enabledAlts.map(a => Number((a.metrics.totalProjectCost / 100000000).toFixed(2)) || 0)
      }, {
        name: '예상 매각가 (억원)',
        labels: enabledAlts.map(a => a.code),
        values: enabledAlts.map(a => Number((a.metrics.primaryScenario.salePrice / 100000000).toFixed(2)) || 0)
      }], {
        x: 8.48,
        y: 2.0,
        w: 4.08,
        h: 2.95,
        barDir: 'col',
        barGrouping: 'clustered',
        chartColors: [C.slate400, C.main],
        showLegend: true,
        legendPos: 't',
        legendFontFace: F,
        legendFontSize: 8,
        showValue: true,
        dataLabelPosition: 'outEnd',
        dataLabelFontSize: 7.5,
        dataLabelFontFace: F,
        dataLabelColor: C.slate700,
        catAxisLabelFontFace: F,
        catAxisLabelFontSize: 8.5,
        catAxisLabelColor: C.slate900,
        valAxisLabelFontFace: F,
        valAxisLabelFontSize: 7.5,
        valAxisLabelColor: C.slate500,
        valGridLine: {
          color: C.border,
          size: 0.5
        },
        catGridLine: {
          style: 'none'
        }
      });

      // 우측 하단: 종합 검토 의견 카드 (개별 텍스트 상자로 바로 편집 가능)
      slideComp.addShape(pptx.ShapeType.roundRect, {
        x: 8.35,
        y: 5.22,
        w: 4.33,
        h: 1.56,
        rectRadius: 0.06,
        fill: {
          color: C.bg
        },
        line: {
          color: 'CBE0D8',
          pt: 0.75
        }
      });
      slideComp.addText('종합 검토 의견 (Executive Insight)', {
        x: 8.52,
        y: 5.34,
        w: 4.0,
        h: 0.22,
        fontSize: 8.8,
        bold: true,
        color: C.main,
        fontFace: F
      });
      const customAltNotes = enabledAlts.filter(a => a.customOpinion && a.customOpinion.trim()).map(a => `• [${a.code}] ${a.customOpinion.trim()}`).join('\n');
      const summaryOpinion = `• 대상지(${formatNum2(landAreaPyung)}평)에 대해 총 ${enabledAlts.length}개 대안(${enabledAlts.map(a => a.code).join(', ')}) 비교 검토\n` + (bestSaleAlt ? `• 최대 매각가치: ${bestSaleAlt.code}(${bestSaleAlt.title}) → ${formatMoneyEuk(bestSaleAlt.metrics.primaryScenario.salePrice)}\n` : '') + (bestYieldAlt ? `• 최고 수익률: ${bestYieldAlt.code}(${bestYieldAlt.title}) → 연 ${formatNum2(bestYieldAlt.metrics.primaryScenario.yieldRate)}%` : '') + (customAltNotes ? `\n${customAltNotes}` : '');
      slideComp.addText(summaryOpinion, {
        x: 8.52,
        y: 5.6,
        w: 4.0,
        h: 1.05,
        fontSize: 8.0,
        color: C.slate700,
        lineSpacingMultiple: 1.35,
        valign: 'top',
        fontFace: F
      });

      // =========================================================================
      // [00-1 · SITE & LAND] 대지 조회 결과 — 표지 다음 공통 1장 (GD 지시서 2)
      //    · 매각자료 4장과 같은 8행 순서·같은 표기 규칙
      // =========================================================================
      const slideSite = pptx.addSlide({
        masterName: 'FF_MASTER'
      });
      const siteApiArea = addrInfo && addrInfo.area > 0 ? addrInfo.area : 0;
      const siteApiZoning = addrInfo && addrInfo.zoning && addrInfo.zoning.length ? addrInfo.zoning.join(' / ') : '';
      const siteApiUsed = siteApiArea > 0;
      const siteAreaDiff = siteApiUsed && Math.abs(siteApiArea - landAreaSqm) > 0.5;
      const siteZoningText = siteApiZoning || zoningText;
      // 계획 건폐·용적은 대안별로 다르므로 범위로 표기한다 (ALT가 하나면 단일 값)
      const planBcrList = enabledAlts.map(a => a.metrics.bcr);
      const planFarList = enabledAlts.map(a => a.metrics.far);
      const planRange = arr => {
        if (!arr.length) return '-';
        const lo = Math.min.apply(null, arr);
        const hi = Math.max.apply(null, arr);
        return Math.abs(hi - lo) < 0.005 ? `${formatNum2(lo)}%` : `${formatNum2(lo)}~${formatNum2(hi)}%`;
      };
      const siteAddrLen = String(address || '').length;
      const siteDistrictNote = String(districtPlanNote || '').trim();
      let siteDistrictText = '미해당';
      let siteDistrictColor = '64748B';
      let siteDistrictBold = false;
      if (isDistrictPlan) {
        siteDistrictColor = '92400E';
        siteDistrictBold = true;
        siteDistrictText = !siteDistrictNote || siteDistrictNote.length > 40 ? '해당' : '해당 · ' + siteDistrictNote;
      }
      slideSite.addText('00-1  ·  SITE & LAND', {
        x: 0.65,
        y: 0.68,
        w: 8.0,
        h: 0.2,
        fontSize: 8.5,
        bold: true,
        color: C.light,
        fontFace: F
      });
      slideSite.addText('입지 및 토지', {
        x: 0.65,
        y: 0.88,
        w: 9.5,
        h: 0.34,
        fontSize: 16,
        bold: true,
        color: C.slate900,
        fontFace: F
      });
      slideSite.addText(`${siteZoningText} — 법정 용적률 ${formatNum2(legalFar)}% / 계획 ${planRange(planFarList)}, 지구단위계획 ${isDistrictPlan ? '해당' : '미해당'}`, {
        x: 0.65,
        y: 1.22,
        w: 11.5,
        h: 0.22,
        fontSize: 8.8,
        color: C.slate500,
        fontFace: F
      });
      const pLabel = t => ({
        text: String(t ?? '-'),
        options: {
          fill: {
            color: 'F2F6F4'
          },
          color: '64748B',
          bold: true,
          align: 'left',
          fontFace: F,
          fontSize: 7.8,
          border: [{
            pt: 0.5,
            color: 'D8E1DC'
          }, {
            type: 'none'
          }, {
            pt: 0.5,
            color: 'D8E1DC'
          }, {
            type: 'none'
          }],
          valign: 'middle'
        }
      });
      const pValue = (t, o = {}) => ({
        text: String(t ?? '-'),
        options: {
          fill: {
            color: 'FFFFFF'
          },
          color: o.color || '334155',
          bold: !!o.bold,
          align: 'left',
          fontFace: F,
          fontSize: o.fs || 9.0,
          border: [{
            pt: 0.5,
            color: 'D8E1DC'
          }, {
            type: 'none'
          }, {
            pt: 0.5,
            color: 'D8E1DC'
          }, {
            type: 'none'
          }],
          valign: 'middle'
        }
      });
      slideSite.addTable([[pLabel('위치'), pValue(address || '주소 미입력', {
        bold: !!address,
        color: siteAddrLen > 39 ? '334155' : '0F172A',
        fs: siteAddrLen > 39 ? 8.2 : 9.5
      })], [pLabel('대지면적'), pValue(`${formatNum2(siteApiUsed ? siteApiArea : landAreaSqm)}㎡ (${formatNum2((siteApiUsed ? siteApiArea : landAreaSqm) * SQM_TO_PYUNG)}평)`)], [pLabel('용도지역'), pValue(Array.isArray(zoning) ? zoning.join(', ') : siteZoningText)], [pLabel('지구단위계획'), pValue(siteDistrictText, {
        color: siteDistrictColor,
        bold: siteDistrictBold
      })], [pLabel('법정 건폐율'), pValue(`${formatNum2(legalBcr)}% 이하`)], [pLabel('계획 건폐율'), pValue(planRange(planBcrList), {
        bold: true,
        color: C.main
      })], [pLabel('법정 용적률'), pValue(`${formatNum2(legalFar)}% 이하`)], [pLabel('계획 용적률'), pValue(planRange(planFarList), {
        bold: true,
        color: C.main
      })]], {
        x: 0.65,
        y: 1.66,
        w: 6.65,
        colW: [1.62, 5.03],
        rowH: 0.52
      });
      slideSite.addText('용도지역·지구 지정 현황은 인허가 전 최종 확인이 필요합니다. 위치도는 참고용으로 축척을 표시하지 않습니다. 대지면적 등 기재값이 등기부등본·토지이용계획확인서와 다를 경우 서류가 우선합니다.', {
        x: 0.65,
        y: 5.94,
        w: 6.65,
        h: 0.5,
        fontSize: 7,
        color: '94A3A8',
        lineSpacingMultiple: 1.28,
        valign: 'top',
        fontFace: F
      });
      if (siteAreaDiff) {
        slideSite.addText(`※ 조회 기준 ${formatNum2(siteApiArea)}㎡ / 입력값 ${formatNum2(landAreaSqm)}㎡ — 확인 후 사용하세요.`, {
          x: 0.65,
          y: 6.5,
          w: 6.65,
          h: 0.2,
          fontSize: 7.2,
          bold: true,
          color: '92400E',
          fontFace: F
        });
      } else if (addrInfo && (addrInfo.jimok || addrInfo.price)) {
        const pBits = [];
        if (addrInfo.jimok) pBits.push('지목 ' + addrInfo.jimok);
        if (addrInfo.price) pBits.push('공시지가 ' + Number(String(addrInfo.price).replace(/[^0-9.]/g, '')).toLocaleString('ko-KR') + '원/㎡');
        if (addrInfo.stdr) pBits.push('기준 ' + addrInfo.stdr);
        slideSite.addText('국토교통부 토지특성정보 · ' + pBits.join(' · '), {
          x: 0.65,
          y: 6.5,
          w: 6.65,
          h: 0.2,
          fontSize: 6.6,
          color: C.slate400,
          fontFace: F
        });
      } else {
        slideSite.addText(`${todayStr}  ·  ${siteApiUsed ? '토지정보 조회 반영' : '직접 입력값'}`, {
          x: 0.65,
          y: 6.5,
          w: 6.65,
          h: 0.2,
          fontSize: 6.6,
          color: C.slate400,
          fontFace: F
        });
      }

      // 위치도 — 정사각형 슬롯, 업로드한 이미지의 원본 비율로 자동 맞춤(잘림·왜곡 없음)
      const pMapDims = siteMapImg ? await loadImageNaturalSize(siteMapImg) : null;
      const pMapSize = 4.7;
      const pMapX = 7.68 + (5.00 - pMapSize) / 2;
      const pMapY = 1.66;
      const pMapBox = {
        x: pMapX,
        y: pMapY,
        w: pMapSize,
        h: pMapSize
      };
      slideSite.addShape(pptx.ShapeType.rect, {
        ...pMapBox,
        fill: {
          color: 'FFFFFF'
        },
        line: {
          type: 'none'
        }
      });
      if (siteMapImg) {
        const fit = squareImageFit(pMapX, pMapY, pMapSize, pMapDims);
        slideSite.addImage({
          data: siteMapImg,
          x: fit.x,
          y: fit.y,
          w: fit.w,
          h: fit.h
        });
        slideSite.addShape(pptx.ShapeType.rect, {
          ...pMapBox,
          fill: {
            type: 'none'
          },
          line: {
            color: 'D8E1DC',
            pt: 0.75
          }
        });
      } else {
        slideSite.addShape(pptx.ShapeType.rect, {
          ...pMapBox,
          fill: {
            color: 'FAFBFB'
          },
          line: {
            color: 'CBD5E1',
            pt: 0.75,
            dashType: 'dash'
          }
        });
        slideSite.addText('[IMAGE SLOT]', {
          ...pMapBox,
          fontSize: 7.5,
          color: '94A3A8',
          align: 'center',
          valign: 'middle',
          charSpacing: 0.8,
          fontFace: F
        });
      }
      slideSite.addText(mapCaption, {
        x: pMapX,
        y: pMapY + pMapSize + 0.06,
        w: pMapSize,
        h: 0.14,
        fontSize: 6.8,
        color: '64748B',
        fontFace: F
      });

      // =========================================================================
      // [ALT별 상세 슬라이드 2장 구성]
      // =========================================================================
      enabledAlts.forEach(alt => {
        const am = alt.metrics;

        // --- 상세 1/2: 건축개요·공정(좌) + 층별 면적표(우) 2단 와이드 구성 ---
        const s1 = pptx.addSlide({
          masterName: 'FF_MASTER'
        });
        addSlideHeader(s1, `${alt.code}  ·  BUILDING & FLOOR PLAN`, `[${alt.code}] ${alt.title} — 건축개요 및 층별 계획`, `전체 사업기간 총 ${am.totalPeriodMonths}개월  ·  연면적 ${formatNum2(am.totalGrossAreaPyung)}평 (${formatNum2(am.totalGrossAreaSqm)}㎡)  ·  전용률 ${formatNum2(am.exclusiveRatio)}%`);

        // 좌측 상단 KPI 미니 카드 4개
        addKpiCard(s1, 0.65, 1.56, 2.48, 0.78, '총 연면적 / 전용면적', `연 ${formatNum2(am.totalGrossAreaPyung)}평`, `전용 ${formatNum2(am.totalExclusiveAreaPyung)}평 (전용률 ${formatNum2(am.exclusiveRatio)}%)`, 'soft');
        addKpiCard(s1, 3.25, 1.56, 2.48, 0.78, '계획 건폐율 / 용적률', `${formatNum2(am.bcr)}% / ${formatNum2(am.far)}%`, `법정 ${formatNum2(legalBcr)}% / ${formatNum2(legalFar)}%`, 'white');
        addKpiCard(s1, 0.65, 2.44, 2.48, 0.78, '전체 사업기간', `총 ${am.totalPeriodMonths}개월`, `설계${am.periodDesign}(철거${am.periodDemolition}병행)·건축${am.periodConstruction}·TI ${am.periodInterior}M`, 'white');
        addKpiCard(s1, 3.25, 2.44, 2.48, 0.78, '주차대수 / 승강기', `주차 ${alt.parkingPlanned}대 · E/V ${alt.elevatorCount}대`, `법정 주차 ${alt.parkingLegal}대 기준`, 'white');

        // 좌측 하단: 건축 및 공정 개요 테이블
        addSectionLabel(s1, 0.65, 3.42, '01. 대지 및 건축개요', '', 5.08);
        // 행 순서는 00-1·매각자료 4장과 동일: 주소 → 대지면적 → 용도지역 → 지구단위 → 건폐(법정·계획) → 용적(법정·계획)
        const altDistrictNote = String(districtPlanNote || '').trim();
        const altDistrictText = isDistrictPlan ? '해당' + (altDistrictNote && altDistrictNote.length <= 26 ? ' · ' + altDistrictNote : '') : '미해당';
        const ovRows = [[thCell('구분'), thCell('계획 내용'), thCell('비고')], [tdCell('대지 위치', {
          bg: C.thBg,
          bold: true
        }), tdCell(address, {
          align: 'center',
          fontSize: 7.4
        }), tdCell('-', {
          color: C.slate400
        })], [tdCell('용도 지역', {
          bg: C.thBg,
          bold: true
        }), tdCell(zoningText, {
          align: 'center',
          fontSize: 7.4
        }), tdCell('-', {
          color: C.slate400
        })], [tdCell('지구단위계획', {
          bg: C.thBg,
          bold: true
        }), tdCell(altDistrictText, {
          align: 'center',
          fontSize: 7.4,
          color: isDistrictPlan ? C.amberText : C.slate700,
          bold: isDistrictPlan
        }), tdCell(isDistrictPlan ? '제약' : '-', {
          fontSize: 7.2,
          color: isDistrictPlan ? C.amberText : C.slate400
        })], [tdCell('대지 면적', {
          bg: C.thBg,
          bold: true
        }), tdCell(`${formatNum2(landAreaSqm)}㎡ (${formatNum2(landAreaPyung)}평)`, {
          align: 'center',
          bold: true
        }), tdCell('공통 조건', {
          fontSize: 7.2,
          color: C.slate500
        })], [tdCell('건축 면적', {
          bg: C.thBg,
          bold: true
        }), tdCell(`${formatNum2(am.buildingAreaSqm)}㎡ (${formatNum2(am.buildingAreaPyung)}평)`, {
          align: 'center'
        }), tdCell(`건폐 ${formatNum2(am.bcr)}% / 법정 ${formatNum2(legalBcr)}%`, {
          fontSize: 7.2,
          color: C.slate500
        })], [tdCell('용적률 산정', {
          bg: C.thBg,
          bold: true
        }), tdCell(`${formatNum2(am.totalFarAreaSqm)}㎡ (${formatNum2(am.totalFarAreaPyung)}평)`, {
          align: 'center',
          color: C.main,
          bold: true
        }), tdCell(`용적 ${formatNum2(am.far)}% / 법정 ${formatNum2(legalFar)}%`, {
          fontSize: 7.2,
          color: C.main,
          bold: true
        })], [tdCell('건축 규모', {
          bg: C.thBg,
          bold: true
        }), tdCell(`지하 ${am.belowCount}개층 / 지상 ${am.aboveCount}개층`, {
          align: 'center'
        }), tdCell(am.farExcludedAreaSqm > 0 ? `제외 ${formatNum2(am.farExcludedAreaSqm)}㎡` : '-', {
          fontSize: 7.2,
          color: C.amberText
        })], [tdCell('사업 기간', {
          bg: C.bg,
          bold: true,
          color: C.main,
          border: bHighlight
        }), tdCell(`총 ${am.totalPeriodMonths}개월`, {
          bg: C.bg,
          align: 'center',
          bold: true,
          color: C.main,
          border: bHighlight
        }), tdCell(`건축 ${am.periodConstruction}M / TI ${am.periodInterior}M`, {
          bg: C.bg,
          fontSize: 7.2,
          color: C.main,
          border: bHighlight
        })]];
        s1.addTable(ovRows, {
          x: 0.65,
          y: 3.72,
          w: 5.08,
          colW: [1.15, 2.58, 1.35],
          rowH: 0.32
        });

        // 우측: 층별 면적 및 활용 계획 (층수에 따라 행 높이/폰트 자동 조절해 넘침 방지)
        addSectionLabel(s1, 6.02, 1.56, '02. 층별 면적 및 활용 계획', `전용률 ${formatNum2(am.exclusiveRatio)}%`, 6.66);
        const fCount = am.sortedFloors.length;
        const fFont = fCount > 11 ? 7.0 : fCount > 8 ? 7.5 : 8.0;
        const fRowH = fCount > 11 ? 0.24 : fCount > 8 ? 0.28 : 0.33;
        // 행이 많은 데이터에서 비고가 2줄로 접히면 표가 페이지를 넘는다 → 첫 항목만 남긴다
        const floorNoteText = f => {
          const full = formatFloorNote(f);
          if (fCount <= 11) return full;
          const first = String(full).split(' · ')[0].split(' / ')[0].trim();
          return first.length > 16 ? first.slice(0, 15) + '…' : first;
        };
        const floorRows = [[thCell('층수'), thCell('주용도'), thCell('바닥(㎡)'), thCell('바닥(평)'), thCell('전용(㎡)'), thCell('전용(평)'), thCell('비고')]];
        am.sortedFloors.forEach((f, idx) => {
          const rowBg = idx % 2 === 1 ? C.altRow : C.white;
          floorRows.push([tdCell(f.name, {
            bg: rowBg,
            bold: true,
            color: C.slate900,
            fontSize: fFont
          }), tdCell(f.usage || '-', {
            bg: rowBg,
            fontSize: fFont
          }), tdCell(formatNum2(f.areaSqm), {
            bg: rowBg,
            align: 'right',
            fontSize: fFont
          }), tdCell(formatNum2(f.areaSqm * SQM_TO_PYUNG), {
            bg: rowBg,
            align: 'right',
            fontSize: fFont
          }), tdCell(formatNum2(f.exclusiveAreaSqm), {
            bg: rowBg,
            align: 'right',
            fontSize: fFont
          }), tdCell(formatNum2(f.exclusiveAreaSqm * SQM_TO_PYUNG), {
            bg: rowBg,
            align: 'right',
            bold: true,
            color: C.main,
            fontSize: fFont
          }), tdCell(floorNoteText(f), {
            bg: rowBg,
            align: 'left',
            fontSize: fFont - 0.3,
            color: f.excludeFromFar ? C.amberText : C.slate500
          })]);
        });
        floorRows.push([tdCell('합계', {
          bg: C.bg,
          bold: true,
          color: C.main,
          border: bHighlight,
          fontSize: fFont
        }), tdCell('-', {
          bg: C.bg,
          color: C.main,
          border: bHighlight,
          fontSize: fFont
        }), tdCell(formatNum2(am.totalGrossAreaSqm), {
          bg: C.bg,
          align: 'right',
          bold: true,
          color: C.main,
          border: bHighlight,
          fontSize: fFont
        }), tdCell(formatNum2(am.totalGrossAreaPyung), {
          bg: C.bg,
          align: 'right',
          bold: true,
          color: C.main,
          border: bHighlight,
          fontSize: fFont
        }), tdCell(formatNum2(am.totalExclusiveAreaSqm), {
          bg: C.bg,
          align: 'right',
          bold: true,
          color: C.main,
          border: bHighlight,
          fontSize: fFont
        }), tdCell(formatNum2(am.totalExclusiveAreaPyung), {
          bg: C.bg,
          align: 'right',
          bold: true,
          color: C.main,
          border: bHighlight,
          fontSize: fFont
        }), tdCell(am.farExcludedAreaSqm > 0 ? `용적률산정 ${formatNum2(am.totalFarAreaSqm)}㎡` : '-', {
          bg: C.bg,
          align: 'left',
          bold: true,
          color: C.main,
          border: bHighlight,
          fontSize: fFont - 0.3
        })]);
        s1.addTable(floorRows, {
          x: 6.02,
          y: 1.88,
          w: 6.66,
          colW: [0.76, 1.32, 0.85, 0.78, 0.85, 0.78, 1.32],
          rowH: fRowH
        });

        // --- 상세 1/2-b: 3D 매스 (규모도 ON일 때만 포함)
        if (massingEnabled) {
          // --- 상세 1/2-b: 3D 매스 (모든 ALT 공통 축척 — 대안끼리 크기 비교)
          const sMass = pptx.addSlide({
            masterName: 'FF_MASTER'
          });
          const mG = massGeom({
            roadW: massingRoad,
            frontW: massingFront,
            area: am.buildingAreaSqm,
            floors: am.aboveCount,
            floorH: massingFloorH,
            floorList: am.sortedFloors,
            roadSides: massingRoadSides,
            roadWidths: massingRoadWidths
          });
          const mShot = massCapture({
            geom: mG,
            s: massPxPerM
          }) || {
            url: '',
            w: 1,
            h: 1
          };
          const mRatio = mG.height / Math.max(1, mG.roadW);
          addSlideHeader(sMass, `${alt.code}  ·  MASSING 3D`, `[${alt.code}] ${alt.title} — 도로 폭과 건물 규모`, `도로 ${massRoadSummary(mG)} 접함 · 건물 ${massFmt(mG.frontW, 1)} × ${massFmt(mG.depth, 2)}m · 지상 ${am.aboveCount}층(높이 ${massFmt(mG.height, 1)}m, 도로 폭의 ${massFmt(mRatio, 1)}배)을 같은 축척으로 놓았습니다`);
          const pW = 7.6;
          const pH = pW * mShot.h / mShot.w;
          if (mShot.url) {
            sMass.addImage({
              data: mShot.url,
              x: 0.65,
              y: 1.66,
              w: pW,
              h: pH
            });
            sMass.addShape(pptx.ShapeType.rect, {
              x: 0.65,
              y: 1.66,
              w: pW,
              h: pH,
              fill: {
                type: 'none'
              },
              line: {
                color: C.border,
                pt: 0.75
              }
            });
            sMass.addText('건물은 매스 모델로만 표시했습니다. 화면 각도에 따라 보이는 면은 달라집니다', {
              x: 0.65,
              y: 1.66 + pH + 0.03,
              w: pW,
              h: 0.18,
              fontSize: 7,
              color: C.slate500,
              fontFace: F
            });
          }
          // 우측: 핵심 4지표 카드(2×2) + 상세 치수 표 — '보실 것' 문단은 넣지 않는다
          const mx0 = 8.55;
          const mx1 = mx0 + 2.0 + 0.13;
          addKpiCard(sMass, mx0, 1.56, 2.0, 0.82, '건물 높이', `${massFmt(mG.height, 1)}m`, `지상 ${am.aboveCount}층 × 층고 ${massFmt(mG.floorH, 1)}m`, 'primary');
          addKpiCard(sMass, mx1, 1.56, 2.0, 0.82, '높이 ÷ 도로 폭', `${massFmt(mRatio, 1)}배`, `도로 ${massFmt(mG.roadW, 0)}m 기준`, 'soft');
          addKpiCard(sMass, mx0, 2.48, 2.0, 0.82, '건축면적', `${massFmt(am.buildingAreaSqm, 1)}㎡`, `${massFmt(am.buildingAreaPyung, 2)}평`, 'white');
          addKpiCard(sMass, mx1, 2.48, 2.0, 0.82, '건물 폭 × 깊이', `${massFmt(mG.frontW, 1)} × ${massFmt(mG.depth, 2)}m`, '전면 길이 × 깊이', 'white');
          addSectionLabel(sMass, mx0, 3.52, '상세 치수', '', 4.13);
          sMass.addTable([[thCell('구분'), thCell('값')], [tdCell('도로 폭', {
            bg: C.thBg,
            bold: true
          }), tdCell(massRoadSummary(mG), {
            align: 'right',
            fontSize: 7.2
          })], [tdCell('건물 폭 (전면)', {
            bg: C.thBg,
            bold: true
          }), tdCell(`${massFmt(mG.frontW, 1)}m`, {
            align: 'right'
          })], [tdCell('건물 깊이', {
            bg: C.thBg,
            bold: true
          }), tdCell(`${massFmt(mG.depth, 2)}m`, {
            align: 'right'
          })], [tdCell('높이', {
            bg: C.thBg,
            bold: true
          }), tdCell(`${massFmt(mG.height, 1)}m`, {
            align: 'right',
            bold: true,
            color: C.main
          })], [tdCell('층수 · 층고', {
            bg: C.thBg,
            bold: true
          }), tdCell(`지상 ${am.aboveCount}층 · ${massFmt(mG.floorH, 1)}m`, {
            align: 'right'
          })], [tdCell('건축면적', {
            bg: C.thBg,
            bold: true
          }), tdCell(`${massFmt(am.buildingAreaSqm, 1)}㎡`, {
            align: 'right',
            bold: true,
            color: C.main
          })], [tdCell('높이 ÷ 도로 폭', {
            bg: C.thBg,
            bold: true
          }), tdCell(`${massFmt(mRatio, 1)}배`, {
            align: 'right',
            bold: true,
            color: C.main
          })]], {
            x: mx0,
            y: 3.78,
            w: 4.13,
            colW: [1.5, 2.63],
            rowH: 0.34
          });
          sMass.addText(`같은 축척으로 그린 개략도이며 층고 ${massFmt(mG.floorH, 1)}m를 가정했습니다. 주변 건물·대지는 생략했고, 설계도·인허가 도서가 아닙니다.`, {
            x: 0.65,
            y: 6.68,
            w: 11.6,
            h: 0.3,
            fontSize: 7,
            color: C.slate500,
            fontFace: F
          });
        }

        // --- 상세 2/2: 사업비·대출 + 시나리오 매각가 차트/테이블 ---
        const s2 = pptx.addSlide({
          masterName: 'FF_MASTER'
        });
        addSlideHeader(s2, `${alt.code}  ·  FEASIBILITY & EXIT VALUE`, `[${alt.code}] ${alt.title} — 사업비 · 자금조달 및 매각가 분석`, alt.useLoan === false ? `적용 Cap Rate ${formatNum2(alt.capRate)}%  ·  대출 없음 (전액 자기자금) 기준` : `적용 Cap Rate ${formatNum2(alt.capRate)}%  ·  건축공사 ${am.periodConstruction}개월 기성고 안분 이자 반영`);

        // 상단 핵심 요약 KPI 4열 카드
        addKpiCard(s2, 0.65, 1.54, 2.88, 0.80, `총 예상 사업비 ${alt.usePurchase ? '(매입포함)' : ''}`, formatMoneyEuk(am.totalProjectCost), `연면적 평당 ${formatNum(am.units.total)}원`, 'soft');
        addKpiCard(s2, 3.70, 1.54, 2.88, 0.80, '[총 대출금액 / 월 이자]', alt.useLoan === false ? '대출 없음' : `${formatMoneyEuk(am.totalLoanAmount)}`, alt.useLoan === false ? '전액 자기자금 · 이자 0원' : `월 이자 ${formatMoneyEuk(am.totalMonthlyInterest)} · 기간이자 ${formatMoneyEuk(am.totalPeriodInterest)}`, 'white');
        addKpiCard(s2, 6.75, 1.54, 2.88, 0.80, `목표 수익률 (${am.primaryScenario.shortLabel})`, `연 ${formatNum2(am.primaryScenario.yieldRate)}%`, `월 ${formatMoneyEuk(am.primaryScenario.monthly)} / 연 ${formatMoneyEuk(am.primaryScenario.annual)}`, 'soft');
        addKpiCard(s2, 9.80, 1.54, 2.88, 0.80, `예상 매각가 (Cap ${formatNum2(alt.capRate)}%)`, formatMoneyEuk(am.primaryScenario.salePrice), `예상 개발이익 ${formatMoneyEuk(am.primaryScenario.devProfit)}`, 'primary');

        // 좌측: 사업비 세부 테이블 + 대출 요약 카드 2개
        addSectionLabel(s2, 0.65, 2.52, '03. 총 사업비 및 평당 단가', '', 5.85);
        const costRows = [[thCell('세부 항목'), thCell('산정 기준'), thCell('투입 금액 (원)'), thCell('평당 단가 (원/평)')]];
        if (alt.usePurchase) {
          costRows.push([tdCell('부동산 매입비', {
            bg: C.amberBg,
            bold: true,
            color: C.amberText
          }), tdCell('대지면적', {
            bg: C.amberBg,
            color: C.amberText,
            fontSize: 7.5
          }), tdCell(formatNum(alt.purchasePrice), {
            bg: C.amberBg,
            align: 'right',
            bold: true,
            color: C.slate900
          }), tdCell(formatNum(am.units.purchase), {
            bg: C.amberBg,
            align: 'right',
            bold: true,
            color: C.amberText
          })]);
        }
        costRows.push([tdCell('철거비', {
          bg: C.thBg
        }), tdCell('기존 지상층', {
          fontSize: 7.5,
          color: C.slate500
        }), tdCell(formatNum(alt.demolitionCost), {
          align: 'right'
        }), tdCell(formatNum(am.units.demolition), {
          align: 'right'
        })], [tdCell('건축공사비', {
          bg: C.thBg,
          bold: true
        }), tdCell('연면적', {
          fontSize: 7.5,
          color: C.slate500
        }), tdCell(formatNum(alt.constructionCost), {
          align: 'right',
          bold: true
        }), tdCell(formatNum(am.units.construction), {
          align: 'right',
          bold: true
        })], [tdCell('인테리어공사 (TI)', {
          bg: C.bg,
          bold: true,
          color: C.main
        }), tdCell('전용면적', {
          bg: C.bg,
          fontSize: 7.5,
          bold: true,
          color: C.main
        }), tdCell(formatNum(alt.tiCost), {
          bg: C.bg,
          align: 'right',
          bold: true,
          color: C.slate900
        }), tdCell(formatNum(am.units.ti), {
          bg: C.bg,
          align: 'right',
          bold: true,
          color: C.main
        })], [tdCell('컨설팅비 (설계·PM)', {
          bg: C.thBg
        }), tdCell('연면적', {
          fontSize: 7.5,
          color: C.slate500
        }), tdCell(formatNum(alt.consultingCost), {
          align: 'right'
        }), tdCell(formatNum(am.units.consulting), {
          align: 'right'
        })], [tdCell('기타 예비비', {
          bg: C.thBg
        }), tdCell('연면적', {
          fontSize: 7.5,
          color: C.slate500
        }), tdCell(formatNum(alt.otherCost), {
          align: 'right'
        }), tdCell(formatNum(am.units.other), {
          align: 'right'
        })], [tdCell('순공사비 합계 (건축+TI)', {
          bg: C.bg,
          bold: true,
          color: C.main,
          border: bHighlight
        }), tdCell('연면적', {
          bg: C.bg,
          fontSize: 7.5,
          color: C.main,
          border: bHighlight
        }), tdCell(formatNum(am.pureConstructionCost), {
          bg: C.bg,
          align: 'right',
          bold: true,
          color: C.main,
          border: bHighlight
        }), tdCell(formatNum(am.units.pureConstruction), {
          bg: C.bg,
          align: 'right',
          bold: true,
          color: C.main,
          border: bHighlight
        })], [tdCell('총 사업비 합계', {
          bg: C.main,
          bold: true,
          color: C.white,
          border: bPrimary
        }), tdCell('연면적', {
          bg: C.main,
          fontSize: 7.5,
          color: C.white,
          border: bPrimary
        }), tdCell(formatNum(am.totalProjectCost), {
          bg: C.main,
          align: 'right',
          bold: true,
          color: C.white,
          border: bPrimary
        }), tdCell(formatNum(am.units.total), {
          bg: C.main,
          align: 'right',
          bold: true,
          color: C.white,
          border: bPrimary
        })]);
        s2.addTable(costRows, {
          x: 0.65,
          y: 2.82,
          w: 5.85,
          colW: [1.75, 0.85, 1.75, 1.50],
          rowH: alt.usePurchase ? 0.29 : 0.32
        });

        // 좌측 하단: 매입대출 / 공사비대출 개별 수정 가능 카드
        addSectionLabel(s2, 0.65, 5.56, '04. 자금조달 및 월 이자 구조', `자기자본 ${formatMoneyEuk(am.equityAmount)}`, 5.85);
        if (alt.useLoan === false) {
          s2.addShape(pptx.ShapeType.roundRect, {
            x: 0.65,
            y: 5.85,
            w: 5.85,
            h: 0.96,
            rectRadius: 0.05,
            fill: {
              color: 'F8FAFC'
            },
            line: {
              color: C.border,
              pt: 0.75
            }
          });
          s2.addText('대출 없음 (전액 자기자금)', {
            x: 0.85,
            y: 5.98,
            w: 5.45,
            h: 0.22,
            fontSize: 9.8,
            bold: true,
            color: C.slate900,
            fontFace: F
          });
          s2.addText(`대출금액·이자 0원  ·  자기자금 ${formatMoneyEuk(am.equityAmount)}`, {
            x: 0.85,
            y: 6.26,
            w: 5.45,
            h: 0.2,
            fontSize: 8.2,
            color: C.slate500,
            fontFace: F
          });
        } else {
          s2.addShape(pptx.ShapeType.roundRect, {
            x: 0.65,
            y: 5.85,
            w: 2.86,
            h: 0.96,
            rectRadius: 0.05,
            fill: {
              color: 'F8FAFC'
            },
            line: {
              color: C.border,
              pt: 0.75
            }
          });
          s2.addText(`① 매입대출 (${alt.usePurchase ? `LTV ${formatNum2(alt.purchaseLoanRatio)}% · ${formatNum2(alt.purchaseInterestRate)}%` : '미적용'})`, {
            x: 0.78,
            y: 5.93,
            w: 2.6,
            h: 0.18,
            fontSize: 7.6,
            bold: true,
            color: C.slate700,
            fontFace: F
          });
          s2.addText(`${formatMoneyEuk(am.purchaseLoanAmount)}  (월 ${formatMoneyEuk(am.purchaseMonthlyInterest)})`, {
            x: 0.78,
            y: 6.16,
            w: 2.6,
            h: 0.24,
            fontSize: 9.2,
            bold: true,
            color: C.slate900,
            fontFace: F
          });
          s2.addText(`전체 기간(${am.totalPeriodMonths}M) 이자: ${formatMoneyEuk(am.purchasePeriodInterest)}`, {
            x: 0.78,
            y: 6.46,
            w: 2.6,
            h: 0.18,
            fontSize: 7.3,
            color: C.slate500,
            fontFace: F
          });
          s2.addShape(pptx.ShapeType.roundRect, {
            x: 3.64,
            y: 5.85,
            w: 2.86,
            h: 0.96,
            rectRadius: 0.05,
            fill: {
              color: C.bg
            },
            line: {
              color: 'CBE0D8',
              pt: 0.75
            }
          });
          s2.addText(`② 공사비대출 (LTV ${formatNum2(alt.constructionLoanRatio)}% · ${formatNum2(alt.constructionInterestRate)}%)`, {
            x: 3.77,
            y: 5.93,
            w: 2.6,
            h: 0.18,
            fontSize: 7.6,
            bold: true,
            color: C.main,
            fontFace: F
          });
          s2.addText(`${formatMoneyEuk(am.constructionLoanAmount)}  (월 ${formatMoneyEuk(am.constructionFullMonthlyInterest)})`, {
            x: 3.77,
            y: 6.16,
            w: 2.6,
            h: 0.24,
            fontSize: 9.2,
            bold: true,
            color: C.slate900,
            fontFace: F
          });
          s2.addText(`기성안분(${am.periodConstruction}M) 이자: ${formatMoneyEuk(am.constructionPeriodInterest)}`, {
            x: 3.77,
            y: 6.46,
            w: 2.6,
            h: 0.18,
            fontSize: 7.3,
            bold: true,
            color: C.rose,
            fontFace: F
          });
        }

        // 우측 상단: 시나리오별 매각가 비교 차트 (우클릭 엑셀 데이터 편집 가능)
        addSectionLabel(s2, 6.78, 2.52, '05. 수익 시나리오별 예상 매각가 (억원)', '우클릭 → 데이터 편집 가능', 5.90);
        s2.addShape(pptx.ShapeType.roundRect, {
          x: 6.78,
          y: 2.80,
          w: 5.90,
          h: 1.52,
          rectRadius: 0.06,
          fill: {
            color: C.white
          },
          line: {
            color: C.border,
            pt: 0.75
          }
        });
        s2.addChart(pptx.ChartType.bar, [{
          name: '예상 매각가 (억원)',
          labels: am.activeScenarios.map(sc => sc.shortLabel),
          values: am.activeScenarios.map(sc => Number((sc.salePrice / 100000000).toFixed(2)) || 0)
        }], {
          x: 6.92,
          y: 2.86,
          w: 5.62,
          h: 1.40,
          barDir: 'bar',
          chartColors: [C.main],
          showLegend: false,
          showValue: true,
          dataLabelPosition: 'outEnd',
          dataLabelFontSize: 7.8,
          dataLabelFontFace: F,
          dataLabelColor: C.main,
          catAxisLabelFontFace: F,
          catAxisLabelFontSize: 8.0,
          catAxisLabelColor: C.slate900,
          valAxisLabelFontFace: F,
          valAxisLabelFontSize: 7.2,
          valAxisLabelColor: C.slate500,
          valGridLine: {
            color: C.border,
            size: 0.5
          },
          catGridLine: {
            style: 'none'
          }
        });

        // 우측 중단: 시나리오별 수익 분석 테이블
        addSectionLabel(s2, 6.78, 4.40, '06. 임대수익 및 매각가 분석표', `Cap Rate ${formatNum2(alt.capRate)}%`, 5.90);
        const scRows = [[thCell('시나리오 구분'), thCell('월 임대료'), thCell('연 임대료'), thCell('수익률'), thCell('예상 매각가')]];
        am.activeScenarios.forEach((sc, idx) => {
          const isPri = sc.isPrimary;
          const bg = isPri ? C.main : idx % 2 === 1 ? C.altRow : C.white;
          const col = isPri ? C.white : C.slate700;
          const brd = isPri ? bPrimary : bBody;
          scRows.push([tdCell(sc.label, {
            bg,
            color: isPri ? C.white : C.slate900,
            bold: true,
            border: brd,
            fontSize: 7.4
          }), tdCell(formatMoneyEuk(sc.monthly), {
            bg,
            color: col,
            align: 'right',
            bold: isPri,
            border: brd,
            fontSize: 7.4
          }), tdCell(formatMoneyEuk(sc.annual), {
            bg,
            color: col,
            align: 'right',
            bold: isPri,
            border: brd,
            fontSize: 7.4
          }), tdCell(`${formatNum2(sc.yieldRate)}%`, {
            bg,
            color: isPri ? 'A7F3D0' : C.main,
            align: 'center',
            bold: true,
            border: brd,
            fontSize: 7.6
          }), tdCell(formatMoneyEuk(sc.salePrice), {
            bg,
            color: col,
            align: 'right',
            bold: true,
            border: brd,
            fontSize: 7.8
          })]);
        });
        const scRowH = am.activeScenarios.length >= 4 ? 0.22 : 0.25;
        s2.addTable(scRows, {
          x: 6.78,
          y: 4.66,
          w: 5.90,
          colW: [1.42, 1.05, 1.12, 0.85, 1.46],
          rowH: scRowH
        });

        // 우측 하단: 기본 검토 의견 + 직접 입력 검토 의견 박스
        const autoOpinionText = `• ${alt.code}(${alt.title})은 전체 사업기간 ${am.totalPeriodMonths}개월, 총 사업비 ${formatMoneyEuk(am.totalProjectCost)} 규모이며, ${am.primaryScenario.label} 기준 수익률 ${formatNum2(am.primaryScenario.yieldRate)}%, 예상 매각가 ${formatMoneyEuk(am.primaryScenario.salePrice)}로 분석됩니다.`;
        const fullOpinionText = alt.customOpinion && alt.customOpinion.trim() ? `${autoOpinionText}
• [추가 검토 의견] ${alt.customOpinion.trim()}` : autoOpinionText;
        s2.addShape(pptx.ShapeType.roundRect, {
          x: 6.78,
          y: 5.85,
          w: 5.90,
          h: 0.96,
          rectRadius: 0.05,
          fill: {
            color: C.bg
          },
          line: {
            color: 'CBE0D8',
            pt: 0.75
          }
        });
        s2.addText(`[${alt.code}] 검토 의견`, {
          x: 6.92,
          y: 5.91,
          w: 5.6,
          h: 0.18,
          fontSize: 7.8,
          bold: true,
          color: C.main,
          fontFace: F
        });
        s2.addText(fullOpinionText, {
          x: 6.92,
          y: 6.10,
          w: 5.62,
          h: 0.67,
          fontSize: 7.1,
          color: C.slate700,
          lineSpacingMultiple: 1.22,
          valign: 'top',
          fontFace: F
        });
      });
      pptx.writeFile({
        fileName: `${projectTitle}_밸류애드_제안서.pptx`
      });
    } catch (error) {
      console.error(error);
      alert('PPT 생성 중 오류가 발생했습니다: ' + (error.message || error));
    }
  };

  // =========================================================================
  // 2. 매각자료(SALE MEMORANDUM) PPT 생성 — 사업성검토 데이터 그대로 사용
  //    · 매매금액만 ALT별로 새로 입력받고, 개발이익은 (매매금액 − 총사업비)로 재계산
  //    · 기존 제안서 PPT / 엑셀 / A4 계산 로직은 건드리지 않음
  // =========================================================================
  const handleGenerateSalePPTX = async () => {
    try {
      if (!window.PptxGenJS) {
        alert('PPT 라이브러리가 로드되지 않았습니다.');
        return;
      }
      const altFull = currentAltFull;
      const am = altFull.metrics;
      const isAsset = saleMode === 'asset';
      const F = 'Pretendard';
      const C = {
        main: '10543D',
        light: '1B8C66',
        dark: '0B3A2A',
        bg: 'F2F6F4',
        thBg: 'F2F6F4',
        altRow: 'FAFCFB',
        slate900: '0F172A',
        slate700: '334155',
        slate500: '5A6B64',
        slate400: '94A3A0',
        border: 'D8E1DC',
        borderSoft: 'EAEFEC',
        white: 'FFFFFF'
      };

      // 매매금액 기준
      //  · 준공 자산 매각: 입력한 매매금액 (Cap 역산값을 기본값으로 쓰지 않는다)
      //  · 토지 매입·사업비 투입: 사업비표의 부동산 매입가. 수익률 분모는 총투자비(매입가+사업비)
      const landPurchaseWon = am.effectivePurchaseCost;
      const inputPriceWon = Number(altFull.salePriceEuk) > 0 ? Number(altFull.salePriceEuk) * 100000000 : 0;
      if (isAsset && inputPriceWon <= 0) {
        alert('준공 자산 매각은 매매금액을 입력해 주세요.');
        return;
      }
      const salePriceWon = isAsset ? inputPriceWon : landPurchaseWon;
      const totalInvestWon = isAsset ? inputPriceWon : am.totalProjectCost;
      const yieldOf = annual => totalInvestWon > 0 ? annual / totalInvestWon * 100 : 0;
      const saleYield = yieldOf(am.primaryScenario.annual);
      const ppLand = am.landAreaPyung > 0 ? salePriceWon / am.landAreaPyung : 0;
      const ppGfa = am.totalGrossAreaPyung > 0 ? totalInvestWon / am.totalGrossAreaPyung : 0;
      const ppExcl = am.totalExclusiveAreaPyung > 0 ? salePriceWon / am.totalExclusiveAreaPyung : 0;
      // 순운영수익(NOI): 연 임대수익에서 운영비(관리·수선충당·재산세·보험)를 차감
      //  · 운영비율은 대시보드에서 입력한다 (기본 12%, 브라우저에 저장)
      const opexPct = Math.max(0, Math.min(60, Number(opexRate) || 0));
      const annualRevenue = am.primaryScenario.annual;
      const opexWon = annualRevenue * (opexPct / 100);
      const noiWon = annualRevenue - opexWon;
      const noiYield = salePriceWon > 0 ? noiWon / salePriceWon * 100 : 0;
      // 임대차 현황 (대시보드 입력값, 없으면 실사 시 제공으로 표기)
      const tenantCountVal = Number(altFull.tenantCount) > 0 ? Number(altFull.tenantCount) : 0;
      const depositWon = Number(altFull.depositEuk) > 0 ? Number(altFull.depositEuk) * 100000000 : 0;
      const remainMonVal = Number(altFull.leaseRemainMon) > 0 ? Number(altFull.leaseRemainMon) : 0;
      const leaseStatusText = tenantCountVal || depositWon || remainMonVal ? `${tenantCountVal ? tenantCountVal + '명' : '임차인 확인'} · 보증금 ${depositWon > 0 ? formatMoneyEuk(depositWon) : '-'} · 평균 잔여 ${remainMonVal ? remainMonVal + '개월' : '-'}` : '임대차계약서로 실사 시 제공';
      const exitValue = am.primaryScenario.salePrice;
      const devProfit = exitValue - am.totalProjectCost;
      const devProfitRate = am.totalProjectCost > 0 ? devProfit / am.totalProjectCost * 100 : 0;
      const costMultiple = am.totalProjectCost > 0 ? exitValue / am.totalProjectCost : 0;
      const revenueLabel = am.primaryScenario.label;
      const zoningText = Array.isArray(zoning) ? zoning.join(', ') : zoning;
      const topFloorObj = am.sortedFloors.find(f => f.isAboveGround) || {};
      const aboveLabel = topFloorObj.name || `${am.aboveCount}층`;
      const pptx = new window.PptxGenJS();
      pptx.layout = 'LAYOUT_WIDE';
      pptx.theme = {
        headFontFace: F,
        bodyFontFace: F
      };
      const bLine = [{
        pt: 0.5,
        color: C.border
      }, {
        type: 'none'
      }, {
        pt: 0.5,
        color: C.border
      }, {
        type: 'none'
      }];
      const bTop = [{
        pt: 1.25,
        color: C.main
      }, {
        type: 'none'
      }, {
        pt: 0.5,
        color: C.border
      }, {
        type: 'none'
      }];
      const bTotal = [{
        pt: 1.25,
        color: C.main
      }, {
        type: 'none'
      }, {
        pt: 1.25,
        color: C.main
      }, {
        type: 'none'
      }];
      const cell = (t, o = {}) => ({
        text: String(t ?? '-'),
        options: {
          fill: {
            color: o.fill || C.white
          },
          color: o.color || C.slate700,
          bold: !!o.bold,
          align: o.align || 'left',
          fontFace: F,
          fontSize: o.fs || 8.4,
          border: o.border || bLine,
          valign: 'middle'
        }
      });
      const th = (t, o = {}) => cell(t, {
        fill: C.thBg,
        bold: true,
        color: C.slate900,
        align: 'center',
        fs: 8.4,
        border: bTop,
        ...o
      });
      const lab = (t, o = {}) => cell(t, {
        fill: C.thBg,
        bold: true,
        color: C.slate500,
        fs: 8,
        ...o
      });
      const num = (t, o = {}) => cell(t, {
        align: 'right',
        ...o
      });
      const addTitle = (slide, kicker, title, lead) => {
        slide.addText(kicker, {
          x: 0.65,
          y: 0.92,
          w: 8,
          h: 0.2,
          fontSize: 7.5,
          bold: true,
          color: C.light,
          charSpacing: 1.6,
          fontFace: F
        });
        // 제목이 길면(문장형 헤드라인) 한 줄에 들어가도록 크기를 낮춘다
        const tSize = title.length > 34 ? 16.5 : title.length > 27 ? 18.5 : 21;
        slide.addText(title, {
          x: 0.65,
          y: 1.12,
          w: 10.6,
          h: 0.42,
          fontSize: tSize,
          bold: true,
          color: C.slate900,
          fontFace: F
        });
        if (lead) slide.addText(lead, {
          x: 0.65,
          y: 1.58,
          w: 11.6,
          h: 0.34,
          fontSize: 8.8,
          color: C.slate500,
          lineSpacingMultiple: 1.35,
          fontFace: F
        });
      };
      const fmtPY = v => formatMoneyEuk(v) + '/평';
      const fmtNum = v => formatNum2(v);

      // 슬라이드 마스터 (매각자료용 — 상단 러닝헤드, 하단 매매금액 푸터)
      pptx.defineSlideMaster({
        title: 'SALE_MASTER',
        background: {
          color: C.white
        },
        objects: [{
          text: {
            text: 'SALE MEMORANDUM',
            options: {
              x: 0.65,
              y: 0.22,
              w: 2.4,
              h: 0.22,
              fontSize: 7.2,
              bold: true,
              color: C.main,
              charSpacing: 1.6,
              fontFace: F
            }
          }
        }, {
          text: {
            text: `${projectTitle}`,
            options: {
              x: 3.1,
              y: 0.22,
              w: 6.4,
              h: 0.22,
              fontSize: 7.2,
              color: C.slate400,
              fontFace: F
            }
          }
        }, {
          text: {
            text: address || '',
            options: {
              x: 9.4,
              y: 0.22,
              w: 3.28,
              h: 0.22,
              fontSize: 7.2,
              color: C.slate500,
              align: 'right',
              fontFace: F
            }
          }
        }, {
          rect: {
            x: 0.65,
            y: 0.48,
            w: 12.03,
            h: 0.01,
            fill: {
              color: C.borderSoft
            }
          }
        }, {
          rect: {
            x: 0.65,
            y: 6.96,
            w: 12.03,
            h: 0.01,
            fill: {
              color: C.borderSoft
            }
          }
        }, {
          text: {
            text: 'FASTFIVE BUILDING SOLUTION',
            options: {
              x: 0.65,
              y: 7.05,
              w: 3.4,
              h: 0.2,
              fontSize: 6.8,
              bold: true,
              color: C.slate400,
              fontFace: F
            }
          }
        }, {
          text: {
            text: `매매금액  ${formatMoneyEuk(salePriceWon)}`,
            options: {
              x: 4.3,
              y: 7.05,
              w: 4.5,
              h: 0.2,
              fontSize: 6.8,
              color: C.slate500,
              align: 'center',
              fontFace: F
            }
          }
        }],
        slideNumber: {
          x: 12.2,
          y: 7.05,
          w: 0.5,
          h: 0.2,
          color: C.slate500,
          fontSize: 7,
          align: 'right',
          fontFace: F
        }
      });

      // ---------------------------------------------------------------- 표지
      const cover = pptx.addSlide();
      cover.background = {
        color: C.dark
      };
      [10.35, 11.15, 11.95].forEach((x, i) => {
        cover.addShape(pptx.ShapeType.rect, {
          x,
          y: -1.6,
          w: 0.012,
          h: 10.6,
          rotate: 20,
          fill: {
            color: C.light,
            transparency: [45, 65, 80][i]
          },
          line: {
            type: 'none'
          }
        });
      });
      cover.addImage({
        data: WHITE_LOGO_DATA_URI,
        x: 0.9,
        y: 0.72,
        w: 1.72,
        h: 0.715
      });
      cover.addText(isAsset ? 'SALE MEMORANDUM  ·  준공 자산 매각' : 'SALE MEMORANDUM  ·  개발 사업 매각', {
        x: 0.9,
        y: 4.02,
        w: 7.2,
        h: 0.24,
        fontSize: 8.5,
        bold: true,
        color: '8FC9B1',
        charSpacing: 2.4,
        fontFace: F
      });
      cover.addText(projectTitle, {
        x: 0.9,
        y: 4.3,
        w: 10.6,
        h: 0.78,
        fontSize: 30,
        bold: true,
        color: C.white,
        fontFace: F
      });
      cover.addText(address || '', {
        x: 0.9,
        y: 5.12,
        w: 9.5,
        h: 0.34,
        fontSize: 13.5,
        color: '9ED3BC',
        fontFace: F
      });
      cover.addText(isAsset ? `대지 ${fmtNum(am.landAreaPyung)}평 · 연면적 ${fmtNum(am.totalGrossAreaPyung)}평 · 지하 ${am.belowCount}층 / 지상 ${aboveLabel} — 연 임대수익 ${formatMoneyEuk(am.primaryScenario.annual)}, 매매금액 ${formatMoneyEuk(salePriceWon)}` : `대지 ${fmtNum(am.landAreaPyung)}평 · 지상 ${aboveLabel} · 연면적 ${fmtNum(am.totalGrossAreaPyung)}평 — 매입가 ${formatMoneyEuk(salePriceWon)}에 사업비 ${formatMoneyEuk(am.totalProjectCost - landPurchaseWon)}를 더해 완성하는 계획`, {
        x: 0.9,
        y: 5.56,
        w: 11.4,
        h: 0.3,
        fontSize: 9.5,
        color: 'CFE3DA',
        fontFace: F
      });
      cover.addShape(pptx.ShapeType.rect, {
        x: 0.9,
        y: 6.58,
        w: 11.55,
        h: 0.01,
        fill: {
          color: '3F6B59'
        }
      });
      cover.addText('FASTFIVE BUILDING SOLUTION', {
        x: 0.9,
        y: 6.68,
        w: 4.2,
        h: 0.22,
        fontSize: 7.5,
        bold: true,
        color: 'C6DCD2',
        fontFace: F
      });
      cover.addText('Value Consulting Group', {
        x: 0.9,
        y: 6.86,
        w: 4.2,
        h: 0.2,
        fontSize: 7,
        color: '9BB6AA',
        fontFace: F
      });
      cover.addText(`${todayStr}   ·   Confidential`, {
        x: 8.35,
        y: 6.68,
        w: 4.1,
        h: 0.22,
        fontSize: 7.5,
        color: '9BB6AA',
        align: 'right',
        fontFace: F
      });

      // ------------------------------------------------------------ 02 매각 개요
      const s1 = pptx.addSlide({
        masterName: 'SALE_MASTER'
      });
      addTitle(s1, 'INVESTMENT SUMMARY', isAsset ? `임대가 시작된 자산 — 수익률 ${fmtNum(saleYield)}%로 회수하는 조건` : `사업비까지 계산된 계획 — 매입가와 총투자 규모가 함께 보이는 자료`, isAsset ? `준공된 업무시설과 임대차를 통째로 인수하는 조건입니다. 매매금액 ${formatMoneyEuk(salePriceWon)} 기준 수익률 ${fmtNum(saleYield)}%, 연면적 평단가 ${formatMoneyEuk(ppGfa)}입니다.` : `대지 ${fmtNum(am.landAreaPyung)}평을 매입해 사업비를 투입, 지상 ${aboveLabel}·연면적 ${fmtNum(am.totalGrossAreaPyung)}평을 신축하는 계획입니다.`);
      s1.addShape(pptx.ShapeType.rect, {
        x: 0.65,
        y: 2.28,
        w: 6.35,
        h: 0.02,
        fill: {
          color: C.main
        }
      });
      s1.addText(isAsset ? '매매금액' : '매매금액 · 토지 매입가', {
        x: 0.65,
        y: 2.4,
        w: 4.6,
        h: 0.2,
        fontSize: 7.5,
        bold: true,
        color: C.slate500,
        charSpacing: 1.2,
        fontFace: F
      });
      s1.addText(formatMoneyEuk(salePriceWon), {
        x: 0.65,
        y: 2.6,
        w: 6.35,
        h: isAsset ? 0.8 : 0.62,
        fontSize: 40,
        bold: true,
        color: C.main,
        fontFace: F
      });
      if (!isAsset) {
        // 큰 숫자는 토지 매입가 — 매수자가 실제로 넣는 돈(총투자비)을 바로 아래 한 줄로 붙인다
        s1.addText([{
          text: `매입가 ${formatMoneyEuk(salePriceWon)}`,
          options: {
            color: C.slate500
          }
        }, {
          text: ` + 사업비 ${formatMoneyEuk(am.totalProjectCost - landPurchaseWon)}`,
          options: {
            color: C.slate500
          }
        }, {
          text: ` = 총투자비 ${formatMoneyEuk(am.totalProjectCost)}`,
          options: {
            color: C.main,
            bold: true
          }
        }], {
          x: 0.65,
          y: 3.26,
          w: 6.35,
          h: 0.24,
          fontSize: 7.8,
          fontFace: F
        });
      }
      const calcCols = [{
        label: isAsset ? '연 임대수익 대비 수익률' : '총투자비 대비 수익률',
        val: `${fmtNum(saleYield)}%`,
        x: 0.65,
        w: 2.3
      }, {
        label: isAsset ? '대지 평단가' : '대지 평단가 (매입가)',
        val: fmtPY(ppLand),
        x: 3.0,
        w: 2.1
      }, {
        label: isAsset ? '연면적 평단가' : '연면적 평단가 (투자)',
        val: fmtPY(ppGfa),
        x: 5.15,
        w: 1.9
      }];
      const calcY = isAsset ? 3.5 : 3.62;
      calcCols.forEach(c => {
        s1.addText(c.label, {
          x: c.x,
          y: calcY,
          w: c.w,
          h: 0.2,
          fontSize: 7.5,
          color: C.slate500,
          fontFace: F
        });
        s1.addText(c.val, {
          x: c.x,
          y: calcY + 0.22,
          w: c.w,
          h: 0.36,
          fontSize: 12.5,
          bold: true,
          color: C.slate900,
          fontFace: F
        });
      });
      s1.addShape(pptx.ShapeType.rect, {
        x: 0.65,
        y: calcY + 0.7,
        w: 6.35,
        h: 0.01,
        fill: {
          color: C.border
        }
      });
      const kpis = isAsset ? [{
        label: '연면적',
        val: `${fmtNum(am.totalGrossAreaPyung)}평`,
        sub: `${fmtNum(am.totalGrossAreaSqm)}㎡ · 전용률 ${fmtNum(am.exclusiveRatio)}%`
      }, {
        label: '전용면적',
        val: `${fmtNum(am.totalExclusiveAreaPyung)}평`,
        sub: `${fmtNum(am.totalExclusiveAreaSqm)}㎡ · 임대 가능 면적`
      }, {
        label: '연 임대수익',
        val: formatMoneyEuk(am.primaryScenario.annual),
        sub: `월 ${formatMoneyEuk(am.primaryScenario.monthly)} · ${revenueLabel}`
      }, {
        label: '전용면적 평단가',
        val: fmtPY(ppExcl),
        sub: '매매금액 ÷ 전용면적'
      }] : [{
        label: '연면적',
        val: `${fmtNum(am.totalGrossAreaPyung)}평`,
        sub: `${fmtNum(am.totalGrossAreaSqm)}㎡ · 전용률 ${fmtNum(am.exclusiveRatio)}%`
      }, {
        label: '총투자비',
        val: formatMoneyEuk(am.totalProjectCost),
        sub: '매입가 + 사업비'
      }, {
        label: '연 임대수익',
        val: formatMoneyEuk(am.primaryScenario.annual),
        sub: `월 ${formatMoneyEuk(am.primaryScenario.monthly)} · ${revenueLabel}`
      }, {
        label: '사업기간',
        val: `${am.totalPeriodMonths}개월`,
        sub: `설계 ${am.periodDesign}M · 공사 ${am.periodConstruction}M · TI ${am.periodInterior}M`
      }];
      kpis.forEach((k, i) => {
        const x = 7.35 + i % 2 * 2.72;
        const y = 2.28 + Math.floor(i / 2) * 1.02;
        s1.addShape(pptx.ShapeType.rect, {
          x,
          y,
          w: 2.6,
          h: 0.02,
          fill: {
            color: C.border
          }
        });
        s1.addText(k.label, {
          x,
          y: y + 0.1,
          w: 2.5,
          h: 0.2,
          fontSize: 7.2,
          color: C.slate500,
          fontFace: F
        });
        s1.addText(k.val, {
          x,
          y: y + 0.3,
          w: 2.52,
          h: 0.32,
          fontSize: 12.5,
          bold: true,
          color: C.slate900,
          fontFace: F
        });
        s1.addText(k.sub, {
          x,
          y: y + 0.66,
          w: 2.52,
          h: 0.3,
          fontSize: 7.5,
          color: C.slate400,
          fontFace: F
        });
      });
      s1.addText('매각 조건', {
        x: 0.65,
        y: 4.5,
        w: 3.0,
        h: 0.24,
        fontSize: 9.5,
        bold: true,
        color: C.main,
        fontFace: F
      });
      const condRows = isAsset ? [[lab('매각 대상'), cell(`준공 업무시설 및 임대차 일체 (대지 ${fmtNum(landAreaSqm)}㎡ 포함)`), lab('임대 방식'), cell(revenueLabel)], [lab('매매금액'), cell(`${formatMoneyEuk(salePriceWon)} (기준가, 협의 가능)`, {
        bold: true,
        color: C.slate900
      }), lab('수익률'), cell(`${fmtNum(saleYield)}% (연 임대수익 기준)`, {
        bold: true,
        color: C.main
      })], [lab('건축 규모'), cell(`지하 ${am.belowCount}층 / 지상 ${aboveLabel} · 연면적 ${fmtNum(am.totalGrossAreaPyung)}평`), lab('주차 / 승강기'), cell(`${altFull.parkingPlanned}대 / ${altFull.elevatorCount}대`)], [lab('자산 상태'), cell('준공 자산 · 임대 수익 발생'), lab('자료 기준일'), cell(todayStr)]] : [[lab('매각 대상'), cell(`업무시설 신축 계획 및 사업 일체 (대지 ${fmtNum(landAreaSqm)}㎡ 포함)`), lab('사업기간'), cell(`총 ${am.totalPeriodMonths}개월 (설계 ${am.periodDesign}M · 철거 ${am.periodDemolition}M 병행 · 건축 ${am.periodConstruction}M · TI ${am.periodInterior}M)`)], [lab('매매금액'), cell(`${formatMoneyEuk(salePriceWon)} (부동산 매입가)`, {
        bold: true,
        color: C.slate900
      }), lab('수익률'), cell(`${fmtNum(saleYield)}% (총투자비 기준)`, {
        bold: true,
        color: C.main
      })], [lab('건축 규모'), cell(`지하 ${am.belowCount}층 / 지상 ${aboveLabel} · 연면적 ${fmtNum(am.totalGrossAreaPyung)}평`), lab('주차 / 승강기'), cell(`${altFull.parkingPlanned}대 / ${altFull.elevatorCount}대`)], [lab('임대 방식'), cell(revenueLabel), lab('자료 기준일'), cell(todayStr)]];
      s1.addTable(condRows, {
        x: 0.65,
        y: 4.78,
        w: 12.03,
        colW: [1.45, 4.6, 1.45, 4.53],
        rowH: 0.36
      });
      s1.addText('금액은 부가세 별도 기준이며, 건축 규모와 사업비는 인허가 및 실시설계 과정에서 조정될 수 있습니다.', {
        x: 0.65,
        y: 6.4,
        w: 12.0,
        h: 0.24,
        fontSize: 7,
        color: C.slate400,
        fontFace: F
      });

      // ------------------------------------------------------------ 03 자산 개요
      const s2 = pptx.addSlide({
        masterName: 'SALE_MASTER'
      });
      addTitle(s2, '01  PROPERTY ANALYSIS', '자산 개요', `전용률 ${fmtNum(am.exclusiveRatio)}%, 임대 가능 전용면적 ${fmtNum(am.totalExclusiveAreaPyung)}평. 연면적 중 실제로 임대에 나가는 면적이 이 자산의 수익을 만듭니다.`);
      s2.addTable([[lab('자산명'), cell(`${projectTitle}`), lab('소재지'), cell(address || '-')], [lab('용도지역'), cell(zoningText), lab('주용도'), cell((am.sortedFloors.find(f => f.isAboveGround) || {}).usage || '업무시설')], [lab('대지면적'), cell(`${fmtNum(landAreaSqm)}㎡ (${fmtNum(am.landAreaPyung)}평)`), lab('건축면적'), cell(`${fmtNum(am.buildingAreaSqm)}㎡ (${fmtNum(am.buildingAreaPyung)}평)`)], [lab('연면적'), cell(`${fmtNum(am.totalGrossAreaSqm)}㎡ (${fmtNum(am.totalGrossAreaPyung)}평)`), lab('전용면적'), cell(`${fmtNum(am.totalExclusiveAreaSqm)}㎡ (${fmtNum(am.totalExclusiveAreaPyung)}평) · 전용률 ${fmtNum(am.exclusiveRatio)}%`)], [lab('건물규모'), cell(`지하 ${am.belowCount}층 / 지상 ${aboveLabel}`), lab('주차대수'), cell(`${altFull.parkingPlanned}대`)], [lab('건폐율'), cell(`${fmtNum(am.bcr)}% · 법정 ${fmtNum(legalBcr)}%`), lab('용적률'), cell(`${fmtNum(am.far)}% · 법정 ${fmtNum(legalFar)}%`)], isAsset ? [lab('승강기'), cell(`${altFull.elevatorCount}대`), lab('임대 면적'), cell(`전용 ${fmtNum(am.totalExclusiveAreaPyung)}평`)] : [lab('승강기'), cell(`${altFull.elevatorCount}대`), lab('사업기간'), cell(`총 ${am.totalPeriodMonths}개월`)], isAsset ? [lab('권리관계'), cell('근저당·신탁 등 정리 후 이전 (계약 시 협의)'), lab('임대차 현황'), cell(leaseStatusText)] : [lab('권리관계'), cell('근저당·신탁 등 정리 후 이전 (계약 시 협의)'), lab('사업 승계'), cell('인허가·시공사 계약 승계 (협의)')], [lab('대지 평단가'), cell(formatMoneyEuk(ppLand) + '/평'), lab('연면적 평단가'), cell(formatMoneyEuk(ppGfa) + '/평')]], {
        x: 0.65,
        y: 2.02,
        w: 12.03,
        colW: [1.45, 4.6, 1.45, 4.53],
        rowH: 0.44
      });
      s2.addText('면적 및 층별 구성은 기획 검토안 기준이며, 인허가·실시설계 과정에서 일부 조정될 수 있습니다. 평 환산은 1㎡ = 0.3025평 기준입니다. 권리관계·임대차 현황은 실사(등기부등본·건축물대장·임대차계약서)로 최종 확인합니다.', {
        x: 0.65,
        y: 6.2,
        w: 12.0,
        h: 0.24,
        fontSize: 7,
        color: C.slate400,
        fontFace: F
      });

      // ------------------------------------------------------------ 04 입지 및 토지
      const s3 = pptx.addSlide({
        masterName: 'SALE_MASTER'
      });
      addTitle(s3, '02  LOCATION', '입지 및 토지', `${zoningText} — 업무시설 인허가가 가능한 대지입니다. 법정 용적률 ${fmtNum(legalFar)}%, 계획 용적률 ${fmtNum(am.far)}%입니다.`);
      // 4장 표 — 라벨(제약) / 값(사실) 두 열, 8행 고정 (GD 지시서 1-1)
      const mLabel = t => ({
        text: String(t ?? '-'),
        options: {
          fill: {
            color: 'F2F6F4'
          },
          color: '64748B',
          bold: true,
          align: 'left',
          fontFace: F,
          fontSize: 7.8,
          border: bLine,
          valign: 'middle'
        }
      });
      const mValue = (t, o = {}) => ({
        text: String(t ?? '-'),
        options: {
          fill: {
            color: 'FFFFFF'
          },
          color: o.color || '334155',
          bold: !!o.bold,
          align: 'left',
          fontFace: F,
          fontSize: o.fs || 9.0,
          border: bLine,
          valign: 'middle'
        }
      });
      const addrLen = String(address || '').length;
      const districtNote = String(districtPlanNote || '').trim();
      let districtText = '미해당';
      let districtColor = '64748B';
      let districtBold = false;
      let districtFs = 9.0;
      if (isDistrictPlan) {
        districtColor = '92400E';
        districtBold = true;
        if (!districtNote) districtText = '해당';else if (districtNote.length > 40) {
          districtText = '해당';
          districtFs = 8.4;
        } else if (districtNote.length > 26) {
          districtText = '해당 · ' + districtNote;
          districtFs = 7.8;
        } else districtText = '해당 · ' + districtNote;
      }
      s3.addTable([[mLabel('위치'), mValue(address || '주소 미입력', {
        bold: true,
        color: addrLen > 39 ? '334155' : '0F172A',
        fs: addrLen > 39 ? 8.2 : 9.5
      })], [mLabel('대지면적'), mValue(`${fmtNum(landAreaSqm)}㎡ (${fmtNum(am.landAreaPyung)}평)`)], [mLabel('용도지역'), mValue(Array.isArray(zoning) ? zoning.join(', ') : zoningText)], [mLabel('지구단위계획'), mValue(districtText, {
        color: districtColor,
        bold: districtBold,
        fs: districtFs
      })], [mLabel('법정 건폐율'), mValue(`${fmtNum(legalBcr)}% 이하`)], [mLabel('계획 건폐율'), mValue(`${fmtNum(am.bcr)}%`, {
        bold: true,
        color: C.main
      })], [mLabel('법정 용적률'), mValue(`${fmtNum(legalFar)}% 이하`)], [mLabel('계획 용적률'), mValue(`${fmtNum(am.far)}%`, {
        bold: true,
        color: C.main
      })]], {
        x: 0.65,
        y: 2.05,
        w: 7.0,
        colW: [1.75, 5.25],
        rowH: 0.46
      });

      // 위치도 — 정사각형 슬롯, 업로드한 이미지의 원본 비율로 자동 맞춤(잘림·왜곡 없음), 캡션은 지도 아래
      const sMapDims = siteMapImg ? await loadImageNaturalSize(siteMapImg) : null;
      const slotFill = {
        type: 'solid',
        color: 'FAFBFB'
      };
      const sMapSize = 4.2;
      const sMapX = 7.95 + (4.73 - sMapSize) / 2;
      const sMapY = 2.05;
      const sMapBox = {
        x: sMapX,
        y: sMapY,
        w: sMapSize,
        h: sMapSize
      };
      s3.addShape(pptx.ShapeType.rect, {
        ...sMapBox,
        fill: {
          color: 'FFFFFF'
        },
        line: {
          type: 'none'
        }
      });
      if (siteMapImg) {
        const fit = squareImageFit(sMapX, sMapY, sMapSize, sMapDims);
        s3.addImage({
          data: siteMapImg,
          x: fit.x,
          y: fit.y,
          w: fit.w,
          h: fit.h
        });
        s3.addShape(pptx.ShapeType.rect, {
          ...sMapBox,
          fill: {
            type: 'none'
          },
          line: {
            color: 'D8E1DC',
            pt: 0.75
          }
        });
      } else {
        s3.addShape(pptx.ShapeType.rect, {
          ...sMapBox,
          fill: slotFill,
          line: {
            color: 'CBD5E1',
            pt: 0.75,
            dashType: 'dash'
          }
        });
        s3.addText('[IMAGE SLOT]', {
          ...sMapBox,
          fontSize: 7.5,
          color: '94A3A8',
          align: 'center',
          valign: 'middle',
          charSpacing: 0.8,
          fontFace: F
        });
      }
      s3.addText(mapCaption, {
        x: sMapX,
        y: sMapY + sMapSize + 0.04,
        w: sMapSize,
        h: 0.14,
        fontSize: 6.8,
        color: '64748B',
        fontFace: F
      });
      if (addrInfo && (addrInfo.jimok || addrInfo.price)) {
        const infoBits = [];
        if (addrInfo.jimok) infoBits.push('지목 ' + addrInfo.jimok);
        if (addrInfo.price) infoBits.push('공시지가 ' + Number(String(addrInfo.price).replace(/[^0-9.]/g, '')).toLocaleString('ko-KR') + '원/㎡');
        if (addrInfo.stdr) infoBits.push('기준 ' + addrInfo.stdr);
        s3.addText('국토교통부 토지특성정보 · ' + infoBits.join(' · '), {
          x: sMapX,
          y: sMapY + sMapSize + 0.24,
          w: sMapSize,
          h: 0.2,
          fontSize: 6.4,
          color: C.slate400,
          fontFace: F
        });
      }
      s3.addText('용도지역·지구 지정 현황은 인허가 전 최종 확인이 필요합니다. 위치도는 참고용으로 축척을 표시하지 않습니다. 대지면적 등 기재값이 등기부등본·토지이용계획확인서와 다를 경우 서류가 우선합니다.', {
        x: 0.65,
        y: 5.94,
        w: 7.0,
        h: 0.5,
        fontSize: 7,
        color: '94A3A8',
        lineSpacingMultiple: 1.28,
        valign: 'top',
        fontFace: F
      });

      // ------------------------------------------------------------ 05 규모도 (3D 매스 + 같은 축척 단면 띠) — 규모도 ON일 때만
      if (massingEnabled) {
        // ------------------------------------------------------------ 05 규모도 (3D 매스 + 같은 축척 단면 띠)
        const sMass = pptx.addSlide({
          masterName: 'SALE_MASTER'
        });
        const massG = massGeom({
          roadW: massingRoad,
          frontW: massingFront,
          area: am.buildingAreaSqm,
          floors: am.aboveCount,
          floorH: massingFloorH,
          floorList: am.sortedFloors,
          roadSides: massingRoadSides,
          roadWidths: massingRoadWidths
        });
        const massShot = massCapture({
          geom: massG,
          s: massPxPerM
        }) || {
          url: '',
          w: 1,
          h: 1
        };
        const massRatio = massG.height / Math.max(1, massG.roadW);
        addTitle(sMass, '03  MASSING 3D', '도로 폭과 건물 규모를 같은 축척으로', `도로 ${massRoadSummary(massG)} 접함 · 건물 ${massFmt(massG.frontW, 1)} × ${massFmt(massG.depth, 2)}m · 지상 ${aboveLabel}(높이 ${massFmt(massG.height, 1)}m, 도로 폭의 ${massFmt(massRatio, 1)}배)을 같은 축척으로 놓았습니다`);
        if (massShot.url) {
          const mW = 6.2;
          const mH = mW * massShot.h / massShot.w;
          sMass.addImage({
            data: massShot.url,
            x: 0.65,
            y: 1.98,
            w: mW,
            h: mH
          });
          sMass.addShape(pptx.ShapeType.rect, {
            x: 0.65,
            y: 1.98,
            w: mW,
            h: mH,
            fill: {
              type: 'none'
            },
            line: {
              color: 'E4EAE6',
              pt: 0.75
            }
          });
          sMass.addText('건물은 매스 모델로만 표시했습니다. 화면 각도에 따라 보이는 면은 달라집니다', {
            x: 0.65,
            y: 1.98 + mH + 0.03,
            w: mW,
            h: 0.18,
            fontSize: 7,
            color: C.slate500,
            fontFace: F
          });
        }
        sMass.addTable([[th('구분'), th('값')], [lab('도로 폭'), cell(massRoadSummary(massG), {
          align: 'right',
          fs: 7
        })], [lab('건물 폭 (전면)'), cell(`${massFmt(massG.frontW, 1)}m`, {
          align: 'right'
        })], [lab('건물 깊이'), cell(`${massFmt(massG.depth, 2)}m`, {
          align: 'right'
        })], [lab('높이'), cell(`${massFmt(massG.height, 1)}m`, {
          align: 'right',
          bold: true,
          color: C.main
        })], [lab('층수 · 층고'), cell(`지상 ${aboveLabel} · ${massFmt(massG.floorH, 1)}m`, {
          align: 'right'
        })], [lab('건축면적'), cell(`${massFmt(am.buildingAreaSqm, 1)}㎡`, {
          align: 'right',
          bold: true,
          color: C.main
        })], [lab('높이 ÷ 도로 폭'), cell(`${massFmt(massRatio, 1)}배`, {
          align: 'right',
          bold: true,
          color: C.main
        })]], {
          x: 7.12,
          y: 1.96,
          w: 2.78,
          colW: [1.36, 1.42],
          rowH: 0.36
        });
        sMass.addText('이 장에서 보실 것', {
          x: 10.15,
          y: 1.96,
          w: 2.53,
          h: 0.2,
          fontSize: 8.2,
          bold: true,
          color: C.main,
          fontFace: F
        });
        sMass.addText([`· 도로 ${massFmt(massG.roadW, 0)}m 폭에 맞서 건물이 ${massFmt(massG.height, 1)}m 올라갑니다 (도로 폭의 ${massFmt(massRatio, 1)}배).`, `· 층 띠 ${massG.floors}개 = 지상 ${aboveLabel}.`, '· 오른쪽 단면 띠는 매스와 같은 축척으로 자른 단면입니다.', '· 주변 대지와 인접 건물은 그리지 않았습니다.'].join('\n'), {
          x: 10.15,
          y: 2.26,
          w: 2.53,
          h: 1.9,
          fontSize: 7.2,
          color: C.slate700,
          lineSpacingMultiple: 1.45,
          valign: 'top',
          fontFace: F
        });
        sMass.addText(`같은 축척으로 그린 개략도이며 층고 ${massFmt(massG.floorH, 1)}m를 가정했습니다. 주변 건물·대지는 생략했고, 설계도·인허가 도서가 아닙니다.`, {
          x: 0.65,
          y: 6.44,
          w: 9.2,
          h: 0.3,
          fontSize: 7,
          color: C.slate500,
          fontFace: F
        });
      }

      // ------------------------------------------------------------ 05 건축 개요
      const s4 = pptx.addSlide({
        masterName: 'SALE_MASTER'
      });
      addTitle(s4, (massingEnabled ? '04' : '03') + '  BUILDING', '건축 개요', `지상 ${aboveLabel}·지하 ${am.belowCount}층, 연면적 ${fmtNum(am.totalGrossAreaPyung)}평.`);
      // 같은 면적·용도·비고가 반복되는 층은 한 행으로 묶는다 (예: 2층~12층 11개층)
      const floorGroups = [];
      am.sortedFloors.forEach(fl => {
        const key = [fl.isAboveGround, fl.usage, fl.areaSqm, fl.exclusiveAreaSqm, fl.isAboveGround && fl.excludeFromFar, fl.note].join('|');
        const last = floorGroups[floorGroups.length - 1];
        if (last && last.key === key) last.floors.push(fl);else floorGroups.push({
          key,
          floors: [fl]
        });
      });
      const floorRangeLabel = g => {
        if (g.floors.length === 1) return g.floors[0].name;
        const lo = g.floors[g.floors.length - 1].name.replace(/\s*층$/, '');
        const hi = g.floors[0].name.replace(/\s*층$/, '');
        return `${lo}~${hi}층 (${g.floors.length}개층)`;
      };
      const floorTop = 2.02;
      const floorAvail = 6.18 - floorTop;
      const fsBody = 8;
      const floorNote = g => {
        const fl = g.floors[0];
        const parts = [];
        if (g.floors.length > 1) parts.push('동일 평면');
        if (fl.excludeFromFar) parts.push('용적률 제외');
        if (fl.note && fl.note !== '-') parts.push(fl.note);
        return parts.join(' · ') || '-';
      };
      const totalCells = cols => cols === 7 ? [cell('합계', {
        fill: C.thBg,
        bold: true,
        align: 'center',
        color: C.main
      }), cell(`지상 ${aboveLabel} / 지하 ${am.belowCount}층`, {
        fill: C.thBg,
        bold: true,
        color: C.main,
        fs: fsBody
      }), num(fmtNum(am.totalGrossAreaSqm), {
        fill: C.thBg,
        bold: true,
        color: C.main,
        border: bTotal
      }), num(fmtNum(am.totalGrossAreaPyung), {
        fill: C.thBg,
        bold: true,
        color: C.main,
        border: bTotal
      }), num(fmtNum(am.totalExclusiveAreaSqm), {
        fill: C.thBg,
        bold: true,
        color: C.main,
        border: bTotal
      }), num(fmtNum(am.totalExclusiveAreaPyung), {
        fill: C.thBg,
        bold: true,
        color: C.main,
        border: bTotal
      }), cell(`전용률 ${fmtNum(am.exclusiveRatio)}%`, {
        fill: C.thBg,
        bold: true,
        color: C.main,
        align: 'center',
        fs: 7.8
      })] : [cell('합계', {
        fill: C.thBg,
        bold: true,
        align: 'center',
        color: C.main
      }), cell(`지상 ${aboveLabel.replace('층', '')} / 지하 ${am.belowCount}층`, {
        fill: C.thBg,
        bold: true,
        color: C.main,
        fs: 7
      }), num(fmtNum(am.totalGrossAreaSqm), {
        fill: C.thBg,
        bold: true,
        color: C.main,
        border: bTotal
      }), num(fmtNum(am.totalExclusiveAreaSqm), {
        fill: C.thBg,
        bold: true,
        color: C.main,
        border: bTotal
      }), cell(`전용률 ${fmtNum(am.exclusiveRatio)}%`, {
        fill: C.thBg,
        bold: true,
        color: C.main,
        align: 'center',
        fs: 7.4
      })];

      // 행이 많으면(13개 초과) 좌·우 두 표로 나눈다 — PPT 표는 자동 축소가 안 되므로 글자만 줄이지 않는다
      const splitFloor = floorGroups.length > 12;
      let floorEndY;
      if (splitFloor) {
        const half = Math.ceil(floorGroups.length / 2);
        const leftGroups = floorGroups.slice(0, half);
        const rightGroups = floorGroups.slice(half);
        const rowH = Math.max(0.22, Math.min(0.34, floorAvail / (half + 2)));
        const headRow = [th('층', {
          fs: 7.4
        }), th('용도', {
          fs: 7.4
        }), th('바닥(㎡)', {
          fs: 7.4
        }), th('전용(㎡)', {
          fs: 7.4
        }), th('비고', {
          fs: 7.4
        })];
        const bodyRow = g => [cell(floorRangeLabel(g), {
          align: 'center',
          fs: 7.6
        }), cell(g.floors[0].usage, {
          fs: 7.6
        }), num(fmtNum(g.floors[0].areaSqm), {
          fs: 7.6
        }), num(fmtNum(g.floors[0].exclusiveAreaSqm), {
          fs: 7.6
        }), cell(floorNote(g), {
          fs: 6.9,
          color: C.slate500
        })];
        s4.addTable([headRow, ...leftGroups.map(bodyRow)], {
          x: 0.65,
          y: floorTop,
          w: 5.95,
          colW: [0.95, 0.95, 0.85, 0.85, 2.35],
          rowH
        });
        s4.addTable([headRow, ...rightGroups.map(bodyRow), totalCells(5)], {
          x: 6.73,
          y: floorTop,
          w: 5.95,
          colW: [0.95, 0.95, 0.85, 0.85, 2.35],
          rowH
        });
        floorEndY = floorTop + (half + 1) * rowH;
      } else {
        const floorRows = [[th('층'), th('용도'), th('바닥(㎡)'), th('바닥(평)'), th('전용(㎡)'), th('전용(평)'), th('비고')]];
        floorGroups.forEach(g => {
          const fl = g.floors[0];
          floorRows.push([cell(floorRangeLabel(g), {
            align: 'center',
            fs: fsBody
          }), cell(fl.usage, {
            fs: fsBody
          }), num(fmtNum(fl.areaSqm), {
            fs: fsBody
          }), num(fmtNum(fl.areaSqm * 0.3025), {
            fs: fsBody
          }), num(fmtNum(fl.exclusiveAreaSqm), {
            fs: fsBody
          }), num(fmtNum(fl.exclusiveAreaSqm * 0.3025), {
            fs: fsBody
          }), cell(floorNote(g), {
            align: 'center',
            fs: 7.2,
            color: C.slate500
          })]);
        });
        floorRows.push(totalCells(7));
        const rowH = Math.max(0.24, Math.min(0.55, floorAvail / floorRows.length));
        s4.addTable(floorRows, {
          x: 0.65,
          y: floorTop,
          w: 12.03,
          colW: [1.55, 2.23, 1.45, 1.3, 1.45, 1.3, 2.75],
          rowH
        });
        floorEndY = floorTop + floorRows.length * rowH;
      }
      s4.addText('층별 구성은 기획 검토안으로, 인허가 및 실시설계 과정에서 일부 조정될 수 있습니다.', {
        x: 0.65,
        y: Math.min(floorEndY + 0.12, 6.55),
        w: 12.0,
        h: 0.24,
        fontSize: 7,
        color: C.slate400,
        fontFace: F
      });

      // ------------------------------------------------------------ 06 사업비 구성
      const s5 = pptx.addSlide({
        masterName: 'SALE_MASTER'
      });
      if (isAsset) {
        // 준공 자산 매각: 사업비·개발이익 대신 임대 수익과 순운영수익(NOI)을 보여준다
        addTitle(s5, (massingEnabled ? '05' : '04') + '  LEASE', '임대 수익 구조', `월 ${formatMoneyEuk(am.primaryScenario.monthly)}·연 ${formatMoneyEuk(am.primaryScenario.annual)}의 임대수익이 발생하는 자산입니다. 전용면적 평당 월 ${formatMoneyEuk(am.totalExclusiveAreaPyung > 0 ? am.primaryScenario.monthly / am.totalExclusiveAreaPyung : 0)} 수준입니다.`);
        const assetScRows = [[th('수익 시나리오'), th('월 임대료'), th('연 임대료'), th('전용면적 평당 월 임대료'), th('매매금액 대비 수익률')]];
        const pctLabel = v => Math.round(v) === v ? String(v) : fmtNum(v);
        const assetScenarios = am.activeScenarios.filter(sc => (sc.monthly || 0) > 0 || sc.key === am.primaryScenario.key);
        // 매수자가 실사에서 보는 다운사이드(공실 10%)를 별도 행으로 붙인다
        const vacancyRate = 0.10;
        assetScenarios.forEach(sc => {
          const isP = sc.key === am.primaryScenario.key;
          const perPy = am.totalExclusiveAreaPyung > 0 ? sc.monthly / am.totalExclusiveAreaPyung : 0;
          assetScRows.push([cell(sc.label, {
            align: 'center',
            bold: isP,
            color: isP ? C.main : C.slate700,
            fill: isP ? C.bg : C.white
          }), num(formatMoneyEuk(sc.monthly), {
            bold: isP,
            color: isP ? C.main : C.slate700,
            fill: isP ? C.bg : C.white
          }), num(formatMoneyEuk(sc.annual), {
            bold: isP,
            color: isP ? C.main : C.slate700,
            fill: isP ? C.bg : C.white
          }), num(formatMoneyEuk(perPy), {
            fill: isP ? C.bg : C.white,
            color: isP ? C.main : C.slate700
          }), num(`${fmtNum(salePriceWon > 0 ? sc.annual / salePriceWon * 100 : 0)}%`, {
            bold: true,
            color: isP ? C.main : C.slate700,
            fill: isP ? C.bg : C.white
          })]);
        });
        // 시나리오가 많으면 행 높이를 줄여 아래 블록 자리를 지킨다
        const downsideMonthly = am.primaryScenario.monthly * (1 - vacancyRate);
        assetScRows.push([cell('다운사이드 (공실 10%)', {
          align: 'center',
          color: C.slate400
        }), num(formatMoneyEuk(downsideMonthly), {
          color: C.slate400
        }), num(formatMoneyEuk(am.primaryScenario.annual * (1 - vacancyRate)), {
          color: C.slate400
        }), num(formatMoneyEuk(am.totalExclusiveAreaPyung > 0 ? downsideMonthly / am.totalExclusiveAreaPyung : 0), {
          color: C.slate400
        }), num(`${fmtNum(salePriceWon > 0 ? am.primaryScenario.annual * (1 - vacancyRate) / salePriceWon * 100 : 0)}%`, {
          color: C.slate400
        })]);
        const assetScRowH = assetScRows.length >= 6 ? 0.28 : 0.36;
        s5.addTable(assetScRows, {
          x: 0.65,
          y: 2.02,
          w: 12.03,
          colW: [3.0, 2.0, 2.1, 2.4, 2.53],
          rowH: assetScRowH
        });

        // 위 표와 아래 블록 사이는 띄운다 (제목이 문단에 붙지 않도록)
        const leaseTop = 2.02 + assetScRows.length * assetScRowH + 0.46;
        s5.addText('임대 조건', {
          x: 0.65,
          y: leaseTop,
          w: 3.0,
          h: 0.22,
          fontSize: 8.6,
          bold: true,
          color: C.main,
          fontFace: F
        });
        s5.addTable([[lab('임대 면적'), cell(`전용 ${fmtNum(am.totalExclusiveAreaPyung)}평 (${fmtNum(am.totalExclusiveAreaSqm)}㎡)`)], [lab('임대 방식'), cell(revenueLabel)], [lab('월 임대료'), cell(formatMoneyEuk(am.primaryScenario.monthly), {
          bold: true,
          color: C.main
        })], [lab('전용면적 평당'), cell(am.totalExclusiveAreaPyung > 0 ? formatMoneyEuk(am.primaryScenario.monthly / am.totalExclusiveAreaPyung) : '-')], [lab('연면적 평당'), cell(am.totalGrossAreaPyung > 0 ? formatMoneyEuk(am.primaryScenario.monthly / am.totalGrossAreaPyung) : '-')], [lab('임대차 승계'), cell(tenantCountVal ? `기존 임차인 ${tenantCountVal}명 승계 (협의)` : '매수자와 협의')]], {
          x: 0.65,
          y: leaseTop + 0.3,
          w: 6.2,
          colW: [2.2, 4.0],
          rowH: Math.max(0.26, Math.min(0.38, (6.72 - (leaseTop + 0.3)) / 6))
        });

        // 우측: 매수자가 실사에서 가장 먼저 보는 순운영수익(NOI)
        s5.addText('순운영수익(NOI) 기준 수익률', {
          x: 7.15,
          y: leaseTop,
          w: 5.4,
          h: 0.22,
          fontSize: 8.6,
          bold: true,
          color: C.main,
          fontFace: F
        });
        s5.addTable([[lab('연 임대수익 (총임대료)'), num(formatMoneyEuk(annualRevenue))], [lab(`운영비 (${pctLabel(opexPct)}% 가정)`), num(`− ${formatMoneyEuk(opexWon)}`, {
          color: C.slate500
        })], [cell('순운영수익 (NOI)', {
          fill: C.bg,
          bold: true,
          color: C.main
        }), num(formatMoneyEuk(noiWon), {
          fill: C.bg,
          bold: true,
          color: C.main,
          border: bTotal
        })], [cell('NOI 수익률', {
          fill: C.main,
          bold: true,
          color: C.white,
          border: bTotal
        }), num(`${fmtNum(noiYield)}%`, {
          fill: C.main,
          bold: true,
          color: C.white,
          border: bTotal
        })]], {
          x: 7.15,
          y: leaseTop + 0.3,
          w: 5.53,
          colW: [3.0, 2.53],
          rowH: 0.32
        });
        s5.addText([`운영비는 연 임대수익의 ${pctLabel(opexPct)}% 가정(관리·수선충당·재산세·보험)이며, NOI는 위탁운영 100% 기준으로 계산했습니다.`, `임대수익 기준 수익률 ${fmtNum(saleYield)}%(차감 전) → NOI 기준 ${fmtNum(noiYield)}%. 보증금·관리 방식·임대차 승계는 매수자 협의 사항입니다.`].join('\n'), {
          x: 7.15,
          y: leaseTop + 1.62,
          w: 5.53,
          h: 0.72,
          fontSize: 7.2,
          color: C.slate500,
          lineSpacingMultiple: 1.45,
          valign: 'top',
          fontFace: F
        });
      } else {
        addTitle(s5, (massingEnabled ? '05' : '04') + '  PROJECT COST', '사업비 구성', `총사업비는 ${formatMoneyEuk(am.totalProjectCost)}이며, 이 중 공사비(건축+TI)는 ${formatMoneyEuk(am.pureConstructionCost)}입니다.`);
        s5.addTable([[th('항목', {
          fs: 8
        }), th('기준', {
          fs: 8
        }), th('금액', {
          fs: 8
        }), th('평당 (원)', {
          fs: 8
        })], [cell('부동산 매입비'), cell('대지', {
          align: 'center',
          fs: 8
        }), num(formatMoneyEuk(am.effectivePurchaseCost)), num(formatNum(am.units.purchase), {
          fs: 7.6
        })], [cell('철거비'), cell('기존 지상층', {
          align: 'center',
          fs: 8
        }), num(formatMoneyEuk(altFull.demolitionCost)), num(formatNum(am.units.demolition), {
          fs: 7.6
        })], [cell('건축공사비'), cell('연면적', {
          align: 'center',
          fs: 8
        }), num(formatMoneyEuk(altFull.constructionCost)), num(formatNum(am.units.construction), {
          fs: 7.6
        })], [cell('인테리어공사 (TI)'), cell('전용', {
          align: 'center',
          fs: 8
        }), num(formatMoneyEuk(altFull.tiCost)), num(formatNum(am.units.ti), {
          fs: 7.6
        })], [cell('컨설팅 (설계·PM)'), cell('연면적', {
          align: 'center',
          fs: 8
        }), num(formatMoneyEuk(altFull.consultingCost)), num(formatNum(am.units.consulting), {
          fs: 7.6
        })], [cell('기타 예비비'), cell('연면적', {
          align: 'center',
          fs: 8
        }), num((Number(altFull.otherCost) || 0) > 0 ? formatMoneyEuk(altFull.otherCost) : '-'), num(am.units.other > 0 ? formatNum(am.units.other) : '-', {
          fs: 7.6
        })], [cell('공사비 합계 (건축+TI)', {
          fill: C.bg,
          bold: true,
          color: C.main
        }), cell('연면적', {
          fill: C.bg,
          align: 'center',
          color: C.main,
          fs: 8,
          border: bTotal
        }), num(formatMoneyEuk(am.pureConstructionCost), {
          fill: C.bg,
          bold: true,
          color: C.main,
          border: bTotal
        }), num(formatNum(am.units.pureConstruction), {
          fill: C.bg,
          bold: true,
          color: C.main,
          border: bTotal,
          fs: 7.6
        })], [cell('총사업비 합계', {
          fill: C.main,
          bold: true,
          color: C.white,
          border: bTotal
        }), cell('연면적', {
          fill: C.main,
          align: 'center',
          color: C.white,
          fs: 8,
          border: bTotal
        }), num(formatMoneyEuk(am.totalProjectCost), {
          fill: C.main,
          bold: true,
          color: C.white,
          border: bTotal
        }), num(formatNum(am.units.total), {
          fill: C.main,
          bold: true,
          color: C.white,
          border: bTotal,
          fs: 7.6
        })]], {
          x: 0.65,
          y: 2.02,
          w: 7.05,
          colW: [2.35, 0.95, 1.85, 1.9],
          rowH: 0.25
        });
        s5.addText('자금 조달', {
          x: 7.95,
          y: 2.02,
          w: 3.0,
          h: 0.22,
          fontSize: 8.6,
          bold: true,
          color: C.main,
          fontFace: F
        });
        s5.addTable([[th('구분', {
          fs: 8
        }), th('조건', {
          fs: 8
        }), th('금액', {
          fs: 8
        })], [cell('매입 대출'), cell(am.loanEnabled === false ? '대출 없음' : `LTV ${fmtNum(altFull.purchaseLoanRatio)}% · ${fmtNum(altFull.purchaseInterestRate)}%`, {
          align: 'center',
          fs: 7.6
        }), num(formatMoneyEuk(am.purchaseLoanAmount), {
          fs: 7.8
        })], [cell('공사비 대출'), cell(am.loanEnabled === false ? '대출 없음' : `LTV ${fmtNum(altFull.constructionLoanRatio)}% · ${fmtNum(altFull.constructionInterestRate)}%`, {
          align: 'center',
          fs: 7.6
        }), num(formatMoneyEuk(am.constructionLoanAmount), {
          fs: 7.8
        })], [cell('총 대출금', {
          fill: C.thBg,
          bold: true,
          color: C.main
        }), cell(am.loanEnabled === false ? '대출 없음' : '', {
          fill: C.thBg,
          border: bTotal
        }), num(formatMoneyEuk(am.totalLoanAmount), {
          fill: C.thBg,
          bold: true,
          color: C.main,
          border: bTotal,
          fs: 7.8
        })], [cell('월 이자'), cell(am.loanEnabled === false ? '대출 없음' : '전체 대출 기준', {
          align: 'center',
          fs: 7.4,
          color: C.slate500
        }), num(formatMoneyEuk(am.totalMonthlyInterest), {
          fs: 7.8
        })], [cell('기간 이자'), cell(`총 ${am.totalPeriodMonths}개월`, {
          align: 'center',
          fs: 7.4,
          color: C.slate500
        }), num(formatMoneyEuk(am.totalPeriodInterest), {
          fs: 7.8
        })], [cell('자기자금'), cell('총사업비 − 대출', {
          align: 'center',
          fs: 7.4,
          color: C.slate500
        }), num(formatMoneyEuk(am.equityAmount), {
          fs: 7.8
        })]], {
          x: 7.95,
          y: 2.28,
          w: 4.73,
          colW: [1.45, 1.85, 1.43],
          rowH: 0.27
        });

        // 구성비는 네이티브 원형 차트 — 조각에는 숫자를 얹지 않고(작은 조각끼리 겹침),
        // 범례 한 곳에서 이름 + 비율(%)만 보여 준다. 금액은 바로 위 표에 이미 있다.
        const costColorByLabel = {
          '부동산 매입비': C.main,
          '공사비(건축+TI)': '2E7A5F',
          '기타 예비비': '4E9A7C',
          '컨설팅': 'BFD8CC',
          '철거비': '7FAF9C'
        };
        const segs = [{
          label: '부동산 매입비',
          v: am.effectivePurchaseCost
        }, {
          label: '공사비(건축+TI)',
          v: am.pureConstructionCost
        }, {
          label: '철거비',
          v: Number(altFull.demolitionCost) || 0
        }, {
          label: '컨설팅',
          v: Number(altFull.consultingCost) || 0
        }, {
          label: '기타 예비비',
          v: Number(altFull.otherCost) || 0
        }].filter(sg => sg.v > 0).sort((a, b) => b.v - a.v).map(sg => ({
          ...sg,
          color: costColorByLabel[sg.label] || '9CC3B2'
        }));

        // 좌: 표제 블록 / 중앙: 원형 차트 / 우: 범례 — 세 덩어리를 0.65~7.3in 안에 고르게 놓는다
        s5.addText('총사업비 구성 (억원)', {
          x: 0.65,
          y: 5.58,
          w: 2.0,
          h: 0.22,
          fontSize: 8.6,
          bold: true,
          color: C.main,
          fontFace: F
        });

        // 네이티브 원형 차트 (파워포인트에서 우클릭 → 데이터 편집 가능)
        s5.addChart(pptx.ChartType.doughnut, [{
          name: '총사업비 구성',
          labels: segs.map(sg => sg.label),
          values: segs.map(sg => Number((sg.v / 100000000).toFixed(2)))
        }], {
          x: 2.68,
          y: 4.44,
          w: 2.56,
          h: 2.50,
          chartColors: segs.map(sg => sg.color),
          holeSize: 55,
          showLegend: false,
          showValue: false,
          showPercent: false,
          border: {
            pt: 0.5,
            color: 'FFFFFF'
          }
        });

        // 범례 — 색 견본 + 이름 + 비율만 (금액 없음, 한 곳에만)
        const lgX = 5.42,
          lgY = 4.86,
          lgStep = 0.36;
        segs.forEach((sg, i) => {
          const y = lgY + i * lgStep;
          // 옅은 색 견본도 흰 배경에서 자리가 보이도록 테두리를 준다
          s5.addShape(pptx.ShapeType.rect, {
            x: lgX,
            y: y + 0.05,
            w: 0.12,
            h: 0.12,
            fill: {
              color: sg.color
            },
            line: {
              color: 'C9D8D1',
              pt: 0.75
            }
          });
          s5.addText([{
            text: sg.label,
            options: {
              color: C.slate700
            }
          }, {
            text: `  ${fmtNum(am.totalProjectCost > 0 ? sg.v / am.totalProjectCost * 100 : 0)}%`,
            options: {
              color: C.main,
              bold: true
            }
          }], {
            x: lgX + 0.22,
            y,
            w: 1.9,
            h: 0.22,
            fontSize: 7.4,
            fontFace: F,
            valign: 'middle'
          });
        });
      }

      // ------------------------------------------------------------ 07 임대 수익 및 매각가
      const s6 = pptx.addSlide({
        masterName: 'SALE_MASTER'
      });
      addTitle(s6, (massingEnabled ? '06' : '05') + '  INCOME & EXIT', '임대 수익 및 매각가', isAsset ? `매매금액 기준 수익률과 ±20·40억 구간의 수익률입니다.` : `시나리오별 연 임대수익과 총투자비 대비 수익률입니다. 금액은 모두 부가세 별도 기준입니다.`);
      const scRows = [[th('수익 시나리오'), th('월 임대료'), th('연 임대료'), th(isAsset ? '매매금액 대비 수익률' : '총투자비 대비 수익률'), ...(isAsset ? [] : [th('Cap ' + fmtNum(altFull.capRate) + '% 기준 매각가')])]];
      am.activeScenarios.filter(sc => (sc.monthly || 0) > 0 || sc.key === am.primaryScenario.key).forEach(sc => {
        const isP = sc.key === am.primaryScenario.key;
        scRows.push([cell(sc.label, {
          align: 'center',
          bold: isP,
          color: isP ? C.main : C.slate700,
          fill: isP ? C.bg : C.white
        }), num(formatMoneyEuk(sc.monthly), {
          bold: isP,
          color: isP ? C.main : C.slate700,
          fill: isP ? C.bg : C.white
        }), num(formatMoneyEuk(sc.annual), {
          bold: isP,
          color: isP ? C.main : C.slate700,
          fill: isP ? C.bg : C.white
        }), num(`${fmtNum(yieldOf(sc.annual))}%`, {
          bold: true,
          color: isP ? C.main : C.slate700,
          fill: isP ? C.bg : C.white
        }), ...(isAsset ? [] : [num(formatMoneyEuk(sc.salePrice), {
          fill: isP ? C.bg : C.white,
          color: isP ? C.main : C.slate700
        })])]);
      });
      // 설명 블록을 걷어낸 뒤 남는 세로 공간을 표와 차트로 나눠 쓴다 (시나리오가 많으면 행을 줄인다)
      const rowH7 = scRows.length >= 5 ? 0.32 : 0.38;
      s6.addTable(scRows, isAsset ? {
        x: 0.65,
        y: 2.02,
        w: 12.03,
        colW: [3.4, 2.6, 2.9, 3.13],
        rowH: rowH7
      } : {
        x: 0.65,
        y: 2.02,
        w: 12.03,
        colW: [3.0, 2.0, 2.3, 2.2, 2.53],
        rowH: rowH7
      });

      // 시나리오가 늘어나면 아래 블록을 그만큼 내린다 (겹침 방지)
      const scBottomY = 2.02 + scRows.length * rowH7;
      const lowerTop = Math.max(3.2, scBottomY + 0.44);
      const priceRowsAsset = [[lab('매매금액'), cell(formatMoneyEuk(salePriceWon), {
        bold: true,
        color: C.main
      })], [lab('수익률 (연 임대수익 기준)'), cell(`${fmtNum(saleYield)}%`, {
        bold: true,
        color: C.main
      })], [lab('대지 평단가'), cell(formatMoneyEuk(ppLand) + '/평')], [lab('연면적 평단가'), cell(formatMoneyEuk(ppGfa) + '/평')], [lab('전용면적 평단가'), cell(formatMoneyEuk(ppExcl) + '/평')], [lab('연 임대수익'), cell(formatMoneyEuk(am.primaryScenario.annual))]];
      const priceRowsProject = [[lab('매매금액 (토지)'), cell(formatMoneyEuk(salePriceWon), {
        bold: true,
        color: C.main
      })], [lab('사업비 (공사·기타)'), cell(formatMoneyEuk(am.totalProjectCost - landPurchaseWon))], [lab('총투자비'), cell(formatMoneyEuk(totalInvestWon), {
        bold: true,
        color: C.slate900
      })], [lab('수익률 (총투자비 기준)'), cell(`${fmtNum(saleYield)}%`, {
        bold: true,
        color: C.main
      })], [lab('대지 평단가 (매입가)'), cell(formatMoneyEuk(ppLand) + '/평')], [lab('연면적 평단가 (투자)'), cell(formatMoneyEuk(ppGfa) + '/평')]];
      s6.addText(isAsset ? '매매금액 기준' : '투자 구조', {
        x: 0.65,
        y: lowerTop - 0.26,
        w: 3.0,
        h: 0.22,
        fontSize: 8.6,
        bold: true,
        color: C.main,
        fontFace: F
      });
      s6.addTable(isAsset ? priceRowsAsset : priceRowsProject, {
        x: 0.65,
        y: lowerTop,
        w: 6.2,
        colW: [2.9, 3.3],
        rowH: rowH7
      });
      if (isAsset) {
        // 준공 자산: 매수자가 가장 많이 보는 가격 민감도 — 표 대신 네이티브 막대 차트
        s6.addText('매매금액 민감도 (±20억 · ±40억)', {
          x: 7.15,
          y: lowerTop - 0.26,
          w: 5.0,
          h: 0.22,
          fontSize: 8.6,
          bold: true,
          color: C.main,
          fontFace: F
        });
        const sensPoints = [-40, -20, 0, 20, 40].map(d => salePriceWon + d * 100000000);
        s6.addChart(pptx.ChartType.bar, [{
          name: '수익률 (%)',
          labels: sensPoints.map(pv => `${(pv / 100000000).toFixed(Number.isInteger(pv / 100000000) ? 0 : 1)}억${pv === salePriceWon ? ' (기준)' : ''}`),
          values: sensPoints.map(pv => Number((pv > 0 ? am.primaryScenario.annual / pv * 100 : 0).toFixed(2)))
        }], {
          x: 7.15,
          y: lowerTop - 0.02,
          w: 5.53,
          h: 6 * rowH7 - 0.06,
          barDir: 'col',
          chartColors: [C.main],
          showLegend: false,
          showValue: true,
          dataLabelPosition: 'outEnd',
          dataLabelFontSize: 7.4,
          dataLabelFontFace: F,
          dataLabelColor: C.main,
          dataLabelFormatCode: '0.00',
          catAxisLabelFontFace: F,
          catAxisLabelFontSize: 7,
          catAxisLabelColor: C.slate700,
          valAxisLabelFontFace: F,
          valAxisLabelFontSize: 6.8,
          valAxisLabelColor: C.slate400,
          valGridLine: {
            color: C.border,
            size: 0.5
          },
          catGridLine: {
            style: 'none'
          },
          valAxisTitle: '수익률 (%)',
          showValAxisTitle: true,
          valAxisTitleFontSize: 7,
          valAxisTitleColor: C.slate500
        });
      } else {
        // 개발 사업: 매수자가 확인하는 투자 수지
        s6.addText('투자 수지', {
          x: 7.15,
          y: lowerTop - 0.26,
          w: 4.0,
          h: 0.22,
          fontSize: 8.6,
          bold: true,
          color: C.main,
          fontFace: F
        });
        s6.addTable([[lab('예상 매각가'), cell(formatMoneyEuk(exitValue), {
          bold: true
        })], [lab('총투자비'), cell(formatMoneyEuk(totalInvestWon))], [cell('개발이익', {
          fill: C.thBg,
          bold: true,
          color: C.main
        }), cell(formatMoneyEuk(devProfit), {
          bold: true,
          color: devProfit >= 0 ? C.main : 'E11D48',
          border: bTotal
        })], [lab('개발이익률'), cell(`${fmtNum(devProfitRate)}%`, {
          bold: true,
          color: C.main
        })]], {
          x: 7.15,
          y: lowerTop,
          w: 5.53,
          colW: [2.0, 3.53],
          rowH: rowH7
        });
      }
      if (!isAsset) {
        // 매수자가 가격을 정하려면 승계 범위를 알아야 한다
        s6.addShape(pptx.ShapeType.roundRect, {
          x: 7.15,
          y: lowerTop + 4 * rowH7 + 0.14,
          w: 5.53,
          h: 0.56,
          rectRadius: 0.05,
          fill: {
            color: C.bg
          },
          line: {
            color: 'CBE0D8',
            pt: 0.75
          }
        });
        s6.addText('승계 조건', {
          x: 7.27,
          y: lowerTop + 4 * rowH7 + 0.2,
          w: 1.2,
          h: 0.2,
          fontSize: 7.6,
          bold: true,
          color: C.main,
          fontFace: F
        });
        s6.addText('사업기간 금융비, 인허가·시공사 계약 승계 주체는 매수자와 협의해 정합니다.', {
          x: 7.27,
          y: lowerTop + 4 * rowH7 + 0.4,
          w: 5.3,
          h: 0.26,
          fontSize: 7.2,
          color: C.slate700,
          fontFace: F
        });
      }
      s6.addText(isAsset ? '금액은 부가세 별도 기준입니다.' : '금액은 부가세 별도 기준이며, 개발이익은 예상 매각가 − 총투자비 기준입니다.', {
        x: 0.65,
        y: 6.52,
        w: 11.5,
        h: 0.24,
        fontSize: 7,
        color: C.slate400,
        fontFace: F
      });

      // (현장 및 문의 페이지는 제안서에서 제외)

      await pptx.writeFile({
        fileName: `${projectTitle}_매각자료_${isAsset ? '준공자산' : '개발사업'}_${altFull.code}.pptx`
      });
    } catch (error) {
      console.error(error);
      alert('매각자료 생성 중 오류가 발생했습니다: ' + (error.message || error));
    }
  };

  // 2. 엑셀 제안서 생성 (A4 제안서 스타일링 + Pretendard + 전 구간 실시간 수식 연동)
  const handleGenerateExcel = async () => {
    try {
      if (!window.ExcelJS) {
        await loadExternalScript('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
      }
      const ExcelJS = window.ExcelJS;
      if (!ExcelJS) {
        alert('Excel 스타일 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.');
        return;
      }
      const wb = new ExcelJS.Workbook();
      wb.creator = 'FASTFIVE BUILDING SOLUTION';
      wb.created = new Date();
      wb.calcProperties.fullCalcOnLoad = true;
      const colLetter = n => {
        let s = '';
        while (n > 0) {
          const m = (n - 1) % 26;
          s = String.fromCharCode(65 + m) + s;
          n = Math.floor((n - 1) / 26);
        }
        return s;
      };

      // 공통 스타일 팔레트
      const F_NAME = 'Pretendard';
      const S = {
        fillMain: {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: 'FF10543D'
          }
        },
        fillSub: {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: 'FFF2F6F4'
          }
        },
        fillTh: {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: 'FFF4F7F6'
          }
        },
        fillInput: {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: 'FFFFFBEB'
          }
        },
        // 수정 가능한 입력셀 강조
        fillAlt: {
          type: 'pattern',
          pattern: 'solid',
          fgColor: {
            argb: 'FFFAFBFB'
          }
        },
        borderThin: {
          top: {
            style: 'thin',
            color: {
              argb: 'FFE2E8F0'
            }
          },
          bottom: {
            style: 'thin',
            color: {
              argb: 'FFE2E8F0'
            }
          },
          left: {
            style: 'thin',
            color: {
              argb: 'FFE2E8F0'
            }
          },
          right: {
            style: 'thin',
            color: {
              argb: 'FFE2E8F0'
            }
          }
        },
        borderHeader: {
          top: {
            style: 'medium',
            color: {
              argb: 'FF10543D'
            }
          },
          bottom: {
            style: 'thin',
            color: {
              argb: 'FFCBD5E1'
            }
          },
          left: {
            style: 'thin',
            color: {
              argb: 'FFE2E8F0'
            }
          },
          right: {
            style: 'thin',
            color: {
              argb: 'FFE2E8F0'
            }
          }
        },
        borderHighlight: {
          top: {
            style: 'thin',
            color: {
              argb: 'FF10543D'
            }
          },
          bottom: {
            style: 'double',
            color: {
              argb: 'FF10543D'
            }
          },
          left: {
            style: 'thin',
            color: {
              argb: 'FFE2E8F0'
            }
          },
          right: {
            style: 'thin',
            color: {
              argb: 'FFE2E8F0'
            }
          }
        }
      };
      const font = (size = 9.5, bold = false, argb = 'FF334155') => ({
        name: F_NAME,
        size,
        bold,
        color: {
          argb
        }
      });
      const fmtInt = '#,##0';
      const fmtDec = '#,##0.00';
      const fmtPct = '0.00%';
      const zoningText = Array.isArray(zoning) ? zoning.join(', ') : zoning;

      // 종합 비교 시트 먼저 생성 (탭 맨 앞 배치)
      const wsComp = wb.addWorksheet('00_ALT종합비교', {
        views: [{
          showGridLines: false
        }],
        pageSetup: {
          paperSize: 9,
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 1
        }
      });
      const altRefs = [];

      // =========================================================================
      // [대안별 상세 시트 생성] (모든 수치 수식 연동)
      // =========================================================================
      enabledAlts.forEach(alt => {
        const am = alt.metrics;
        const safeName = alt.code.replace(/[:\\/?*\[\]]/g, '').trim();
        const ws = wb.addWorksheet(safeName, {
          views: [{
            showGridLines: false
          }],
          pageSetup: {
            paperSize: 9,
            orientation: 'portrait',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0
          }
        });

        // A열은 여백용 컬럼 (제안서 여백 확보)
        ws.columns = [{
          width: 3
        },
        // A: 좌측 여백
        {
          width: 20
        },
        // B: 구분 / 층수
        {
          width: 14
        },
        // C: 기준 / 지상구분
        {
          width: 15
        },
        // D: 용적제외 / 조건
        {
          width: 20
        },
        // E: 금액 / 바닥(㎡)
        {
          width: 15
        },
        // F: 바닥(평)
        {
          width: 16
        },
        // G: 전용(㎡)
        {
          width: 15
        },
        // H: 전용(평) / 단가
        {
          width: 26
        } // I: 비고
        ];
        const styleRange = (rowNum, cStart, cEnd, opts = {}) => {
          const row = ws.getRow(rowNum);
          if (opts.height) row.height = opts.height;
          for (let c = cStart; c <= cEnd; c++) {
            const cell = row.getCell(c);
            if (opts.font) cell.font = opts.font;
            if (opts.fill) cell.fill = opts.fill;
            if (opts.border) cell.border = opts.border;
            if (opts.align) cell.alignment = opts.align;
            if (opts.numFmt) cell.numFmt = opts.numFmt;
          }
        };
        const addSectionBar = (rowNum, title, note = '') => {
          ws.mergeCells(rowNum, 2, rowNum, 6);
          ws.mergeCells(rowNum, 7, rowNum, 9);
          const r = ws.getRow(rowNum);
          r.height = 24;
          r.getCell(2).value = `■ ${title}`;
          r.getCell(2).font = font(10.5, true, 'FF10543D');
          r.getCell(2).alignment = {
            vertical: 'middle',
            horizontal: 'left'
          };
          r.getCell(7).value = note;
          r.getCell(7).font = font(8.5, false, 'FF64748B');
          r.getCell(7).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
        };

        // 상단 타이틀 배너
        ws.getRow(1).height = 12;
        ws.mergeCells('B2:I2');
        ws.getRow(2).height = 30;
        ws.getCell('B2').value = `[${alt.code}] ${alt.title} — 밸류애드 사업성 검토서`;
        ws.getCell('B2').font = font(14, true, 'FFFFFFFF');
        ws.getCell('B2').fill = S.fillMain;
        ws.getCell('B2').alignment = {
          vertical: 'middle',
          horizontal: 'left',
          indent: 1
        };
        ws.mergeCells('B3:I3');
        ws.getRow(3).height = 20;
        ws.getCell('B3').value = `프로젝트: ${projectTitle}  |  대지위치: ${address}  |  노란색 음영 셀 수정 시 전체 수식 자동 재계산`;
        ws.getCell('B3').font = font(8.8, false, 'FF10543D');
        ws.getCell('B3').fill = S.fillSub;
        ws.getCell('B3').alignment = {
          vertical: 'middle',
          horizontal: 'left',
          indent: 1
        };
        ws.getRow(4).height = 10;

        // --- 01. 건축개요 및 사업기간 ---
        addSectionBar(5, '01. 대지 · 건축개요 및 사업기간', '노란색 셀 직접 수정 가능');
        const rOvHead = 6;
        ws.getRow(rOvHead).values = ['', '항목', '입력 / 산출값', '단위', '환산 / 보조지표', '단위', '법정 / 세부기준', '', '비고'];
        ws.mergeCells(rOvHead, 7, rOvHead, 8);
        styleRange(rOvHead, 2, 9, {
          height: 23,
          font: font(9, true, 'FF0F172A'),
          fill: S.fillTh,
          border: S.borderHeader,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });

        // Row 7: 대지면적
        const rLand = 7;
        ws.mergeCells(rLand, 7, rLand, 8);
        ws.getRow(rLand).values = ['', '대지면적', Number(landAreaSqm) || 0, '㎡', {
          formula: `C${rLand}*0.3025`,
          result: landAreaPyung
        }, '평', zoningText, '', isDistrictPlan ? `지구단위(${districtPlanNote})` : '-'];
        styleRange(rLand, 2, 9, {
          height: 22,
          font: font(9),
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`B${rLand}`).fill = S.fillTh;
        ws.getCell(`B${rLand}`).font = font(9, true);
        ws.getCell(`C${rLand}`).fill = S.fillInput;
        ws.getCell(`C${rLand}`).numFmt = fmtDec;
        ws.getCell(`C${rLand}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`E${rLand}`).numFmt = fmtDec;
        ws.getCell(`E${rLand}`).font = font(9, true);
        ws.getCell(`E${rLand}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };

        // Row 8: 건축면적 & 건폐율
        const rBldg = 8;
        ws.mergeCells(rBldg, 7, rBldg, 8);
        ws.getRow(rBldg).values = ['', '건축면적 / 건폐율', Number(alt.buildingAreaSqm) || 0, '㎡', {
          formula: `IFERROR(C${rBldg}/C${rLand},0)`,
          result: am.bcr / 100
        }, '계획 건폐율', `법정 건폐율 ${formatNum2(legalBcr)}%`, '', `약 ${formatNum2(am.buildingAreaPyung)}평`];
        styleRange(rBldg, 2, 9, {
          height: 22,
          font: font(9),
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`B${rBldg}`).fill = S.fillTh;
        ws.getCell(`B${rBldg}`).font = font(9, true);
        ws.getCell(`C${rBldg}`).fill = S.fillInput;
        ws.getCell(`C${rBldg}`).numFmt = fmtDec;
        ws.getCell(`C${rBldg}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`E${rBldg}`).numFmt = fmtPct;
        ws.getCell(`E${rBldg}`).font = font(9, true, 'FF10543D');
        ws.getCell(`E${rBldg}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };

        // Row 9~10: 공정별 사업기간 (철거·설계 병행 -> 설계+건축+인테리어 합산 수식)
        const rPerHead = 9;
        ws.getRow(rPerHead).values = ['', '공정별 사업기간', '철거(개월·설계병행)', '설계(개월)', '건축공사(개월)', '인테리어(개월)', '전체 사업기간 합계', '', '비고'];
        ws.mergeCells(rPerHead, 7, rPerHead, 8);
        styleRange(rPerHead, 2, 9, {
          height: 21,
          font: font(8.5, true, 'FF475569'),
          fill: S.fillTh,
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        const rPerVal = 10;
        ws.mergeCells(rPerVal, 7, rPerVal, 8);
        ws.getRow(rPerVal).values = ['', '개월수 입력', Number(alt.periodDemolition) || 0, Number(alt.periodDesign) || 0, Number(alt.periodConstruction) || 0, Number(alt.periodInterior) || 0, {
          formula: `SUM(D${rPerVal}:F${rPerVal})`,
          result: am.totalPeriodMonths
        }, '', '철거·설계 병행 (설계기간만 합산)'];
        styleRange(rPerVal, 2, 9, {
          height: 23,
          font: font(9, true),
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`B${rPerVal}`).fill = S.fillTh;
        ['C', 'D', 'E', 'F'].forEach(col => {
          ws.getCell(`${col}${rPerVal}`).fill = S.fillInput;
          ws.getCell(`${col}${rPerVal}`).numFmt = fmtInt;
        });
        ws.getCell(`G${rPerVal}`).fill = S.fillSub;
        ws.getCell(`G${rPerVal}`).font = font(9.5, true, 'FF10543D');
        ws.getCell(`G${rPerVal}`).numFmt = '0"개월"';

        // --- 02. 층별 면적 및 활용 계획 ---
        let curR = 12;
        addSectionBar(curR, '02. 층별 면적 및 활용 계획', '바닥·전용(㎡) 수정 시 평수·용적률 자동 연동');
        curR++;
        const rFlHead = curR;
        ws.getRow(rFlHead).values = ['', '층수', '지상/지하', '용적률제외(Y/N)', '바닥면적(㎡)', '바닥면적(평)', '전용면적(㎡)', '전용면적(평)', '용도 및 비고'];
        styleRange(rFlHead, 2, 9, {
          height: 23,
          font: font(9, true, 'FF0F172A'),
          fill: S.fillTh,
          border: S.borderHeader,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        const rFloorStart = curR + 1;
        am.sortedFloors.forEach((f, idx) => {
          curR++;
          const rowBg = idx % 2 === 1 ? S.fillAlt : null;
          ws.getRow(curR).values = ['', f.name, f.isAboveGround ? '지상' : '지하', f.isAboveGround && f.excludeFromFar ? 'Y' : 'N', Number(f.areaSqm) || 0, {
            formula: `E${curR}*0.3025`,
            result: (Number(f.areaSqm) || 0) * SQM_TO_PYUNG
          }, Number(f.exclusiveAreaSqm) || 0, {
            formula: `G${curR}*0.3025`,
            result: (Number(f.exclusiveAreaSqm) || 0) * SQM_TO_PYUNG
          }, `${f.usage || '-'}${f.note && f.note !== '-' ? ` (${f.note})` : ''}`];
          styleRange(curR, 2, 9, {
            height: 21,
            font: font(9),
            fill: rowBg,
            border: S.borderThin,
            align: {
              vertical: 'middle',
              horizontal: 'center'
            }
          });
          ws.getCell(`B${curR}`).font = font(9, true, 'FF0F172A');
          ws.getCell(`C${curR}`).fill = S.fillInput;
          ws.getCell(`D${curR}`).fill = S.fillInput;
          ws.getCell(`E${curR}`).fill = S.fillInput;
          ws.getCell(`E${curR}`).numFmt = fmtDec;
          ws.getCell(`E${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`F${curR}`).numFmt = fmtDec;
          ws.getCell(`F${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`G${curR}`).fill = S.fillInput;
          ws.getCell(`G${curR}`).numFmt = fmtDec;
          ws.getCell(`G${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`H${curR}`).numFmt = fmtDec;
          ws.getCell(`H${curR}`).font = font(9, true, 'FF10543D');
          ws.getCell(`H${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`I${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'left'
          };
        });
        const rFloorEnd = curR;

        // 연면적 합계 행
        curR++;
        const rFloorSum = curR;
        ws.getRow(rFloorSum).values = ['', '연면적 / 전용 합계', '-', '-', {
          formula: `SUM(E${rFloorStart}:E${rFloorEnd})`,
          result: am.totalGrossAreaSqm
        }, {
          formula: `SUM(F${rFloorStart}:F${rFloorEnd})`,
          result: am.totalGrossAreaPyung
        }, {
          formula: `SUM(G${rFloorStart}:G${rFloorEnd})`,
          result: am.totalExclusiveAreaSqm
        }, {
          formula: `SUM(H${rFloorStart}:H${rFloorEnd})`,
          result: am.totalExclusiveAreaPyung
        }, {
          formula: `IFERROR(G${rFloorSum}/E${rFloorSum},0)`,
          result: am.exclusiveRatio / 100
        }];
        styleRange(rFloorSum, 2, 9, {
          height: 24,
          font: font(9.2, true, 'FF10543D'),
          fill: S.fillSub,
          border: S.borderHighlight,
          align: {
            vertical: 'middle',
            horizontal: 'right'
          }
        });
        ws.getCell(`B${rFloorSum}`).alignment = {
          vertical: 'middle',
          horizontal: 'center'
        };
        ws.getCell(`C${rFloorSum}`).alignment = {
          vertical: 'middle',
          horizontal: 'center'
        };
        ws.getCell(`D${rFloorSum}`).alignment = {
          vertical: 'middle',
          horizontal: 'center'
        };
        ['E', 'F', 'G', 'H'].forEach(col => {
          ws.getCell(`${col}${rFloorSum}`).numFmt = fmtDec;
        });
        ws.getCell(`I${rFloorSum}`).numFmt = '"전용률 "0.00%';
        ws.getCell(`I${rFloorSum}`).alignment = {
          vertical: 'middle',
          horizontal: 'center'
        };

        // 용적률 산정 연면적 & 계획 용적률 행
        curR++;
        const rFarRow = curR;
        ws.getRow(rFarRow).values = ['', '용적률 산정 연면적', '지상(제외N)', `법정 ${formatNum2(legalFar)}%`, {
          formula: `SUMIFS(E${rFloorStart}:E${rFloorEnd},C${rFloorStart}:C${rFloorEnd},"지상",D${rFloorStart}:D${rFloorEnd},"N")`,
          result: am.totalFarAreaSqm
        }, {
          formula: `E${rFarRow}*0.3025`,
          result: am.totalFarAreaPyung
        }, '계획 용적률', {
          formula: `IFERROR(E${rFarRow}/C${rLand},0)`,
          result: am.far / 100
        }, `주차 계획 ${alt.parkingPlanned}대 / 승강기 ${alt.elevatorCount}대`];
        styleRange(rFarRow, 2, 9, {
          height: 23,
          font: font(9, true),
          fill: S.fillTh,
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`E${rFarRow}`).numFmt = fmtDec;
        ws.getCell(`E${rFarRow}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`F${rFarRow}`).numFmt = fmtDec;
        ws.getCell(`F${rFarRow}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`H${rFarRow}`).numFmt = fmtPct;
        ws.getCell(`H${rFarRow}`).font = font(9.5, true, 'FF10543D');
        ws.getCell(`H${rFarRow}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };

        // --- 03. 총 사업비 및 평당 단가 ---
        curR += 2;
        addSectionBar(curR, '03. 총 사업비 및 평당 단가 분석', '금액(원) 수정 시 평당 단가·총사업비 자동 계산');
        curR++;
        ws.getRow(curR).values = ['', '사업비 항목', '반영여부(Y/N)', '단가 기준', '투입 금액 (원)', '억원 환산', '평당 단가 (원/평)', '', '비고'];
        ws.mergeCells(curR, 7, curR, 8);
        styleRange(curR, 2, 9, {
          height: 23,
          font: font(9, true, 'FF0F172A'),
          fill: S.fillTh,
          border: S.borderHeader,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });

        // 부동산 매입비 (반영여부 Y/N 연동)
        curR++;
        const rCostPurchase = curR;
        ws.mergeCells(curR, 7, curR, 8);
        ws.getRow(curR).values = ['', '부동산 매입비', alt.usePurchase ? 'Y' : 'N', '대지면적', Number(alt.purchasePrice) || 0, {
          formula: `IF(C${curR}="Y",E${curR}/100000000,0)`,
          result: am.effectivePurchaseCost / 100000000
        }, {
          formula: `IF(C${curR}="Y",IFERROR(E${curR}/E${rLand},0),0)`,
          result: am.units.purchase
        }, '', 'C열 Y/N에 따라 총사업비 반영'];
        styleRange(curR, 2, 9, {
          height: 22,
          font: font(9),
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`B${curR}`).font = font(9, true, 'FF92400E');
        ws.getCell(`C${curR}`).fill = S.fillInput;
        ws.getCell(`C${curR}`).font = font(9, true);
        ws.getCell(`E${curR}`).fill = S.fillInput;
        ws.getCell(`E${curR}`).numFmt = fmtInt;
        ws.getCell(`E${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`F${curR}`).numFmt = '#,##0.00"억"';
        ws.getCell(`F${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`G${curR}`).numFmt = fmtInt;
        ws.getCell(`G${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        const otherCostDefs = [{
          name: '철거비',
          val: alt.demolitionCost,
          unitType: '연면적',
          areaCell: `F${rFloorSum}`,
          resUnit: am.units.demolition,
          note: '기존 건물 지상층 × 65만원/평'
        }, {
          name: '건축공사비',
          val: alt.constructionCost,
          unitType: '연면적',
          areaCell: `F${rFloorSum}`,
          resUnit: am.units.construction,
          note: '신축/리모델링 본공사'
        }, {
          name: '인테리어공사 (TI)',
          val: alt.tiCost,
          unitType: '전용면적',
          areaCell: `H${rFloorSum}`,
          resUnit: am.units.ti,
          note: '전용면적 기준 단가',
          highlight: true
        }, {
          name: '컨설팅비 (설계·감리·PM)',
          val: alt.consultingCost,
          unitType: '연면적',
          areaCell: `F${rFloorSum}`,
          resUnit: am.units.consulting,
          note: '설계·인허가·PM 용역'
        }, {
          name: '기타 예비비',
          val: alt.otherCost,
          unitType: '연면적',
          areaCell: `F${rFloorSum}`,
          resUnit: am.units.other,
          note: '제세공과금 및 예비비'
        }];
        const costRowMap = {};
        otherCostDefs.forEach(item => {
          curR++;
          costRowMap[item.name] = curR;
          ws.mergeCells(curR, 7, curR, 8);
          const amt = Number(item.val) || 0;
          ws.getRow(curR).values = ['', item.name, 'Y', item.unitType, amt, {
            formula: `E${curR}/100000000`,
            result: amt / 100000000
          }, {
            formula: `IFERROR(E${curR}/${item.areaCell},0)`,
            result: item.resUnit
          }, '', item.note];
          styleRange(curR, 2, 9, {
            height: 22,
            font: font(9, !!item.highlight, item.highlight ? 'FF10543D' : 'FF334155'),
            fill: item.highlight ? S.fillSub : null,
            border: S.borderThin,
            align: {
              vertical: 'middle',
              horizontal: 'center'
            }
          });
          ws.getCell(`E${curR}`).fill = S.fillInput;
          ws.getCell(`E${curR}`).numFmt = fmtInt;
          ws.getCell(`E${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`F${curR}`).numFmt = '#,##0.00"억"';
          ws.getCell(`F${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`G${curR}`).numFmt = fmtInt;
          ws.getCell(`G${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
        });
        const rConst = costRowMap['건축공사비'];
        const rTi = costRowMap['인테리어공사 (TI)'];
        const rOtherEnd = curR;

        // 순공사비 합계 (건축+TI)
        curR++;
        const rPureSum = curR;
        ws.mergeCells(curR, 7, curR, 8);
        ws.getRow(curR).values = ['', '순공사비 합계 (건축+TI)', '-', '연면적', {
          formula: `E${rConst}+E${rTi}`,
          result: am.pureConstructionCost
        }, {
          formula: `E${curR}/100000000`,
          result: am.pureConstructionCost / 100000000
        }, {
          formula: `IFERROR(E${curR}/F${rFloorSum},0)`,
          result: am.units.pureConstruction
        }, '', '연면적 평당 순공사비'];
        styleRange(curR, 2, 9, {
          height: 23,
          font: font(9.2, true, 'FF10543D'),
          fill: S.fillSub,
          border: S.borderHighlight,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`E${curR}`).numFmt = fmtInt;
        ws.getCell(`E${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`F${curR}`).numFmt = '#,##0.00"억"';
        ws.getCell(`F${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`G${curR}`).numFmt = fmtInt;
        ws.getCell(`G${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };

        // 총 사업비 합계
        curR++;
        const rTotalCost = curR;
        ws.mergeCells(curR, 7, curR, 8);
        ws.getRow(curR).values = ['', '총 사업비 합계 (전체)', '-', '연면적', {
          formula: `IF(C${rCostPurchase}="Y",E${rCostPurchase},0)+SUM(E${rCostPurchase + 1}:E${rOtherEnd})`,
          result: am.totalProjectCost
        }, {
          formula: `E${curR}/100000000`,
          result: am.totalProjectCost / 100000000
        }, {
          formula: `IFERROR(E${curR}/F${rFloorSum},0)`,
          result: am.units.total
        }, '', '수익률 산정 기준 총사업비'];
        styleRange(curR, 2, 9, {
          height: 25,
          font: font(9.5, true, 'FFFFFFFF'),
          fill: S.fillMain,
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`E${curR}`).numFmt = fmtInt;
        ws.getCell(`E${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`F${curR}`).numFmt = '#,##0.00"억"';
        ws.getCell(`F${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };
        ws.getCell(`G${curR}`).numFmt = fmtInt;
        ws.getCell(`G${curR}`).alignment = {
          vertical: 'middle',
          horizontal: 'right'
        };

        // --- 04. 자금조달 및 대출이자 (기성고 안분 수식 반영) ---
        curR += 2;
        addSectionBar(curR, '04. 자금조달 및 대출 이자 계획', 'LTV·금리·TI포함(Y/N) 수정 시 월이자·기성이자 자동 계산');
        curR++;
        ws.getRow(curR).values = ['', '대출 구분', 'LTV (%)', '연 금리 (%)', 'TI포함(Y/N)', '대출 금액 (원)', '월 이자 (원)', '기간 이자 합계 (원)', '산정 기준'];
        styleRange(curR, 2, 9, {
          height: 23,
          font: font(9, true, 'FF0F172A'),
          fill: S.fillTh,
          border: S.borderHeader,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });

        // 매입대출
        curR++;
        const rLoanPur = curR;
        ws.getRow(curR).values = ['', '매입금액 대비 대출', (Number(alt.purchaseLoanRatio) || 0) / 100, (Number(alt.purchaseInterestRate) || 0) / 100, '-', {
          formula: `IF(C${rCostPurchase}="Y",E${rCostPurchase}*C${curR},0)`,
          result: am.purchaseLoanAmount
        }, {
          formula: `F${curR}*D${curR}/12`,
          result: am.purchaseMonthlyInterest
        }, {
          formula: `G${curR}*G${rPerVal}`,
          result: am.purchasePeriodInterest
        }, '전체 사업기간 월 이자 반영'];
        styleRange(curR, 2, 9, {
          height: 22,
          font: font(9),
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`B${curR}`).font = font(9, true);
        ws.getCell(`C${curR}`).fill = S.fillInput;
        ws.getCell(`C${curR}`).numFmt = fmtPct;
        ws.getCell(`D${curR}`).fill = S.fillInput;
        ws.getCell(`D${curR}`).numFmt = fmtPct;
        ['F', 'G', 'H'].forEach(col => {
          ws.getCell(`${col}${curR}`).numFmt = fmtInt;
          ws.getCell(`${col}${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
        });

        // 공사비대출 (기성고 균등 안분 수식: 대출금 * (연금리/12) * (건축공사개월+1)/2)
        curR++;
        const rLoanConst = curR;
        ws.getRow(curR).values = ['', '공사비 대출 (기성안분)', (Number(alt.constructionLoanRatio) || 0) / 100, (Number(alt.constructionInterestRate) || 0) / 100, alt.includeTiInConstructionLoan ? 'Y' : 'N', {
          formula: `IF(E${curR}="Y",E${rConst}+E${rTi},E${rConst})*C${curR}`,
          result: am.constructionLoanAmount
        }, {
          formula: `F${curR}*D${curR}/12`,
          result: am.constructionFullMonthlyInterest
        }, {
          formula: `IF(E${rPerVal}>0,F${curR}*(D${curR}/12)*(E${rPerVal}+1)/2,0)`,
          result: am.constructionPeriodInterest
        }, '건축공사기간 균등 기성 인출 반영'];
        styleRange(curR, 2, 9, {
          height: 22,
          font: font(9),
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`B${curR}`).font = font(9, true, 'FF10543D');
        ws.getCell(`C${curR}`).fill = S.fillInput;
        ws.getCell(`C${curR}`).numFmt = fmtPct;
        ws.getCell(`D${curR}`).fill = S.fillInput;
        ws.getCell(`D${curR}`).numFmt = fmtPct;
        ws.getCell(`E${curR}`).fill = S.fillInput;
        ws.getCell(`E${curR}`).font = font(9, true);
        ['F', 'G', 'H'].forEach(col => {
          ws.getCell(`${col}${curR}`).numFmt = fmtInt;
          ws.getCell(`${col}${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
        });

        // 총 대출 합계
        curR++;
        const rLoanSum = curR;
        ws.getRow(curR).values = ['', '총 대출금액 / 이자 합계', '-', '-', '-', {
          formula: `F${rLoanPur}+F${rLoanConst}`,
          result: am.totalLoanAmount
        }, {
          formula: `G${rLoanPur}+G${rLoanConst}`,
          result: am.totalMonthlyInterest
        }, {
          formula: `H${rLoanPur}+H${rLoanConst}`,
          result: am.totalPeriodInterest
        }, {
          formula: `E${rTotalCost}-F${curR}`,
          result: am.equityAmount
        }];
        styleRange(curR, 2, 9, {
          height: 24,
          font: font(9.2, true, 'FF10543D'),
          fill: S.fillSub,
          border: S.borderHighlight,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ['F', 'G', 'H'].forEach(col => {
          ws.getCell(`${col}${curR}`).numFmt = fmtInt;
          ws.getCell(`${col}${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
        });
        ws.getCell(`I${curR}`).numFmt = '"자기자본 "#,##0"원"';

        // --- 05. 임대수익 시나리오 및 예상 매각가 (Exit Value) ---
        curR += 2;
        addSectionBar(curR, '05. 임대수익 시나리오 및 예상 매각가 (Exit Value)', '월 임대료 및 Cap Rate 수정 시 매각가 자동 계산');
        curR++;
        const rCapRow = curR;
        ws.getRow(rCapRow).values = ['', '적용 Cap Rate (%)', (Number(alt.capRate) || 0) / 100, '', '', '', '', '', '노란색 Cap Rate 셀 수정 시 전 시나리오 매각가 변동'];
        ws.mergeCells(rCapRow, 4, rCapRow, 8);
        styleRange(rCapRow, 2, 9, {
          height: 22,
          font: font(9, true),
          fill: S.fillTh,
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        ws.getCell(`C${rCapRow}`).fill = S.fillInput;
        ws.getCell(`C${rCapRow}`).numFmt = fmtPct;
        ws.getCell(`C${rCapRow}`).font = font(9.5, true, 'FF10543D');
        curR++;
        ws.getRow(curR).values = ['', '수익 시나리오 구분', '구분', '월 임대료 (원)', '연간 임대료 (원)', '총사업비 수익률', '예상 매각가 (원)', '예상 매각가 (억)', '예상 개발이익 (원)'];
        styleRange(curR, 2, 9, {
          height: 23,
          font: font(9, true, 'FF0F172A'),
          fill: S.fillTh,
          border: S.borderHeader,
          align: {
            vertical: 'middle',
            horizontal: 'center'
          }
        });
        let rPrimarySc = curR + 1;
        am.activeScenarios.forEach(sc => {
          curR++;
          if (sc.isPrimary) rPrimarySc = curR;
          ws.getRow(curR).values = ['', sc.label, sc.isPrimary ? '대표 시나리오' : '비교안', Number(sc.monthly) || 0, {
            formula: `D${curR}*12`,
            result: sc.annual
          }, {
            formula: `IFERROR(E${curR}/$E$${rTotalCost},0)`,
            result: sc.yieldRate / 100
          }, {
            formula: `IFERROR(E${curR}/$C$${rCapRow},0)`,
            result: sc.salePrice
          }, {
            formula: `G${curR}/100000000`,
            result: sc.salePrice / 100000000
          }, {
            formula: `G${curR}-$E$${rTotalCost}`,
            result: sc.devProfit
          }];
          styleRange(curR, 2, 9, {
            height: 23,
            font: font(9, sc.isPrimary, sc.isPrimary ? 'FF10543D' : 'FF334155'),
            fill: sc.isPrimary ? S.fillSub : null,
            border: sc.isPrimary ? S.borderHighlight : S.borderThin,
            align: {
              vertical: 'middle',
              horizontal: 'center'
            }
          });
          ws.getCell(`D${curR}`).fill = S.fillInput;
          ws.getCell(`D${curR}`).numFmt = fmtInt;
          ws.getCell(`D${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`E${curR}`).numFmt = fmtInt;
          ws.getCell(`E${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`F${curR}`).numFmt = fmtPct;
          ws.getCell(`F${curR}`).font = font(9.2, true, 'FF10543D');
          ws.getCell(`G${curR}`).numFmt = fmtInt;
          ws.getCell(`G${curR}`).font = font(9.2, true, 'FF0F172A');
          ws.getCell(`G${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`H${curR}`).numFmt = '#,##0.00"억"';
          ws.getCell(`H${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
          ws.getCell(`I${curR}`).numFmt = fmtInt;
          ws.getCell(`I${curR}`).alignment = {
            vertical: 'middle',
            horizontal: 'right'
          };
        });

        // --- 06. 검토 의견 (기본 분석 의견 + 직접 기입 의견) ---
        curR += 2;
        addSectionBar(curR, '06. 대안 검토 의견', '기본 분석 의견 및 추가 직접 기입 의견');
        curR++;
        ws.mergeCells(curR, 2, curR, 9);
        const autoExcelOp = `• [기본 검토 의견] ${alt.code}(${alt.title})은 전체 사업기간 ${am.totalPeriodMonths}개월(설계${am.periodDesign}[철거${am.periodDemolition}병행]·건축공사${am.periodConstruction}·인테리어${am.periodInterior}M), 총 사업비 ${formatMoneyEuk(am.totalProjectCost)}으로 계획되었으며, ${am.primaryScenario.label} 기준 수익률 ${formatNum2(am.primaryScenario.yieldRate)}%, 예상 매각가 ${formatMoneyEuk(am.primaryScenario.salePrice)}로 분석됩니다.`;
        ws.getCell(`B${curR}`).value = autoExcelOp;
        styleRange(curR, 2, 9, {
          height: 30,
          font: font(9, false, 'FF334155'),
          fill: S.fillSub,
          border: S.borderThin,
          align: {
            vertical: 'middle',
            horizontal: 'left',
            wrapText: true
          }
        });
        curR++;
        const rCustomOp = curR;
        ws.mergeCells(curR, 2, curR, 9);
        const customOpVal = alt.customOpinion && alt.customOpinion.trim() ? `• [추가 검토 의견] ${alt.customOpinion.trim()}` : '• [추가 검토 의견] -';
        ws.getCell(`B${curR}`).value = customOpVal;
        styleRange(curR, 2, 9, {
          height: alt.customOpinion && alt.customOpinion.trim() ? 38 : 24,
          font: font(9, true, 'FF10543D'),
          fill: S.fillInput,
          border: S.borderHighlight,
          align: {
            vertical: 'middle',
            horizontal: 'left',
            wrapText: true
          }
        });
        altRefs.push({
          rCustomOp,
          alt,
          sheet: `'${safeName}'`,
          rPerVal,
          rBldg,
          rFarRow,
          rFloorSum,
          rPureSum,
          rTotalCost,
          rLoanSum,
          rCapRow,
          rPrimarySc
        });
      });

      // =========================================================================
      // [00_ALT종합비교 시트 채우기] (각 ALT 시트와 실시간 수식 연결)
      // =========================================================================
      const lastColIdx = 2 + altRefs.length;
      const lastColLet = colLetter(lastColIdx);
      wsComp.columns = [{
        width: 3
      }, {
        width: 28
      }, ...altRefs.map(() => ({
        width: 26
      }))];
      wsComp.getRow(1).height = 12;
      wsComp.mergeCells(`B2:${lastColLet}2`);
      wsComp.getRow(2).height = 32;
      wsComp.getCell('B2').value = `FASTFIVE BUILDING SOLUTION — 대안별(ALT) 사업성 종합 비교표`;
      wsComp.getCell('B2').font = font(14, true, 'FFFFFFFF');
      wsComp.getCell('B2').fill = S.fillMain;
      wsComp.getCell('B2').alignment = {
        vertical: 'middle',
        horizontal: 'left',
        indent: 1
      };
      wsComp.mergeCells(`B3:${lastColLet}3`);
      wsComp.getRow(3).height = 21;
      wsComp.getCell('B3').value = `${projectTitle}  |  ${address}  |  대지면적 ${formatNum2(landAreaSqm)}㎡ (${formatNum2(landAreaPyung)}평)  |  용도지역: ${zoningText}`;
      wsComp.getCell('B3').font = font(9, true, 'FF10543D');
      wsComp.getCell('B3').fill = S.fillSub;
      wsComp.getCell('B3').alignment = {
        vertical: 'middle',
        horizontal: 'left',
        indent: 1
      };
      wsComp.getRow(4).height = 10;

      // 헤더 행
      const rHead = 5;
      wsComp.getRow(rHead).height = 28;
      wsComp.getCell(`B${rHead}`).value = '비교 검토 항목';
      altRefs.forEach((ref, i) => {
        wsComp.getCell(rHead, 3 + i).value = `${ref.alt.code} (${ref.alt.title})`;
      });
      for (let c = 2; c <= lastColIdx; c++) {
        const cell = wsComp.getRow(rHead).getCell(c);
        cell.font = font(9.5, true, 'FF0F172A');
        cell.fill = S.fillTh;
        cell.border = S.borderHeader;
        cell.alignment = {
          vertical: 'middle',
          horizontal: 'center',
          wrapText: true
        };
      }
      const compSpec = [{
        label: '대안 개발 콘셉트',
        getVal: r => r.alt.title,
        fmt: '@',
        align: 'center',
        bold: true
      }, {
        label: '전체 사업기간 (개월)',
        getVal: r => ({
          formula: `${r.sheet}!G${r.rPerVal}`,
          result: r.alt.metrics.totalPeriodMonths
        }),
        fmt: '0"개월"',
        align: 'right',
        bold: true
      }, {
        label: '건축 규모 (층수)',
        getVal: r => `지상 ${r.alt.metrics.aboveCount}층 / 지하 ${r.alt.metrics.belowCount}층 (전체 ${r.alt.metrics.aboveCount + r.alt.metrics.belowCount}개층)`,
        fmt: '@',
        align: 'center'
      }, {
        label: `계획 건폐율 (법정 ${formatNum2(legalBcr)}%)`,
        getVal: r => ({
          formula: `${r.sheet}!E${r.rBldg}`,
          result: r.alt.metrics.bcr / 100
        }),
        fmt: fmtPct,
        align: 'right'
      }, {
        label: `계획 용적률 (법정 ${formatNum2(legalFar)}%)`,
        getVal: r => ({
          formula: `${r.sheet}!H${r.rFarRow}`,
          result: r.alt.metrics.far / 100
        }),
        fmt: fmtPct,
        align: 'right',
        bold: true,
        color: 'FF10543D'
      }, {
        label: '총 연면적 (평)',
        getVal: r => ({
          formula: `${r.sheet}!F${r.rFloorSum}`,
          result: r.alt.metrics.totalGrossAreaPyung
        }),
        fmt: '#,##0.00"평"',
        align: 'right'
      }, {
        label: '전용면적 합계 (평)',
        getVal: r => ({
          formula: `${r.sheet}!H${r.rFloorSum}`,
          result: r.alt.metrics.totalExclusiveAreaPyung
        }),
        fmt: '#,##0.00"평"',
        align: 'right',
        bold: true
      }, {
        label: '순공사비 합계 (건축+TI, 원)',
        getVal: r => ({
          formula: `${r.sheet}!E${r.rPureSum}`,
          result: r.alt.metrics.pureConstructionCost
        }),
        fmt: fmtInt,
        align: 'right',
        bold: true,
        color: 'FF10543D'
      }, {
        label: '총 사업비 합계 (전체, 원)',
        getVal: r => ({
          formula: `${r.sheet}!E${r.rTotalCost}`,
          result: r.alt.metrics.totalProjectCost
        }),
        fmt: fmtInt,
        align: 'right',
        bold: true
      }, {
        label: '연면적 평당 총사업비 (원/평)',
        getVal: r => ({
          formula: `${r.sheet}!G${r.rTotalCost}`,
          result: r.alt.metrics.units.total
        }),
        fmt: fmtInt,
        align: 'right'
      }, {
        label: '총 대출금액 (매입+공사, 원)',
        getVal: r => ({
          formula: `${r.sheet}!F${r.rLoanSum}`,
          result: r.alt.metrics.totalLoanAmount
        }),
        fmt: fmtInt,
        align: 'right',
        bold: true
      }, {
        label: '대출 월 이자 합계 (원/월)',
        getVal: r => ({
          formula: `${r.sheet}!G${r.rLoanSum}`,
          result: r.alt.metrics.totalMonthlyInterest
        }),
        fmt: fmtInt,
        align: 'right',
        color: 'FFE11D48'
      }, {
        label: '기성안분 반영 총 기간이자 (원)',
        getVal: r => ({
          formula: `${r.sheet}!H${r.rLoanSum}`,
          result: r.alt.metrics.totalPeriodInterest
        }),
        fmt: fmtInt,
        align: 'right',
        color: 'FFE11D48'
      }, {
        label: '목표 월 임대료 (대표안, 원)',
        getVal: r => ({
          formula: `${r.sheet}!D${r.rPrimarySc}`,
          result: r.alt.metrics.primaryScenario.monthly
        }),
        fmt: fmtInt,
        align: 'right',
        bold: true
      }, {
        label: '총사업비 대비 수익률 (%)',
        getVal: r => ({
          formula: `${r.sheet}!F${r.rPrimarySc}`,
          result: r.alt.metrics.primaryScenario.yieldRate / 100
        }),
        fmt: fmtPct,
        align: 'right',
        isHighlight: true
      }, {
        label: '예상 매각가 (Exit Value, 원)',
        getVal: r => ({
          formula: `${r.sheet}!G${r.rPrimarySc}`,
          result: r.alt.metrics.primaryScenario.salePrice
        }),
        fmt: fmtInt,
        align: 'right',
        isPrimary: true
      }, {
        label: '예상 개발이익 (매각가-사업비, 원)',
        getVal: r => ({
          formula: `${r.sheet}!I${r.rPrimarySc}`,
          result: r.alt.metrics.primaryScenario.devProfit
        }),
        fmt: fmtInt,
        align: 'right',
        bold: true,
        color: 'FF10543D'
      }, {
        label: '추가 검토 의견 (직접 기입)',
        getVal: r => r.alt.customOpinion && r.alt.customOpinion.trim() ? r.alt.customOpinion.trim() : '-',
        fmt: '@',
        align: 'left'
      }];
      compSpec.forEach((rowDef, idx) => {
        const rIdx = rHead + 1 + idx;
        const row = wsComp.getRow(rIdx);
        row.height = rowDef.isPrimary || rowDef.isHighlight ? 25 : 22;
        row.getCell(2).value = rowDef.label;
        altRefs.forEach((ref, cOff) => {
          row.getCell(3 + cOff).value = rowDef.getVal(ref);
        });
        for (let c = 2; c <= lastColIdx; c++) {
          const cell = row.getCell(c);
          if (rowDef.isPrimary) {
            cell.fill = S.fillMain;
            cell.font = font(9.8, true, 'FFFFFFFF');
            cell.border = S.borderThin;
          } else if (rowDef.isHighlight) {
            cell.fill = S.fillSub;
            cell.font = font(9.8, true, 'FF10543D');
            cell.border = S.borderHighlight;
          } else {
            cell.fill = c === 2 ? S.fillTh : idx % 2 === 1 ? S.fillAlt : null;
            cell.font = c === 2 ? font(9, true, 'FF334155') : font(9, !!rowDef.bold, rowDef.color || 'FF0F172A');
            cell.border = S.borderThin;
          }
          cell.alignment = {
            vertical: 'middle',
            horizontal: c === 2 ? 'left' : rowDef.align || 'right',
            indent: c === 2 ? 1 : 0,
            wrapText: true
          };
          if (c > 2 && rowDef.fmt) cell.numFmt = rowDef.fmt;
        }
      });
      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${projectTitle}_밸류애드_사업성검토_제안서.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      alert('엑셀 제안서 생성 중 오류가 발생했습니다: ' + (error.message || error));
    }
  };
  const handlePrint = () => window.print();
  const generateDataToSave = extra => Object.assign({
    projectTitle,
    address,
    zoning,
    legalBcr,
    legalFar,
    isDistrictPlan,
    districtPlanNote,
    landAreaSqm,
    // 기본 로고(DEFAULT_LOGO_DATA_URI)는 web/img 기본값이므로 JSON 에 싣지 않는다. 사용자가 바꾼 로고만 저장.
    coverLogoSrc: coverLogoSrc && coverLogoSrc.startsWith('data:') && coverLogoSrc !== DEFAULT_LOGO_DATA_URI ? coverLogoSrc : undefined,
    // 위치도(자동 생성 네이버 지도 캡처 또는 직접 올린 이미지)도 함께 저장해 다른 화면에서 열어도 제안서에 나오게 한다
    siteMapImg: siteMapImg || undefined,
    siteMapSource: mapSource || undefined,
    alts
  }, extra || {});
  const handleExportJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(generateDataToSave(), null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `${projectTitle}_ALT데이터백업.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };
  const applyLoadedData = data => {
    if (data.projectTitle !== undefined) setProjectTitle(data.projectTitle);
    if (data.address !== undefined) setAddress(data.address);
    if (data.siteMapImg !== undefined) {
      if (data.siteMapImg) {
        applySiteMap(data.siteMapImg, data.siteMapSource || 'NAVER', siteMapAddrNorm(data.address), data.siteMapSource === 'UPLOAD');
      } else {
        clearSiteMap();
      }
    }
    if (data.zoning !== undefined) setZoning(Array.isArray(data.zoning) ? data.zoning : [data.zoning]);
    if (data.legalBcr !== undefined) setLegalBcr(data.legalBcr);
    if (data.legalFar !== undefined) setLegalFar(data.legalFar);
    if (data.isDistrictPlan !== undefined) setIsDistrictPlan(data.isDistrictPlan);
    if (data.districtPlanNote !== undefined) setDistrictPlanNote(data.districtPlanNote);
    if (data.landAreaSqm !== undefined) setLandAreaSqm(data.landAreaSqm);
    if (data.coverLogoSrc !== undefined) {
      setCoverLogoSrc(data.coverLogoSrc);
      setLogoLoadError(false);
    }
    if (Array.isArray(data.alts) && data.alts.length > 0) {
      setAlts(data.alts.map((a, idx) => {
        const fallbackFloors = (a.floors || []).filter(f => f.isAboveGround);
        const fallbackBuildingArea = fallbackFloors.length > 0 ? Math.max(...fallbackFloors.map(f => Number(f.areaSqm) || 0)) : 0;
        const base = INITIAL_ALTS[idx] || INITIAL_ALTS[0];
        return {
          ...base,
          ...a,
          buildingAreaSqm: a.buildingAreaSqm !== undefined ? a.buildingAreaSqm : fallbackBuildingArea,
          periodDemolition: a.periodDemolition ?? base.periodDemolition,
          periodDesign: a.periodDesign ?? base.periodDesign,
          periodConstruction: a.periodConstruction ?? base.periodConstruction,
          periodInterior: a.periodInterior ?? base.periodInterior,
          purchaseLoanRatio: a.purchaseLoanRatio ?? a.loanRatio ?? base.purchaseLoanRatio,
          purchaseInterestRate: a.purchaseInterestRate ?? a.interestRate ?? base.purchaseInterestRate,
          constructionLoanRatio: a.constructionLoanRatio ?? a.loanRatio ?? base.constructionLoanRatio,
          constructionInterestRate: a.constructionInterestRate ?? a.interestRate ?? base.constructionInterestRate,
          includeTiInConstructionLoan: a.includeTiInConstructionLoan ?? true,
          useLoan: a.useLoan ?? base.useLoan ?? true,
          bizType: a.bizType ?? base.bizType ?? 'office',
          costAuto: a.costAuto ?? base.costAuto ?? {
            demolition: true,
            construction: true,
            ti: true,
            consulting: true
          },
          useMarket: a.useMarket ?? true,
          customOpinion: a.customOpinion ?? '',
          salePriceEuk: a.salePriceEuk ?? '',
          floors: (a.floors || []).map(f => ({
            note: '',
            excludeFromFar: false,
            ...f
          }))
        };
      }));
      const firstOn = data.alts.find(a => a.enabled);
      if (firstOn) setSelectedAltId(firstOn.id);
    }
  };
  const handleImportJSON = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      try {
        applyLoadedData(JSON.parse(event.target.result));
        alert('데이터를 성공적으로 불러왔습니다.');
      } catch (err) {
        alert('파일 형식이 올바르지 않습니다.');
      }
    };
    reader.readAsText(file);
    e.target.value = null;
  };

  // ── Google 드라이브 직접 저장소 (Google Identity Services + Drive API v3) ──
  //  · 로그인 계정은 @fastfive.co.kr 회사 계정만 허용한다(ID 토큰 JWT 의 email 로 판정).
  //  · 클라이언트 ID 는 localStorage, 액세스 토큰·이메일은 sessionStorage(탭)에만 둔다.
  //  · 기존 로컬 파일 저장/열기(Data 저장·Data 열기)는 그대로 유지한다.
  const FastFiveDrive = window.FastFiveDrive;
  const updateDriveCfg = patch => {
    setDriveCfg(prev => {
      const next = Object.assign({}, prev, patch);
      writeDriveCfg(next);
      return next;
    });
  };
  const driveTimeLabel = iso => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('ko-KR');
  };
  const driveErrorText = err => {
    const raw = err && err.message ? String(err.message) : String(err || '');
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw)) {
      return 'Google Drive 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
    }
    return raw || '알 수 없는 오류';
  };
  const clearDriveAuth = () => {
    writeDriveAuth(null);
    setDriveAuth(null);
  };
  const closeDriveFolder = () => {
    setDriveFolder(null);
    setDriveFolderItems([]);
    setDriveFolderLoaded(false);
  };
  const runDriveLoad = async auth => {
    const check = FastFiveDrive.checkAccount(auth && auth.email);
    if (!check.ok) {
      clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: check.message
      });
      return;
    }
    setDriveBusy('load');
    setDriveMsg({
      type: 'info',
      text: '드라이브에서 불러오는 중…'
    });
    try {
      const api = FastFiveDrive.createApi({
        accessToken: auth.accessToken
      });
      // 현재 화면 주소의 구 폴더에서 같은 주소의 가장 최근 날짜·가장 높은 버전 파일을 찾는다
      const json = await api.load({
        address: address
      });
      if (!json || !json.exists || !json.data || typeof json.data !== 'object') {
        throw new Error(json && json.message || '드라이브에 저장된 JSON 데이터가 없습니다.');
      }
      applyLoadedData(json.data);
      const label = [json.district, json.fileName].filter(Boolean).join(' / ');
      setDriveMsg({
        type: 'ok',
        text: '드라이브에서 불러왔습니다.' + (label ? ' · ' + label : '') + (json.version ? ' (' + json.version + ')' : '') + (json.updatedAt ? ' · 수정 ' + driveTimeLabel(json.updatedAt) : '')
      });
    } catch (err) {
      if (err && (err.status === 401 || err.code === 'AUTH_EXPIRED')) clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: '불러오지 못했습니다: ' + driveErrorText(err)
      });
    } finally {
      setDriveBusy(null);
    }
  };
  const runDriveSave = async auth => {
    const check = FastFiveDrive.checkAccount(auth && auth.email);
    if (!check.ok) {
      clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: check.message
      });
      return;
    }
    setDriveBusy('save');
    setDriveMsg({
      type: 'info',
      text: '드라이브에 저장하는 중…'
    });
    try {
      const api = FastFiveDrive.createApi({
        accessToken: auth.accessToken
      });
      let payload = generateDataToSave();
      const addrFirst = siteMapAddrNorm(address);
      if (addrFirst && !siteMapManualRef.current && (!siteMapImg || siteMapAddrRef.current !== addrFirst)) {
        setDriveMsg({
          type: 'info',
          text: '주소로 위치도를 만든 뒤 드라이브에 저장하는 중…'
        });
        const url = await autoSiteMap(address, true);
        if (url) payload = generateDataToSave({
          siteMapImg: url,
          siteMapSource: 'NAVER'
        });
      }
      const json = await api.save(payload);
      const label = [json.district, json.fileName].filter(Boolean).join(' / ');
      setDriveMsg({
        type: 'ok',
        text: 'Google 드라이브에 저장했습니다.' + (label ? ' · ' + label : '') + (json.version ? ' (새 버전 ' + json.version + ')' : '') + (json.updatedAt ? ' · ' + driveTimeLabel(json.updatedAt) : '')
      });
      // 목록 조회는 [목록불러오기]를 눌렀을 때만 한다. 이미 불러온 목록이 있으면 방금 저장한 파일만 로컬로 반영한다
      const slugLabel = FastFiveDrive.slugToAddressLabel ? FastFiveDrive.slugToAddressLabel(json.slug) : String(json.slug || '').replace(/_+/g, ' ').trim();
      const dateLabel = FastFiveDrive.versionDateLabel ? FastFiveDrive.versionDateLabel(json.date) : json.date || '';
      const vm = /^v(\d+)(?:\.(\d+))?$/.exec(String(json.version || ''));
      const savedItem = {
        id: json.fileId,
        fileId: json.fileId,
        name: json.fileName,
        fileName: json.fileName,
        district: json.district,
        folderName: json.district,
        folderId: json.folderId || null,
        slug: json.slug,
        addressLabel: slugLabel,
        date: json.date,
        dateLabel: dateLabel,
        major: vm ? parseInt(vm[1], 10) : 0,
        minor: vm && vm[2] ? parseInt(vm[2], 10) : 0,
        version: json.version,
        updatedAt: json.updatedAt || null,
        modifiedTime: json.updatedAt || null,
        fileUrl: json.fileUrl || null,
        source: 'version'
      };
      setDriveAllItems(prev => Array.isArray(prev) ? FastFiveDrive.sortSavedItemsByName(prev.filter(it => it && (it.fileId || it.id) !== json.fileId).concat([savedItem])) : prev);
      if (driveFoldersLoaded) {
        setDriveFolders(prev => {
          const list = Array.isArray(prev) ? prev.slice() : [];
          const idx = list.findIndex(f => f && (f.folderId || f.id) === json.folderId);
          if (idx >= 0) {
            const cur = list[idx];
            list[idx] = Object.assign({}, cur, {
              count: (cur.count || 0) + 1,
              fileCount: (cur.count || 0) + 1,
              latestDate: json.date,
              latestDateLabel: dateLabel,
              latestVersion: json.version,
              latestAddressLabel: slugLabel
            });
          } else if (json.folderId) {
            list.push({
              id: json.folderId,
              folderId: json.folderId,
              name: json.district,
              district: json.district,
              folderName: json.district,
              count: 1,
              fileCount: 1,
              latestDate: json.date,
              latestDateLabel: dateLabel,
              latestVersion: json.version,
              latestAddressLabel: slugLabel
            });
            list.sort((a, b) => String(a && a.name || '').localeCompare(String(b && b.name || ''), 'ko'));
          }
          return list;
        });
        setDriveFoldersTotalFiles(n => (Number(n) || 0) + 1);
      }
      if (driveFolder && driveFolderLoaded && (driveFolder.district || driveFolder.name || driveFolder.folderName) === json.district) {
        setDriveFolderItems(prev => FastFiveDrive.sortSavedItemsByName((Array.isArray(prev) ? prev.filter(it => it && (it.fileId || it.id) !== json.fileId) : []).concat([savedItem])));
      }
    } catch (err) {
      if (err && (err.status === 401 || err.code === 'AUTH_EXPIRED')) clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: '저장하지 못했습니다: ' + driveErrorText(err)
      });
    } finally {
      setDriveBusy(null);
    }
  };
  const runDriveList = async auth => {
    const check = FastFiveDrive.checkAccount(auth && auth.email);
    if (!check.ok) {
      clearDriveAuth();
      setDriveFolders([]);
      setDriveFoldersLoaded(false);
      setDriveFoldersTotalFiles(0);
      closeDriveFolder();
      setDriveAllItems(null);
      setDriveMsg({
        type: 'error',
        text: check.message
      });
      return;
    }
    setDriveBusy('list');
    setDriveOpenId(null);
    closeDriveFolder();
    setDriveAllItems(null);
    setDriveMsg({
      type: 'info',
      text: '저장된 구 폴더 목록을 불러오는 중…'
    });
    try {
      const api = FastFiveDrive.createApi({
        accessToken: auth.accessToken
      });
      const json = await api.listDistrictFolders();
      const folders = json && Array.isArray(json.folders) ? json.folders : [];
      const totalFiles = json && Number(json.totalFiles) || 0;
      setDriveFolders(folders);
      setDriveFoldersLoaded(true);
      setDriveFoldersTotalFiles(totalFiles);
      if (json && Array.isArray(json.items)) {
        // 폴더 목록 응답에 전체 저장 파일 목록이 함께 와서 검색은 이 캐시로 바로 거른다
        setDriveAllItems(json.items);
      } else if (String(driveSearch || '').trim()) {
        const all = await api.listSavedProjects();
        setDriveAllItems(all && Array.isArray(all.items) ? all.items : []);
      }
      setDriveMsg({
        type: folders.length ? 'ok' : 'info',
        text: folders.length ? '저장된 구 폴더 ' + folders.length + '개(파일 ' + totalFiles + '개)를 불러왔습니다. 폴더를 누르면 그 안의 저장 파일을 볼 수 있습니다.' : '저장 루트에 저장된 구 폴더가 없습니다. 먼저 [드라이브에 저장]을 눌러 주세요.'
      });
    } catch (err) {
      if (err && (err.status === 401 || err.code === 'AUTH_EXPIRED')) clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: '저장된 구 폴더 목록을 불러오지 못했습니다: ' + driveErrorText(err)
      });
    } finally {
      setDriveBusy(null);
    }
  };
  const runDriveFolderOpen = async (folder, auth) => {
    const check = FastFiveDrive.checkAccount(auth && auth.email);
    if (!check.ok) {
      clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: check.message
      });
      return;
    }
    const folderId = folder && (folder.folderId || folder.id);
    const district = folder && (folder.district || folder.name || folder.folderName) || '';
    if (!folderId) {
      setDriveMsg({
        type: 'error',
        text: '불러올 구 폴더 정보가 없습니다.'
      });
      return;
    }
    setDriveBusy('folder');
    setDriveSearch('');
    setDriveFolder(folder);
    setDriveFolderItems([]);
    setDriveFolderLoaded(false);
    setDriveMsg({
      type: 'info',
      text: "'" + (district || '구') + "' 폴더의 저장 파일을 불러오는 중…"
    });
    try {
      const api = FastFiveDrive.createApi({
        accessToken: auth.accessToken
      });
      const json = await api.listFolderProjects({
        folderId: folderId,
        district: district
      });
      const items = json && Array.isArray(json.items) ? json.items : [];
      if (json && json.folder) setDriveFolder(Object.assign({}, folder, json.folder));
      setDriveFolderItems(items);
      setDriveFolderLoaded(true);
      setDriveMsg({
        type: items.length ? 'info' : 'ok',
        text: items.length ? "'" + district + "' 폴더의 저장 파일 " + items.length + "개를 불러왔습니다. 항목을 누르면 바로 대시보드에 열립니다." : "'" + district + "' 폴더에 저장된 파일이 없습니다. 먼저 [드라이브에 저장]을 눌러 주세요."
      });
    } catch (err) {
      if (err && (err.status === 401 || err.code === 'AUTH_EXPIRED')) clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: '폴더의 저장 파일 목록을 불러오지 못했습니다: ' + driveErrorText(err)
      });
    } finally {
      setDriveBusy(null);
    }
  };
  const handleDriveSearchChange = value => {
    const next = String(value || '');
    setDriveSearch(next);
    const q = next.trim();
    if (!q) return;
    closeDriveFolder();
    if (driveAllItems !== null) return;
    // 목록을 한 번도 불러오지 않았으면 검색을 위해 자동으로 조회하지 않고 [목록불러오기]를 눌러 달라고 안내한다
    setDriveMsg({
      type: 'info',
      text: '검색할 목록이 없습니다. 먼저 [목록불러오기]를 눌러 저장된 프로젝트를 불러와 주세요.'
    });
  };
  const runDriveOpen = async (item, auth) => {
    const check = FastFiveDrive.checkAccount(auth && auth.email);
    if (!check.ok) {
      clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: check.message
      });
      return;
    }
    const itemId = item && (item.fileId || item.id);
    if (!itemId) {
      setDriveMsg({
        type: 'error',
        text: '불러올 저장 파일 정보가 없습니다.'
      });
      return;
    }
    setDriveBusy('open');
    setDriveOpenId(itemId);
    setDriveMsg({
      type: 'info',
      text: '저장된 프로젝트를 여는 중…' + (item.fileName ? ' (' + item.fileName + ')' : '')
    });
    try {
      const api = FastFiveDrive.createApi({
        accessToken: auth.accessToken
      });
      const json = await api.loadSavedProject(item);
      if (!json || !json.exists || !json.data || typeof json.data !== 'object') {
        throw new Error(json && json.message || '드라이브에 저장된 JSON 데이터가 없습니다.');
      }
      applyLoadedData(json.data);
      const label = [json.district, json.fileName].filter(Boolean).join(' / ');
      setDriveMsg({
        type: 'ok',
        text: '드라이브에서 불러왔습니다.' + (label ? ' · ' + label : '') + (json.version ? ' (' + json.version + ')' : '') + (json.updatedAt ? ' · 수정 ' + driveTimeLabel(json.updatedAt) : '')
      });
    } catch (err) {
      if (err && (err.status === 401 || err.code === 'AUTH_EXPIRED')) clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: '불러오지 못했습니다: ' + driveErrorText(err)
      });
    } finally {
      setDriveBusy(null);
      setDriveOpenId(null);
    }
  };
  // ?driveFile=... 으로 지정된 제안서 JSON 을 드라이브에서 읽어 대시보드에 바로 연다
  const runDriveOpenFile = async (req, auth) => {
    const check = FastFiveDrive.checkAccount(auth && auth.email);
    if (!check.ok) {
      clearDriveAuth();
      setDriveMsg({
        type: 'error',
        text: check.message
      });
      return;
    }
    if (!req || !req.fileId) return;
    setDriveBusy('open');
    setDriveOpenId(req.fileId);
    setDriveMsg({
      type: 'info',
      text: '제안서 파일을 드라이브에서 여는 중…' + (req.fileName ? ' (' + req.fileName + ')' : '')
    });
    try {
      const api = FastFiveDrive.createApi({
        accessToken: auth.accessToken
      });
      const json = await api.loadSavedProject({
        fileId: req.fileId,
        fileName: req.fileName,
        district: req.district
      });
      if (!json || !json.exists || !json.data || typeof json.data !== 'object') {
        throw new Error(json && json.message || '드라이브에 저장된 제안서 JSON이 없습니다.');
      }
      applyLoadedData(json.data);
      clearDriveFileParams();
      const label = [json.district || req.district, json.fileName || req.fileName].filter(Boolean).join(' / ');
      setDriveMsg({
        type: 'ok',
        text: '제안서를 불러와 대시보드에 열었습니다.' + (label ? ' · ' + label : '') + (json.version ? ' (' + json.version + ')' : '')
      });
      setShowDriveModal(false);
    } catch (err) {
      if (err && (err.status === 401 || err.code === 'AUTH_EXPIRED')) {
        clearDriveAuth();
        drivePendingRef.current = {
          type: 'driveFile',
          req: req
        };
        setDriveMsg({
          type: 'info',
          text: '로그인이 만료되었습니다. [Google 로그인]을 누르면 이 제안서를 이어서 엽니다.'
        });
      } else {
        setDriveMsg({
          type: 'error',
          text: '제안서를 열지 못했습니다: ' + driveErrorText(err)
        });
      }
    } finally {
      setDriveBusy(null);
      setDriveOpenId(null);
    }
  };
  const handleDriveTokenResponse = async resp => {
    setDriveLoggingIn(false);
    if (!resp || resp.error || !resp.access_token) {
      const reason = resp && resp.error ? String(resp.error) : '';
      setDriveMsg({
        type: 'error',
        text: 'Google 로그인을 완료하지 못했습니다.' + (reason ? ' (' + reason + ')' : '')
      });
      return;
    }
    // ID 토큰(JWT)에서 이메일을 꺼내고, 없으면 액세스 토큰으로 userinfo 를 조회해 확인한 뒤 회사 도메인(@fastfive.co.kr)인지 검사한다
    let email = FastFiveDrive.parseIdTokenEmail(resp.id_token || '');
    if (!email && typeof FastFiveDrive.fetchUserEmail === 'function') {
      email = await FastFiveDrive.fetchUserEmail(resp.access_token);
    }
    const check = FastFiveDrive.checkAccount(email);
    if (!check.ok) {
      try {
        window.google.accounts.oauth2.revoke(resp.access_token);
      } catch (e) {}
      clearDriveAuth();
      drivePendingRef.current = null;
      setDriveMsg({
        type: 'error',
        text: check.message
      });
      return;
    }
    // 토큰에 Drive 범위가 없으면 저장·불러오기가 403(insufficient scopes)으로 실패하므로 여기서 미리 막는다
    if (!FastFiveDrive.hasDriveScope(resp.scope)) {
      try {
        window.google.accounts.oauth2.revoke(resp.access_token);
      } catch (e) {}
      clearDriveAuth();
      drivePendingRef.current = null;
      setDriveMsg({
        type: 'error',
        text: 'Google 로그인에서 드라이브 권한이 허용되지 않았습니다. Google Cloud 콘솔 > Google 인증 플랫폼 > 데이터 액세스에 https://www.googleapis.com/auth/drive 범위를 추가한 뒤 다시 로그인해 주세요.'
      });
      return;
    }
    const auth = {
      accessToken: resp.access_token,
      email: email,
      expiresAt: Date.now() + (Number(resp.expires_in) || 3600) * 1000 - 60000
    };
    writeDriveAuth(auth);
    setDriveAuth(auth);
    const pending = drivePendingRef.current;
    drivePendingRef.current = null;
    if (pending === 'load') runDriveLoad(auth);else if (pending === 'save') runDriveSave(auth);else if (pending === 'list') runDriveList(auth);else if (pending && pending.type === 'open') runDriveOpen(pending.item, auth);else if (pending && pending.type === 'folder') runDriveFolderOpen(pending.folder, auth);else if (pending && pending.type === 'driveFile') runDriveOpenFile(pending.req, auth);else setDriveMsg({
      type: 'ok',
      text: email + ' 계정으로 로그인했습니다.'
    });
  };
  const requestDriveLogin = (action, keepPending) => {
    const clientId = (driveCfg.clientId || '').trim();
    if (!clientId) {
      setDriveMsg({
        type: 'error',
        text: '먼저 Google OAuth 클라이언트 ID를 입력해 주세요.'
      });
      return;
    }
    const gis = window.google && window.google.accounts && window.google.accounts.oauth2;
    if (!gis) {
      setDriveMsg({
        type: 'error',
        text: 'Google 로그인 스크립트를 아직 불러오지 못했습니다. 잠시 후 다시 시도하거나 페이지를 새로고침해 주세요.'
      });
      return;
    }
    // ?driveFile= 로 들어와 로그인만 기다리는 중이면(keepPending) 그 요청을 지우지 않는다
    if (!keepPending) drivePendingRef.current = action || null;
    setDriveLoggingIn(true);
    setDriveMsg({
      type: 'info',
      text: 'Google 로그인 창에서 회사 계정(@fastfive.co.kr)을 선택해 주세요…'
    });
    try {
      if (!driveTokenClientRef.current || driveTokenClientRef.current.__clientId !== clientId) {
        const client = gis.initTokenClient({
          client_id: clientId,
          scope: FastFiveDrive.CFG.OAUTH_SCOPES,
          callback: resp => handleDriveTokenResponse(resp),
          error_callback: err => {
            setDriveLoggingIn(false);
            const reason = err && (err.message || err.type) || '';
            setDriveMsg({
              type: 'error',
              text: 'Google 로그인을 완료하지 못했습니다.' + (reason ? ' (' + reason + ')' : '')
            });
          }
        });
        client.__clientId = clientId;
        driveTokenClientRef.current = client;
      }
      driveTokenClientRef.current.requestAccessToken({
        prompt: driveAuth ? '' : 'select_account'
      });
    } catch (err) {
      setDriveLoggingIn(false);
      setDriveMsg({
        type: 'error',
        text: 'Google 로그인을 시작하지 못했습니다: ' + driveErrorText(err)
      });
    }
  };
  const handleDriveLogin = () => {
    const pending = drivePendingRef.current;
    requestDriveLogin(null, !!(pending && pending.type === 'driveFile'));
  };
  const ensureDriveAuth = async action => {
    const runAction = async auth => {
      if (action === 'load') await runDriveLoad(auth);else if (action === 'save') await runDriveSave(auth);else if (action === 'list') await runDriveList(auth);else if (action && action.type === 'open') await runDriveOpen(action.item, auth);else if (action && action.type === 'folder') await runDriveFolderOpen(action.folder, auth);else if (action && action.type === 'driveFile') await runDriveOpenFile(action.req, auth);
    };
    if (driveAuth) {
      const check = FastFiveDrive.checkAccount(driveAuth.email);
      if (!check.ok) {
        clearDriveAuth();
        setDriveMsg({
          type: 'error',
          text: check.message
        });
        return;
      }
      if (driveAuth.accessToken && (!driveAuth.expiresAt || driveAuth.expiresAt > Date.now())) {
        await runAction(driveAuth);
        return;
      }
      clearDriveAuth();
    }
    requestDriveLogin(action);
  };
  const handleDriveLoad = () => {
    ensureDriveAuth('load');
  };
  const handleDriveSave = () => {
    ensureDriveAuth('save');
  };
  const handleDriveList = () => {
    ensureDriveAuth('list');
  };
  const handleDriveOpen = item => {
    ensureDriveAuth({
      type: 'open',
      item: item
    });
  };
  const handleDriveFolderOpen = folder => {
    ensureDriveAuth({
      type: 'folder',
      folder: folder
    });
  };
  const handleDriveFolderBack = () => {
    closeDriveFolder();
    setDriveMsg(null);
  };
  const handleDriveSearchClear = () => {
    setDriveSearch('');
  };
  const handleDriveLogout = () => {
    const auth = driveAuth;
    if (auth && auth.accessToken && window.google && window.google.accounts && window.google.accounts.oauth2 && window.google.accounts.oauth2.revoke) {
      try {
        window.google.accounts.oauth2.revoke(auth.accessToken);
      } catch (e) {}
    }
    clearDriveAuth();
    drivePendingRef.current = null;
    setDriveFolders([]);
    setDriveFoldersLoaded(false);
    setDriveFoldersTotalFiles(0);
    closeDriveFolder();
    setDriveAllItems(null);
    setDriveSearch('');
    setDriveOpenId(null);
    setDriveMsg({
      type: 'info',
      text: '로그아웃했습니다. 다음 저장·불러오기 때 회사 계정으로 다시 로그인합니다.'
    });
  };
  const closeDriveModal = () => {
    // URL 로 들어온 제안서 열기 대기를 사용자가 닫으면 대기도 버리고 주소의 파라미터를 정리한다
    if (drivePendingRef.current && drivePendingRef.current.type === 'driveFile') {
      drivePendingRef.current = null;
      clearDriveFileParams();
    }
    setShowDriveModal(false);
  };
  // 건축물대장 물건찾기에서 [제안서 열기]로 들어오면(index.html?driveFile=...) 로그인 상태면 바로, 아니면 로그인 안내 후 이어서 연다
  useEffect(() => {
    const req = readDriveFileParam();
    if (!req) return;
    setShowDriveModal(true);
    const auth = driveAuth;
    const usable = !!(auth && auth.accessToken && FastFiveDrive && FastFiveDrive.checkAccount(auth.email).ok && (!auth.expiresAt || auth.expiresAt > Date.now()));
    if (usable) {
      runDriveOpenFile(req, auth);
    } else {
      if (auth) clearDriveAuth();
      drivePendingRef.current = {
        type: 'driveFile',
        req: req
      };
      setDriveMsg({
        type: 'info',
        text: '제안서를 열려면 회사 Google 계정(@fastfive.co.kr)으로 로그인해 주세요. 로그인하면 이 제안서를 바로 이어서 엽니다.'
      });
    }
  }, []);

  // 저장된 프로젝트 한 줄(구 배지 · 주소 · 파일명 · 날짜 · 버전) — 폴더 안 목록과 검색 결과에 함께 쓴다
  const driveFileRow = (item, idx, keyPrefix) => {
    const itemId = item.fileId || item.id;
    const opening = driveBusy === 'open' && driveOpenId === itemId;
    return /*#__PURE__*/React.createElement("button", {
      key: (keyPrefix || 'item') + '-' + (itemId || idx),
      type: "button",
      "data-testid": "drive-list-item",
      "data-file-id": itemId || '',
      "data-district": item.district || '',
      "data-folder-id": item.folderId || '',
      "data-version": item.version || '',
      disabled: !!driveBusy || driveLoggingIn,
      onClick: () => handleDriveOpen(item),
      className: "w-full text-left px-3 py-2 hover:bg-slate-50 disabled:opacity-50 flex items-start justify-between gap-2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "min-w-0"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-1.5 flex-wrap"
    }, /*#__PURE__*/React.createElement("span", {
      className: "px-1.5 py-0.5 rounded bg-fastfive-bg text-fastfive-main text-[10px] font-bold shrink-0"
    }, item.district || item.folderName || '구미지정'), /*#__PURE__*/React.createElement("span", {
      className: "text-xs font-bold text-slate-800 break-all"
    }, item.addressLabel || item.slug || item.fileName)), /*#__PURE__*/React.createElement("div", {
      className: "text-[10.5px] text-slate-500 mt-0.5 font-mono truncate"
    }, item.fileName)), /*#__PURE__*/React.createElement("div", {
      className: "text-right shrink-0"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-[11px] font-bold text-slate-700 tabular-nums"
    }, item.dateLabel || item.date || '-'), /*#__PURE__*/React.createElement("div", {
      className: "text-[10.5px] text-slate-500"
    }, opening ? '여는 중…' : item.version || '')));
  };
  // 검색: 검색어가 있으면 전체 구 폴더의 저장 파일에서 파일명·주소·구 이름으로 거른다
  const driveSearchQuery = String(driveSearch || '').trim();
  const driveSearchActive = !!driveSearchQuery;
  const driveSearchItems = driveSearchActive && Array.isArray(driveAllItems) ? FastFiveDrive.filterSavedProjects(driveAllItems, driveSearchQuery) : [];
  const totalA4Pages = 2 + enabledAlts.length * 2;

  // 매각자료 미리보기 값
  //  · 준공 자산: 입력한 매매금액 기준 (Cap 역산값을 기본값으로 쓰지 않음)
  //  · 개발 사업: 매매금액 = 사업비표의 부동산 매입가, 수익률 분모 = 총투자비
  const saleMemoPrice = saleMode === 'asset' ? Number(currentAlt.salePriceEuk) > 0 ? Number(currentAlt.salePriceEuk) * 100000000 : 0 : m.effectivePurchaseCost;
  const saleMemoDenom = saleMode === 'asset' ? saleMemoPrice : m.totalProjectCost;
  const saleMemoYield = saleMemoDenom > 0 ? m.primaryScenario.annual / saleMemoDenom * 100 : 0;
  const saleMemoPpLand = m.landAreaPyung > 0 ? saleMemoPrice / m.landAreaPyung : 0;
  const saleMemoPpExcl = m.totalExclusiveAreaPyung > 0 ? saleMemoPrice / m.totalExclusiveAreaPyung : 0;
  const saleMemoProfit = m.primaryScenario.salePrice - m.totalProjectCost;
  // 순운영수익(NOI) 미리보기 — 운영비율은 대시보드 입력값
  const saleMemoOpex = Math.max(0, Math.min(60, Number(opexRate) || 0));
  const saleMemoNoi = m.primaryScenario.annual * (1 - saleMemoOpex / 100);
  const saleMemoNoiYield = saleMemoPrice > 0 ? saleMemoNoi / saleMemoPrice * 100 : 0;
  return /*#__PURE__*/React.createElement("div", {
    className: "min-h-screen font-sans"
  }, /*#__PURE__*/React.createElement("input", {
    type: "file",
    accept: "image/*",
    ref: logoInputRef,
    style: {
      display: 'none'
    },
    onChange: handleLogoUpload
  }), /*#__PURE__*/React.createElement("div", {
    ref: headerBarRef,
    className: "bg-white border-b border-slate-200 sticky top-0 z-50 print:hidden shadow-sm"
  }, /*#__PURE__*/React.createElement("div", {
    className: "max-w-7xl mx-auto px-6 py-3.5 flex flex-col xl:flex-row justify-between items-center gap-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-fastfive-main text-white px-3 py-1.5 rounded text-sm font-black tracking-wider"
  }, "FASTFIVE"), /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-bold text-slate-400 tracking-widest hidden sm:inline"
  }, "BUILDING SOLUTION")), /*#__PURE__*/React.createElement("div", {
    className: "flex bg-slate-100 p-1 rounded-xl border border-slate-200/60"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setViewMode('dashboard'),
    className: `px-4 py-1.5 text-sm font-bold rounded-lg transition-all ${viewMode === 'dashboard' ? 'bg-white shadow-sm text-fastfive-main' : 'text-slate-500 hover:text-slate-800'}`
  }, "\uB300\uC2DC\uBCF4\uB4DC \uBDF0"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setViewMode('a4'),
    className: `px-4 py-1.5 text-sm font-bold rounded-lg transition-all ${viewMode === 'a4' ? 'bg-white shadow-sm text-fastfive-main' : 'text-slate-500 hover:text-slate-800'}`
  }, "A4 \uC81C\uC548\uC11C \uBDF0 (", totalA4Pages, "p)"))), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center gap-2"
  }, viewMode === 'dashboard' && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("input", {
    type: "file",
    accept: ".json",
    ref: fileInputRef,
    style: {
      display: 'none'
    },
    onChange: handleImportJSON
  }), /*#__PURE__*/React.createElement("a", {
    href: "leads.html",
    className: "px-3.5 py-2 bg-fastfive-bg text-fastfive-main text-xs font-bold rounded-lg hover:bg-fastfive-light/20 flex items-center gap-1.5",
    "data-testid": "leads-link"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "building-2",
    size: 14
  }), " \uBB3C\uAC74\uAD00\uB9AC"), /*#__PURE__*/React.createElement("button", {
    onClick: () => fileInputRef.current.click(),
    className: "px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200 flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "upload",
    size: 14
  }), " Data \uC5F4\uAE30"), /*#__PURE__*/React.createElement("button", {
    onClick: handleExportJSON,
    className: "px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200 flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "download",
    size: 14
  }), " Data \uC800\uC7A5"), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      setDriveMsg(null);
      setShowDriveModal(true);
      // 목록은 모달을 열 때 자동으로 불러오지 않고 [목록불러오기]를 눌렀을 때만 불러온다
    },
    className: "px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200 flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "cloud",
    size: 14
  }), " \uB4DC\uB77C\uC774\uBE0C"), /*#__PURE__*/React.createElement("button", {
    onClick: handleGenerateExcel,
    className: "px-4 py-2 bg-[#107C41] text-white text-xs font-bold rounded-lg hover:bg-[#0B5A2F] flex items-center gap-1.5 shadow-sm"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "file-spreadsheet",
    size: 14
  }), " \uC5D1\uC140 \uB2E4\uC6B4\uB85C\uB4DC"), /*#__PURE__*/React.createElement("button", {
    onClick: handleGeneratePPTX,
    className: "px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark flex items-center gap-1.5 shadow-sm"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "presentation",
    size: 14
  }), " PPT \uC81C\uC548\uC11C \uC0DD\uC131")), viewMode === 'a4' && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
    onClick: () => logoInputRef.current.click(),
    className: "px-3.5 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200 flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "image",
    size: 14
  }), " \uD45C\uC9C0 \uB85C\uACE0 \uBCC0\uACBD"), /*#__PURE__*/React.createElement("button", {
    onClick: handlePrint,
    className: "px-5 py-2 bg-fastfive-main text-white text-sm font-bold rounded-lg hover:bg-fastfive-dark flex items-center gap-1.5 shadow-md"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "printer",
    size: 16
  }), " \uC778\uC1C4 \uBC0F PDF \uC800\uC7A5"))))), viewMode === 'dashboard' && /*#__PURE__*/React.createElement("div", {
    className: "p-4 md:p-8 max-w-7xl mx-auto space-y-6"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl border border-slate-200 shadow-sm p-3 sticky z-40",
    style: {
      top: headerBarH
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-extrabold text-slate-900 mr-1"
  }, "\uD30C\uD2B8\uBCC4 \uC785\uB825"), DASH_PARTS.map(p => /*#__PURE__*/React.createElement("button", {
    key: p.key,
    type: "button",
    onClick: () => selectDashPart(p.key),
    className: `px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${dashPart === p.key ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`
  }, p.no, ". ", p.label)), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => selectDashPart('all'),
    className: `px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${dashPart === 'all' ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`
  }, "\uC804\uCCB4 \uBCF4\uAE30"), /*#__PURE__*/React.createElement("span", {
    className: "ml-auto inline-flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: goPrevDashPart,
    className: "px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
  }, "\u2190 \uC774\uC804"), /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-bold text-slate-500 tabular-nums min-w-[46px] text-center"
  }, dashPartLabel), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: goNextDashPart,
    className: "px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
  }, "\uB2E4\uC74C \u2192")))), (dashPart === 'basic' || dashPart === 'all') && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "w-full"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] font-bold text-fastfive-main tracking-wider"
  }, "COMMON SITE OVERVIEW \xB7 \uC804 \uB300\uC548 \uACF5\uD1B5 \uB300\uC9C0 \uC870\uAC74"), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: projectTitle,
    onChange: e => setProjectTitle(e.target.value),
    className: "text-xl md:text-2xl font-extrabold text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-fastfive-light focus:outline-none w-full mt-0.5",
    placeholder: "\uD504\uB85C\uC81D\uD2B8\uBA85\uC744 \uC785\uB825\uD558\uC138\uC694"
  })), /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg shrink-0 tabular-nums"
  }, "\uD65C\uC131 \uB300\uC548: ", /*#__PURE__*/React.createElement("strong", {
    className: "text-fastfive-main"
  }, enabledAlts.length, "\uAC1C"), " (", enabledAlts.map(a => a.code).join(', '), ")")), /*#__PURE__*/React.createElement("div", {
    className: "rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] font-bold text-fastfive-main tracking-wider"
  }, "SITE LOOKUP \xB7 \uC8FC\uC18C\uB85C \uB300\uC9C0\uC815\uBCF4 \uBD88\uB7EC\uC624\uAE30", /*#__PURE__*/React.createElement("span", {
    className: "ml-2 font-medium text-slate-400 tracking-normal"
  }, "\uB3C4\uB85C\uBA85\uC8FC\uC18C + \uAD6D\uD1A0\uAD50\uD1B5\uBD80 \uD1A0\uC9C0\uC815\uBCF4")), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => {
      setApiTest(null);
      setShowApiModal(true);
    },
    className: "inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-fastfive-main"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "settings",
    size: 12
  }), "API \uC5F0\uACB0 \uC124\uC815", /*#__PURE__*/React.createElement("span", {
    className: apiReady ? 'text-fastfive-main' : apiKeys.juso || apiKeys.vworld ? 'text-amber-600' : 'text-rose-500'
  }, apiReady ? '· 연결됨' : apiKeys.juso || apiKeys.vworld ? '· 일부 연결' : '· 키 필요'))), parcels.map((p, pidx) => /*#__PURE__*/React.createElement("div", {
    key: p.id,
    className: "bg-white border border-slate-200 rounded-lg p-2.5 space-y-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-extrabold text-fastfive-main"
  }, "\uD544\uC9C0 ", pidx + 1), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => removeParcel(p.id),
    disabled: parcels.length <= 1,
    className: 'text-[11px] font-bold ' + (parcels.length <= 1 ? 'text-slate-300 cursor-not-allowed' : 'text-slate-400 hover:text-rose-600')
  }, "\uC0AD\uC81C")), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-col sm:flex-row gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: p.query,
    onChange: e => updateParcel(p.id, {
      query: e.target.value
    }),
    onKeyDown: e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runParcelSearch(p.id);
      }
    },
    placeholder: "\uC8FC\uC18C \uB610\uB294 \uC9C0\uBC88 \uC785\uB825 (\uC608: \uC5ED\uC0BC\uB3D9 831-36 / \uD14C\uD5E4\uB780\uB85C 123)",
    className: "flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium focus:ring-2 focus:ring-fastfive-light focus:outline-none"
  }), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => runParcelSearch(p.id),
    disabled: p.loading,
    className: 'px-4 py-2 rounded-lg text-xs font-bold text-white shrink-0 ' + (p.loading ? 'bg-slate-400 cursor-wait' : 'bg-fastfive-main hover:bg-fastfive-light')
  }, p.loading ? '조회 중…' : '주소 조회')), p.results.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-52 overflow-auto"
  }, p.results.map((r, idx) => /*#__PURE__*/React.createElement("button", {
    key: idx,
    type: "button",
    onClick: () => applyParcelCandidate(p.id, r),
    className: "w-full text-left px-3 py-2 hover:bg-fastfive-bg/60 transition-colors"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-xs font-bold text-slate-800"
  }, r.roadAddr || r.jibunAddr), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 mt-0.5"
  }, r.jibunAddr, r.zipNo ? ' · ' + r.zipNo : '')))), p.msg && /*#__PURE__*/React.createElement("div", {
    className: 'text-[11px] font-semibold px-2 py-1.5 rounded ' + (p.msg.type === 'error' ? 'bg-rose-50 text-rose-600' : p.msg.type === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')
  }, p.msg.text), (p.pnu || p.area > 0 || p.building) && /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-600 leading-relaxed flex flex-wrap items-center gap-x-2.5 gap-y-1"
  }, p.area > 0 && /*#__PURE__*/React.createElement("span", null, "\uB300\uC9C0 ", /*#__PURE__*/React.createElement("b", {
    className: "text-slate-900 tabular-nums"
  }, fmtSqm(p.area), "\u33A1"), " ", /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "(", formatNum2(p.area * SQM_TO_PYUNG), "\uD3C9)")), p.zoning.length > 0 && /*#__PURE__*/React.createElement("span", null, "\uC6A9\uB3C4\uC9C0\uC5ED ", /*#__PURE__*/React.createElement("b", {
    className: "text-slate-900"
  }, p.zoning.join(' / '))), p.district.length > 0 && /*#__PURE__*/React.createElement("span", {
    className: "text-amber-700"
  }, p.district.join(' / ')), p.jimok && /*#__PURE__*/React.createElement("span", null, "\uC9C0\uBAA9 ", p.jimok), p.price && /*#__PURE__*/React.createElement("span", null, "\uACF5\uC2DC\uC9C0\uAC00 ", Number(String(p.price).replace(/[^0-9.]/g, '')).toLocaleString('ko-KR'), "\uC6D0/\u33A1"), p.pnu && /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "PNU ", p.pnu), (p.pnu || p.area > 0) && /*#__PURE__*/React.createElement("span", {
    className: "inline-flex items-center gap-1 text-[10px] text-slate-400"
  }, "\uBA74\uC801 \uC218\uC815", /*#__PURE__*/React.createElement(NumberInput, {
    value: p.area,
    onChange: v => setParcelArea(p.id, v),
    isFloat: true,
    className: "w-24 px-1.5 py-0.5 border border-slate-200 rounded text-[11px] text-right tabular-nums"
  })), p.building && p.building.found && p.building.aboveAreaSqm > 0 && /*#__PURE__*/React.createElement("span", {
    className: "basis-full text-[11px] text-slate-700 bg-fastfive-bg/60 border border-fastfive-light/30 rounded px-2 py-1"
  }, /*#__PURE__*/React.createElement("b", {
    className: "text-fastfive-main"
  }, "\uAE30\uC874 \uAC74\uBB3C \uC9C0\uC0C1\uCE35 \uC5F0\uBA74\uC801"), " ", /*#__PURE__*/React.createElement("b", {
    className: "tabular-nums"
  }, fmtSqm(p.building.aboveAreaSqm), "\u33A1"), " ", /*#__PURE__*/React.createElement("span", {
    className: "text-slate-500"
  }, "(", formatNum2(p.building.aboveAreaSqm * SQM_TO_PYUNG), "\uD3C9)"))))), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: addParcel,
    className: "inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold text-fastfive-main bg-white border border-fastfive-main/40 rounded-lg hover:bg-fastfive-bg"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "plus",
    size: 12
  }), " \uD544\uC9C0 \uCD94\uAC00"), parcels.some(p => p.area > 0) && /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-bold text-slate-600 tabular-nums"
  }, "\uD569\uACC4 ", parcels.filter(p => p.area > 0).length, "\uD544\uC9C0 \xB7 \uB300\uC9C0\uBA74\uC801 ", fmtSqm(landAreaSqm), "\u33A1 (", formatNum2(landAreaPyung), "\uD3C9)", parcels.some(p => p.building && p.building.found && p.building.aboveAreaSqm > 0) ? ' · 기존 건물 지상층 연면적 ' + fmtSqm(parcels.reduce((s, p) => s + (p.building && p.building.found ? Number(p.building.aboveAreaSqm) || 0 : 0), 0)) + '㎡' : ''), /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-400"
  }, "\uD544\uC9C0\uB97C \uCD94\uAC00\uD558\uBA74 \uC8FC\uC18C \uC870\uD68C\uAC12(\uB300\uC9C0\uBA74\uC801\xB7\uC6A9\uB3C4\uC9C0\uC5ED)\uC774 \uD569\uC0B0\uB418\uC5B4 \uACF5\uD1B5 \uB300\uC9C0 \uC870\uAC74\uC5D0 \uBC18\uC601\uB429\uB2C8\uB2E4."))), (addrInfo || siteMapImg) && /*#__PURE__*/React.createElement("div", {
    className: "flex"
  }, /*#__PURE__*/React.createElement("div", {
    className: "w-full lg:w-[320px] rounded-2xl border border-slate-200 bg-white shadow-sm p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] font-bold text-fastfive-main tracking-[0.08em] mb-2"
  }, "SITE \xB7 \uC785\uC9C0 \uC815\uBCF4"), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "w-full"
  }, siteMapImg ? /*#__PURE__*/React.createElement("img", {
    src: siteMapImg,
    alt: "\uC704\uCE58\uB3C4",
    className: "w-full aspect-square object-contain bg-slate-50 rounded-md border border-slate-200"
  }) : /*#__PURE__*/React.createElement("div", {
    className: "w-full aspect-square rounded-md border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-[10px] text-slate-400"
  }, "\uC704\uCE58\uB3C4 \uC5C6\uC74C"), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] text-slate-500 mt-1 text-center"
  }, "\uC704\uCE58\uB3C4"))), /*#__PURE__*/React.createElement("div", {
    className: "text-[14px] font-bold text-slate-900 leading-[1.45] mt-2.5 min-h-[40px] break-keep"
  }, address || '주소 미입력'), /*#__PURE__*/React.createElement("div", {
    className: "border-t border-slate-200 mt-2.5 pt-2.5 grid grid-cols-2 gap-x-3 gap-y-2.5"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500"
  }, "\uB300\uC9C0\uBA74\uC801"), /*#__PURE__*/React.createElement("div", {
    className: "text-[12px] font-bold text-slate-900 tabular-nums"
  }, fmtSqm(landAreaSqm), "\u33A1 (", formatNum2(landAreaPyung), "\uD3C9)")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500"
  }, "\uC6A9\uB3C4\uC9C0\uC5ED"), /*#__PURE__*/React.createElement("div", {
    className: "text-[12px] font-bold text-slate-900 leading-snug break-keep"
  }, zoning && zoning.length ? zoning.join(', ') : '확인 필요')), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500"
  }, "\uC9C0\uAD6C\uB2E8\uC704"), /*#__PURE__*/React.createElement("div", {
    className: 'text-[12px] font-bold tabular-nums ' + (isDistrictPlan ? 'text-amber-700' : 'text-slate-700')
  }, isDistrictPlan ? districtPlanNote || '해당' : '미해당')), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500"
  }, "\uBC95\uC815 \uAC74\uD3D0\xB7\uC6A9\uC801"), /*#__PURE__*/React.createElement("div", {
    className: "text-[12px] font-bold text-slate-700 tabular-nums"
  }, formatNum2(legalBcr), "% \xB7 ", formatNum2(legalFar), "%")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500"
  }, "\uACC4\uD68D \uAC74\uD3D0\xB7\uC6A9\uC801 ", /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "ALT ", currentAlt.code)), /*#__PURE__*/React.createElement("div", {
    className: "text-[12px] font-bold text-fastfive-main tabular-nums"
  }, formatNum2(m.bcr), "% \xB7 ", formatNum2(m.far), "%")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500"
  }, "\uACF5\uC2DC\uC9C0\uAC00"), /*#__PURE__*/React.createElement("div", {
    className: "text-[12px] font-bold text-slate-900 tabular-nums"
  }, addrInfo && addrInfo.price ? Number(String(addrInfo.price).replace(/[^0-9.]/g, '')).toLocaleString('ko-KR') + '원/㎡' : '-'))), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] text-slate-400 mt-2 leading-relaxed"
  }, "\uC81C\uC548\uC11C \xB7 \uB9E4\uAC01\uC790\uB8CC \uC785\uC9C0 \uC7A5\uD45C\uC5D0 \uAC19\uC740 \uAC12\uC73C\uB85C \uB4E4\uC5B4\uAC11\uB2C8\uB2E4", addrInfo ? ' · VWorld 조회값' : ''))), showApiModal && /*#__PURE__*/React.createElement("div", {
    className: "fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4",
    onClick: () => setShowApiModal(false)
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-auto",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-100"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-base font-extrabold text-slate-900"
  }, "\uC8FC\uC18C \uC790\uB3D9\uC870\uD68C API \uC5F0\uACB0"), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 mt-0.5"
  }, "\uBB34\uB8CC \uC778\uC99D\uD0A4 2\uAC1C(+\uC120\uD0DD 1\uAC1C)\uB97C \uD55C \uBC88\uB9CC \uB123\uC73C\uBA74 \uC774 \uBE0C\uB77C\uC6B0\uC800\uC5D0\uB9CC \uC800\uC7A5\uB429\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setShowApiModal(false),
    className: "text-slate-400 hover:text-slate-700 shrink-0"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "x",
    size: 18
  }))), /*#__PURE__*/React.createElement("div", {
    className: "px-5 py-4 space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-1.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "w-5 h-5 rounded-full bg-fastfive-main text-white text-[11px] font-bold flex items-center justify-center shrink-0"
  }, "1"), /*#__PURE__*/React.createElement("label", {
    className: "text-xs font-bold text-slate-700"
  }, "\uB3C4\uB85C\uBA85\uC8FC\uC18C \uC2B9\uC778\uD0A4 ", /*#__PURE__*/React.createElement("span", {
    className: "font-normal text-slate-400"
  }, "\u2014 \uC8FC\uC18C \uAC80\uC0C9 \xB7 \uC9C0\uBC88 \xB7 PNU"))), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: apiKeys.juso || '',
    onChange: e => handleApiKeyChange('juso', e.target.value),
    placeholder: "\uC2B9\uC778\uD0A4 (\uC608: U01TX0\u2026)",
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-fastfive-light focus:outline-none"
  }), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 leading-relaxed"
  }, /*#__PURE__*/React.createElement("a", {
    href: "https://business.juso.go.kr",
    target: "_blank",
    rel: "noreferrer",
    className: "text-fastfive-main underline"
  }, "business.juso.go.kr"), " \uB85C\uADF8\uC778 \u2192 \uC8FC\uC18C\uC815\uBCF4 OpenAPI \u2192 ", /*#__PURE__*/React.createElement("b", null, "\uB3C4\uB85C\uBA85\uC8FC\uC18C \uAC80\uC0C9"), " \uC2E0\uCCAD \u2192 \uC2B9\uC778\uD0A4 \uBCF5\uC0AC")), /*#__PURE__*/React.createElement("div", {
    className: "space-y-1.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "w-5 h-5 rounded-full bg-fastfive-main text-white text-[11px] font-bold flex items-center justify-center shrink-0"
  }, "2"), /*#__PURE__*/React.createElement("label", {
    className: "text-xs font-bold text-slate-700"
  }, "VWorld \uC778\uC99D\uD0A4 ", /*#__PURE__*/React.createElement("span", {
    className: "font-normal text-slate-400"
  }, "\u2014 \uB300\uC9C0\uBA74\uC801 \xB7 \uC6A9\uB3C4\uC9C0\uC5ED \xB7 \uC9C0\uAD6C\uB2E8\uC704"))), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: apiKeys.vworld || '',
    onChange: e => handleApiKeyChange('vworld', e.target.value),
    placeholder: "\uC778\uC99D\uD0A4 (\uC601\uBB38\xB7\uC22B\uC790 \uC870\uD569)",
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-fastfive-light focus:outline-none"
  }), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 leading-relaxed"
  }, /*#__PURE__*/React.createElement("a", {
    href: "https://www.vworld.kr",
    target: "_blank",
    rel: "noreferrer",
    className: "text-fastfive-main underline"
  }, "vworld.kr"), " \uB85C\uADF8\uC778 \u2192 \uC624\uD508API \u2192 \uC778\uC99D\uD0A4 \uBC1C\uAE09(\uBB34\uB8CC) \u2192 \uC778\uC99D\uD0A4 \uBCF5\uC0AC \xB7 \uD65C\uC6A9 \uB3C4\uBA54\uC778\uC740 \uBE44\uC6CC\uB450\uC154\uB3C4 \uB429\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("div", {
    className: "space-y-1.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "w-5 h-5 rounded-full bg-fastfive-main text-white text-[11px] font-bold flex items-center justify-center shrink-0"
  }, "3"), /*#__PURE__*/React.createElement("label", {
    className: "text-xs font-bold text-slate-700"
  }, "\uAC74\uCD95\uBB3C\uB300\uC7A5 \uC778\uC99D\uD0A4 (\uAC74\uCD95HUB) ", /*#__PURE__*/React.createElement("span", {
    className: "font-normal text-slate-400"
  }, "\u2014 \uAE30\uC874 \uAC74\uBB3C \uC9C0\uC0C1\uCE35 \uC5F0\uBA74\uC801"))), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: apiKeys.bldg || '',
    onChange: e => handleApiKeyChange('bldg', e.target.value),
    placeholder: "\uACF5\uACF5\uB370\uC774\uD130\uD3EC\uD138 \uC778\uC99D\uD0A4 (\uC120\uD0DD)",
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-fastfive-light focus:outline-none"
  }), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 leading-relaxed"
  }, /*#__PURE__*/React.createElement("a", {
    href: "https://www.data.go.kr",
    target: "_blank",
    rel: "noreferrer",
    className: "text-fastfive-main underline"
  }, "data.go.kr"), " \uAC00\uC785 \u2192 ", /*#__PURE__*/React.createElement("b", null, "\uAC74\uCD95HUB \uAC74\uCD95\uBB3C\uB300\uC7A5\uC815\uBCF4 \uC11C\uBE44\uC2A4"), " \uD65C\uC6A9\uC2E0\uCCAD \u2192 \uC778\uC99D\uD0A4 \uBCF5\uC0AC. \uBE44\uC6CC\uB450\uBA74 \uAE30\uC874 \uAC74\uBB3C \uC870\uD68C \uC5C6\uC774 \uB300\uC9C0\uC815\uBCF4\uB9CC \uC870\uD68C\uD569\uB2C8\uB2E4.")), apiTest && /*#__PURE__*/React.createElement("div", {
    className: "rounded-lg bg-slate-50 border border-slate-200 p-2.5 space-y-1 text-[11px] font-semibold"
  }, /*#__PURE__*/React.createElement("div", {
    className: apiTest.juso && apiTest.juso.ok ? 'text-emerald-700' : 'text-rose-600'
  }, "\uB3C4\uB85C\uBA85\uC8FC\uC18C \xB7 ", apiTest.juso ? apiTest.juso.text : '키를 입력해 주세요'), /*#__PURE__*/React.createElement("div", {
    className: apiTest.vworld && apiTest.vworld.ok ? 'text-emerald-700' : 'text-rose-600'
  }, "VWorld \uD1A0\uC9C0\uC815\uBCF4 \xB7 ", apiTest.vworld ? apiTest.vworld.text : '키를 입력해 주세요'), apiTest.bldg && /*#__PURE__*/React.createElement("div", {
    className: apiTest.bldg.ok ? 'text-emerald-700' : 'text-rose-600'
  }, "\uAC74\uCD95\uBB3C\uB300\uC7A5 \xB7 ", apiTest.bldg.text)), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-400 leading-relaxed"
  }, "\uB300\uC9C0\uBA74\uC801 \uACF5\uC2DC\uC9C0\uAC00\uB294 \uAD6D\uD1A0\uAD50\uD1B5\uBD80 \uD1A0\uC9C0\uD2B9\uC131\uC815\uBCF4 \uAE30\uC900\uC774\uBA70, \uC2E4\uC81C \uC778\uD5C8\uAC00 \uC870\uAC74\uACFC \uB2E4\uB97C \uC218 \uC788\uC2B5\uB2C8\uB2E4. \uBD88\uB7EC\uC628 \uAC12\uC740 \uC785\uB825\uCE78\uC5D0\uC11C \uC9C1\uC811 \uC218\uC815\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4."), EMBEDDED_SITE_API_KEYS.juso || EMBEDDED_SITE_API_KEYS.vworld ? /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 leading-relaxed"
  }, "\uC774 \uD30C\uC77C\uC5D0\uB294 \uAE30\uBCF8 \uD0A4\uAC00 \uB0B4\uC7A5\uB418\uC5B4 \uC788\uC2B5\uB2C8\uB2E4. \uD30C\uC77C \uC790\uCCB4\uB97C \uC678\uBD80\uC5D0 \uC804\uB2EC\uD558\uC2E4 \uB54C\uB294 \uC704 \uCE78\uC5D0\uC11C \uD0A4\uB97C \uC9C0\uC6B0\uACE0 \uBCF4\uB0B4 \uC8FC\uC138\uC694.") : null), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/60"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: testSiteApis,
    className: "px-3 py-2 rounded-lg text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100"
  }, "\uC5F0\uACB0 \uD14C\uC2A4\uD2B8"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: saveSiteApiKeys,
    className: "px-4 py-2 rounded-lg text-xs font-bold text-white bg-fastfive-main hover:bg-fastfive-light"
  }, "\uC800\uC7A5\uD558\uACE0 \uB2EB\uAE30")))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
  }, /*#__PURE__*/React.createElement("div", {
    className: "lg:col-span-4"
  }, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uB300\uC9C0 \uC704\uCE58 (\uD45C\uC9C0 \uBC0F \uC81C\uC548\uC11C \uBC18\uC601)"), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: address,
    onChange: e => setAddress(e.target.value),
    onBlur: () => {
      autoSiteMap(address);
    },
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium focus:ring-2 focus:ring-fastfive-light focus:outline-none"
  })), /*#__PURE__*/React.createElement("div", {
    className: "lg:col-span-3"
  }, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uB300\uC9C0\uBA74\uC801 (\u33A1 / \uC57D ", formatNum2(landAreaPyung), "\uD3C9)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: landAreaSqm,
    onChange: setLandAreaSqm,
    isFloat: true,
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold focus:outline-none"
  })), /*#__PURE__*/React.createElement("div", {
    className: "lg:col-span-5"
  }, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uC6A9\uB3C4 \uC9C0\uC5ED (\uC911\uBCF5 \uC120\uD0DD \uAC00\uB2A5)"), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-1"
  }, [...ZONING_OPTIONS, ...zoning.filter(z => ZONING_OPTIONS.indexOf(z) < 0)].map(opt => /*#__PURE__*/React.createElement("label", {
    key: opt,
    className: `px-2 py-1 text-[11px] font-semibold rounded cursor-pointer transition-colors border ${zoning.includes(opt) ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    name: "zoning",
    value: opt,
    checked: zoning.includes(opt),
    onChange: () => toggleZoning(opt),
    className: "hidden"
  }), opt))))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-1 sm:grid-cols-12 gap-4 items-end pt-2 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("div", {
    className: "sm:col-span-3 lg:col-span-2"
  }, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uBC95\uC815 \uAC74\uD3D0\uC728 (%)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: legalBcr,
    onChange: setLegalBcr,
    isFloat: true,
    className: "w-full px-3 py-1.5 bg-fastfive-bg/50 border border-fastfive-light/40 rounded-lg text-sm font-bold text-fastfive-main text-right focus:outline-none focus:ring-2 focus:ring-fastfive-light"
  })), /*#__PURE__*/React.createElement("div", {
    className: "sm:col-span-3 lg:col-span-2"
  }, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uBC95\uC815 \uC6A9\uC801\uB960 (%)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: legalFar,
    onChange: setLegalFar,
    isFloat: true,
    className: "w-full px-3 py-1.5 bg-fastfive-bg/50 border border-fastfive-light/40 rounded-lg text-sm font-bold text-fastfive-main text-right focus:outline-none focus:ring-2 focus:ring-fastfive-light"
  })), /*#__PURE__*/React.createElement("div", {
    className: "sm:col-span-6 lg:col-span-8 flex flex-col sm:flex-row sm:items-center gap-3 pb-1"
  }, /*#__PURE__*/React.createElement("label", {
    className: "inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: isDistrictPlan,
    onChange: e => setIsDistrictPlan(e.target.checked),
    className: "w-4 h-4 text-fastfive-main rounded focus:ring-fastfive-main"
  }), "\uC9C0\uAD6C\uB2E8\uC704\uACC4\uD68D\uAD6C\uC5ED \uC5EC\uBD80"), isDistrictPlan && /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: districtPlanNote,
    onChange: e => setDistrictPlanNote(e.target.value),
    placeholder: "\uC9C0\uAD6C\uB2E8\uC704\uACC4\uD68D \uC81C\uD55C\uC0AC\uD56D \uAE30\uC785 (\uC608: \uCD5C\uACE0\uB192\uC774 20m \uC81C\uD55C, \uC9C0\uC815\uC120 \uAC74\uCD95 \uB4F1)",
    className: "flex-1 px-3 py-1.5 bg-rose-50 border border-rose-200 rounded-lg text-xs focus:ring-2 focus:ring-rose-400 focus:outline-none"
  })))), /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex flex-col lg:flex-row lg:items-end justify-between gap-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex-1"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] font-bold text-fastfive-main tracking-wider"
  }, "SALE MEMORANDUM \xB7 \uB9E4\uAC01\uC790\uB8CC"), /*#__PURE__*/React.createElement("div", {
    className: "text-lg font-extrabold text-slate-900 mt-0.5"
  }, saleMode === 'asset' ? '준공 건물 매각자료' : '개발 사업 매각자료', "\uB97C \uB9E4\uB9E4\uAE08\uC561\uB9CC \uB123\uC5B4 \uCD9C\uB825\uD569\uB2C8\uB2E4"), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-500 mt-1 leading-relaxed"
  }, saleMode === 'asset' ? '준공 후 매각: 사업비·개발이익 대신 임대 수익과 매각가 중심으로 구성합니다.' : '토지 매입 후 사업비 투입: 사업비 구성과 개발이익까지 담아 사업 자체를 매각하는 자료입니다.', ' ', "\uAC74\uCD95 \uADDC\uBAA8\xB7\uC784\uB300\uC218\uC775\uC740 \uC9C0\uAE08 \uC785\uB825\uB41C ", /*#__PURE__*/React.createElement("b", null, "ALT ", currentAlt.code), " \uB370\uC774\uD130\uB97C \uADF8\uB300\uB85C \uC501\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("div", {
    className: "flex bg-slate-100 p-1 rounded-xl border border-slate-200/60 mt-3 w-fit"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setSaleMode('asset'),
    className: `px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all ${saleMode === 'asset' ? 'bg-white shadow-sm text-fastfive-main' : 'text-slate-500 hover:text-slate-800'}`
  }, "\uC900\uACF5 \uD6C4 \uB9E4\uAC01"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setSaleMode('project'),
    className: `px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all ${saleMode === 'project' ? 'bg-white shadow-sm text-fastfive-main' : 'text-slate-500 hover:text-slate-800'}`
  }, "\uD1A0\uC9C0 \uB9E4\uC785 \xB7 \uC0AC\uC5C5\uBE44 \uD22C\uC785"))), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-end gap-2"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, saleMode === 'asset' ? '매매금액 (억원)' : '부동산 매입가 (억원)'), saleMode === 'asset' ? /*#__PURE__*/React.createElement("input", {
    type: "number",
    step: "0.0001",
    value: currentAlt.salePriceEuk ?? '',
    placeholder: "\uC9C1\uC811 \uC785\uB825",
    onChange: e => updateAlt(currentAlt.id, {
      salePriceEuk: e.target.value
    }),
    className: "w-44 px-3 py-2 text-right text-sm font-bold text-fastfive-main border border-slate-300 rounded-lg focus:outline-none focus:border-fastfive-light tabular-nums"
  }) : /*#__PURE__*/React.createElement("div", {
    className: "w-44 px-3 py-2 text-right text-sm font-bold text-fastfive-main border border-slate-200 bg-slate-50 rounded-lg tabular-nums"
  }, formatNum2(m.effectivePurchaseCost / 100000000)), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] text-slate-400 mt-1 text-right"
  }, saleMode === 'asset' ? '확정 매매금액을 입력하세요' : '3번 사업비·자금조달의 매입가 자동 적용')), /*#__PURE__*/React.createElement("button", {
    onClick: handleGenerateSalePPTX,
    className: "px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark flex items-center gap-1.5 shadow-sm"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "presentation",
    size: 14
  }), " \uB9E4\uAC01\uC790\uB8CC PPT \uC0DD\uC131"))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500"
  }, saleMode === 'asset' ? '매매금액' : '매매금액 (토지)'), /*#__PURE__*/React.createElement("div", {
    className: "text-sm font-extrabold text-slate-900 tabular-nums"
  }, saleMemoPrice > 0 ? formatMoneyEuk(saleMemoPrice) : '미입력'), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-400"
  }, saleMode === 'asset' ? '입력값 기준' : '부동산 매입가 기준')), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500"
  }, saleMode === 'asset' ? '연 임대수익 대비 수익률' : '총투자비 대비 수익률'), /*#__PURE__*/React.createElement("div", {
    className: "text-sm font-extrabold text-fastfive-main tabular-nums"
  }, formatNum2(saleMemoYield), "%"), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-400"
  }, saleMode === 'asset' ? `${m.primaryScenario.label} · NOI 기준 ${formatNum2(saleMemoNoiYield)}%` : '총투자비 ' + formatMoneyEuk(m.totalProjectCost))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500"
  }, "\uB300\uC9C0 \uD3C9\uB2E8\uAC00"), /*#__PURE__*/React.createElement("div", {
    className: "text-sm font-extrabold text-slate-900 tabular-nums"
  }, formatMoneyEuk(saleMemoPpLand), "/\uD3C9"), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-400"
  }, "\uB300\uC9C0 ", formatNum2(m.landAreaPyung), "\uD3C9")), /*#__PURE__*/React.createElement("div", null, saleMode === 'asset' ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500"
  }, "\uC804\uC6A9\uBA74\uC801 \uD3C9\uB2E8\uAC00"), /*#__PURE__*/React.createElement("div", {
    className: "text-sm font-extrabold text-slate-900 tabular-nums"
  }, saleMemoPpExcl > 0 ? formatMoneyEuk(saleMemoPpExcl) + '/평' : '-'), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-400"
  }, "\uC804\uC6A9 ", formatNum2(m.totalExclusiveAreaPyung), "\uD3C9")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500"
  }, "\uAC1C\uBC1C\uC774\uC775 (\uB9E4\uAC01\uAC00 \u2212 \uCD1D\uD22C\uC790\uBE44)"), /*#__PURE__*/React.createElement("div", {
    className: "text-sm font-extrabold text-slate-900 tabular-nums"
  }, formatMoneyEuk(saleMemoProfit)), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-400"
  }, "\uB9E4\uAC01\uAC00 ", formatMoneyEuk(m.primaryScenario.salePrice))))), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-end gap-3 mt-4 pt-4 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-bold text-slate-500 self-center mr-1"
  }, "\uB9E4\uC218\uC790 \uC2E4\uC0AC \uD56D\uBAA9"), saleMode === 'asset' && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, "\uC784\uCC28\uC778 \uC218 (\uBA85)"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    step: "1",
    value: currentAlt.tenantCount ?? '',
    placeholder: "-",
    onChange: e => updateAlt(currentAlt.id, {
      tenantCount: e.target.value
    }),
    className: "w-24 px-2 py-1.5 text-right text-xs font-bold text-slate-800 border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-fastfive-light"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, "\uBCF4\uC99D\uAE08 \uD569\uACC4 (\uC5B5\uC6D0)"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    step: "0.1",
    value: currentAlt.depositEuk ?? '',
    placeholder: "-",
    onChange: e => updateAlt(currentAlt.id, {
      depositEuk: e.target.value
    }),
    className: "w-28 px-2 py-1.5 text-right text-xs font-bold text-slate-800 border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-fastfive-light"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, "\uD3C9\uADE0 \uC794\uC5EC \uC784\uB300\uAE30\uAC04 (\uAC1C\uC6D4)"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    step: "1",
    value: currentAlt.leaseRemainMon ?? '',
    placeholder: "-",
    onChange: e => updateAlt(currentAlt.id, {
      leaseRemainMon: e.target.value
    }),
    className: "w-28 px-2 py-1.5 text-right text-xs font-bold text-slate-800 border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-fastfive-light"
  }))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, "\uC6B4\uC601\uBE44\uC728 (%)"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    max: "60",
    step: "0.5",
    value: opexRate,
    onChange: handleOpexRate,
    className: "w-24 px-2 py-1.5 text-right text-xs font-bold text-fastfive-main border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-fastfive-light"
  })), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] text-slate-400 pb-2"
  }, "\uC5F0 \uC784\uB300\uC218\uC775 \uB300\uBE44 \uC6B4\uC601\uBE44(\uAD00\uB9AC\xB7\uC218\uC120\xB7\uC7AC\uC0B0\uC138\xB7\uBCF4\uD5D8) \xB7 NOI \uC218\uC775\uB960 \uACC4\uC0B0\uC5D0 \uC0AC\uC6A9")), /*#__PURE__*/React.createElement("div", {
    className: "mt-4 pt-3 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-bold text-slate-500 mr-1"
  }, "\uC704\uCE58\uB3C4"), /*#__PURE__*/React.createElement("label", {
    className: "inline-flex items-center gap-1.5 cursor-pointer px-3 py-2 bg-fastfive-bg text-fastfive-main text-[11px] font-bold rounded-lg hover:bg-fastfive-main/15 border border-fastfive-light/40"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "image",
    size: 14
  }), " \uC704\uCE58\uB3C4 \uC774\uBBF8\uC9C0 \uC5C5\uB85C\uB4DC (\uCEA1\uCC98\uD55C \uC9C0\uB3C4)", /*#__PURE__*/React.createElement("input", {
    type: "file",
    accept: "image/*",
    className: "hidden",
    onChange: handleSiteImage
  })), /*#__PURE__*/React.createElement("button", {
    onClick: () => autoSiteMap(address, true),
    disabled: !address,
    className: "inline-flex items-center gap-1 px-3 py-2 bg-white border border-slate-200 text-slate-600 text-[11px] font-bold rounded-lg hover:bg-slate-50 disabled:opacity-40"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "map",
    size: 14
  }), " \uC8FC\uC18C\uB85C \uC704\uCE58\uB3C4 \uB2E4\uC2DC \uB9CC\uB4E4\uAE30"), siteMapImg && /*#__PURE__*/React.createElement("span", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("img", {
    src: siteMapImg,
    alt: "\uC704\uCE58\uB3C4",
    className: "h-12 w-12 object-contain bg-slate-50 rounded border border-slate-200"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: clearSiteMap,
    className: "text-[11px] text-slate-400 hover:text-slate-600"
  }, "\uC9C0\uC6B0\uAE30")), /*#__PURE__*/React.createElement("span", {
    className: "text-[10.5px] text-slate-400"
  }, "\uC8FC\uC18C\uB97C \uC785\uB825\uD558\uACE0 \uC800\uC7A5\uD558\uBA74 \uB124\uC774\uBC84 \uC9C0\uB3C4\uB85C \uC704\uCE58\uB3C4\uB97C \uC790\uB3D9 \uC0DD\uC131\uD574 \uC800\uC7A5\uD569\uB2C8\uB2E4 \u2014 \uC81C\uC548\uC11C\xB7\uB9E4\uAC01\uC790\uB8CC \uC785\uC9C0 \uC7A5\uD45C\uC758 \uC704\uCE58\uB3C4\uC5D0 \uADF8\uB300\uB85C \uB4E4\uC5B4\uAC11\uB2C8\uB2E4. \uC774\uBBF8\uC9C0\uB97C \uC9C1\uC811 \uC62C\uB9AC\uBA74 \uC790\uB3D9 \uC0DD\uC131\uC73C\uB85C \uB36E\uC5B4\uC4F0\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4."), siteMapMsg && /*#__PURE__*/React.createElement("span", {
    className: siteMapMsg.type === 'error' ? 'text-[10.5px] font-bold text-rose-600' : siteMapMsg.type === 'ok' ? 'text-[10.5px] font-bold text-fastfive-main' : 'text-[10.5px] text-slate-500'
  }, siteMapMsg.text))), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-bold text-slate-500 mr-1"
  }, "\uADDC\uBAA8\uB3C4 (\uB3C4\uB85C \uD3ED \uB300\uBE44 \uAC74\uBB3C)"), /*#__PURE__*/React.createElement(ToggleSwitch, {
    size: "sm",
    checked: massingEnabled,
    onChange: toggleMassingEnabled
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-400"
  }, massingEnabled ? '켜짐 — 규모도 입력·미리보기와 PPT 제안서·매각자료의 규모도 장표가 포함됩니다' : '꺼짐 — 규모도 입력·미리보기와 장표의 규모도 페이지가 제외됩니다')), /*#__PURE__*/React.createElement("div", {
    className: 'flex flex-wrap items-end gap-3' + (massingEnabled ? '' : ' hidden')
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, "\uC804\uBA74 \uB3C4\uB85C \uD3ED (m)"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "1",
    step: "0.5",
    value: massingRoad,
    onChange: e => setMassingValue(setMassingRoad, 'fastfive_massing_road', e.target.value),
    className: "w-24 px-2 py-1.5 text-right text-xs font-bold text-slate-800 border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-fastfive-light"
  })), ['N', 'E', 'W'].filter(side => massingRoadSides.indexOf(side) >= 0).map(side => /*#__PURE__*/React.createElement("div", {
    key: side
  }, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, MASS_ROAD_SIDE_NAMES[side], " \uB3C4\uB85C \uD3ED (m)"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "1",
    step: "0.5",
    value: massingRoadOther[side],
    onChange: e => setRoadOtherValue(side, e.target.value),
    className: "w-24 px-2 py-1.5 text-right text-xs font-bold text-slate-800 border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-fastfive-light"
  }))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, "\uC804\uBA74 \uAE38\uC774 (m)"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "1",
    step: "0.5",
    value: massingFront,
    onChange: e => setMassingValue(setMassingFront, 'fastfive_massing_front', e.target.value),
    className: "w-24 px-2 py-1.5 text-right text-xs font-bold text-slate-800 border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-fastfive-light"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-bold text-slate-500 mb-1"
  }, "\uCE35\uACE0 (m)"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "2",
    step: "0.1",
    value: massingFloorH,
    onChange: e => setMassingValue(setMassingFloorH, 'fastfive_massing_floorh', e.target.value),
    className: "w-20 px-2 py-1.5 text-right text-xs font-bold text-slate-800 border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-fastfive-light"
  })), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] text-slate-400 pb-2"
  }, "\uCE35\uBCC4 \uAE4A\uC774 = \uAC01 \uCE35 \uBC14\uB2E5\uBA74\uC801 \xF7 \uC804\uBA74 \uAE38\uC774 (2. \uCE35\uBCC4 \uD604\uD669 \uC2E4\uC2DC\uAC04 \uC5F0\uB3D9) \xB7 \uC7A5\uD45C\uC5D0\uB294 \uACE0\uC815 \uAC01\uB3C4(\uC218\uD3C9 35\xB0\xB7\uC559\uAC01 22\xB0, \uC815\uD22C\uC601) \uD55C \uCEF7\uC73C\uB85C \uB4E4\uC5B4\uAC11\uB2C8\uB2E4")), /*#__PURE__*/React.createElement("div", {
    className: 'flex flex-wrap items-center gap-2 mt-2' + (massingEnabled ? '' : ' hidden')
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-bold text-slate-500 mr-1"
  }, "\uB3C4\uB85C \uC811\uD55C \uBA74"), MASS_ROAD_PRESETS.map(p => {
    const on = p.sides.length === massingRoadSides.length && p.sides.every(s => massingRoadSides.indexOf(s) >= 0);
    return /*#__PURE__*/React.createElement("button", {
      key: p.key,
      type: "button",
      onClick: () => setRoadSides(p.sides),
      className: `px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-colors ${on ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`
    }, p.label);
  }), /*#__PURE__*/React.createElement("span", {
    className: "w-px h-4 bg-slate-200 mx-0.5"
  }), [['S', '전면'], ['N', '후면'], ['E', '우측'], ['W', '좌측']].map(([side, label]) => {
    const on = massingRoadSides.indexOf(side) >= 0;
    return /*#__PURE__*/React.createElement("label", {
      key: side,
      className: `inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border cursor-pointer select-none ${on ? 'text-fastfive-main bg-fastfive-bg border-fastfive-light/50' : 'text-slate-500 bg-white border-slate-200'}`
    }, /*#__PURE__*/React.createElement("input", {
      type: "checkbox",
      checked: on,
      onChange: () => toggleRoadSide(side),
      className: "w-3.5 h-3.5 accent-fastfive-main rounded cursor-pointer"
    }), /*#__PURE__*/React.createElement("span", null, label));
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-400"
  }, "on/off \u2014 \uB3C4\uB85C\uC5D0 \uC811\uD55C \uBA74\uB9CC \uB3C4\uB85C \uB760\uB97C \uADF8\uB9BD\uB2C8\uB2E4 (\uCD5C\uC18C 1\uBA74)")), /*#__PURE__*/React.createElement("div", {
    className: 'mt-3 flex flex-col lg:flex-row gap-3 items-start' + (massingEnabled ? '' : ' hidden')
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex-1 min-w-0 w-full"
  }, /*#__PURE__*/React.createElement(Mass3DView, {
    roadW: massingRoad,
    frontW: massingFront,
    area: m.buildingAreaSqm,
    floors: m.aboveCount,
    floorH: massingFloorH,
    floorList: currentAlt.floors,
    roadSides: massingRoadSides,
    roadWidths: massingRoadWidths
  }), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] text-slate-400 mt-1"
  }, "\uB4DC\uB798\uADF8\uB85C \uD68C\uC804 \xB7 \uD654\uBA74\uC740 \uC6D0\uADFC \uD22C\uC601, \uC7A5\uD45C\uC5D0\uB294 \uAC19\uC740 \uCD95\uCC99\uC758 \uC815\uD22C\uC601\uC73C\uB85C \uB2E4\uC2DC \uADF8\uB9BD\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("div", {
    className: "w-full lg:w-[218px] shrink-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600"
  }, /*#__PURE__*/React.createElement("div", {
    className: "font-bold text-slate-700 mb-1"
  }, "\uD604\uC7AC \uADDC\uBAA8"), /*#__PURE__*/React.createElement("div", null, "\uAC74\uBB3C ", formatNum2(massingFront), " \xD7 ", formatNum2(m.buildingAreaSqm / Math.max(1, massingFront)), "m"), /*#__PURE__*/React.createElement("div", null, "\uB192\uC774 ", formatNum2(m.aboveCount * massingFloorH), "m ", /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "(\uC9C0\uC0C1 ", m.aboveCount, "\uCE35 \xD7 ", formatNum2(massingFloorH), "m)")), /*#__PURE__*/React.createElement("div", null, "\uB3C4\uB85C ", formatNum2(massingRoad), "m \uB300\uBE44 ", /*#__PURE__*/React.createElement("b", {
    className: "text-fastfive-main"
  }, formatNum2(m.aboveCount * massingFloorH / Math.max(1, massingRoad)), "\uBC30")), /*#__PURE__*/React.createElement("div", null, "\uB3C4\uB85C \uC811\uD55C \uBA74 ", /*#__PURE__*/React.createElement("b", {
    className: "text-fastfive-main"
  }, massingRoadSides.map(s => `${MASS_ROAD_SIDE_NAMES[s]} ${formatNum2(massingRoadWidths[s])}m`).join(' · ')), " (", massingRoadSides.length, "\uBA74)"))))), (dashPart === 'compare' || dashPart === 'all') && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("section", {
    className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
  }, altsWithMetrics.map(altItem => {
    const isSelected = altItem.id === currentAlt.id;
    const am = altItem.metrics;
    return /*#__PURE__*/React.createElement("div", {
      key: altItem.id,
      onClick: () => setSelectedAltId(altItem.id),
      className: `p-4 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between ${isSelected ? 'bg-white border-fastfive-main shadow-md ring-2 ring-fastfive-main/15' : altItem.enabled ? 'bg-white border-slate-200 hover:border-fastfive-light/60' : 'bg-slate-100/80 border-slate-200 opacity-65 hover:opacity-90'}`
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between gap-2 mb-2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-1.5"
    }, /*#__PURE__*/React.createElement("span", {
      className: `px-2.5 py-0.5 rounded-md text-xs font-black tracking-wide ${isSelected ? 'bg-fastfive-main text-white' : altItem.enabled ? 'bg-fastfive-bg text-fastfive-main' : 'bg-slate-200 text-slate-500'}`
    }, altItem.code), altItem.usePurchase && /*#__PURE__*/React.createElement("span", {
      className: "px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800"
    }, "\uB9E4\uC785\uD3EC\uD568")), /*#__PURE__*/React.createElement(ToggleSwitch, {
      size: "sm",
      checked: altItem.enabled,
      onChange: val => toggleAltEnabled(altItem.id, val)
    })), /*#__PURE__*/React.createElement("div", {
      className: "mb-3"
    }, /*#__PURE__*/React.createElement("input", {
      type: "text",
      value: altItem.title,
      onClick: e => e.stopPropagation(),
      onChange: e => updateAlt(altItem.id, {
        title: e.target.value
      }),
      className: `w-full text-[13.5px] font-extrabold truncate bg-transparent border-b border-dashed border-slate-300 focus:border-fastfive-main focus:outline-none transition-colors pb-0.5 ${isSelected ? 'text-slate-900' : 'text-slate-700'}`,
      placeholder: "\uB300\uC548 \uBA85\uCE6D (\uC9C1\uC811 \uC785\uB825)",
      title: "\uD074\uB9AD\uD558\uC5EC \uB300\uC548 \uBA85\uCE6D \uC218\uC815"
    }))), /*#__PURE__*/React.createElement("div", {
      className: "pt-2.5 border-t border-slate-100 space-y-1 text-[11px] tabular-nums"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between text-slate-500"
    }, /*#__PURE__*/React.createElement("span", null, "\uC0AC\uC5C5\uAE30\uAC04 / \uC5F0\uBA74\uC801"), /*#__PURE__*/React.createElement("span", {
      className: "font-bold text-slate-800"
    }, am.totalPeriodMonths, "\uAC1C\uC6D4 / ", formatNum2(am.totalGrossAreaPyung), "\uD3C9")), /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between text-slate-500"
    }, /*#__PURE__*/React.createElement("span", null, "\uCD1D \uB300\uCD9C\uAE08"), /*#__PURE__*/React.createElement("span", {
      className: "font-bold text-slate-800"
    }, formatMoneyEuk(am.totalLoanAmount))), /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between text-fastfive-main"
    }, /*#__PURE__*/React.createElement("span", null, "\uC608\uC0C1 \uB9E4\uAC01\uAC00 (", formatNum2(am.primaryScenario.yieldRate), "%)"), /*#__PURE__*/React.createElement("span", {
      className: "font-black"
    }, formatMoneyEuk(am.primaryScenario.salePrice)))));
  })), /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "columns",
    size: 18,
    className: "text-fastfive-main"
  }), " \uB300\uC548\uBCC4(ALT) \uC0AC\uC5C5\uC131 \uC885\uD569 \uBE44\uAD50 \uC7A5\uD45C (\uC81C\uC548\uC11C 02p \uBC18\uC601)"), /*#__PURE__*/React.createElement("span", {
    className: "text-xs text-slate-400"
  }, "ON\uC73C\uB85C \uC124\uC815\uB41C \uB300\uC548\uB9CC \uC790\uB3D9 \uBE44\uAD50 \uBC0F \uC81C\uC548\uC11C \uCD9C\uB825\uB429\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-1 xl:grid-cols-12 gap-6 items-center"
  }, /*#__PURE__*/React.createElement("div", {
    className: "xl:col-span-8 overflow-x-auto"
  }, /*#__PURE__*/React.createElement("table", {
    className: "w-full text-xs border-collapse tabular-nums"
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", {
    className: "bg-fastfive-main text-white"
  }, /*#__PURE__*/React.createElement("th", {
    className: "p-2.5 text-left border border-fastfive-main w-[26%]"
  }, "\uBE44\uAD50 \uD56D\uBAA9"), enabledAlts.map(a => /*#__PURE__*/React.createElement("th", {
    key: a.id,
    className: "p-2.5 text-right border border-fastfive-main"
  }, /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] text-emerald-200 font-bold"
  }, a.code), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] font-extrabold"
  }, a.title))))), /*#__PURE__*/React.createElement("tbody", {
    className: "divide-y divide-slate-200"
  }, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "\uC804\uCCB4 \uC0AC\uC5C5\uAE30\uAC04"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right font-bold text-slate-900"
  }, "\uCD1D ", a.metrics.totalPeriodMonths, "\uAC1C\uC6D4", /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] font-normal text-slate-500"
  }, "(\uC124\uACC4", a.metrics.periodDesign, "[\uCCA0\uAC70", a.metrics.periodDemolition, "\uBCD1\uD589]\xB7\uAC74\uCD95", a.metrics.periodConstruction, "\xB7\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC", a.metrics.periodInterior, ")")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "\uAC74\uCD95 \uADDC\uBAA8 (\uCE35\uC218)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right font-bold text-slate-900"
  }, "\uC9C0\uC0C1 ", a.metrics.aboveCount, "\uCE35 / \uC9C0\uD558 ", a.metrics.belowCount, "\uCE35", /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] font-normal text-slate-500"
  }, "\uC804\uCCB4 ", a.metrics.aboveCount + a.metrics.belowCount, "\uAC1C\uCE35")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "\uAC74\uD3D0\uC728 / \uC6A9\uC801\uB960", /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] font-normal text-slate-500"
  }, "(\uBC95\uC815 ", formatNum2(legalBcr), "% / ", formatNum2(legalFar), "%)")), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right font-semibold"
  }, formatNum2(a.metrics.bcr), "% / ", /*#__PURE__*/React.createElement("span", {
    className: "text-fastfive-main"
  }, formatNum2(a.metrics.far), "%")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "\uCD1D \uC5F0\uBA74\uC801 / \uC804\uC6A9\uBA74\uC801"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right"
  }, "\uC5F0 ", formatNum2(a.metrics.totalGrossAreaPyung), "\uD3C9 / ", /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-slate-900"
  }, "\uC804\uC6A9 ", formatNum2(a.metrics.totalExclusiveAreaPyung), "\uD3C9")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "\uACF5\uC0AC\uBE44 \uD569\uACC4 (\uAC74\uCD95+\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right font-bold text-fastfive-main"
  }, formatMoneyEuk(a.metrics.pureConstructionCost), /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] text-slate-500 font-normal"
  }, "(\uC5F0\uBA74\uC801 ", formatNum(a.metrics.units.pureConstruction), "\uC6D0/\uD3C9)")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "\uCD1D \uC0AC\uC5C5\uBE44 \uD569\uACC4 (\uC804\uCCB4)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right font-bold text-slate-900"
  }, formatMoneyEuk(a.metrics.totalProjectCost), a.usePurchase && /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] text-amber-700 font-semibold"
  }, "(\uB9E4\uC785\uAC00 ", formatMoneyEuk(a.purchasePrice), " \uD3EC\uD568)"), /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] text-slate-500 font-normal"
  }, "(\uC5F0\uBA74\uC801 ", formatNum(a.metrics.units.total), "\uC6D0/\uD3C9)")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right font-extrabold text-fastfive-main"
  }, "[", formatMoneyEuk(a.metrics.totalLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(a.metrics.totalMonthlyInterest)), "]", /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] font-semibold text-slate-500"
  }, "\uAE30\uC131\uC548\uBD84 \uAE30\uAC04\uC774\uC790 ", formatMoneyEuk(a.metrics.totalPeriodInterest))))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "[\uAC01 \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right text-[11px]"
  }, /*#__PURE__*/React.createElement("div", null, "\uB9E4\uC785: [", formatMoneyEuk(a.metrics.purchaseLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(a.metrics.purchaseMonthlyInterest)), "]"), /*#__PURE__*/React.createElement("div", {
    className: "mt-0.5"
  }, "\uACF5\uC0AC: [", formatMoneyEuk(a.metrics.constructionLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(a.metrics.constructionFullMonthlyInterest)), "]")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "\uBAA9\uD45C \uC784\uB300\uC218\uC775 (\uB300\uD45C\uC548)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right font-bold text-slate-800"
  }, "\uC6D4 ", formatMoneyEuk(a.metrics.primaryScenario.monthly), /*#__PURE__*/React.createElement("span", {
    className: "block text-[10px] text-slate-500 font-normal"
  }, "(\uC5F0 ", formatMoneyEuk(a.metrics.primaryScenario.annual), " \xB7 ", a.metrics.primaryScenario.shortLabel, ")")))), /*#__PURE__*/React.createElement("tr", {
    className: "bg-fastfive-bg font-bold text-fastfive-main"
  }, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5"
  }, "\uCD1D\uC0AC\uC5C5\uBE44 \uB300\uBE44 \uC218\uC775\uB960"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right text-sm font-black"
  }, formatNum2(a.metrics.primaryScenario.yieldRate), "%"))), /*#__PURE__*/React.createElement("tr", {
    className: "bg-fastfive-bg font-bold text-fastfive-main"
  }, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5"
  }, "\uC608\uC0C1 \uB9E4\uAC01\uAC00 (Exit Value)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "p-2.5 text-right text-sm font-black"
  }, formatMoneyEuk(a.metrics.primaryScenario.salePrice)))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-2.5 font-bold bg-slate-50 text-slate-700"
  }, "\uC608\uC0C1 \uAC1C\uBC1C\uC774\uC775 (\uB9E4\uAC01\uAC00-\uC0AC\uC5C5\uBE44)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: `p-2.5 text-right font-extrabold ${a.metrics.primaryScenario.devProfit >= 0 ? 'text-fastfive-main' : 'text-rose-600'}`
  }, formatMoneyEuk(a.metrics.primaryScenario.devProfit))))))), /*#__PURE__*/React.createElement("div", {
    className: "xl:col-span-4 bg-slate-50 p-4 rounded-xl border border-slate-200/80"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-xs font-bold text-slate-700 mb-2"
  }, "\uB300\uC548\uBCC4 \uCD1D\uC0AC\uC5C5\uBE44 vs \uC608\uC0C1 \uB9E4\uAC01\uAC00 (\uC5B5\uC6D0)"), /*#__PURE__*/React.createElement("div", {
    className: "h-56 w-full"
  }, BarChart && /*#__PURE__*/React.createElement(ResponsiveContainer, {
    width: "100%",
    height: "100%"
  }, /*#__PURE__*/React.createElement(BarChart, {
    data: altComparisonChartData,
    margin: {
      top: 10,
      right: 15,
      left: 0,
      bottom: 5
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    vertical: false
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "name",
    tick: {
      fontSize: 11,
      fontWeight: 'bold'
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    tickFormatter: v => `${v}억`,
    tick: {
      fontSize: 10
    }
  }), /*#__PURE__*/React.createElement(Tooltip, {
    formatter: (val, name) => [`${formatNum2(val)} 억원`, name]
  }), /*#__PURE__*/React.createElement(Legend, {
    wrapperStyle: {
      fontSize: '11px'
    }
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "totalCostEuk",
    name: "\uCD1D \uC0AC\uC5C5\uBE44 (\uC5B5)",
    fill: "#94A3B8",
    radius: [4, 4, 0, 0]
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "salePriceEuk",
    name: "\uC608\uC0C1 \uB9E4\uAC01\uAC00 (\uC5B5)",
    fill: "#10543D",
    radius: [4, 4, 0, 0]
  })))))))), (dashPart === 'arch' || dashPart === 'floor' || dashPart === 'cost' || dashPart === 'rev' || dashPart === 'all') && /*#__PURE__*/React.createElement("div", {
    className: "bg-fastfive-main text-white p-5 rounded-2xl shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex-1 flex flex-col sm:flex-row sm:items-center gap-3"
  }, /*#__PURE__*/React.createElement("span", {
    className: "inline-block px-3 py-1 bg-white text-fastfive-main rounded-lg text-sm font-black shrink-0 w-fit"
  }, currentAlt.code, " \uC0C1\uC138 \uD3B8\uC9D1"), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: currentAlt.title,
    onChange: e => updateAlt(currentAlt.id, {
      title: e.target.value
    }),
    className: "bg-white/10 text-white placeholder-white/60 border border-white/25 rounded-lg px-3 py-1.5 text-base font-bold focus:outline-none focus:bg-white/20 w-full max-w-md",
    placeholder: "\uB300\uC548 \uBA85\uCE6D \uAE30\uC7AC (\uC608: \uC2E0\uCD95 \uAC1C\uBC1C\uC548)"
  })), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center gap-2 text-xs"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-emerald-200 font-semibold mr-1"
  }, "\uB2E4\uB978 \uB300\uC548 \uBCF5\uC0AC:"), alts.filter(a => a.id !== currentAlt.id).map(other => /*#__PURE__*/React.createElement("button", {
    key: other.id,
    type: "button",
    onClick: () => {
      if (confirm(`${other.code}(${other.title})의 층별현황·사업비·수익 데이터를 ${currentAlt.code}에 덮어쓰시겠습니까?`)) copyFromAlt(other.id, currentAlt.id);
    },
    className: "px-2.5 py-1.5 bg-white/15 hover:bg-white/25 text-white font-bold rounded-lg transition-colors"
  }, other.code, " \uBD88\uB7EC\uC624\uAE30")))), (dashPart === 'arch' || dashPart === 'all') && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "building-2",
    size: 18,
    className: "text-fastfive-main"
  }), " 1. [", currentAlt.code, "] \uAC74\uCD95\uADDC\uBAA8 \uBC0F \uC124\uBE44 \uAC1C\uC694"), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uAC74\uCD95\uBA74\uC801 (\u33A1 / \uC57D ", formatNum2(m.buildingAreaPyung), "\uD3C9)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.buildingAreaSqm,
    onChange: v => updateAlt(currentAlt.id, {
      buildingAreaSqm: v
    }),
    isFloat: true,
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-slate-900 focus:ring-2 focus:ring-fastfive-light focus:outline-none"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uAC74\uD3D0\uC728 / \uC6A9\uC801\uB960 (\uBC95\uC815 ", formatNum2(legalBcr), "% / ", formatNum2(legalFar), "%)"), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: `${formatNum2(m.bcr)}% / ${formatNum2(m.far)}%`,
    readOnly: true,
    className: `w-full px-3 py-2 border rounded-lg text-sm font-extrabold cursor-not-allowed outline-none tabular-nums ${legalBcr > 0 && m.bcr > legalBcr || legalFar > 0 && m.far > legalFar ? 'bg-rose-50 border-rose-300 text-rose-600' : 'bg-fastfive-bg border-fastfive-light/30 text-fastfive-main'}`
  }))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3 pt-1"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uC8FC\uCC28\uB300\uC218 (\uACC4\uD68D / \uBC95\uC815)"), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-1"
  }, /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.parkingPlanned,
    onChange: v => updateAlt(currentAlt.id, {
      parkingPlanned: v
    }),
    className: "w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-center"
  }), /*#__PURE__*/React.createElement("span", null, "/"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.parkingLegal,
    onChange: v => updateAlt(currentAlt.id, {
      parkingLegal: v
    }),
    className: "w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-center"
  }))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uC2B9\uAC15\uAE30 \uB300\uC218"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.elevatorCount,
    onChange: v => updateAlt(currentAlt.id, {
      elevatorCount: v
    }),
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
  })))), /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "calendar-clock",
    size: 18,
    className: "text-fastfive-main"
  }), " 1-2. [", currentAlt.code, "] \uC0AC\uC5C5\uAE30\uAC04 \uACC4\uD68D (\uAC1C\uC6D4)"), /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-extrabold text-fastfive-main bg-fastfive-bg px-3 py-1 rounded-lg tabular-nums"
  }, "\uC804\uCCB4 \uD569\uC0B0: ", m.totalPeriodMonths, "\uAC1C\uC6D4")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-500 mb-1"
  }, "\uCCA0\uAC70 (\uAC1C\uC6D4 \xB7 \uC124\uACC4 \uBCD1\uD589/\uD569\uC0B0\uC81C\uC678)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.periodDemolition,
    onChange: v => updateAlt(currentAlt.id, {
      periodDemolition: v
    }),
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-right font-semibold text-slate-600"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uC124\uACC4 (\uAC1C\uC6D4)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.periodDesign,
    onChange: v => updateAlt(currentAlt.id, {
      periodDesign: v
    }),
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-right font-bold"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uAC74\uCD95\uACF5\uC0AC (\uAC1C\uC6D4 \xB7 \uAE30\uC131\uC548\uBD84 \uAE30\uC900)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.periodConstruction,
    onChange: v => updateAlt(currentAlt.id, {
      periodConstruction: v
    }),
    className: "w-full px-3 py-2 bg-fastfive-bg/40 border border-fastfive-light/40 rounded-lg text-sm text-right font-bold text-fastfive-main"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC (\uAC1C\uC6D4)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.periodInterior,
    onChange: v => updateAlt(currentAlt.id, {
      periodInterior: v
    }),
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-right font-bold"
  }))), /*#__PURE__*/React.createElement("div", {
    className: "bg-slate-800 text-white px-4 py-2.5 rounded-xl flex justify-between items-center text-xs tabular-nums"
  }, /*#__PURE__*/React.createElement("span", {
    className: "font-semibold text-slate-300"
  }, "\uC804\uCCB4 \uC0AC\uC5C5\uAE30\uAC04 \uD569\uACC4 ", /*#__PURE__*/React.createElement("span", {
    className: "text-[10.5px] text-slate-400 font-normal"
  }, "(\uC124\uACC4+\uAC74\uCD95+\uC778\uD14C\uB9AC\uC5B4)")), /*#__PURE__*/React.createElement("span", {
    className: "font-black text-sm text-emerald-300"
  }, m.totalPeriodMonths, " \uAC1C\uC6D4 (\uC57D ", (m.totalPeriodMonths / 12).toFixed(1), "\uB144)")))), (dashPart === 'floor' || dashPart === 'all') && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "layers",
    size: 18,
    className: "text-fastfive-main"
  }), " 2. [", currentAlt.code, "] \uCE35\uBCC4 \uD604\uD669"), /*#__PURE__*/React.createElement("button", {
    onClick: addFloorToCurrent,
    className: "text-xs px-3 py-1.5 bg-fastfive-bg text-fastfive-main font-bold rounded-lg hover:bg-fastfive-main/15 transition-colors"
  }, "+ \uCE35 \uCD94\uAC00")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-1 sm:grid-cols-3 gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "rounded-xl border border-fastfive-light/40 bg-fastfive-bg/50 px-3 py-2.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] font-bold text-slate-500"
  }, "\uAC74\uCD95 \uADDC\uBAA8 (\uC804\uCCB4 \uCE35\uC218)"), /*#__PURE__*/React.createElement("div", {
    className: "text-sm font-extrabold text-fastfive-main tabular-nums"
  }, "\uC9C0\uD558 ", m.belowCount, "\uCE35 / \uC9C0\uC0C1 ", m.aboveCount, "\uCE35"), /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500 tabular-nums"
  }, "\uC804\uCCB4 ", m.aboveCount + m.belowCount, "\uAC1C\uCE35")), /*#__PURE__*/React.createElement("div", {
    className: "rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] font-bold text-slate-500"
  }, "\uC5F0\uBA74\uC801 \uD569\uACC4"), /*#__PURE__*/React.createElement("div", {
    className: "text-sm font-extrabold text-slate-900 tabular-nums"
  }, formatNum2(m.totalGrossAreaSqm), "\u33A1"), /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500 tabular-nums"
  }, formatNum2(m.totalGrossAreaPyung), "\uD3C9")), /*#__PURE__*/React.createElement("div", {
    className: "rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] font-bold text-slate-500"
  }, "\uC804\uC6A9\uBA74\uC801 \uD569\uACC4 \xB7 \uC804\uC6A9\uB960"), /*#__PURE__*/React.createElement("div", {
    className: "text-sm font-extrabold text-slate-900 tabular-nums"
  }, formatNum2(m.totalExclusiveAreaSqm), "\u33A1"), /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500 tabular-nums"
  }, formatNum2(m.totalExclusiveAreaPyung), "\uD3C9 \xB7 \uC804\uC6A9\uB960 ", formatNum2(m.exclusiveRatio), "%"))), /*#__PURE__*/React.createElement("div", {
    className: "space-y-3 max-h-[420px] overflow-y-auto pr-1"
  }, currentAlt.floors.map(floor => /*#__PURE__*/React.createElement("div", {
    key: floor.id,
    className: `p-3 rounded-xl border space-y-2 transition-colors ${floor.isAboveGround && floor.excludeFromFar ? 'bg-amber-50/60 border-amber-300/80' : 'bg-slate-50 border-slate-200/80'}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-1.5 flex-wrap"
  }, /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: floor.name,
    onChange: e => updateCurrentFloor(floor.id, 'name', e.target.value),
    onBlur: handleSortCurrentFloors,
    className: "w-20 px-2 py-1 bg-white border border-slate-200 rounded text-xs font-bold"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => updateCurrentFloor(floor.id, 'isAboveGround', !floor.isAboveGround),
    className: `px-2 py-0.5 text-[10px] rounded font-bold ${floor.isAboveGround ? 'bg-fastfive-main/10 text-fastfive-main' : 'bg-slate-200 text-slate-600'}`
  }, floor.isAboveGround ? '지상' : '지하'), floor.isAboveGround && /*#__PURE__*/React.createElement("label", {
    className: "inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-white px-2 py-0.5 rounded border border-amber-200 cursor-pointer select-none"
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: !!floor.excludeFromFar,
    onChange: e => updateCurrentFloor(floor.id, 'excludeFromFar', e.target.checked),
    className: "w-3.5 h-3.5 accent-fastfive-main rounded cursor-pointer"
  }), /*#__PURE__*/React.createElement("span", null, "\uC6A9\uC801\uB960 \uC81C\uC678"))), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-1.5 shrink-0"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => duplicateFloorInCurrent(floor.id),
    title: "\uC774 \uCE35\uC758 \uBA74\uC801\xB7\uC6A9\uB3C4 \uADF8\uB300\uB85C \uC0C8 \uCE35 \uBCF5\uC0AC \uCD94\uAC00",
    className: "inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-fastfive-main bg-white border border-fastfive-main/30 rounded hover:bg-fastfive-bg transition-colors"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "copy",
    size: 11
  }), " \uBCF5\uC0AC"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => removeFloorFromCurrent(floor.id),
    className: "text-xs text-red-400 hover:text-red-600 font-medium px-1"
  }, "\uC0AD\uC81C"))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2 text-xs"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "text-slate-500 text-[11px] block mb-0.5"
  }, "\uBC14\uB2E5\uBA74\uC801(\u33A1)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: floor.areaSqm,
    onChange: val => updateCurrentFloor(floor.id, 'areaSqm', val),
    isFloat: true,
    className: "w-full px-2 py-1 bg-white border border-slate-200 rounded text-right font-medium"
  }), /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] font-semibold text-slate-500 text-right mt-0.5 tabular-nums"
  }, "\uC57D ", /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-slate-700"
  }, formatNum2((Number(floor.areaSqm) || 0) * SQM_TO_PYUNG)), " \uD3C9")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "text-slate-500 text-[11px] block mb-0.5"
  }, "\uC804\uC6A9\uBA74\uC801(\u33A1)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: floor.exclusiveAreaSqm,
    onChange: val => updateCurrentFloor(floor.id, 'exclusiveAreaSqm', val),
    isFloat: true,
    className: "w-full px-2 py-1 bg-white border border-slate-200 rounded text-right font-medium"
  }), /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] font-semibold text-fastfive-main/80 text-right mt-0.5 tabular-nums"
  }, "\uC57D ", /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-fastfive-main"
  }, formatNum2((Number(floor.exclusiveAreaSqm) || 0) * SQM_TO_PYUNG)), " \uD3C9"))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2 text-xs pt-0.5"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "text-slate-500 text-[11px] block mb-0.5"
  }, "\uC6A9\uB3C4"), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: floor.usage || '',
    onChange: e => updateCurrentFloor(floor.id, 'usage', e.target.value),
    className: "w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px]",
    placeholder: "\uC608: \uADFC\uB9B0\uC0DD\uD65C\uC2DC\uC124"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "text-slate-500 text-[11px] block mb-0.5"
  }, "\uBE44\uACE0"), /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: floor.note || '',
    onChange: e => updateCurrentFloor(floor.id, 'note', e.target.value),
    className: "w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px]",
    placeholder: "\uD2B9\uC774\uC0AC\uD56D \uC785\uB825"
  })))))))), (dashPart === 'cost' || dashPart === 'all') && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "hammer",
    size: 18,
    className: "text-fastfive-main"
  }), " 3. [", currentAlt.code, "] \uC0AC\uC5C5\uBE44 \uBC0F \uC790\uAE08\uC870\uB2EC \uC0B0\uC815"), /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: `p-3.5 rounded-xl border-2 transition-all ${currentAlt.usePurchase ? 'border-fastfive-main bg-fastfive-main/5' : 'border-slate-200 bg-slate-100/70 opacity-75'}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2 mb-1.5"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: `text-xs font-extrabold ${currentAlt.usePurchase ? 'text-fastfive-main' : 'text-slate-600'}`
  }, "\uBD80\uB3D9\uC0B0 \uB9E4\uC785\uAC00 (\uD1A0\uC9C0 \xB7 \uAE30\uC874\uAC74\uBB3C \uB9E4\uC785\uBE44)"), /*#__PURE__*/React.createElement("span", {
    className: "block text-[10.5px] text-slate-500 mt-0.5 tabular-nums"
  }, currentAlt.usePurchase ? `ON: 총 사업비·매입대출에 반영 (대지 평당 ${formatNum(m.units.purchase)}원)` : 'OFF: 기존 보유 부지 가정 (매입가·매입대출 미반영)')), /*#__PURE__*/React.createElement(ToggleSwitch, {
    checked: !!currentAlt.usePurchase,
    onChange: v => updateAlt(currentAlt.id, {
      usePurchase: v
    })
  })), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.purchasePrice,
    onChange: v => updateAlt(currentAlt.id, {
      purchasePrice: v
    }),
    disabled: !currentAlt.usePurchase,
    className: `w-full px-3 py-2 border rounded-lg text-sm text-right font-bold ${currentAlt.usePurchase ? 'bg-white border-fastfive-main/40 text-fastfive-main' : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'}`
  })), /*#__PURE__*/React.createElement("div", {
    className: "p-3 rounded-xl bg-slate-50 border border-slate-200"
  }, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uAE30\uC874 \uAC74\uBB3C \uC9C0\uC0C1\uCE35 \uBA74\uC801 ", /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-normal text-slate-400"
  }, "\u2014 \uCCA0\uAC70\uBE44 \uC790\uB3D9 \uACC4\uC0B0 \uAE30\uC900 \xB7 \uC804 \uB300\uC548 \uACF5\uD1B5")), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center gap-2"
  }, /*#__PURE__*/React.createElement(NumberInput, {
    value: existingBldgAboveSqm,
    onChange: v => setExistingBldgAboveSqm(v),
    isFloat: true,
    className: "w-40 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-right tabular-nums"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-semibold text-slate-600 tabular-nums"
  }, "\u33A1 \xB7 ", formatNum2(existingBldgAboveSqm * SQM_TO_PYUNG), "\uD3C9"), /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-400"
  }, "\uD544\uC9C0 \uC8FC\uC18C \uC870\uD68C(\uAC74\uCD95\uBB3C\uB300\uC7A5) \uC2DC \uC790\uB3D9 \uC785\uB825 \xB7 \uD544\uC694\uD558\uBA74 \uC9C1\uC811 \uC218\uC815"))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uCCA0\uAC70\uBE44 ", /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-bold text-fastfive-main"
  }, "\uC790\uB3D9 \xB7 \uAE30\uC874 \uC9C0\uC0C1\uCE35 \uD3C9\uB2F9 65\uB9CC\uC6D0")), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.demolitionCost,
    onChange: v => setCostManual('demolition', 'demolitionCost', v),
    snapManwon: true,
    className: "w-full px-3 py-2 border rounded-lg text-sm text-right"
  }), /*#__PURE__*/React.createElement("div", {
    className: "mt-1 flex items-center gap-1.5 flex-wrap text-[10px] text-slate-500 tabular-nums"
  }, existingBldgAboveSqm > 0 ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", null, "\uAE30\uC874 \uC9C0\uC0C1\uCE35 ", formatNum2(existingBldgAboveSqm * SQM_TO_PYUNG), "\uD3C9 \xD7 65\uB9CC\uC6D0 = ", formatMoneyEuk(roundManwon(existingBldgAboveSqm * SQM_TO_PYUNG * COST_UNIT.demolition))), costAutoState.demolition === false ? /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => resetCostAuto('demolition', 'demolitionCost'),
    className: "px-1.5 py-0.5 text-[10px] font-bold text-fastfive-main border border-fastfive-light/60 rounded hover:bg-fastfive-bg"
  }, "\uC790\uB3D9\uAC12\uC73C\uB85C") : /*#__PURE__*/React.createElement("span", {
    className: "px-1.5 py-0.5 text-[10px] font-bold text-fastfive-main bg-fastfive-bg rounded"
  }, "\uC790\uB3D9")) : /*#__PURE__*/React.createElement("span", {
    className: "text-amber-700 font-semibold"
  }, "\uAE30\uC874 \uAC74\uBB3C \uC9C0\uC0C1\uCE35 \uBA74\uC801\uC744 \uC785\uB825\uD558\uBA74 \uC790\uB3D9 \uACC4\uC0B0\uB429\uB2C8\uB2E4 (65\uB9CC\uC6D0/\uD3C9)"))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uAE30\uD0C0 \uC608\uBE44\uBE44"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.otherCost,
    onChange: v => updateAlt(currentAlt.id, {
      otherCost: v
    }),
    className: "w-full px-3 py-2 border rounded-lg text-sm text-right"
  }))), /*#__PURE__*/React.createElement("div", {
    className: "p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-bold text-slate-600 mr-1"
  }, "\uC0AC\uC5C5 \uC720\uD615"), [['office', '공유오피스'], ['residence', '공유주거']].map(([k, label]) => /*#__PURE__*/React.createElement("button", {
    key: k,
    type: "button",
    onClick: () => updateAlt(currentAlt.id, {
      bizType: k
    }),
    className: `px-3 py-1 text-[11px] font-bold rounded-lg border transition-colors ${costBizType === k ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}`
  }, label)), /*#__PURE__*/React.createElement("span", {
    className: "text-[10.5px] text-slate-500"
  }, "\uACF5\uC720\uC624\uD53C\uC2A4 TI = \uC804\uC6A9\uBA74\uC801 \uD3C9\uB7C9 \xD7 350\uB9CC\uC6D0 \uC790\uB3D9 \xB7 \uACF5\uC720\uC8FC\uAC70 TI\uB294 \uBCC4\uB3C4 \uAE30\uC785")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uAC74\uCD95\uACF5\uC0AC\uBE44 ", /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-bold text-fastfive-main"
  }, "\uC790\uB3D9 \xB7 \uC5F0\uBA74\uC801 \uD3C9\uB2F9 950\uB9CC\uC6D0")), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.constructionCost,
    onChange: v => setCostManual('construction', 'constructionCost', v),
    snapManwon: true,
    className: "w-full px-3 py-2 border rounded-lg text-sm text-right"
  }), /*#__PURE__*/React.createElement("div", {
    className: "mt-1 flex items-center gap-1.5 flex-wrap text-[10px] text-slate-500 tabular-nums"
  }, /*#__PURE__*/React.createElement("span", null, "\uC5F0\uBA74\uC801 ", formatNum2(m.totalGrossAreaPyung), "\uD3C9 \xD7 950\uB9CC\uC6D0 = ", formatMoneyEuk(m.autoCostSuggestion.construction)), costAutoState.construction === false ? /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => resetCostAuto('construction', 'constructionCost'),
    className: "px-1.5 py-0.5 text-[10px] font-bold text-fastfive-main border border-fastfive-light/60 rounded hover:bg-fastfive-bg"
  }, "\uC790\uB3D9\uAC12\uC73C\uB85C") : /*#__PURE__*/React.createElement("span", {
    className: "px-1.5 py-0.5 text-[10px] font-bold text-fastfive-main bg-fastfive-bg rounded"
  }, "\uC790\uB3D9"))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "TI (\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC) ", /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-bold text-fastfive-main"
  }, costBizType === 'office' ? '자동 · 전용면적 평당 350만원' : '공유주거 · 별도 기입')), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.tiCost,
    onChange: v => setCostManual('ti', 'tiCost', v),
    snapManwon: true,
    className: "w-full px-3 py-2 border rounded-lg text-sm text-right"
  }), /*#__PURE__*/React.createElement("div", {
    className: "mt-1 flex items-center gap-1.5 flex-wrap text-[10px] text-slate-500 tabular-nums"
  }, costBizType === 'office' ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", null, "\uC804\uC6A9 ", formatNum2(m.totalExclusiveAreaPyung), "\uD3C9 \xD7 350\uB9CC\uC6D0 = ", formatMoneyEuk(m.autoCostSuggestion.ti)), costAutoState.ti === false ? /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => resetCostAuto('ti', 'tiCost'),
    className: "px-1.5 py-0.5 text-[10px] font-bold text-fastfive-main border border-fastfive-light/60 rounded hover:bg-fastfive-bg"
  }, "\uC790\uB3D9\uAC12\uC73C\uB85C") : /*#__PURE__*/React.createElement("span", {
    className: "px-1.5 py-0.5 text-[10px] font-bold text-fastfive-main bg-fastfive-bg rounded"
  }, "\uC790\uB3D9")) : /*#__PURE__*/React.createElement("span", {
    className: "text-amber-800 font-semibold"
  }, "\uACF5\uC720\uC8FC\uAC70 \u2014 \uBCC4\uB3C4 \uAE30\uC785 (\uC790\uB3D9 \uACC4\uC0B0 \uC5C6\uC74C)")))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-1"
  }, "\uCEE8\uC124\uD305\uBE44 \uCD1D\uC561 (\uC124\uACC4, \uAC10\uB9AC, PM \uB4F1) ", /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-bold text-fastfive-main"
  }, "\uC790\uB3D9 \xB7 \uC5F0\uBA74\uC801 \uD3C9\uB2F9 45\uB9CC\uC6D0")), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.consultingCost,
    onChange: v => setCostManual('consulting', 'consultingCost', v),
    snapManwon: true,
    className: "w-full px-3 py-2 border rounded-lg text-sm text-right"
  }), /*#__PURE__*/React.createElement("div", {
    className: "mt-1 flex items-center gap-1.5 flex-wrap text-[10px] text-slate-500 tabular-nums"
  }, /*#__PURE__*/React.createElement("span", null, "\uC5F0\uBA74\uC801 ", formatNum2(m.totalGrossAreaPyung), "\uD3C9 \xD7 45\uB9CC\uC6D0 = ", formatMoneyEuk(m.autoCostSuggestion.consulting)), costAutoState.consulting === false ? /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => resetCostAuto('consulting', 'consultingCost'),
    className: "px-1.5 py-0.5 text-[10px] font-bold text-fastfive-main border border-fastfive-light/60 rounded hover:bg-fastfive-bg"
  }, "\uC790\uB3D9\uAC12\uC73C\uB85C") : /*#__PURE__*/React.createElement("span", {
    className: "px-1.5 py-0.5 text-[10px] font-bold text-fastfive-main bg-fastfive-bg rounded"
  }, "\uC790\uB3D9"))), /*#__PURE__*/React.createElement("div", {
    className: "mt-5 pt-4 border-t border-slate-200 space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("label", {
    className: "block text-sm font-bold text-fastfive-main"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "landmark",
    size: 16,
    className: "inline mr-1"
  }), " \uC790\uAE08 \uC870\uB2EC (\uB9E4\uC785\uB300\uCD9C \xB7 \uACF5\uC0AC\uBE44\uB300\uCD9C) \uACC4\uD68D"), /*#__PURE__*/React.createElement("span", {
    className: "inline-flex items-center gap-1.5 shrink-0"
  }, /*#__PURE__*/React.createElement("span", {
    className: `text-[11px] font-bold ${currentAlt.useLoan !== false ? 'text-fastfive-main' : 'text-slate-500'}`
  }, "\uB300\uCD9C \uC0AC\uC6A9"), /*#__PURE__*/React.createElement(ToggleSwitch, {
    size: "sm",
    checked: currentAlt.useLoan !== false,
    onChange: v => updateAlt(currentAlt.id, {
      useLoan: v
    })
  }))), currentAlt.useLoan === false && /*#__PURE__*/React.createElement("div", {
    className: "p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600 leading-relaxed"
  }, "\uB300\uCD9C \uC5C6\uC74C(\uC804\uC561 \uC790\uAE30\uC790\uAE08)\uC73C\uB85C \uACC4\uC0B0\uD569\uB2C8\uB2E4 \u2014 \uB9E4\uC785\xB7\uACF5\uC0AC\uBE44 \uB300\uCD9C\uAE08\uC561\uACFC \uC774\uC790\uB294 0\uC6D0\uC73C\uB85C \uBC18\uC601\uB418\uACE0, \uC81C\uC548\uC11C \uC7A5\uD45C\uC5D0\uB3C4 \"\uB300\uCD9C \uC5C6\uC74C\"\uC73C\uB85C \uD45C\uC2DC\uB429\uB2C8\uB2E4. \uB2E4\uC2DC \uCF1C\uBA74 \uC785\uB825\uD574 \uB454 \uD55C\uB3C4\xB7\uAE08\uB9AC\uB85C \uBCF5\uC6D0\uB429\uB2C8\uB2E4."), currentAlt.useLoan !== false && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: `p-3 rounded-xl border ${currentAlt.usePurchase ? 'bg-slate-50 border-slate-200' : 'bg-slate-100/70 border-slate-200 opacity-65'}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-xs font-extrabold text-slate-800 mb-2 flex justify-between items-center"
  }, /*#__PURE__*/React.createElement("span", null, "\u2460 \uB9E4\uC785\uAE08\uC561 \uB300\uBE44 \uB300\uCD9C"), /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-500"
  }, currentAlt.usePurchase ? '매입가 기준' : '매입가 OFF')), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2.5 mb-2"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-semibold text-slate-600 mb-1"
  }, "\uB9E4\uC785 \uB300\uCD9C\uBE44\uC728 (%)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.purchaseLoanRatio,
    onChange: v => updateAlt(currentAlt.id, {
      purchaseLoanRatio: v
    }),
    isFloat: true,
    disabled: !currentAlt.usePurchase,
    className: "w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-right font-bold"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-semibold text-slate-600 mb-1"
  }, "\uB9E4\uC785 \uB300\uCD9C\uAE08\uB9AC (%)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.purchaseInterestRate,
    onChange: v => updateAlt(currentAlt.id, {
      purchaseInterestRate: v
    }),
    isFloat: true,
    disabled: !currentAlt.usePurchase,
    className: "w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-right font-bold"
  }))), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] flex justify-between items-center pt-1.5 border-t border-slate-200/80 tabular-nums"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-slate-600 font-semibold"
  }, "[\uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), /*#__PURE__*/React.createElement("span", {
    className: "font-extrabold text-slate-900"
  }, "[", formatMoneyEuk(m.purchaseLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(m.purchaseMonthlyInterest)), "]"))), /*#__PURE__*/React.createElement("div", {
    className: "p-3 rounded-xl border border-fastfive-light/40 bg-fastfive-bg/35 space-y-2.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-extrabold text-fastfive-main block"
  }, "\u2461 \uACF5\uC0AC\uBE44 \uB300\uCD9C (\uAE30\uC131\uACE0 \uC548\uBD84 \uC6D4 \uC774\uC790)"), /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-500 tabular-nums"
  }, "\uAC74\uCD95\uACF5\uC0AC\uAE30\uAC04 ", m.periodConstruction, "\uAC1C\uC6D4 \uAE30\uC900 \uADE0\uB4F1 \uAE30\uC131 \uC778\uCD9C \uC774\uC790 \uACC4\uC0B0")), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10.5px] font-bold text-slate-700"
  }, "\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC \uD3EC\uD568"), /*#__PURE__*/React.createElement(ToggleSwitch, {
    size: "sm",
    checked: !!currentAlt.includeTiInConstructionLoan,
    onChange: v => updateAlt(currentAlt.id, {
      includeTiInConstructionLoan: v
    })
  }))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2.5"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-semibold text-slate-600 mb-1"
  }, "\uACF5\uC0AC\uBE44 \uB300\uCD9C\uBE44\uC728 (%)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.constructionLoanRatio,
    onChange: v => updateAlt(currentAlt.id, {
      constructionLoanRatio: v
    }),
    isFloat: true,
    className: "w-full px-2.5 py-1.5 bg-white border border-fastfive-light/40 rounded-lg text-xs text-right font-bold"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-[11px] font-semibold text-slate-600 mb-1"
  }, "\uACF5\uC0AC\uBE44 \uB300\uCD9C\uAE08\uB9AC (%)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.constructionInterestRate,
    onChange: v => updateAlt(currentAlt.id, {
      constructionInterestRate: v
    }),
    isFloat: true,
    className: "w-full px-2.5 py-1.5 bg-white border border-fastfive-light/40 rounded-lg text-xs text-right font-bold"
  }))), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] space-y-1 pt-1.5 border-t border-fastfive-light/25 tabular-nums"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex justify-between items-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-slate-600 font-semibold"
  }, "[\uACF5\uC0AC\uBE44 \uB300\uCD9C\uAE08, \uC6D4 \uC774\uC790]"), /*#__PURE__*/React.createElement("span", {
    className: "font-extrabold text-slate-900"
  }, "[", formatMoneyEuk(m.constructionLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(m.constructionFullMonthlyInterest)), "]")), /*#__PURE__*/React.createElement("div", {
    className: "flex justify-between items-center text-fastfive-main"
  }, /*#__PURE__*/React.createElement("span", {
    className: "font-bold"
  }, "\uAE30\uC131\uACE0 \uC548\uBD84 \uAE30\uAC04\uC774\uC790 (", m.periodConstruction, "\uAC1C\uC6D4)"), /*#__PURE__*/React.createElement("span", {
    className: "font-black text-rose-600"
  }, formatMoneyEuk(m.constructionPeriodInterest))))), /*#__PURE__*/React.createElement("div", {
    className: "bg-slate-800 text-white p-3.5 rounded-xl space-y-1.5 text-xs tabular-nums"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex justify-between items-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-emerald-300"
  }, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), /*#__PURE__*/React.createElement("span", {
    className: "font-black text-sm"
  }, "[", formatMoneyEuk(m.totalLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-400"
  }, formatMoneyEuk(m.totalMonthlyInterest)), "]")), /*#__PURE__*/React.createElement("div", {
    className: "flex justify-between items-center text-[11px] text-slate-300 pt-1 border-t border-slate-700"
  }, /*#__PURE__*/React.createElement("span", null, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uAE30\uC131\uBC18\uC601 \uAE30\uAC04\uC774\uC790]"), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-rose-300"
  }, "[", formatMoneyEuk(m.totalLoanAmount), ", ", formatMoneyEuk(m.totalPeriodInterest), "]"))))))), /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "wallet",
    size: 18,
    className: "text-fastfive-main"
  }), " [", currentAlt.code, "] \uB300\uCD9C \uAD6C\uBD84\uBCC4 \uC694\uC57D \uBC0F \uACF5\uC0AC\uBE44 \uAE30\uC131\uACE0 \uC548\uBD84 \uC6D4 \uC774\uC790"), /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-bold text-fastfive-main bg-fastfive-bg px-3 py-1 rounded-lg tabular-nums"
  }, m.loanEnabled === false ? '대출 없음 (전액 자기자금)' : /*#__PURE__*/React.createElement(React.Fragment, null, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]: [", formatMoneyEuk(m.totalLoanAmount), ", ", formatMoneyEuk(m.totalMonthlyInterest), "]"))), m.loanEnabled === false ? /*#__PURE__*/React.createElement("div", {
    className: "p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600"
  }, "\uB300\uCD9C \uC5C6\uC74C(\uC804\uC561 \uC790\uAE30\uC790\uAE08) \u2014 \uB300\uCD9C\uAE08\uC561\xB7\uC774\uC790 \uC5C6\uC74C.") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-1 md:grid-cols-2 gap-3 text-xs tabular-nums"
  }, /*#__PURE__*/React.createElement("div", {
    className: "p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "font-extrabold text-slate-800"
  }, "\uB9E4\uC785\uAE08\uC561 \uB300\uBE44 \uB300\uCD9C"), /*#__PURE__*/React.createElement("div", {
    className: "font-black text-sm text-slate-900"
  }, "[", formatMoneyEuk(m.purchaseLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(m.purchaseMonthlyInterest), "/\uC6D4"), "]"), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500"
  }, "LTV ", formatNum2(currentAlt.purchaseLoanRatio), "% \xB7 \uAE08\uB9AC ", formatNum2(currentAlt.purchaseInterestRate), "% (\uAE30\uAC04\uC774\uC790 ", formatMoneyEuk(m.purchasePeriodInterest), ")")), /*#__PURE__*/React.createElement("div", {
    className: "p-3.5 rounded-xl bg-fastfive-bg/60 border border-fastfive-light/30 space-y-1.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "font-extrabold text-fastfive-main"
  }, "\uACF5\uC0AC\uBE44 \uB300\uCD9C (\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC ", currentAlt.includeTiInConstructionLoan ? '포함' : '제외', ")"), /*#__PURE__*/React.createElement("div", {
    className: "font-black text-sm text-slate-900"
  }, "[", formatMoneyEuk(m.constructionLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(m.constructionFullMonthlyInterest), "/\uC6D4"), "]"), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-fastfive-main font-semibold"
  }, "\uAC74\uCD95\uACF5\uC0AC ", m.periodConstruction, "\uAC1C\uC6D4 \uAE30\uC131\uACE0 \uC548\uBD84 \uAE30\uAC04\uC774\uC790: ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600 font-black"
  }, formatMoneyEuk(m.constructionPeriodInterest))))), m.monthlyDrawdownSchedule.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "overflow-x-auto max-h-48 overflow-y-auto border border-slate-200 rounded-xl"
  }, /*#__PURE__*/React.createElement("table", {
    className: "w-full text-[11px] text-right border-collapse tabular-nums"
  }, /*#__PURE__*/React.createElement("thead", {
    className: "bg-slate-100 text-slate-700 sticky top-0"
  }, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
    className: "p-2 text-center"
  }, "\uAC74\uCD95\uACF5\uC0AC \uC6D4\uCC28"), /*#__PURE__*/React.createElement("th", {
    className: "p-2 text-right"
  }, "\uB204\uC801 \uAE30\uC131\uB960"), /*#__PURE__*/React.createElement("th", {
    className: "p-2 text-right"
  }, "\uAE30\uC131 \uB300\uCD9C\uC794\uC561"), /*#__PURE__*/React.createElement("th", {
    className: "p-2 text-right text-rose-600"
  }, "\uC6D4 \uBC1C\uC0DD \uC774\uC790"))), /*#__PURE__*/React.createElement("tbody", {
    className: "divide-y divide-slate-100"
  }, m.monthlyDrawdownSchedule.map(row => /*#__PURE__*/React.createElement("tr", {
    key: row.month,
    className: "hover:bg-slate-50/70"
  }, /*#__PURE__*/React.createElement("td", {
    className: "p-1.5 text-center font-bold"
  }, row.month, "\uAC1C\uC6D4\uCC28"), /*#__PURE__*/React.createElement("td", {
    className: "p-1.5"
  }, row.progressPct, "%"), /*#__PURE__*/React.createElement("td", {
    className: "p-1.5"
  }, formatMoneyEuk(row.drawnBalance)), /*#__PURE__*/React.createElement("td", {
    className: "p-1.5 font-bold text-rose-600"
  }, formatMoneyEuk(row.monthInterest))))))))), /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "calculator",
    size: 18,
    className: "text-fastfive-main"
  }), " [", currentAlt.code, "] \uC0AC\uC5C5\uBE44 \uBC0F \uD3C9\uB2F9 \uB2E8\uAC00 \uBD84\uC11D"), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] font-semibold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg tabular-nums"
  }, currentAlt.usePurchase && /*#__PURE__*/React.createElement("span", null, "\uB300\uC9C0 ", /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-amber-800"
  }, formatNum2(landAreaPyung), "\uD3C9"), " \xB7 "), "\uC5F0\uBA74\uC801 ", /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-slate-800"
  }, formatNum2(m.totalGrossAreaPyung), "\uD3C9"), " \xB7 \uC804\uC6A9 ", /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-fastfive-main"
  }, formatNum2(m.totalExclusiveAreaPyung), "\uD3C9"))), /*#__PURE__*/React.createElement("table", {
    className: "w-full text-left text-xs border-collapse tabular-nums"
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", {
    className: "bg-slate-50 text-slate-500 border-b"
  }, /*#__PURE__*/React.createElement("th", {
    className: "p-3"
  }, "\uD56D\uBAA9"), /*#__PURE__*/React.createElement("th", {
    className: "p-3 text-center"
  }, "\uB2E8\uAC00 \uAE30\uC900"), /*#__PURE__*/React.createElement("th", {
    className: "p-3 text-right"
  }, "\uAE08\uC561(\uC6D0)"), /*#__PURE__*/React.createElement("th", {
    className: "p-3 text-right text-fastfive-main bg-fastfive-bg"
  }, "\uD3C9\uB2F9 \uB2E8\uAC00(\uC6D0/\uD3C9)"))), /*#__PURE__*/React.createElement("tbody", {
    className: "divide-y divide-slate-100 font-medium"
  }, currentAlt.usePurchase && /*#__PURE__*/React.createElement("tr", {
    className: "bg-amber-50/70"
  }, /*#__PURE__*/React.createElement("td", {
    className: "p-3 font-bold text-amber-900"
  }, "\uBD80\uB3D9\uC0B0 \uB9E4\uC785\uBE44"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900"
  }, "\uB300\uC9C0\uBA74\uC801 \uAE30\uC900")), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right font-bold text-slate-900"
  }, formatNum(currentAlt.purchasePrice)), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right font-extrabold text-amber-900"
  }, formatNum(m.units.purchase))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-3"
  }, "\uCCA0\uAC70\uBE44"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600"
  }, "\uAE30\uC874 \uC9C0\uC0C1\uCE35 \uAE30\uC900")), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right"
  }, formatNum(currentAlt.demolitionCost)), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right text-fastfive-main"
  }, formatNum(m.units.demolition))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-3"
  }, "\uAC74\uCD95\uACF5\uC0AC\uBE44"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600"
  }, "\uC5F0\uBA74\uC801 \uAE30\uC900")), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right"
  }, formatNum(currentAlt.constructionCost)), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right text-fastfive-main"
  }, formatNum(m.units.construction))), /*#__PURE__*/React.createElement("tr", {
    className: "bg-fastfive-bg/60"
  }, /*#__PURE__*/React.createElement("td", {
    className: "p-3 font-bold text-fastfive-main"
  }, "\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC (TI)"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-bold px-2 py-0.5 rounded bg-fastfive-main text-white"
  }, "\uC804\uC6A9\uBA74\uC801 \uAE30\uC900")), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right font-bold text-slate-900"
  }, formatNum(currentAlt.tiCost)), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right font-extrabold text-fastfive-main"
  }, formatNum(m.units.ti))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-3"
  }, "\uCEE8\uC124\uD305\uBE44"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600"
  }, "\uC5F0\uBA74\uC801 \uAE30\uC900")), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right"
  }, formatNum(currentAlt.consultingCost)), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right text-fastfive-main"
  }, formatNum(m.units.consulting))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "p-3"
  }, "\uAE30\uD0C0 \uC608\uBE44\uBE44"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600"
  }, "\uC5F0\uBA74\uC801 \uAE30\uC900")), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right"
  }, formatNum(currentAlt.otherCost)), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right text-fastfive-main"
  }, formatNum(m.units.other))), /*#__PURE__*/React.createElement("tr", {
    className: "bg-fastfive-bg border-t-2 border-fastfive-main/40 text-fastfive-main font-extrabold text-[13px]"
  }, /*#__PURE__*/React.createElement("td", {
    className: "p-3"
  }, "\uACF5\uC0AC\uBE44 \uD569\uACC4 (\uAC74\uCD95\uACF5\uC0AC\uBE44 + \uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC)"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-bold px-2 py-0.5 rounded bg-fastfive-main/15 text-fastfive-main"
  }, "\uC5F0\uBA74\uC801 \uAE30\uC900")), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right"
  }, formatNum(m.pureConstructionCost), " \uC6D0"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right font-black"
  }, formatNum(m.units.pureConstruction), " \uC6D0/\uD3C9")), /*#__PURE__*/React.createElement("tr", {
    className: "bg-slate-800 text-white font-extrabold text-sm"
  }, /*#__PURE__*/React.createElement("td", {
    className: "p-3 rounded-bl-lg"
  }, "\uCD1D \uC0AC\uC5C5\uBE44 \uD569\uACC4 ", currentAlt.usePurchase ? '(전체·매입포함)' : '(전체 사업비)'), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-700 text-slate-200"
  }, "\uC5F0\uBA74\uC801 \uAE30\uC900")), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right"
  }, formatNum(m.totalProjectCost), " \uC6D0"), /*#__PURE__*/React.createElement("td", {
    className: "p-3 text-right bg-slate-900 rounded-br-lg"
  }, formatNum(m.units.total), " \uC6D0/\uD3C9")))))), (dashPart === 'rev' || dashPart === 'all') && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 sm:grid-cols-4 gap-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-white p-4 rounded-2xl shadow-sm border border-slate-200"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-slate-500 text-[11px] font-semibold mb-1"
  }, currentAlt.code, " \uC804\uCCB4 \uC0AC\uC5C5\uAE30\uAC04"), /*#__PURE__*/React.createElement("div", {
    className: "text-base font-black text-slate-900 tabular-nums"
  }, m.totalPeriodMonths, " \uAC1C\uC6D4")), /*#__PURE__*/React.createElement("div", {
    className: "bg-white p-4 rounded-2xl shadow-sm border border-slate-200"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-slate-500 text-[11px] font-semibold mb-1"
  }, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), /*#__PURE__*/React.createElement("div", {
    className: "text-xs font-black text-slate-900 tabular-nums leading-snug"
  }, "[", formatMoneyEuk(m.totalLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(m.totalMonthlyInterest)), "]")), /*#__PURE__*/React.createElement("div", {
    className: "bg-fastfive-bg p-4 rounded-2xl shadow-sm border border-fastfive-light/20"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-fastfive-main text-[11px] font-semibold mb-1"
  }, m.primaryScenario.shortLabel, " \uC218\uC775\uB960"), /*#__PURE__*/React.createElement("div", {
    className: "text-base font-black text-fastfive-main tabular-nums"
  }, formatNum2(m.primaryScenario.yieldRate), " %")), /*#__PURE__*/React.createElement("div", {
    className: "bg-fastfive-bg p-4 rounded-2xl shadow-sm border border-fastfive-light/20"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-fastfive-main text-[11px] font-semibold mb-1"
  }, "\uC608\uC0C1 \uB9E4\uAC01\uAC00"), /*#__PURE__*/React.createElement("div", {
    className: "text-base font-black text-fastfive-main tabular-nums"
  }, formatMoneyEuk(m.primaryScenario.salePrice)))), /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "banknote",
    size: 18,
    className: "text-fastfive-main"
  }), " 4. [", currentAlt.code, "] \uC784\uB300 \uC218\uC775 \uC2DC\uB098\uB9AC\uC624"), /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] text-slate-400"
  }, "\uD56D\uBAA9\uBCC4 ON/OFF")), /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: `p-3 rounded-xl border transition-all ${currentAlt.useMarket !== false ? 'border-slate-300 bg-slate-50/80' : 'border-slate-200 bg-slate-100/70 opacity-60'}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1.5"
  }, /*#__PURE__*/React.createElement("label", {
    className: `text-xs font-bold ${currentAlt.useMarket !== false ? 'text-slate-700' : 'text-slate-500'}`
  }, "\u2460 \uC8FC\uBCC0 \uC2DC\uC138 \uAE30\uC900 (\uC6D4 \uC784\uB300\uB8CC)"), /*#__PURE__*/React.createElement(ToggleSwitch, {
    checked: currentAlt.useMarket !== false,
    onChange: v => toggleScenarioField(currentAlt, 'useMarket', v)
  })), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.rentMarket,
    onChange: v => updateAlt(currentAlt.id, {
      rentMarket: v
    }),
    disabled: currentAlt.useMarket === false,
    className: `w-full px-3 py-2 border rounded-lg text-sm text-right font-semibold ${currentAlt.useMarket !== false ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'}`
  })), /*#__PURE__*/React.createElement("div", {
    className: `p-3 rounded-xl border transition-all ${currentAlt.useFixed ? 'border-emerald-600/40 bg-emerald-50/50' : 'border-slate-200 bg-slate-100/70 opacity-60'}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1.5"
  }, /*#__PURE__*/React.createElement("label", {
    className: `text-xs font-bold ${currentAlt.useFixed ? 'text-emerald-800' : 'text-slate-500'}`
  }, "\u2461 \uACE0\uC815\uC784\uB300\uB8CC \uAE30\uC900 (\uC6D4 \uC784\uB300\uB8CC)"), /*#__PURE__*/React.createElement(ToggleSwitch, {
    checked: currentAlt.useFixed,
    onChange: v => toggleScenarioField(currentAlt, 'useFixed', v)
  })), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.rentFixed,
    onChange: v => updateAlt(currentAlt.id, {
      rentFixed: v
    }),
    disabled: !currentAlt.useFixed,
    className: `w-full px-3 py-2 border rounded-lg text-sm text-right font-semibold ${currentAlt.useFixed ? 'bg-white border-emerald-600/40 text-slate-800' : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'}`
  })), /*#__PURE__*/React.createElement("div", {
    className: `p-3 rounded-xl border transition-all ${currentAlt.useMG ? 'border-fastfive-light/50 bg-fastfive-bg/50' : 'border-slate-200 bg-slate-100/70 opacity-60'}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1.5"
  }, /*#__PURE__*/React.createElement("label", {
    className: `text-xs font-bold ${currentAlt.useMG ? 'text-fastfive-light' : 'text-slate-500'}`
  }, "\u2462 MG(\uCD5C\uC18C\uBCF4\uC7A5) \uAE30\uC900 (\uC6D4 \uC784\uB300\uB8CC)"), /*#__PURE__*/React.createElement(ToggleSwitch, {
    checked: currentAlt.useMG,
    onChange: v => toggleScenarioField(currentAlt, 'useMG', v)
  })), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.rentMG,
    onChange: v => updateAlt(currentAlt.id, {
      rentMG: v
    }),
    disabled: !currentAlt.useMG,
    className: `w-full px-3 py-2 border rounded-lg text-sm text-right font-semibold ${currentAlt.useMG ? 'bg-white border-fastfive-light/50 text-slate-800' : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'}`
  })), /*#__PURE__*/React.createElement("div", {
    className: `p-3 rounded-xl border-2 transition-all ${currentAlt.useConsign ? 'border-fastfive-main bg-fastfive-main/5' : 'border-slate-200 bg-slate-100/70 opacity-60'}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1.5"
  }, /*#__PURE__*/React.createElement("label", {
    className: `text-xs font-bold ${currentAlt.useConsign ? 'text-fastfive-main' : 'text-slate-500'}`
  }, "\u2463 \uC704\uD0C1\uC6B4\uC601 100% \uAE30\uC900 (\uBAA9\uD45C \uC6D4 \uC784\uB300\uB8CC)"), /*#__PURE__*/React.createElement(ToggleSwitch, {
    checked: currentAlt.useConsign,
    onChange: v => toggleScenarioField(currentAlt, 'useConsign', v)
  })), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.rentConsign,
    onChange: v => updateAlt(currentAlt.id, {
      rentConsign: v
    }),
    disabled: !currentAlt.useConsign,
    className: `w-full px-3 py-2 border rounded-lg text-sm text-right font-bold ${currentAlt.useConsign ? 'bg-white border-fastfive-main/40 text-fastfive-main' : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'}`
  })))), /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "line-chart",
    size: 18,
    className: "text-fastfive-main"
  }), " 5. [", currentAlt.code, "] \uB9E4\uAC01\uAC00 \uBD84\uC11D (EXIT VALUE)"), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
    className: "block text-xs font-semibold text-slate-600 mb-2"
  }, "\uC801\uC6A9 Cap Rate (%)"), /*#__PURE__*/React.createElement(NumberInput, {
    value: currentAlt.capRate,
    onChange: v => updateAlt(currentAlt.id, {
      capRate: v
    }),
    isFloat: true,
    className: "w-full px-3 py-2 border rounded-lg text-sm font-bold text-right mb-4"
  }), /*#__PURE__*/React.createElement("div", {
    className: "space-y-2"
  }, m.activeScenarios.map(sc => /*#__PURE__*/React.createElement("div", {
    key: sc.key,
    className: `flex justify-between items-center text-xs rounded-lg border ${sc.key === 'consign' ? 'p-3 bg-fastfive-main/10 border-fastfive-main/50 text-fastfive-main font-bold' : sc.key === 'mg' ? 'p-2.5 bg-fastfive-bg border-fastfive-light/30 text-fastfive-light font-semibold' : sc.key === 'fixed' ? 'p-2.5 bg-emerald-50/60 border-emerald-600/30 text-emerald-800 font-semibold' : 'p-2.5 bg-slate-50 border-slate-200 text-slate-600'}`
  }, /*#__PURE__*/React.createElement("span", null, sc.label, " \uC608\uC0C1 \uB9E4\uAC01\uAC00"), /*#__PURE__*/React.createElement("span", {
    className: `tabular-nums ${sc.key === 'consign' ? 'font-black text-sm' : 'font-bold text-slate-800'}`
  }, formatMoneyEuk(sc.salePrice))))))), /*#__PURE__*/React.createElement("section", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between border-b border-slate-100 pb-3"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-base font-bold text-slate-900 flex items-center gap-2"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "file-pen-line",
    size: 18,
    className: "text-fastfive-main"
  }), " 6. [", currentAlt.code, "] \uAC80\uD1A0 \uC758\uACAC \uC9C1\uC811 \uC791\uC131"), /*#__PURE__*/React.createElement("span", {
    className: "text-[11px] font-semibold text-fastfive-main bg-fastfive-bg px-2 py-0.5 rounded"
  }, "\uC81C\uC548\uC11C \uD558\uB2E8 \uBC18\uC601")), /*#__PURE__*/React.createElement("p", {
    className: "text-[11px] text-slate-500"
  }, "\uAE30\uBCF8 \uC790\uB3D9 \uC0DD\uC131\uB418\uB294 \uAC80\uD1A0 \uC758\uACAC \uBC14\uB85C \uC544\uB798\uC5D0 \uCD94\uAC00\uB85C \uAE30\uC7AC\uB420 \uB300\uC548\uBCC4 \uB9DE\uCDA4 \uC758\uACAC\uC744 \uC791\uC131\uD558\uC138\uC694. (A4\xB7PPT\xB7\uC5D1\uC140 \uC81C\uC548\uC11C \uBAA8\uB450 \uC790\uB3D9 \uBC18\uC601)"), /*#__PURE__*/React.createElement("textarea", {
    rows: 3,
    value: currentAlt.customOpinion || '',
    onChange: e => updateAlt(currentAlt.id, {
      customOpinion: e.target.value
    }),
    placeholder: `예: ${currentAlt.code}은 초기 투자비 부담을 낮추면서 안정적인 임대수익을 확보할 수 있는 최적 대안으로 판단됨.`,
    className: "w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed text-slate-800 focus:bg-white focus:ring-2 focus:ring-fastfive-light focus:outline-none resize-y"
  })), /*#__PURE__*/React.createElement("div", {
    className: "bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-base font-bold text-slate-900 mb-4 flex items-center gap-2"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "bar-chart-2",
    size: 18,
    className: "text-fastfive-main"
  }), " [", currentAlt.code, "] \uC6B4\uC601\uC218\uC775 \uBC0F \uB9E4\uAC01\uAC00 \uC2DC\uB098\uB9AC\uC624 \uBE44\uAD50"), /*#__PURE__*/React.createElement("div", {
    className: "h-64 w-full mt-2"
  }, ComposedChart && /*#__PURE__*/React.createElement(ResponsiveContainer, {
    width: "100%",
    height: "100%"
  }, /*#__PURE__*/React.createElement(ComposedChart, {
    data: currentRevenueChartData,
    margin: {
      top: 20,
      right: 30,
      left: 20,
      bottom: 5
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    vertical: false
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "name",
    tick: {
      fontSize: 12,
      fontWeight: 'bold',
      fill: '#4A5568'
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    yAxisId: "left",
    orientation: "left",
    tickFormatter: val => `${val}만`,
    tick: {
      fontSize: 11
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    yAxisId: "right",
    orientation: "right",
    tickFormatter: val => `${val}%`,
    tick: {
      fontSize: 11,
      fill: '#E53935'
    }
  }), /*#__PURE__*/React.createElement(Tooltip, {
    formatter: (val, name) => {
      if (name === '월 임대료 (만원)') return [`${formatNum(val)}만원`, name];
      if (name === '수익률 (%)') return [`${val}%`, name];
      return [val, name];
    }
  }), /*#__PURE__*/React.createElement(Legend, null), /*#__PURE__*/React.createElement(Bar, {
    yAxisId: "left",
    dataKey: "rent",
    name: "\uC6D4 \uC784\uB300\uB8CC (\uB9CC\uC6D0)",
    fill: "#CBD5E1",
    radius: [4, 4, 0, 0]
  }, currentRevenueChartData.map((entry, index) => /*#__PURE__*/React.createElement(Cell, {
    key: `cell-${index}`,
    fill: entry.barColor
  }))), /*#__PURE__*/React.createElement(Line, {
    yAxisId: "right",
    type: "monotone",
    dataKey: "yieldRate",
    name: "\uC218\uC775\uB960 (%)",
    stroke: "#E53935",
    strokeWidth: 3,
    dot: {
      r: 6
    },
    activeDot: {
      r: 8
    }
  })))), /*#__PURE__*/React.createElement("div", {
    className: "h-48 w-full mt-6 pt-4 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 mb-2"
  }, "[", currentAlt.code, "] \uC608\uC0C1 \uB9E4\uAC01\uAC00 (\uC5B5\uC6D0) \uBE44\uAD50"), BarChart && /*#__PURE__*/React.createElement(ResponsiveContainer, {
    width: "100%",
    height: "100%"
  }, /*#__PURE__*/React.createElement(BarChart, {
    data: currentRevenueChartData,
    layout: "vertical",
    margin: {
      top: 5,
      right: 30,
      left: 10,
      bottom: 5
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    horizontal: false
  }), /*#__PURE__*/React.createElement(XAxis, {
    type: "number",
    tickFormatter: val => `${val}억`,
    tick: {
      fontSize: 11
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    dataKey: "name",
    type: "category",
    tick: {
      fontSize: 11,
      fontWeight: 'bold'
    },
    width: 80
  }), /*#__PURE__*/React.createElement(Tooltip, {
    formatter: val => [`${formatNum2(val)} 억원`, '예상 매각가']
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "salePrice",
    name: "\uC608\uC0C1 \uB9E4\uAC01\uAC00 (\uC5B5\uC6D0)",
    radius: [0, 4, 4, 0]
  }, currentRevenueChartData.map((entry, index) => /*#__PURE__*/React.createElement(Cell, {
    key: `cell2-${index}`,
    fill: entry.saleBarColor
  }))))))))), viewMode === 'a4' && /*#__PURE__*/React.createElement("div", {
    className: "a4-container font-sans"
  }, /*#__PURE__*/React.createElement("div", {
    className: "a4-page justify-between relative"
  }, /*#__PURE__*/React.createElement("div", {
    className: "absolute top-0 left-0 bottom-0 w-[14mm] bg-fastfive-main"
  }), /*#__PURE__*/React.createElement("div", {
    className: "absolute top-0 left-[14mm] bottom-0 w-[1.5mm] bg-fastfive-light"
  }), /*#__PURE__*/React.createElement("div", {
    className: "pl-[26mm] pr-[18mm] pt-[22mm] flex justify-between items-center"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center"
  }, !logoLoadError ? /*#__PURE__*/React.createElement("img", {
    src: coverLogoSrc,
    alt: "BUILDING SOLUTION_Logo_CMYK_GR",
    onError: () => setLogoLoadError(true),
    onClick: () => logoInputRef.current.click(),
    title: "\uD074\uB9AD\uD558\uC5EC \uB85C\uACE0 \uC774\uBBF8\uC9C0 \uBCC0\uACBD",
    className: "h-[13mm] max-w-[75mm] object-contain cursor-pointer"
  }) : /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => logoInputRef.current.click(),
    className: "print:hidden px-3.5 py-2 border border-dashed border-fastfive-main/50 bg-fastfive-bg/60 rounded-lg text-[11px] font-bold text-fastfive-main hover:bg-fastfive-bg flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "image-plus",
    size: 15
  }), /*#__PURE__*/React.createElement("span", null, "\uD45C\uC9C0 \uB85C\uACE0 \uC774\uBBF8\uC9C0 \uC120\uD0DD"))), /*#__PURE__*/React.createElement("div", {
    className: "text-right"
  }, /*#__PURE__*/React.createElement("span", {
    className: "inline-block px-3 py-1 bg-fastfive-bg text-fastfive-main text-[10px] font-bold tracking-wider rounded"
  }, "VALUE CONSULTING PROPOSAL"))), /*#__PURE__*/React.createElement("div", {
    className: "pl-[26mm] pr-[18mm] my-auto"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[12px] font-bold tracking-wider text-fastfive-light uppercase mb-3"
  }, "VALUE-ADD (YOUR) BUILDING."), /*#__PURE__*/React.createElement("h1", {
    className: "text-[28px] font-extrabold text-slate-900 leading-[1.32] break-keep mb-5"
  }, projectTitle), /*#__PURE__*/React.createElement("div", {
    className: "w-16 h-1 bg-fastfive-main mb-8"
  }), /*#__PURE__*/React.createElement("div", {
    className: "bg-fastfive-bg/80 border-l-4 border-fastfive-main p-6 rounded-r-xl space-y-4"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] font-bold text-fastfive-main tracking-wider uppercase mb-1"
  }, "SITE LOCATION \xB7 \uB300\uC0C1\uC9C0 \uC8FC\uC18C"), /*#__PURE__*/React.createElement("div", {
    className: "text-[17px] font-extrabold text-slate-900"
  }, address || '대지 위치를 입력해주세요')), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-4 pt-3 border-t border-slate-200/80 text-[11px]"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-500 block mb-0.5"
  }, "\uC6A9\uB3C4\uC9C0\uC5ED"), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-slate-800"
  }, zoning.join(', '))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-500 block mb-0.5"
  }, "\uB300\uC9C0\uBA74\uC801"), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-slate-800 tabular-nums"
  }, formatNum2(landAreaSqm), "\u33A1 (", formatNum2(landAreaPyung), "\uD3C9)")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] text-slate-500 block mb-0.5"
  }, "\uAC80\uD1A0 \uB300\uC548 \uAD6C\uC131"), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-fastfive-main"
  }, enabledAlts.map(a => a.code).join(' · ')))))), /*#__PURE__*/React.createElement("div", {
    className: "pl-[26mm] pr-[18mm] pb-[18mm]"
  }, /*#__PURE__*/React.createElement("div", {
    className: "border-t border-slate-200 pt-4 flex justify-between items-end text-[11px] text-slate-500"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "font-bold text-slate-800"
  }, "\uD328\uC2A4\uD2B8\uD30C\uC774\uBE0C(\uC8FC) \uBC38\uB958\uCEE8\uC124\uD305\uADF8\uB8F9"), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] text-slate-400 mt-0.5"
  }, "\uAC74\uBB3C\uC758 \uC7A0\uC7AC\uB825\uC744 \uBC1C\uACAC\uD558\uACE0, \uC0C8\uB85C\uC6B4 \uAC00\uCE58\uB97C \uC124\uACC4\uD569\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("div", {
    className: "text-right tabular-nums"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] text-slate-400"
  }, "DATE OF ISSUE"), /*#__PURE__*/React.createElement("div", {
    className: "font-bold text-slate-700"
  }, todayStr))))), /*#__PURE__*/React.createElement("div", {
    className: "a4-page a4-content-page text-slate-800"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "flex justify-between items-center border-b-2 border-fastfive-main pb-2 mb-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "font-extrabold text-[13px] text-fastfive-main"
  }, "FASTFIVE"), /*#__PURE__*/React.createElement("span", {
    className: "text-[10px] font-bold text-slate-400 tracking-widest"
  }, "BUILDING SOLUTION")), /*#__PURE__*/React.createElement("div", {
    className: "text-[10px] font-medium text-slate-500 truncate max-w-[115mm]"
  }, projectTitle, " \xB7 ", address)), /*#__PURE__*/React.createElement("section", {
    className: "mb-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-[12.5px] font-extrabold text-fastfive-main flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement("span", {
    className: "inline-block w-1.5 h-3.5 bg-fastfive-main rounded-sm"
  }), "00-1. \uB300\uC0C1\uC9C0 \uAE30\uBCF8 \uAC1C\uC694"), /*#__PURE__*/React.createElement("span", {
    className: "text-[9.5px] text-slate-400"
  }, "\uACF5\uD1B5 \uB300\uC9C0 \uC870\uAC74")), /*#__PURE__*/React.createElement("table", {
    className: "a4-table tabular-nums"
  }, /*#__PURE__*/React.createElement("tbody", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
    className: "w-[15%]"
  }, "\uB300\uC9C0 \uC704\uCE58"), /*#__PURE__*/React.createElement("td", {
    className: "w-[35%] font-bold text-slate-900"
  }, address), /*#__PURE__*/React.createElement("th", {
    className: "w-[15%]"
  }, "\uB300\uC9C0 \uBA74\uC801"), /*#__PURE__*/React.createElement("td", {
    className: "w-[35%] font-bold"
  }, formatNum2(landAreaSqm), " \u33A1 (", formatNum2(landAreaPyung), "\uD3C9)")), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", null, "\uC6A9\uB3C4 \uC9C0\uC5ED"), /*#__PURE__*/React.createElement("td", null, /*#__PURE__*/React.createElement("span", {
    className: "font-semibold"
  }, zoning.join(', ')), isDistrictPlan && /*#__PURE__*/React.createElement("span", {
    className: "text-[9.5px] text-rose-600 font-bold block mt-0.5"
  }, "\u203B \uC9C0\uAD6C\uB2E8\uC704\uACC4\uD68D\uAD6C\uC5ED (", districtPlanNote || '제한사항 확인', ")")), /*#__PURE__*/React.createElement("th", null, "\uBC95\uC815 \uAC74\uD3D0\uC728 / \uC6A9\uC801\uB960"), /*#__PURE__*/React.createElement("td", {
    className: "font-bold text-slate-900"
  }, "\uAC74\uD3D0\uC728 ", /*#__PURE__*/React.createElement("span", {
    className: "text-fastfive-main"
  }, formatNum2(legalBcr), "%"), " \uC774\uD558 / \uC6A9\uC801\uB960 ", /*#__PURE__*/React.createElement("span", {
    className: "text-fastfive-main"
  }, formatNum2(legalFar), "%"), " \uC774\uD558")), addrInfo && (addrInfo.jimok || addrInfo.price) && /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", null, "\uC9C0\uBAA9 / \uACF5\uC2DC\uC9C0\uAC00"), /*#__PURE__*/React.createElement("td", {
    className: "font-semibold"
  }, addrInfo.jimok || '-', addrInfo.price ? ` · ${Number(String(addrInfo.price).replace(/[^0-9.]/g, '')).toLocaleString('ko-KR')}원/㎡` : ''), /*#__PURE__*/React.createElement("th", null, "\uC790\uB8CC \uAE30\uC900"), /*#__PURE__*/React.createElement("td", null, "\uAD6D\uD1A0\uAD50\uD1B5\uBD80 \uD1A0\uC9C0\uD2B9\uC131\uC815\uBCF4 ", addrInfo.stdr || '', addrInfo.pnu ? /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] text-slate-400 block"
  }, "PNU ", addrInfo.pnu) : null))))), /*#__PURE__*/React.createElement("section", {
    className: "mb-2.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-[12.5px] font-extrabold text-fastfive-main flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement("span", {
    className: "inline-block w-1.5 h-3.5 bg-fastfive-main rounded-sm"
  }), "00-2. \uB300\uC548\uBCC4(ALT) \uC0AC\uC5C5\uC131 \uC885\uD569 \uBE44\uAD50 \uC7A5\uD45C"), /*#__PURE__*/React.createElement("span", {
    className: "text-[9.5px] text-slate-400"
  }, "\uD65C\uC131 \uB300\uC548 ", enabledAlts.length, "\uAC1C\uC548 \uBE44\uAD50 \xB7 \uC774\uC790 \uC6D4 \uB2E8\uC704 \uAE30\uC900")), /*#__PURE__*/React.createElement("table", {
    className: "a4-table tabular-nums"
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
    className: "w-[21%]"
  }, "\uAC80\uD1A0 \uD56D\uBAA9"), enabledAlts.map(a => /*#__PURE__*/React.createElement("th", {
    key: a.id,
    style: {
      width: `${79 / enabledAlts.length}%`
    },
    className: "py-1.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] font-extrabold text-fastfive-main"
  }, a.code), /*#__PURE__*/React.createElement("div", {
    className: "text-[9.5px] font-bold text-slate-800"
  }, a.title))))), /*#__PURE__*/React.createElement("tbody", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "\uC804\uCCB4 \uC0AC\uC5C5\uAE30\uAC04"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right"
  }, /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-slate-900"
  }, "\uCD1D ", a.metrics.totalPeriodMonths, "\uAC1C\uC6D4"), /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] text-slate-500 block"
  }, "\uC124\uACC4", a.metrics.periodDesign, "(\uCCA0\uAC70", a.metrics.periodDemolition, "\uBCD1\uD589)\xB7\uAC74\uCD95\uACF5\uC0AC", a.metrics.periodConstruction, "\xB7\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC", a.metrics.periodInterior)))), /*#__PURE__*/React.createElement("tr", {
    className: "row-alt"
  }, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "\uAC74\uCD95 \uADDC\uBAA8 (\uCE35\uC218)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right"
  }, /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-slate-900"
  }, "\uC9C0\uC0C1 ", a.metrics.aboveCount, "\uCE35 / \uC9C0\uD558 ", a.metrics.belowCount, "\uCE35"), /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] text-slate-500 block"
  }, "\uC804\uCCB4 ", a.metrics.aboveCount + a.metrics.belowCount, "\uAC1C\uCE35")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "\uAC74\uCD95\uBA74\uC801 (\uAC74\uD3D0\uC728)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right"
  }, formatNum2(a.metrics.buildingAreaSqm), "\u33A1 (", formatNum2(a.metrics.buildingAreaPyung), "\uD3C9)", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] font-semibold text-slate-600 block"
  }, "\uACC4\uD68D ", formatNum2(a.metrics.bcr), "% ", /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "(\uBC95\uC815 ", formatNum2(legalBcr), "%)"))))), /*#__PURE__*/React.createElement("tr", {
    className: "row-alt"
  }, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "\uC5F0\uBA74\uC801 / \uC804\uC6A9\uBA74\uC801"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right"
  }, "\uC5F0 ", formatNum2(a.metrics.totalGrossAreaPyung), "\uD3C9 (", formatNum2(a.metrics.totalGrossAreaSqm), "\u33A1)", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[9px] font-bold text-fastfive-main block"
  }, "\uC804\uC6A9 ", formatNum2(a.metrics.totalExclusiveAreaPyung), "\uD3C9 (", formatNum2(a.metrics.totalExclusiveAreaSqm), "\u33A1)")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "\uC6A9\uC801\uB960 \uC0B0\uC815 / \uC6A9\uC801\uB960"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right"
  }, formatNum2(a.metrics.totalFarAreaPyung), "\uD3C9 (", formatNum2(a.metrics.totalFarAreaSqm), "\u33A1)", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[9px] font-bold text-fastfive-main block"
  }, "\uACC4\uD68D ", formatNum2(a.metrics.far), "% ", /*#__PURE__*/React.createElement("span", {
    className: "font-normal text-slate-400"
  }, "(\uBC95\uC815 ", formatNum2(legalFar), "%)"))))), /*#__PURE__*/React.createElement("tr", {
    className: "row-alt"
  }, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "\uACF5\uC0AC\uBE44 \uD569\uACC4 (\uAC74\uCD95+\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right font-bold text-fastfive-main"
  }, formatMoneyEuk(a.metrics.pureConstructionCost), /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] text-slate-500 font-normal block"
  }, "\uC5F0\uBA74\uC801 ", formatNum(a.metrics.units.pureConstruction), "\uC6D0/\uD3C9")))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "\uCD1D \uC0AC\uC5C5\uBE44 \uD569\uACC4 (\uC804\uCCB4)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right font-extrabold text-slate-900"
  }, formatMoneyEuk(a.metrics.totalProjectCost), a.usePurchase && /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] text-amber-800 font-bold block"
  }, "(\uB9E4\uC785\uAC00 ", formatMoneyEuk(a.purchasePrice), " \uD3EC\uD568)"), /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] font-normal text-slate-500 block"
  }, "\uC5F0\uBA74\uC801 ", formatNum(a.metrics.units.total), "\uC6D0/\uD3C9")))), /*#__PURE__*/React.createElement("tr", {
    className: "row-alt"
  }, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right font-bold text-slate-900"
  }, a.metrics.loanEnabled === false ? /*#__PURE__*/React.createElement("span", {
    className: "text-slate-500 font-semibold"
  }, "\uB300\uCD9C \uC5C6\uC74C (\uC804\uC561 \uC790\uAE30\uC790\uAE08)") : /*#__PURE__*/React.createElement(React.Fragment, null, "[", formatMoneyEuk(a.metrics.totalLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(a.metrics.totalMonthlyInterest)), "]", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] text-slate-500 font-normal block"
  }, "\uAE30\uC131\uC548\uBD84 \uAE30\uAC04\uC774\uC790 ", formatMoneyEuk(a.metrics.totalPeriodInterest)))))), /*#__PURE__*/React.createElement("tr", {
    className: "row-alt"
  }, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "[\uAC01 \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right text-[8.5px] leading-[1.32]"
  }, a.metrics.loanEnabled === false ? /*#__PURE__*/React.createElement("span", {
    className: "text-slate-500 font-semibold"
  }, "\uB300\uCD9C \uC5C6\uC74C") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", null, "\uB9E4\uC785 [", formatMoneyEuk(a.metrics.purchaseLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(a.metrics.purchaseMonthlyInterest)), "]"), /*#__PURE__*/React.createElement("div", null, "\uACF5\uC0AC [", formatMoneyEuk(a.metrics.constructionLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
    className: "text-rose-600"
  }, formatMoneyEuk(a.metrics.constructionFullMonthlyInterest)), "]"))))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
    className: "font-bold bg-slate-50/80 text-center text-[9.5px]"
  }, "\uBAA9\uD45C \uC784\uB300\uC218\uC775 (\uB300\uD45C\uC548)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right font-bold text-slate-800"
  }, "\uC6D4 ", formatMoneyEuk(a.metrics.primaryScenario.monthly), /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[8.5px] text-slate-500 font-normal block"
  }, "\uC5F0 ", formatMoneyEuk(a.metrics.primaryScenario.annual), " (", a.metrics.primaryScenario.shortLabel, ")")))), /*#__PURE__*/React.createElement("tr", {
    className: "row-highlight"
  }, /*#__PURE__*/React.createElement("td", {
    className: "text-center text-[9.5px]"
  }, "\uCD1D\uC0AC\uC5C5\uBE44 \uB300\uBE44 \uC218\uC775\uB960"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right text-[11px] font-extrabold"
  }, formatNum2(a.metrics.primaryScenario.yieldRate), "%"))), /*#__PURE__*/React.createElement("tr", {
    className: "row-primary"
  }, /*#__PURE__*/React.createElement("td", {
    className: "text-center text-[9.5px]"
  }, "\uC608\uC0C1 \uB9E4\uAC01\uAC00 (Exit Value)"), enabledAlts.map(a => /*#__PURE__*/React.createElement("td", {
    key: a.id,
    className: "text-right text-[11px] font-extrabold"
  }, formatMoneyEuk(a.metrics.primaryScenario.salePrice), /*#__PURE__*/React.createElement("span", {
    className: "block text-[8.5px] font-medium text-emerald-200"
  }, "Cap Rate ", formatNum2(a.capRate), "% \uAE30\uC900"))))))), /*#__PURE__*/React.createElement("section", {
    className: "bg-fastfive-bg/75 border border-fastfive-light/30 rounded-xl p-2.5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] font-extrabold text-fastfive-main mb-0.5 flex items-center gap-1.5"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "check-circle-2",
    size: 13,
    className: "text-fastfive-main"
  }), " \uB300\uC548\uBCC4 \uC885\uD569 \uBE44\uAD50 \uBC0F \uAC80\uD1A0 \uC758\uACAC"), /*#__PURE__*/React.createElement("p", {
    className: "text-[9.5px] leading-[1.48] text-slate-700 break-keep"
  }, "\uB300\uC0C1\uC9C0(", /*#__PURE__*/React.createElement("strong", {
    className: "text-slate-900"
  }, address), ", \uB300\uC9C0\uBA74\uC801 ", formatNum2(landAreaPyung), "\uD3C9, \uBC95\uC815 ", formatNum2(legalBcr), "% \xB7 ", formatNum2(legalFar), "%)\uC5D0 \uB300\uD574 \uCD1D ", /*#__PURE__*/React.createElement("strong", {
    className: "text-fastfive-main"
  }, enabledAlts.length, "\uAC1C \uB300\uC548(", enabledAlts.map(a => a.code).join(', '), ")"), "\uC744 \uAC80\uD1A0\uD55C \uACB0\uACFC,", bestSaleAlt && /*#__PURE__*/React.createElement(React.Fragment, null, " \uC608\uC0C1 \uB9E4\uAC01\uAC00\uB294 ", /*#__PURE__*/React.createElement("strong", {
    className: "text-slate-900"
  }, bestSaleAlt.code, "(", bestSaleAlt.title, ")"), "\uAC00 ", /*#__PURE__*/React.createElement("strong", {
    className: "text-fastfive-main"
  }, formatMoneyEuk(bestSaleAlt.metrics.primaryScenario.salePrice)), "\uB85C \uAC00\uC7A5 \uB192\uC73C\uBA70,"), bestYieldAlt && /*#__PURE__*/React.createElement(React.Fragment, null, " \uC218\uC775\uB960\uC740 ", /*#__PURE__*/React.createElement("strong", {
    className: "text-slate-900"
  }, bestYieldAlt.code, "(", bestYieldAlt.title, ")"), "\uAC00 ", /*#__PURE__*/React.createElement("strong", {
    className: "text-fastfive-main"
  }, formatNum2(bestYieldAlt.metrics.primaryScenario.yieldRate), "%"), "\uB85C \uAC00\uC7A5 \uC6B0\uC218\uD569\uB2C8\uB2E4."), " ", "\uB300\uC548\uBCC4 \uC0AC\uC5C5\uAE30\uAC04\xB7\uB300\uCD9C \uBC0F \uC138\uBD80 \uC218\uC9C0\uB294 \uD6C4\uC18D \uD398\uC774\uC9C0\uC5D0 \uC218\uB85D\uB418\uC5B4 \uC788\uC2B5\uB2C8\uB2E4."), enabledAlts.some(a => a.customOpinion && a.customOpinion.trim() !== '') && /*#__PURE__*/React.createElement("div", {
    className: "mt-1.5 pt-1.5 border-t border-fastfive-main/20 space-y-0.5 text-[9px] leading-[1.45] text-slate-800 break-keep"
  }, enabledAlts.filter(a => a.customOpinion && a.customOpinion.trim() !== '').map(a => /*#__PURE__*/React.createElement("div", {
    key: a.id,
    className: "whitespace-pre-line"
  }, /*#__PURE__*/React.createElement("strong", {
    className: "text-fastfive-main"
  }, "\u2022 [", a.code, "] \uC758\uACAC : "), a.customOpinion))))), /*#__PURE__*/React.createElement("div", {
    className: "border-t border-slate-200 pt-1.5 flex justify-between items-center text-[9.5px] text-slate-400"
  }, /*#__PURE__*/React.createElement("span", null, "FASTFIVE BUILDING SOLUTION \xB7 VALUE CONSULTING"), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-slate-600 tabular-nums"
  }, "02 / ", String(totalA4Pages).padStart(2, '0')))), enabledAlts.map((altItem, altIdx) => {
    const am = altItem.metrics;
    const pageNumA = 3 + altIdx * 2;
    const pageNumB = 4 + altIdx * 2;
    return /*#__PURE__*/React.createElement(React.Fragment, {
      key: altItem.id
    }, /*#__PURE__*/React.createElement("div", {
      className: "a4-page a4-content-page text-slate-800"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between items-center border-b-2 border-fastfive-main pb-2 mb-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-2"
    }, /*#__PURE__*/React.createElement("span", {
      className: "px-2 py-0.5 bg-fastfive-main text-white text-[10.5px] font-extrabold rounded"
    }, altItem.code), /*#__PURE__*/React.createElement("span", {
      className: "font-extrabold text-[12.5px] text-slate-900"
    }, altItem.title)), /*#__PURE__*/React.createElement("div", {
      className: "text-[10px] font-medium text-slate-500 truncate max-w-[90mm]"
    }, projectTitle, " \xB7 ", address)), /*#__PURE__*/React.createElement("section", {
      className: "mb-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mb-1.5"
    }, /*#__PURE__*/React.createElement("h2", {
      className: "text-[13px] font-extrabold text-fastfive-main flex items-center gap-1.5"
    }, /*#__PURE__*/React.createElement("span", {
      className: "inline-block w-1.5 h-3.5 bg-fastfive-main rounded-sm"
    }), "[", altItem.code, "] 01. \uC0AC\uC5C5\xB7\uAC74\uCD95 \uAC1C\uC694 \uBC0F \uC0AC\uC5C5\uAE30\uAC04"), /*#__PURE__*/React.createElement("span", {
      className: "text-[9.5px] text-slate-400"
    }, "\uB2E8\uC704: \u33A1, \uD3C9, %, \uAC1C\uC6D4")), /*#__PURE__*/React.createElement("table", {
      className: "a4-table tabular-nums"
    }, /*#__PURE__*/React.createElement("tbody", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
      className: "w-[18%]"
    }, "\uB300\uC9C0 \uC704\uCE58"), /*#__PURE__*/React.createElement("td", {
      className: "w-[32%] font-bold text-slate-900"
    }, address), /*#__PURE__*/React.createElement("th", {
      className: "w-[18%]"
    }, "\uC6A9\uB3C4 \uC9C0\uC5ED"), /*#__PURE__*/React.createElement("td", {
      className: "w-[32%]"
    }, /*#__PURE__*/React.createElement("span", {
      className: "font-semibold"
    }, zoning.join(', ')), isDistrictPlan && /*#__PURE__*/React.createElement("span", {
      className: "text-[9.5px] text-rose-600 font-bold block mt-0.5"
    }, "\u203B \uC9C0\uAD6C\uB2E8\uC704\uACC4\uD68D\uAD6C\uC5ED (", districtPlanNote || '제한사항 확인', ")"))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", null, "\uB300\uC9C0 \uBA74\uC801"), /*#__PURE__*/React.createElement("td", null, /*#__PURE__*/React.createElement("span", {
      className: "font-bold"
    }, formatNum2(landAreaSqm)), " \u33A1 (", formatNum2(landAreaPyung), "\uD3C9)"), /*#__PURE__*/React.createElement("th", null, "\uAC74\uCD95 \uBA74\uC801"), /*#__PURE__*/React.createElement("td", null, /*#__PURE__*/React.createElement("span", {
      className: "font-bold"
    }, formatNum2(am.buildingAreaSqm)), " \u33A1 (", formatNum2(am.buildingAreaPyung), "\uD3C9)")), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", null, "\uAC74\uCD95 \uADDC\uBAA8"), /*#__PURE__*/React.createElement("td", {
      colSpan: 3
    }, /*#__PURE__*/React.createElement("span", {
      className: "font-bold text-slate-900"
    }, "\uC9C0\uC0C1 ", am.aboveCount, "\uCE35 / \uC9C0\uD558 ", am.belowCount, "\uCE35"), /*#__PURE__*/React.createElement("span", {
      className: "text-[9.5px] text-slate-500"
    }, " (\uC804\uCCB4 ", am.aboveCount + am.belowCount, "\uAC1C\uCE35)"))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", null, "\uAC74\uD3D0\uC728 / \uC6A9\uC801\uB960"), /*#__PURE__*/React.createElement("td", null, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
      className: "font-bold"
    }, "\uACC4\uD68D ", formatNum2(am.bcr), "%"), " ", /*#__PURE__*/React.createElement("span", {
      className: "text-[9.5px] text-slate-500"
    }, "(\uBC95\uC815 ", formatNum2(legalBcr), "%)"), ' / ', /*#__PURE__*/React.createElement("span", {
      className: "font-bold text-fastfive-main"
    }, "\uACC4\uD68D ", formatNum2(am.far), "%"), " ", /*#__PURE__*/React.createElement("span", {
      className: "text-[9.5px] text-slate-500"
    }, "(\uBC95\uC815 ", formatNum2(legalFar), "%)"))), /*#__PURE__*/React.createElement("th", null, "\uC5F0\uBA74\uC801 / \uC804\uC6A9\uBA74\uC801"), /*#__PURE__*/React.createElement("td", null, "\uC5F0 ", /*#__PURE__*/React.createElement("span", {
      className: "font-bold"
    }, formatNum2(am.totalGrossAreaPyung), "\uD3C9"), " / \uC804\uC6A9 ", /*#__PURE__*/React.createElement("span", {
      className: "font-bold text-fastfive-main"
    }, formatNum2(am.totalExclusiveAreaPyung), "\uD3C9"))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", null, "\uC0AC\uC5C5\uAE30\uAC04 \uD569\uACC4"), /*#__PURE__*/React.createElement("td", {
      className: "font-extrabold text-fastfive-main"
    }, "\uCD1D ", am.totalPeriodMonths, "\uAC1C\uC6D4"), /*#__PURE__*/React.createElement("th", null, "\uACF5\uC815\uBCC4 \uAE30\uAC04"), /*#__PURE__*/React.createElement("td", {
      className: "text-[9.5px] font-semibold"
    }, "\uC124\uACC4 ", am.periodDesign, "M(\uCCA0\uAC70 ", am.periodDemolition, "M \uBCD1\uD589) \xB7 \uAC74\uCD95\uACF5\uC0AC ", am.periodConstruction, "M \xB7 \uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC ", am.periodInterior, "M"))))), /*#__PURE__*/React.createElement("section", null, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mb-1.5"
    }, /*#__PURE__*/React.createElement("h2", {
      className: "text-[13px] font-extrabold text-fastfive-main flex items-center gap-1.5"
    }, /*#__PURE__*/React.createElement("span", {
      className: "inline-block w-1.5 h-3.5 bg-fastfive-main rounded-sm"
    }), "[", altItem.code, "] 02. \uCE35\uBCC4 \uBA74\uC801 \uBC0F \uD65C\uC6A9 \uACC4\uD68D"), /*#__PURE__*/React.createElement("span", {
      className: "text-[9.5px] text-slate-400"
    }, "\uC804\uC6A9\uB960: ", formatNum2(am.exclusiveRatio), "%")), /*#__PURE__*/React.createElement("table", {
      className: "a4-table tabular-nums"
    }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
      className: "w-[11%]"
    }, "\uCE35\uC218"), /*#__PURE__*/React.createElement("th", {
      className: "w-[17%]"
    }, "\uC6A9\uB3C4"), /*#__PURE__*/React.createElement("th", {
      className: "w-[12%]"
    }, "\uBC14\uB2E5(\u33A1)"), /*#__PURE__*/React.createElement("th", {
      className: "w-[11%]"
    }, "\uBC14\uB2E5(\uD3C9)"), /*#__PURE__*/React.createElement("th", {
      className: "w-[12%]"
    }, "\uC804\uC6A9(\u33A1)"), /*#__PURE__*/React.createElement("th", {
      className: "w-[11%]"
    }, "\uC804\uC6A9(\uD3C9)"), /*#__PURE__*/React.createElement("th", {
      className: "w-[26%]"
    }, "\uBE44\uACE0"))), /*#__PURE__*/React.createElement("tbody", null, am.sortedFloors.map((f, idx) => /*#__PURE__*/React.createElement("tr", {
      key: f.id,
      className: idx % 2 === 1 ? 'row-alt' : ''
    }, /*#__PURE__*/React.createElement("td", {
      className: "text-center font-bold text-slate-900"
    }, f.name), /*#__PURE__*/React.createElement("td", {
      className: "text-center"
    }, f.usage || '-'), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum2(f.areaSqm)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum2(f.areaSqm * SQM_TO_PYUNG)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum2(f.exclusiveAreaSqm)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum2(f.exclusiveAreaSqm * SQM_TO_PYUNG)), /*#__PURE__*/React.createElement("td", {
      className: "text-left text-slate-600 text-[9.5px]"
    }, f.isAboveGround && f.excludeFromFar && /*#__PURE__*/React.createElement("span", {
      className: "inline-block text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded mr-1"
    }, "\uC6A9\uC801\uB960 \uC81C\uC678"), f.note && f.note !== '-' ? f.note : !f.excludeFromFar ? '-' : ''))), /*#__PURE__*/React.createElement("tr", {
      className: "row-highlight"
    }, /*#__PURE__*/React.createElement("td", {
      className: "text-center"
    }, "\uD569\uACC4"), /*#__PURE__*/React.createElement("td", {
      className: "text-center"
    }, "-"), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum2(am.totalGrossAreaSqm)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum2(am.totalGrossAreaPyung)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum2(am.totalExclusiveAreaSqm)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum2(am.totalExclusiveAreaPyung)), /*#__PURE__*/React.createElement("td", {
      className: "text-left text-[9.5px]"
    }, am.farExcludedAreaSqm > 0 ? `용적률 산정: ${formatNum2(am.totalFarAreaSqm)}㎡` : '-')))), /*#__PURE__*/React.createElement("p", {
      className: "text-[9.5px] text-slate-400 mt-1.5"
    }, "\u203B \uC0C1\uAE30 \uAC74\uCD95 \uAC1C\uC694, \uC0AC\uC5C5\uAE30\uAC04 \uBC0F \uCE35\uBCC4 \uBA74\uC801\uC740 \uCD08\uAE30 \uAE30\uD68D \uAC80\uD1A0\uC548\uC73C\uB85C, \uD5A5\uD6C4 \uC778\uD5C8\uAC00 \uBC0F \uC2E4\uC2DC\uC124\uACC4 \uACFC\uC815\uC5D0\uC11C \uC77C\uBD80 \uC870\uC815\uB420 \uC218 \uC788\uC2B5\uB2C8\uB2E4."))), /*#__PURE__*/React.createElement("div", {
      className: "border-t border-slate-200 pt-1.5 flex justify-between items-center text-[9.5px] text-slate-400"
    }, /*#__PURE__*/React.createElement("span", null, "FASTFIVE BUILDING SOLUTION \xB7 ", altItem.code, " (", altItem.title, ")"), /*#__PURE__*/React.createElement("span", {
      className: "font-bold text-slate-600 tabular-nums"
    }, String(pageNumA).padStart(2, '0'), " / ", String(totalA4Pages).padStart(2, '0')))), /*#__PURE__*/React.createElement("div", {
      className: "a4-page a4-content-page text-slate-800"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between items-center border-b-2 border-fastfive-main pb-2 mb-3"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-2"
    }, /*#__PURE__*/React.createElement("span", {
      className: "px-2 py-0.5 bg-fastfive-main text-white text-[10.5px] font-extrabold rounded"
    }, altItem.code), /*#__PURE__*/React.createElement("span", {
      className: "font-extrabold text-[12.5px] text-slate-900"
    }, altItem.title)), /*#__PURE__*/React.createElement("div", {
      className: "text-[10px] font-medium text-slate-500 truncate max-w-[90mm]"
    }, projectTitle, " \xB7 ", address)), /*#__PURE__*/React.createElement("section", {
      className: "mb-3.5"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mb-1"
    }, /*#__PURE__*/React.createElement("h2", {
      className: "text-[13px] font-extrabold text-fastfive-main flex items-center gap-1.5"
    }, /*#__PURE__*/React.createElement("span", {
      className: "inline-block w-1.5 h-3.5 bg-fastfive-main rounded-sm"
    }), "[", altItem.code, "] 03. \uCD1D \uC0AC\uC5C5\uBE44 \uBC0F \uC790\uAE08 \uC870\uB2EC \uACC4\uD68D"), /*#__PURE__*/React.createElement("span", {
      className: "text-[9.5px] text-slate-400"
    }, am.loanEnabled === false ? '대출 없음 (전액 자기자금)' : /*#__PURE__*/React.createElement(React.Fragment, null, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]: [", formatMoneyEuk(am.totalLoanAmount), ", ", formatMoneyEuk(am.totalMonthlyInterest), "]"))), /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-3 gap-2.5 mb-2.5 tabular-nums"
    }, /*#__PURE__*/React.createElement("div", {
      className: "bg-fastfive-bg border border-fastfive-light/30 rounded-lg px-3 py-1.5"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-[9.5px] font-bold text-fastfive-main mb-0.5"
    }, "\uCD1D \uC608\uC0C1 \uC0AC\uC5C5\uBE44 ", altItem.usePurchase ? '(매입가 포함)' : ''), /*#__PURE__*/React.createElement("div", {
      className: "text-[14px] font-extrabold text-fastfive-main"
    }, formatMoneyEuk(am.totalProjectCost))), /*#__PURE__*/React.createElement("div", {
      className: "bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-[9.5px] font-bold text-slate-500 mb-0.5"
    }, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), /*#__PURE__*/React.createElement("div", {
      className: "text-[11px] font-extrabold text-slate-900"
    }, am.loanEnabled === false ? /*#__PURE__*/React.createElement("span", {
      className: "text-slate-500"
    }, "\uB300\uCD9C \uC5C6\uC74C") : /*#__PURE__*/React.createElement(React.Fragment, null, "[", formatMoneyEuk(am.totalLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
      className: "text-rose-600"
    }, formatMoneyEuk(am.totalMonthlyInterest)), "]"))), /*#__PURE__*/React.createElement("div", {
      className: "bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-[9.5px] font-bold text-slate-500 mb-0.5"
    }, "\uACF5\uC0AC\uBE44 \uAE30\uC131\uC548\uBD84 \uAE30\uAC04\uC774\uC790 (", am.periodConstruction, "M)"), /*#__PURE__*/React.createElement("div", {
      className: "text-[14px] font-extrabold text-rose-600"
    }, formatMoneyEuk(am.constructionPeriodInterest)))), /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-12 gap-3 items-stretch"
    }, /*#__PURE__*/React.createElement("div", {
      className: "col-span-7"
    }, /*#__PURE__*/React.createElement("table", {
      className: "a4-table tabular-nums"
    }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
      className: "w-[35%]"
    }, "\uC0AC\uC5C5\uBE44 \uC138\uBD80 \uD56D\uBAA9"), /*#__PURE__*/React.createElement("th", {
      className: "w-[15%]"
    }, "\uAE30\uC900"), /*#__PURE__*/React.createElement("th", {
      className: "w-[26%]"
    }, "\uAE08\uC561 (\uC6D0)"), /*#__PURE__*/React.createElement("th", {
      className: "w-[24%]"
    }, "\uD3C9\uB2F9 (\uC6D0/\uD3C9)"))), /*#__PURE__*/React.createElement("tbody", null, altItem.usePurchase && /*#__PURE__*/React.createElement("tr", {
      className: "bg-amber-50/70"
    }, /*#__PURE__*/React.createElement("td", {
      className: "font-bold text-center text-amber-900"
    }, "\uBD80\uB3D9\uC0B0 \uB9E4\uC785\uBE44"), /*#__PURE__*/React.createElement("td", {
      className: "text-center text-[9px] font-bold text-amber-900"
    }, "\uB300\uC9C0"), /*#__PURE__*/React.createElement("td", {
      className: "text-right font-bold text-slate-900"
    }, formatNum(altItem.purchasePrice)), /*#__PURE__*/React.createElement("td", {
      className: "text-right font-extrabold text-amber-900"
    }, formatNum(am.units.purchase))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
      className: "font-semibold text-center bg-slate-50/70"
    }, "\uCCA0\uAC70\uBE44"), /*#__PURE__*/React.createElement("td", {
      className: "text-center text-[9px] text-slate-500"
    }, "\uAE30\uC874 \uC9C0\uC0C1\uCE35"), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(altItem.demolitionCost)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(am.units.demolition))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
      className: "font-semibold text-center bg-slate-50/70"
    }, "\uAC74\uCD95\uACF5\uC0AC\uBE44"), /*#__PURE__*/React.createElement("td", {
      className: "text-center text-[9px] text-slate-500"
    }, "\uC5F0\uBA74\uC801"), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(altItem.constructionCost)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(am.units.construction))), /*#__PURE__*/React.createElement("tr", {
      className: "bg-fastfive-bg/60"
    }, /*#__PURE__*/React.createElement("td", {
      className: "font-bold text-center text-fastfive-main"
    }, "\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC (TI)"), /*#__PURE__*/React.createElement("td", {
      className: "text-center text-[9.5px] font-bold text-fastfive-main"
    }, "\uC804\uC6A9"), /*#__PURE__*/React.createElement("td", {
      className: "text-right font-bold text-slate-900"
    }, formatNum(altItem.tiCost)), /*#__PURE__*/React.createElement("td", {
      className: "text-right font-extrabold text-fastfive-main"
    }, formatNum(am.units.ti))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
      className: "font-semibold text-center bg-slate-50/70"
    }, "\uCEE8\uC124\uD305 (\uC124\uACC4/PM \uB4F1)"), /*#__PURE__*/React.createElement("td", {
      className: "text-center text-[9px] text-slate-500"
    }, "\uC5F0\uBA74\uC801"), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(altItem.consultingCost)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(am.units.consulting))), /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("td", {
      className: "font-semibold text-center bg-slate-50/70"
    }, "\uAE30\uD0C0 \uC608\uBE44\uBE44"), /*#__PURE__*/React.createElement("td", {
      className: "text-center text-[9px] text-slate-500"
    }, "\uC5F0\uBA74\uC801"), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(altItem.otherCost)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(am.units.other))), /*#__PURE__*/React.createElement("tr", {
      className: "row-highlight"
    }, /*#__PURE__*/React.createElement("td", {
      className: "text-center"
    }, "\uACF5\uC0AC\uBE44 \uD569\uACC4 (\uAC74\uCD95+\uC778\uD14C\uB9AC\uC5B4)"), /*#__PURE__*/React.createElement("td", {
      className: "text-center text-[9px]"
    }, "\uC5F0\uBA74\uC801"), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(am.pureConstructionCost)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(am.units.pureConstruction))), /*#__PURE__*/React.createElement("tr", {
      className: "row-primary"
    }, /*#__PURE__*/React.createElement("td", {
      className: "text-center"
    }, "\uCD1D \uC0AC\uC5C5\uBE44 \uD569\uACC4 ", altItem.usePurchase ? '(매입포함)' : '(전체)'), /*#__PURE__*/React.createElement("td", {
      className: "text-center text-[9px]"
    }, "\uC5F0\uBA74\uC801"), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(am.totalProjectCost)), /*#__PURE__*/React.createElement("td", {
      className: "text-right"
    }, formatNum(am.units.total)))))), /*#__PURE__*/React.createElement("div", {
      className: "col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col justify-between tabular-nums"
    }, am.loanEnabled === false ? /*#__PURE__*/React.createElement("div", {
      className: "text-[11px] text-slate-600 leading-relaxed"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-[11px] font-extrabold text-slate-800 pb-1 mb-2 border-b border-slate-200"
    }, "\uC790\uAE08 \uC870\uB2EC"), "\uB300\uCD9C \uC5C6\uC74C (\uC804\uC561 \uC790\uAE30\uC790\uAE08)", /*#__PURE__*/React.createElement("br", null), "\uB300\uCD9C\uAE08\uC561\xB7\uC774\uC790 0\uC6D0 \xB7 \uC790\uAE30\uC790\uAE08 ", /*#__PURE__*/React.createElement("b", {
      className: "text-slate-900"
    }, formatMoneyEuk(am.equityAmount))) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: "space-y-2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-[11px] font-extrabold text-slate-800 pb-1 border-b border-slate-200"
    }, "\uB300\uCD9C \uAD6C\uBD84\uBCC4 [\uAE08\uC561, \uC6D4 \uC774\uC790]"), /*#__PURE__*/React.createElement("div", {
      className: "text-[10px] space-y-0.5"
    }, /*#__PURE__*/React.createElement("div", {
      className: "font-bold text-slate-700"
    }, "\uB9E4\uC785\uAE08\uC561 \uB300\uBE44 \uB300\uCD9C (LTV ", formatNum2(altItem.purchaseLoanRatio), "% \xB7 ", formatNum2(altItem.purchaseInterestRate), "%)"), /*#__PURE__*/React.createElement("div", {
      className: "font-extrabold text-slate-900"
    }, "[", formatMoneyEuk(am.purchaseLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
      className: "text-rose-600"
    }, formatMoneyEuk(am.purchaseMonthlyInterest), "/\uC6D4"), "]")), /*#__PURE__*/React.createElement("div", {
      className: "text-[10px] space-y-0.5 pt-1.5 border-t border-slate-200"
    }, /*#__PURE__*/React.createElement("div", {
      className: "font-bold text-fastfive-main"
    }, "\uACF5\uC0AC\uBE44 \uB300\uCD9C (LTV ", formatNum2(altItem.constructionLoanRatio), "% \xB7 ", formatNum2(altItem.constructionInterestRate), "% \xB7 \uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC ", altItem.includeTiInConstructionLoan ? '포함' : '제외', ")"), /*#__PURE__*/React.createElement("div", {
      className: "font-extrabold text-slate-900"
    }, "[", formatMoneyEuk(am.constructionLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
      className: "text-rose-600"
    }, formatMoneyEuk(am.constructionFullMonthlyInterest), "/\uC6D4"), "]"), /*#__PURE__*/React.createElement("div", {
      className: "text-[9px] text-rose-600 font-bold"
    }, "\uAC74\uCD95\uACF5\uC0AC ", am.periodConstruction, "M \uAE30\uC131\uC548\uBD84 \uAE30\uAC04\uC774\uC790: ", formatMoneyEuk(am.constructionPeriodInterest)))), /*#__PURE__*/React.createElement("div", {
      className: "mt-2 pt-1.5 border-t border-slate-300 bg-fastfive-bg px-2.5 py-1.5 rounded text-[10px]"
    }, /*#__PURE__*/React.createElement("div", {
      className: "font-bold text-fastfive-main"
    }, "[\uCD1D \uB300\uCD9C\uAE08\uC561, \uC6D4 \uC774\uC790]"), /*#__PURE__*/React.createElement("div", {
      className: "font-extrabold text-slate-900"
    }, "[", formatMoneyEuk(am.totalLoanAmount), ", ", /*#__PURE__*/React.createElement("span", {
      className: "text-rose-600"
    }, formatMoneyEuk(am.totalMonthlyInterest), "/\uC6D4"), "]")))))), /*#__PURE__*/React.createElement("section", {
      className: "mb-3"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mb-1"
    }, /*#__PURE__*/React.createElement("h2", {
      className: "text-[13px] font-extrabold text-fastfive-main flex items-center gap-1.5"
    }, /*#__PURE__*/React.createElement("span", {
      className: "inline-block w-1.5 h-3.5 bg-fastfive-main rounded-sm"
    }), "[", altItem.code, "] 04. \uC784\uB300 \uC218\uC775 \uC2DC\uB098\uB9AC\uC624 \uBC0F \uC608\uC0C1 \uB9E4\uAC01\uAC00 \uBD84\uC11D"), /*#__PURE__*/React.createElement("span", {
      className: "text-[10px] font-bold text-fastfive-main bg-fastfive-bg px-2 py-0.5 rounded"
    }, "\uC801\uC6A9 Cap Rate: ", formatNum2(altItem.capRate), "%")), /*#__PURE__*/React.createElement("table", {
      className: "a4-table tabular-nums"
    }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
      className: "w-[24%]"
    }, "\uC218\uC775 \uC2DC\uB098\uB9AC\uC624 \uAD6C\uBD84"), /*#__PURE__*/React.createElement("th", {
      className: "w-[19%]"
    }, "\uC6D4 \uC784\uB300\uB8CC"), /*#__PURE__*/React.createElement("th", {
      className: "w-[21%]"
    }, "\uC5F0 \uC784\uB300\uB8CC (NOI \uB300\uC6A9)"), /*#__PURE__*/React.createElement("th", {
      className: "w-[14%]"
    }, "\uCD1D\uC0AC\uC5C5\uBE44 \uC218\uC775\uB960"), /*#__PURE__*/React.createElement("th", {
      className: "w-[22%]"
    }, "\uC608\uC0C1 \uB9E4\uAC01\uAC00 (Exit Value)"))), /*#__PURE__*/React.createElement("tbody", null, am.activeScenarios.map(sc => {
      const isPrimaryRow = sc.isPrimary;
      const isSubHighlight = (sc.key === 'mg' || sc.key === 'fixed') && !isPrimaryRow;
      return /*#__PURE__*/React.createElement("tr", {
        key: sc.key,
        className: isPrimaryRow ? 'row-primary' : isSubHighlight ? 'row-highlight' : ''
      }, /*#__PURE__*/React.createElement("td", {
        className: "text-center font-bold"
      }, sc.label), /*#__PURE__*/React.createElement("td", {
        className: "text-right"
      }, formatMoneyEuk(sc.monthly)), /*#__PURE__*/React.createElement("td", {
        className: "text-right"
      }, formatMoneyEuk(sc.annual)), /*#__PURE__*/React.createElement("td", {
        className: "text-center font-extrabold"
      }, formatNum2(sc.yieldRate), "%"), /*#__PURE__*/React.createElement("td", {
        className: "text-right font-extrabold text-[11.5px]"
      }, formatMoneyEuk(sc.salePrice)));
    })))), /*#__PURE__*/React.createElement("section", {
      className: "bg-fastfive-bg/70 border border-fastfive-light/30 rounded-xl p-2.5"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-[10.5px] font-extrabold text-fastfive-main mb-0.5 flex items-center gap-1.5"
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "check-circle-2",
      size: 13,
      className: "text-fastfive-main"
    }), "[", altItem.code, "] ", altItem.title, " \xB7 \uAC80\uD1A0 \uC758\uACAC"), /*#__PURE__*/React.createElement("p", {
      className: "text-[9.5px] leading-[1.5] text-slate-700 break-keep"
    }, /*#__PURE__*/React.createElement("strong", {
      className: "text-slate-900"
    }, altItem.code, "(", altItem.title, ")"), "\uC740 \uC804\uCCB4 \uC0AC\uC5C5\uAE30\uAC04 ", /*#__PURE__*/React.createElement("strong", {
      className: "text-slate-900"
    }, am.totalPeriodMonths, "\uAC1C\uC6D4"), "(\uC124\uACC4 ", am.periodDesign, "M[\uCCA0\uAC70 ", am.periodDemolition, "M \uBCD1\uD589]\xB7\uAC74\uCD95\uACF5\uC0AC ", am.periodConstruction, "M\xB7\uC778\uD14C\uB9AC\uC5B4\uACF5\uC0AC ", am.periodInterior, "M), \uCD1D \uC0AC\uC5C5\uBE44 ", /*#__PURE__*/React.createElement("strong", {
      className: "text-fastfive-main"
    }, formatMoneyEuk(am.totalProjectCost)), "\uC73C\uB85C \uACC4\uD68D\uB418\uC5C8\uC2B5\uB2C8\uB2E4. \uCD1D \uB300\uCD9C\uC740 ", /*#__PURE__*/React.createElement("strong", {
      className: "text-slate-900"
    }, "[", formatMoneyEuk(am.totalLoanAmount), ", \uC6D4 \uC774\uC790 ", formatMoneyEuk(am.totalMonthlyInterest), "]"), "(\uB9E4\uC785\uB300\uCD9C [", formatMoneyEuk(am.purchaseLoanAmount), ", ", formatMoneyEuk(am.purchaseMonthlyInterest), "/\uC6D4], \uACF5\uC0AC\uBE44\uB300\uCD9C [", formatMoneyEuk(am.constructionLoanAmount), ", ", formatMoneyEuk(am.constructionFullMonthlyInterest), "/\uC6D4], \uAE30\uC131\uC548\uBD84 \uAE30\uAC04\uC774\uC790 ", formatMoneyEuk(am.constructionPeriodInterest), ")\uC774\uBA70,", /*#__PURE__*/React.createElement("strong", {
      className: "text-slate-900"
    }, " ", am.primaryScenario.label), " \uAE30\uC900 \uC218\uC775\uB960 ", /*#__PURE__*/React.createElement("strong", {
      className: "text-fastfive-main"
    }, formatNum2(am.primaryScenario.yieldRate), "%"), ", \uC608\uC0C1 \uB9E4\uAC01\uAC00 ", /*#__PURE__*/React.createElement("strong", {
      className: "text-fastfive-main"
    }, formatMoneyEuk(am.primaryScenario.salePrice)), "\uB85C \uBD84\uC11D\uB429\uB2C8\uB2E4."), altItem.customOpinion && altItem.customOpinion.trim() !== '' && /*#__PURE__*/React.createElement("div", {
      className: "mt-1.5 pt-1.5 border-t border-fastfive-main/20 text-[9.5px] leading-[1.5] text-slate-800 whitespace-pre-line break-keep"
    }, /*#__PURE__*/React.createElement("strong", {
      className: "text-fastfive-main mr-1"
    }, "\u2022 \uCD94\uAC00 \uAC80\uD1A0 \uC758\uACAC :"), altItem.customOpinion))), /*#__PURE__*/React.createElement("div", {
      className: "border-t border-slate-200 pt-1.5 flex justify-between items-center text-[9.5px] text-slate-400"
    }, /*#__PURE__*/React.createElement("span", null, "FASTFIVE BUILDING SOLUTION \xB7 ", altItem.code, " (", altItem.title, ")"), /*#__PURE__*/React.createElement("span", {
      className: "font-bold text-slate-600 tabular-nums"
    }, String(pageNumB).padStart(2, '0'), " / ", String(totalA4Pages).padStart(2, '0')))));
  })), showDriveModal && /*#__PURE__*/React.createElement("div", {
    className: "fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4",
    onClick: closeDriveModal
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-auto",
    onClick: e => e.stopPropagation(),
    "data-testid": "drive-modal"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-100"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "text-base font-extrabold text-slate-900"
  }, "Google \uB4DC\uB77C\uC774\uBE0C \uC800\uC7A5\uC18C"), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 mt-0.5"
  }, "\uD68C\uC0AC \uACC4\uC815(fastfive.co.kr)\uC73C\uB85C Google \uB85C\uADF8\uC778\uC744 \uD558\uACE0, \uD68C\uC0AC \uACF5\uC720\uB4DC\uB77C\uC774\uBE0C\uC758 \uAD6C(\uC790\uCE58\uAD6C) \uD3F4\uB354\uC5D0 \uB0A0\uC9DC\xB7\uBC84\uC804\uBCC4 JSON \uD30C\uC77C\uB85C \uC9C1\uC811 \uC800\uC7A5\uD569\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-close",
    onClick: closeDriveModal,
    className: "text-slate-400 hover:text-slate-700 shrink-0"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "x",
    size: 18
  }))), /*#__PURE__*/React.createElement("div", {
    className: "px-5 py-4 space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-1.5"
  }, /*#__PURE__*/React.createElement("label", {
    className: "text-xs font-bold text-slate-700"
  }, "Google OAuth \uD074\uB77C\uC774\uC5B8\uD2B8 ID ", /*#__PURE__*/React.createElement("span", {
    className: "font-normal text-slate-400"
  }, "\u2014 \uC6F9 \uC560\uD50C\uB9AC\uCF00\uC774\uC158 OAuth 2.0 \uD074\uB77C\uC774\uC5B8\uD2B8 ID")), /*#__PURE__*/React.createElement("input", {
    type: "text",
    "data-testid": "drive-client-id",
    value: driveCfg.clientId || '',
    onChange: e => updateDriveCfg({
      clientId: e.target.value
    }),
    placeholder: "1234567890-xxxxxxxx.apps.googleusercontent.com",
    autoComplete: "off",
    spellCheck: false,
    className: "w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-fastfive-light focus:outline-none"
  }), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 leading-relaxed"
  }, "\uD074\uB77C\uC774\uC5B8\uD2B8 ID\uB294 \uC774 \uBE0C\uB77C\uC6B0\uC800(localStorage)\uC5D0\uB9CC \uC800\uC7A5\uB418\uBA70 \uC0AC\uC774\uD2B8\uC5D0\uB294 \uD3EC\uD568\uB418\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. Google Cloud \uCF58\uC194\uC5D0\uC11C Drive API \uC0AC\uC6A9 \uC124\uC815, OAuth \uB3D9\uC758 \uD654\uBA74 ", /*#__PURE__*/React.createElement("b", null, "\uB0B4\uBD80(Internal)"), ", \uC2B9\uC778\uB41C \uC790\uBC14\uC2A4\uD06C\uB9BD\uD2B8 \uC6D0\uBCF8 ", /*#__PURE__*/React.createElement("code", null, "https://fastfive-vc.github.io"), " \uB97C \uB4F1\uB85D\uD574\uC57C \uD569\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("div", {
    className: "rounded-lg border border-slate-200 bg-slate-50 p-3"
  }, driveAuth ? /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "min-w-0"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500"
  }, "\uB85C\uADF8\uC778\uD55C \uACC4\uC815"), /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-email",
    className: "text-xs font-bold text-slate-800 truncate"
  }, driveAuth.email)), /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-logout-btn",
    onClick: handleDriveLogout,
    className: "px-3 py-1.5 bg-white border border-slate-200 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-100 shrink-0"
  }, "\uB85C\uADF8\uC544\uC6C3")) : /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 leading-relaxed"
  }, "\uC800\uC7A5\xB7\uBD88\uB7EC\uC624\uAE30\uB97C \uB204\uB974\uBA74 Google \uB85C\uADF8\uC778 \uCC3D\uC774 \uC5F4\uB9BD\uB2C8\uB2E4.", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "\uD68C\uC0AC \uACC4\uC815(@fastfive.co.kr)\uB9CC \uC0AC\uC6A9\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-login-btn",
    disabled: driveLoggingIn || !!driveBusy,
    onClick: handleDriveLogin,
    className: "px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 shrink-0 disabled:opacity-50"
  }, driveLoggingIn ? '로그인 중…' : 'Google 로그인'))), driveMsg && /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-msg",
    className: `rounded-lg border p-2.5 text-[11px] font-semibold ${driveMsg.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : driveMsg.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-slate-50 border-slate-200 text-slate-600'}`
  }, driveMsg.text), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap items-center gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-load-btn",
    disabled: !!driveBusy || driveLoggingIn,
    onClick: handleDriveLoad,
    className: "px-4 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 flex items-center gap-1.5 disabled:opacity-50"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "upload",
    size: 14
  }), " ", driveBusy === 'load' ? '불러오는 중…' : '드라이브에서 불러오기'), /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-save-btn",
    disabled: !!driveBusy || driveLoggingIn,
    onClick: handleDriveSave,
    className: "px-4 py-2 bg-fastfive-main text-white text-xs font-bold rounded-lg hover:bg-fastfive-dark flex items-center gap-1.5 disabled:opacity-50"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "cloud",
    size: 14
  }), " ", driveBusy === 'save' ? '저장 중…' : '드라이브에 저장')), /*#__PURE__*/React.createElement("div", {
    className: "rounded-lg border border-slate-200 overflow-hidden"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-start justify-between gap-2 px-3 py-2.5 bg-slate-50 border-b border-slate-100"
  }, /*#__PURE__*/React.createElement("div", {
    className: "min-w-0"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-xs font-bold text-slate-800"
  }, "\uC800\uC7A5\uB41C \uD504\uB85C\uC81D\uD2B8"), /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500 mt-0.5 leading-relaxed"
  }, "\uAD6C \uD3F4\uB354\uB97C \uB204\uB974\uBA74 \uADF8 \uC548\uC758 \uC800\uC7A5 \uD30C\uC77C\uC744 \uCD5C\uC2E0\uC21C\uC73C\uB85C \uBCF4\uACE0, \uAC80\uC0C9\uC5B4\uB85C \uC804\uCCB4 \uAD6C \uD3F4\uB354\uC758 \uD30C\uC77C\uC744 \uCC3E\uC744 \uC218 \uC788\uC2B5\uB2C8\uB2E4. \uD30C\uC77C\uC744 \uB204\uB974\uBA74 \uBC14\uB85C \uB300\uC2DC\uBCF4\uB4DC\uC5D0 \uC5F4\uB9BD\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-list-refresh-btn",
    disabled: !!driveBusy || driveLoggingIn,
    onClick: handleDriveList,
    className: "px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 flex items-center gap-1.5 shrink-0 disabled:opacity-50"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "refresh-cw",
    size: 13
  }), " ", driveBusy === 'list' ? '목록 불러오는 중…' : '목록불러오기')), /*#__PURE__*/React.createElement("div", {
    className: "px-3 py-2 border-b border-slate-100 bg-white"
  }, /*#__PURE__*/React.createElement("div", {
    className: "relative"
  }, /*#__PURE__*/React.createElement("span", {
    className: "absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "search",
    size: 13
  })), /*#__PURE__*/React.createElement("input", {
    type: "text",
    "data-testid": "drive-search-input",
    value: driveSearch,
    onChange: e => handleDriveSearchChange(e.target.value),
    placeholder: "\uD30C\uC77C\uBA85\xB7\uC8FC\uC18C\xB7\uAD6C \uC774\uB984\uC73C\uB85C \uAC80\uC0C9 (\uC608: \uC11D\uCD0C\uB3D9, \uC1A1\uD30C\uAD6C)",
    autoComplete: "off",
    spellCheck: false,
    className: "w-full pl-7 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-fastfive-light focus:outline-none"
  }), driveSearch && /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-search-clear",
    onClick: handleDriveSearchClear,
    "aria-label": "\uAC80\uC0C9\uC5B4 \uC9C0\uC6B0\uAE30",
    className: "absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "x",
    size: 12
  }))), driveSearchActive && /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-search-summary",
    className: "text-[10.5px] text-slate-500 mt-1.5"
  }, Array.isArray(driveAllItems) ? "‘" + driveSearchQuery + "’ 검색 결과 " + driveSearchItems.length + "개" : '검색할 목록이 없습니다. 먼저 [목록불러오기]를 눌러 주세요.')), !driveSearchActive && driveFolder && /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-folder-bar",
    className: "flex items-center justify-between gap-2 px-3 py-2 bg-fastfive-bg/60 border-b border-slate-100"
  }, /*#__PURE__*/React.createElement("div", {
    className: "min-w-0"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-[10.5px] text-slate-500"
  }, "\uC800\uC7A5 \uB8E8\uD2B8 / \uD3F4\uB354"), /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-folder-path",
    className: "text-xs font-bold text-slate-800 truncate flex items-center gap-1"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "folder",
    size: 13,
    className: "text-fastfive-main"
  }), /*#__PURE__*/React.createElement("span", {
    className: "truncate"
  }, driveFolder.name || driveFolder.district || driveFolder.folderName || '구'), /*#__PURE__*/React.createElement("span", {
    className: "font-normal text-slate-500 shrink-0"
  }, "\xB7 ", driveFolderItems.length, "\uAC1C"))), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-1.5 shrink-0"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-back-btn",
    disabled: !!driveBusy || driveLoggingIn,
    onClick: handleDriveFolderBack,
    className: "px-2.5 py-1.5 bg-white border border-slate-200 text-slate-700 text-[11px] font-bold rounded-lg hover:bg-slate-100 flex items-center gap-1 disabled:opacity-50"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "arrow-left",
    size: 12
  }), " \uB4A4\uB85C"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-testid": "drive-all-folders-btn",
    disabled: !!driveBusy || driveLoggingIn,
    onClick: handleDriveFolderBack,
    className: "px-2.5 py-1.5 bg-white border border-slate-200 text-slate-700 text-[11px] font-bold rounded-lg hover:bg-slate-100 disabled:opacity-50"
  }, "\uC804\uCCB4 \uD3F4\uB354"))), !driveSearchActive && !driveFolder && driveFolders.length > 0 && /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-folders-summary",
    className: "px-3 py-1.5 text-[10.5px] text-slate-500 bg-slate-50/60 border-b border-slate-100"
  }, "\uAD6C \uD3F4\uB354 ", driveFolders.length, "\uAC1C \xB7 \uC800\uC7A5 \uD30C\uC77C ", driveFoldersTotalFiles, "\uAC1C"), /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-list",
    className: "max-h-72 overflow-auto divide-y divide-slate-100"
  }, driveSearchActive ? driveSearchItems.length === 0 ? /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-list-empty",
    className: "px-3 py-3 text-[11px] text-slate-500 leading-relaxed"
  }, !Array.isArray(driveAllItems) ? '검색할 목록이 없습니다. Google 로그인 후 [목록불러오기]를 눌러 저장된 프로젝트를 불러와 주세요.' : "‘" + driveSearchQuery + "’에 해당하는 저장 파일이 없습니다.") : driveSearchItems.map((item, idx) => driveFileRow(item, idx, 'search')) : driveFolder ? !driveFolderLoaded ? /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-list-empty",
    className: "px-3 py-3 text-[11px] text-slate-500 leading-relaxed"
  }, driveBusy === 'folder' ? "'" + (driveFolder.name || driveFolder.district || '') + "' 폴더의 저장 파일을 불러오는 중…" : '폴더를 눌러 저장 파일을 불러옵니다.') : driveFolderItems.length === 0 ? /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-list-empty",
    className: "px-3 py-3 text-[11px] text-slate-500 leading-relaxed"
  }, "\uC774 \uD3F4\uB354\uC5D0 \uC800\uC7A5\uB41C \uD30C\uC77C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. \uBA3C\uC800 [\uB4DC\uB77C\uC774\uBE0C\uC5D0 \uC800\uC7A5]\uC744 \uB20C\uB7EC \uC8FC\uC138\uC694.") : driveFolderItems.map((item, idx) => driveFileRow(item, idx, 'folder')) : driveFolders.length === 0 ? /*#__PURE__*/React.createElement("div", {
    "data-testid": "drive-list-empty",
    className: "px-3 py-3 text-[11px] text-slate-500 leading-relaxed"
  }, driveBusy === 'list' ? '저장된 구 폴더 목록을 불러오는 중…' : driveFoldersLoaded ? '저장된 구 폴더가 없습니다. 먼저 [드라이브에 저장]을 누르면 구 폴더가 만들어집니다.' : driveAuth ? '[목록불러오기]를 누르면 드라이브의 구 폴더 목록을 불러옵니다.' : 'Google 로그인 후 [목록불러오기]를 누르면 저장된 구 폴더를 불러옵니다.') : driveFolders.map((folder, idx) => {
    const folderId = folder.folderId || folder.id;
    const folderName = folder.name || folder.district || folder.folderName || '';
    return /*#__PURE__*/React.createElement("button", {
      key: (folderId || 'folder') + '-' + idx,
      type: "button",
      "data-testid": "drive-folder-item",
      "data-folder-id": folderId || '',
      "data-folder-name": folderName,
      "data-file-count": folder.count || 0,
      disabled: !!driveBusy || driveLoggingIn,
      onClick: () => handleDriveFolderOpen(folder),
      className: "w-full text-left px-3 py-2 hover:bg-slate-50 disabled:opacity-50 flex items-center justify-between gap-2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-2 min-w-0"
    }, /*#__PURE__*/React.createElement(Icon, {
      name: "folder",
      size: 15,
      className: "text-fastfive-main"
    }), /*#__PURE__*/React.createElement("div", {
      className: "min-w-0"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-xs font-bold text-slate-800 truncate"
    }, folderName), /*#__PURE__*/React.createElement("div", {
      className: "text-[10.5px] text-slate-500 mt-0.5 truncate"
    }, folder.latestDate ? '최근 저장 ' + (folder.latestDateLabel || folder.latestDate) + (folder.latestAddressLabel ? ' · ' + folder.latestAddressLabel : '') : '저장 파일 없음'))), /*#__PURE__*/React.createElement("div", {
      className: "text-[11px] font-bold text-slate-600 shrink-0 tabular-nums",
      "data-testid": "drive-folder-count"
    }, folder.count || 0, "\uAC1C"));
  }))), /*#__PURE__*/React.createElement("div", {
    className: "text-[11px] text-slate-500 leading-relaxed space-y-1"
  }, /*#__PURE__*/React.createElement("div", null, "\uD604\uC7AC \uC8FC\uC18C\uC5D0\uC11C \uAD6C(\uC608: \uC1A1\uD30C\uAD6C)\uB97C \uBF51\uC544 \uC800\uC7A5 \uB8E8\uD2B8 \uD3F4\uB354 \uC544\uB798 \uADF8 \uAD6C \uD3F4\uB354\uC5D0 ", /*#__PURE__*/React.createElement("code", null, "<\uC8FC\uC18C>_<YYMMDD>_v1.json"), " \uD30C\uC77C\uB85C \uC800\uC7A5\uD569\uB2C8\uB2E4(\uC5C6\uB294 \uAD6C \uD3F4\uB354\uB294 \uC790\uB3D9 \uC0DD\uC131)."), /*#__PURE__*/React.createElement("div", null, "\uAC19\uC740 \uB0A0 \uAC19\uC740 \uC8FC\uC18C\uB97C \uB2E4\uC2DC \uC800\uC7A5\uD558\uBA74 \uAE30\uC874 \uD30C\uC77C\uC744 \uB36E\uC5B4\uC4F0\uC9C0 \uC54A\uACE0 ", /*#__PURE__*/React.createElement("b", null, "v1.1 \u2192 v1.2"), " \uC21C\uC73C\uB85C \uC0C8 \uBC84\uC804 \uD30C\uC77C\uC744 \uB9CC\uB4ED\uB2C8\uB2E4. \uB0A0\uC9DC\uAC00 \uBC14\uB00C\uBA74 \uADF8 \uB0A0 v1\uBD80\uD130 \uB2E4\uC2DC \uC2DC\uC791\uD569\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, "\uC800\uC7A5\uB41C \uD504\uB85C\uC81D\uD2B8"), "\uB294 \uC800\uC7A5 \uB8E8\uD2B8 \uC544\uB798 \uAD6C \uD3F4\uB354(", /*#__PURE__*/React.createElement("code", null, "_\uBC31\uC5C5"), " \uB4F1 \uAD6C \uD3F4\uB354\uAC00 \uC544\uB2CC \uD56D\uBAA9 \uC81C\uC678)\uB97C \uD3F4\uB354\uBA85 \uBAA9\uB85D\uC73C\uB85C \uBCF4\uC5EC \uC8FC\uBA70(\uC800\uC7A5 \uD30C\uC77C\uC774 \uC5C6\uB294 \uBE48 \uD3F4\uB354\uB294 \uC81C\uC678), \uD3F4\uB354\uB97C \uB204\uB974\uBA74 \uADF8 \uC548\uC758 \uC800\uC7A5 \uD30C\uC77C\uC744 \uC8FC\uC18C \uAC00\uB098\uB2E4\uC21C(\uAC19\uC740 \uC8FC\uC18C\uB294 v1 \u2192 v1.1 \uC21C)\uC73C\uB85C \uBCF4\uC5EC \uC90D\uB2C8\uB2E4. \uD56D\uBAA9\uC744 \uB204\uB974\uBA74 \uADF8 \uD30C\uC77C\uC744 \uC77D\uC5B4 \uD654\uBA74\uC5D0 \uBC14\uB85C \uC801\uC6A9\uD569\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("div", null, "\uAC80\uC0C9\uCE78\uC5D0 \uC785\uB825\uD558\uBA74 \uAD6C \uD3F4\uB354\uC640 \uBB34\uAD00\uD558\uAC8C ", /*#__PURE__*/React.createElement("b", null, "\uC804\uCCB4 \uAD6C \uD3F4\uB354\uC758 \uC800\uC7A5 \uD30C\uC77C"), "\uC744 \uD30C\uC77C\uBA85\xB7\uC8FC\uC18C\xB7\uAD6C \uC774\uB984\uC73C\uB85C \uAC78\uB7EC \uBCF4\uC5EC \uC8FC\uACE0(\uACB0\uACFC\uC5D0 \uAD6C \uD3F4\uB354\uBA85 \uD45C\uC2DC), \uAC80\uC0C9\uC5B4\uB97C \uC9C0\uC6B0\uBA74 \uD3F4\uB354 \uBAA9\uB85D\uC73C\uB85C \uB3CC\uC544\uAC11\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, "\uB4DC\uB77C\uC774\uBE0C\uC5D0\uC11C \uBD88\uB7EC\uC624\uAE30"), "\uB294 \uD604\uC7AC \uC8FC\uC18C\uC758 \uAD6C \uD3F4\uB354\uC5D0\uC11C \uAC19\uC740 \uC8FC\uC18C\uC758 \uAC00\uC7A5 \uCD5C\uADFC \uB0A0\uC9DC\xB7\uAC00\uC7A5 \uB192\uC740 \uBC84\uC804 \uD30C\uC77C\uC744 \uC77D\uC2B5\uB2C8\uB2E4(\uAC19\uC740 \uC8FC\uC18C \uD30C\uC77C\uC774 \uC5C6\uC73C\uBA74 \uADF8 \uAD6C \uD3F4\uB354\uC758 \uAC00\uC7A5 \uCD5C\uADFC \uD30C\uC77C)."), /*#__PURE__*/React.createElement("div", null, "\uD604\uC7AC \uD654\uBA74\uC758 \uB300\uC9C0 \uC870\uAC74\uACFC ALT 4\uAC1C\uAC00 \uC800\uC7A5 \uB300\uC0C1\uC774\uBA70, API \uD0A4\xB7\uC704\uCE58\uB3C4 \uC774\uBBF8\uC9C0\xB7\uADDC\uBAA8\uB3C4 \uC785\uB825\uC740 \uC774 \uBE0C\uB77C\uC6B0\uC800\uC5D0\uB9CC \uB0A8\uC2B5\uB2C8\uB2E4. \uAE30\uC874 ", /*#__PURE__*/React.createElement("b", null, "Data \uC800\uC7A5"), "\xB7", /*#__PURE__*/React.createElement("b", null, "Data \uC5F4\uAE30"), "(\uB85C\uCEEC \uD30C\uC77C)\uB3C4 \uADF8\uB300\uB85C \uC4F8 \uC218 \uC788\uC2B5\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", null, "\uB85C\uADF8\uC778\uD55C \uD68C\uC0AC \uACC4\uC815\uC774 \uC800\uC7A5 \uACF5\uC720\uB4DC\uB77C\uC774\uBE0C\uC640 \uC800\uC7A5 \uB8E8\uD2B8 \uD3F4\uB354\uC5D0 \uC811\uADFC \uAD8C\uD55C\uC774 \uC788\uC5B4\uC57C"), " \uC800\uC7A5\xB7\uBD88\uB7EC\uC624\uAE30\uAC00 \uB429\uB2C8\uB2E4. \uAD8C\uD55C\uC774 \uC5C6\uC73C\uBA74 Drive API \uC624\uB958\uB85C \uC548\uB0B4\uB429\uB2C8\uB2E4."))))));
}
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      error: null
    };
  }
  static getDerivedStateFromError(error) {
    return {
      error
    };
  }
  render() {
    if (this.state.error) {
      return /*#__PURE__*/React.createElement("div", {
        className: "p-8 max-w-2xl mx-auto my-10 bg-rose-50 border border-rose-200 rounded-2xl text-rose-900"
      }, /*#__PURE__*/React.createElement("div", {
        className: "font-extrabold text-base mb-2"
      }, "\uD654\uBA74 \uB80C\uB354\uB9C1 \uC911 \uC624\uB958\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4"), /*#__PURE__*/React.createElement("pre", {
        className: "text-xs bg-white p-4 rounded-xl border border-rose-200 overflow-auto"
      }, String(this.state.error && this.state.error.message || this.state.error)));
    }
    return this.props.children;
  }
}

// 데이터(data.json)·로고 이미지를 받은 뒤 React 앱을 마운트한다.
// (http(s) 로 서빙된 웹 루트에서 동작하도록 상대 경로를 쓴다.)
const assetToDataUrl = async url => {
  const res = await fetch(url, {
    cache: 'no-store'
  });
  if (!res.ok) throw new Error('이미지 파일을 열지 못했습니다: ' + url + ' (HTTP ' + res.status + ')');
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('이미지 변환에 실패했습니다: ' + url));
    reader.readAsDataURL(blob);
  });
};
const showFatal = message => {
  const el = document.getElementById('root');
  if (!el) return;
  el.innerHTML = '<div style="max-width:600px;margin:64px auto;padding:24px;border:1px solid #fecdd3;background:#fff1f2;border-radius:16px;color:#881337;font-family:Pretendard,sans-serif;line-height:1.7"><div style="font-weight:800;margin-bottom:8px;font-size:15px">페이지를 열지 못했습니다</div><div style="font-size:13px">' + message + '</div></div>';
};
const bootstrap = async () => {
  try {
    const [dataRes, logoDefault, logoWhite] = await Promise.all([fetch('data.json', {
      cache: 'no-store'
    }), assetToDataUrl('img/logo-default.png'), assetToDataUrl('img/logo-white.png')]);
    if (!dataRes.ok) throw new Error('data.json 을 불러오지 못했습니다 (HTTP ' + dataRes.status + ').');
    const data = await dataRes.json();
    DEFAULTS = data || {};
    INITIAL_ALTS = Array.isArray(DEFAULTS.alts) ? DEFAULTS.alts : [];
    DEFAULT_LOGO_DATA_URI = logoDefault;
    DEFAULT_LOGO_PATH = logoDefault;
    WHITE_LOGO_DATA_URI = logoWhite;
    const root = ReactDOM.createRoot(document.getElementById('root'));
    root.render(/*#__PURE__*/React.createElement(ErrorBoundary, null, /*#__PURE__*/React.createElement(App, null)));
  } catch (err) {
    console.error(err);
    showFatal('이 페이지는 http(s) 주소로 열어야 합니다. web 폴더에서 <code>python3 -m http.server 8080</code> 을 실행한 뒤 <code>http://localhost:8080/</code> 로 접속하거나, GitHub Pages 에 배포한 주소로 열어 주세요.<br>(' + String(err && err.message || err) + ')');
  }
};
bootstrap();
