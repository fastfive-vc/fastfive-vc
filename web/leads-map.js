/* FASTFIVE 물건관리 — 지도 영역 (Naver Maps v3)
 *
 * 페이지(leads.js)는 아래 인터페이스만 호출한다:
 *
 *   const map = FastFiveLeadsMap.create(container, { onSelect(building) })
 *   map.setBuildings(list, { totalMatched })  // 현재 목록(좌표가 있는 건물만 마커로)
 *   map.setBadges(byKey)                       // 활동 요약 Map (제안서 발송 등)
 *   map.setLegend(items)                       // [{ label, color }] — 작업모드 범례
 *   map.setFfToggle({ on })                    // FF지점 표시 on/off 스위치
 *   map.setDealToggle({ on })                  // 상업용건물 실거래 레이어 on/off 스위치 (null 이면 숨김)
 *   map.setDeals(deals, { visible, meta })     // 상업용건물 매매 실거래 — 줌별 묶음 평균 평당가 마커
 *   map.getNrgFilters() / map.setNrgFilters(f) // 실거래 필터(기간·용도·연면적) 읽기·적용 (계정 설정 복원)
 *   map.setGeoStatus({ kind, text })           // 주소→좌표 변환 상태 표시
 *   map.focus(building)                        // 선택한 건물로 이동·강조
 *   map.fitToMarkers()                         // 현재 마커 전체가 보이도록 맞춤
 *   map.getState()                             // { provider, buildings, markers, selectedKey, hasCoords, nrg… }
 *   map.getNrgView()                           // { zoom, clusters:[{ key, lat, lng, count, avg }], total, avg }
 *   map.destroy()
 *
 * · Naver Maps JS v3 (maps.js?ncpKeyId=...) 스크립트는 leads.html 에서 먼저 로드한다.
 * · 건축물대장 데이터에는 좌표가 없어서 leads.js 가 주소를 지오코딩해 building.lat/lng 를 채워 준다.
 * · 관리 물건은 building.mapLabel(작업/설계/…), building.mapColor 로 라벨 마커를 그린다.
 * · 실거래 레이어: 지도 줌에 따라 거래를 격자로 묶어 평균 평당가(만원/평)와 건수를 마커로 그리고,
 *   줌인하면 잘게 나뉘고 NRG_INDIVIDUAL_ZOOM(18) 이상에서는 거래별 마커 + 클릭 시 상세 카드를 보여 준다.
 *   기간(시작/끝 월)·용도·연면적 필터 패널(data-map-nrg-filter)로 묶음 평균을 다시 계산한다(설정은 localStorage.fastfive_nrg_filter,
 *   바뀌면 opts.onNrgFilter() 로 페이지에 알려 계정별 설정에도 저장한다).
 *   (집계는 leads-core.js aggregateNrgDeals — window.FastFiveLeads 가 먼저 로드되어야 한다)
 */
(function (root) {
  'use strict';

  const esc = (v) => String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const SEOUL_CENTER = { lat: 37.5665, lng: 126.9780 };
  const COLORS = { default: '#1B8C66', activity: '#2563EB', proposal: '#10543D', selected: '#F59E0B', branch: '#E11D48', nrg: '#0E7490' };

  const hasNaver = () => !!(root.naver && root.naver.maps && typeof root.naver.maps.Map === 'function');

  // ── 실거래 필터(기간·용도) 상태 저장 ────────────────────────────
  const NRG_FILTER_STORE = 'fastfive_nrg_filter';
  const readNrgFilters = () => {
    try {
      const o = JSON.parse(root.localStorage.getItem(NRG_FILTER_STORE) || 'null');
      if (o && typeof o === 'object') {
        const Core = root.FastFiveLeads;
        const bands = (Core && Array.isArray(Core.NRG_SIZE_BANDS)) ? Core.NRG_SIZE_BANDS : [];
        const sizeOk = !o.size || bands.some((b) => b.key === String(o.size));
        return {
          from: /^\d{6}$/.test(String(o.from || '')) ? String(o.from) : '',
          to: /^\d{6}$/.test(String(o.to || '')) ? String(o.to) : '',
          uses: Array.isArray(o.uses) ? o.uses.map(String).filter(Boolean) : [],
          size: sizeOk ? String(o.size || '') : ''
        };
      }
    } catch (e) {}
    return { from: '', to: '', uses: [], size: '' };
  };
  const saveNrgFilters = (f) => {
    try {
      root.localStorage.setItem(NRG_FILTER_STORE, JSON.stringify({
        from: (f && f.from) || '', to: (f && f.to) || '', uses: (f && Array.isArray(f.uses)) ? f.uses : [],
        size: (f && f.size) || ''
      }));
    } catch (e) {}
  };

  const coordOf = (b) => {
    if (!b) return null;
    const lat = Number(b.lat), lng = Number(b.lng);
    if (!isFinite(lat) || !isFinite(lng) || lat < 33 || lat > 39 || lng < 124 || lng > 132) return null;
    return { lat: lat, lng: lng };
  };

  const iconFor = (b, kind, selected) => {
    const maps = root.naver.maps;
    // FF지점 — VC매물과 구분되는 사각형 'FF' 배지 마커
    if (b && b.mapKind === 'branch') {
      const color = (b && b.mapColor) || COLORS.branch;
      const w = 30, h = 22;
      const html = '<div data-map-marker="1" data-marker-kind="branch" data-marker-label="FF" ' +
        'style="display:flex;align-items:center;justify-content:center;width:' + w + 'px;height:' + h + 'px;box-sizing:border-box;' +
        'border-radius:7px;background:' + esc(color) + ';color:#fff;font-size:10px;font-weight:900;letter-spacing:0.02em;' +
        'border:' + (selected ? 3 : 2) + 'px solid ' + (selected ? COLORS.selected : '#ffffff') + ';' +
        'box-shadow:0 2px 6px rgba(15,23,42,.35);white-space:nowrap;cursor:pointer">FF</div>';
      return { content: html, size: new maps.Size(w, h), anchor: new maps.Point(w / 2, h / 2) };
    }
    const label = b && b.mapLabel ? String(b.mapLabel) : '';
    if (label) {
      const color = (b && b.mapColor) || COLORS.default;
      const w = Math.max(34, label.length * 12 + 18);
      const h = 24;
      // 제안서가 나간 물건(활동 제안서/연결 제안서)은 마커 위에 '제안' 배지를 붙여 추가로 표시한다
      const propBadge = (b && b.mapProposal)
        ? '<span data-marker-proposal="1" style="position:absolute;top:-10px;right:-10px;display:inline-block;background:' + COLORS.proposal +
          ';color:#ffffff;font-size:8.5px;font-weight:800;line-height:1.35;padding:1px 4px;border-radius:9999px;border:1.5px solid #ffffff;' +
          'box-shadow:0 1px 3px rgba(15,23,42,.35);white-space:nowrap">제안</span>'
        : '';
      const html = '<div data-map-marker="1" data-marker-kind="managed" data-marker-label="' + esc(label) + '" data-marker-proposal="' + ((b && b.mapProposal) ? '1' : '0') + '" ' +
        'style="position:relative;display:flex;align-items:center;justify-content:center;width:' + w + 'px;height:' + h + 'px;box-sizing:border-box;' +
        'border-radius:9999px;background:' + esc(color) + ';color:#fff;font-size:10.5px;font-weight:800;letter-spacing:-0.02em;' +
        'border:' + (selected ? 3 : 2) + 'px solid ' + (selected ? COLORS.selected : '#ffffff') + ';' +
        'box-shadow:0 2px 6px rgba(15,23,42,.35);white-space:nowrap;cursor:pointer">' + esc(label) + propBadge + '</div>';
      return { content: html, size: new maps.Size(w, h), anchor: new maps.Point(w / 2, h / 2) };
    }
    const size = selected ? 24 : 18;
    const color = selected ? COLORS.selected : (kind === 'proposal' ? COLORS.proposal : (kind === 'activity' ? COLORS.activity : COLORS.default));
    const html = '<div data-map-marker="1" data-marker-kind="' + esc(kind) + '" ' +
      'style="width:' + size + 'px;height:' + size + 'px;box-sizing:border-box;border-radius:9999px;' +
      'background:' + color + ';border:' + (kind === 'proposal' ? 3 : 2) + 'px solid #ffffff;' +
      'box-shadow:0 1px 4px rgba(15,23,42,.4);cursor:pointer"></div>';
    return { content: html, size: new maps.Size(size, size), anchor: new maps.Point(size / 2, size / 2) };
  };

  // 상업용건물 매매 실거래 마커 — 평균 평당가(만원/평)와 건수. 개별 거래(prec 3)는 점선 테두리.
  const nrgIconFor = (c, selected) => {
    const maps = root.naver.maps;
    const Core = root.FastFiveLeads;
    const fmt = (Core && Core.nrgFormatPrice) ? Core.nrgFormatPrice : ((v) => String(Math.round(Number(v) || 0)));
    const price = fmt(c.avg);
    const single = c.count === 1;
    const approx = single && Number(c.precMin) >= 3;
    const color = approx ? '#5E8C9A' : COLORS.nrg; // 동 중심 근사는 옅은 청회색
    if (single) {
      const w = Math.max(54, price.length * 7 + 16);
      const h = 22;
      const html = '<div data-map-marker="1" data-marker-kind="nrg" data-nrg-count="1" data-nrg-avg="' + esc(c.avg) + '" data-nrg-prec="' + esc(c.precMin) + '" ' +
        'style="display:flex;align-items:center;justify-content:center;width:' + w + 'px;height:' + h + 'px;box-sizing:border-box;' +
        'border-radius:9999px;background:' + color + ';color:#fff;font-size:10.5px;font-weight:800;letter-spacing:-0.03em;' +
        'border:' + (selected ? 3 : 2) + 'px ' + (approx ? 'dashed' : 'solid') + ' ' + (selected ? COLORS.selected : '#ffffff') + ';' +
        'box-shadow:0 2px 6px rgba(15,23,42,.35);white-space:nowrap;cursor:pointer">' + esc(price) + '</div>';
      return { content: html, size: new maps.Size(w, h), anchor: new maps.Point(w / 2, h / 2) };
    }
    const w = Math.max(56, price.length * 7 + 18);
    const h = 32;
    const html = '<div data-map-marker="1" data-marker-kind="nrg" data-nrg-count="' + esc(c.count) + '" data-nrg-avg="' + esc(c.avg) + '" data-nrg-prec="' + esc(c.precMin) + '" ' +
      'style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:' + w + 'px;height:' + h + 'px;box-sizing:border-box;' +
      'border-radius:10px;background:' + color + ';color:#fff;border:' + (selected ? 3 : 2) + 'px solid ' + (selected ? COLORS.selected : '#ffffff') + ';' +
      'box-shadow:0 2px 6px rgba(15,23,42,.35);white-space:nowrap;cursor:pointer;line-height:1.08">' +
      '<span style="font-size:11px;font-weight:900;letter-spacing:-0.03em">' + esc(price) + '</span>' +
      '<span style="font-size:8.5px;font-weight:700;opacity:.92">' + esc(c.count) + '건</span></div>';
    return { content: html, size: new maps.Size(w, h), anchor: new maps.Point(w / 2, h / 2) };
  };

  const create = (container, options) => {
    if (!container) throw new Error('지도 컨테이너가 없습니다.');
    const opts = options || {};
    const state = {
      mode: 'naver',
      reason: '',
      buildings: [],
      totalMatched: 0,
      entityLabel: '건물',
      countParts: null,
      badges: null,
      legend: [],
      ffToggle: null,
      selected: null,
      geo: { kind: 'ok', text: '' },
      markers: new Map(),
      map: null,
      nrg: {
        deals: [], meta: null, visible: false, toggle: null,
        clusters: [], markers: new Map(), info: null,
        grid: 0, total: 0, avg: 0, timer: null, zoom: null,
        filters: readNrgFilters(), filterOpen: false, filteredCount: 0
      }
    };

    // 실거래 필터 변경 — 저장(localStorage) + 페이지(계정 설정) 콜백 알림
    const commitNrgFilters = () => {
      saveNrgFilters(state.nrg.filters);
      if (typeof opts.onNrgFilter === 'function') { try { opts.onNrgFilter(); } catch (e) {} }
    };

    container.innerHTML = '';
    if (!container.style.position || container.style.position === 'static') {
      try { if (root.getComputedStyle(container).position === 'static') container.style.position = 'relative'; } catch (e) {}
    }
    container.setAttribute('data-map-provider', 'naver');

    let map = null;
    let mapHost = null;
    let overlay = null;

    if (hasNaver()) {
      try {
        mapHost = document.createElement('div');
        mapHost.style.cssText = 'position:absolute;inset:0;';
        container.appendChild(mapHost);
        map = new root.naver.maps.Map(mapHost, {
          center: new root.naver.maps.LatLng(SEOUL_CENTER.lat, SEOUL_CENTER.lng),
          zoom: 11,
          minZoom: 6,
          maxZoom: 19,
          zoomControl: true,
          zoomControlOptions: { position: root.naver.maps.Position.TOP_RIGHT },
          scaleControl: true,
          mapDataControl: false
        });
        state.map = map;
        // 줌·이동이 바뀌면 실거래 묶음을 다시 계산한다
        ['zoom_changed', 'idle', 'bounds_changed'].forEach((evt) => {
          try {
            root.naver.maps.Event.addListener(map, evt, () => { scheduleNrgSync(); });
          } catch (e) {}
        });
      } catch (err) {
        state.mode = 'fallback';
        state.reason = '네이버 지도를 초기화하지 못했습니다: ' + ((err && err.message) || err);
        map = null;
        state.map = null;
      }
    } else {
      state.mode = 'fallback';
      state.reason = '네이버 지도 스크립트를 불러오지 못했습니다.';
    }

    overlay = document.createElement('div');
    overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:10;';
    overlay.addEventListener('click', (ev) => {
      const nrgBtn = ev.target && ev.target.closest ? ev.target.closest('[data-map-nrg-toggle]') : null;
      if (nrgBtn) {
        if (typeof opts.onDealToggle === 'function') opts.onDealToggle();
        return;
      }
      const nrgClose = ev.target && ev.target.closest ? ev.target.closest('[data-map-nrg-close]') : null;
      if (nrgClose) {
        state.nrg.info = null;
        renderOverlay();
        return;
      }
      // 실거래 필터 패널: 열기/닫기 · 초기화 · 용도 칩 토글
      const nrgFilterBtn = ev.target && ev.target.closest ? ev.target.closest('[data-map-nrg-filter]') : null;
      if (nrgFilterBtn) {
        state.nrg.filterOpen = !state.nrg.filterOpen;
        renderOverlay();
        return;
      }
      const nrgFilterClose = ev.target && ev.target.closest ? ev.target.closest('[data-map-nrg-filter-close]') : null;
      if (nrgFilterClose) {
        state.nrg.filterOpen = false;
        renderOverlay();
        return;
      }
      const nrgFilterReset = ev.target && ev.target.closest ? ev.target.closest('[data-map-nrg-filter-reset]') : null;
      if (nrgFilterReset) {
        state.nrg.filters = { from: '', to: '', uses: [], size: '' };
        commitNrgFilters();
        state.nrg.info = null;
        syncNrgMarkers();
        renderOverlay();
        return;
      }
      const nrgUseBtn = ev.target && ev.target.closest ? ev.target.closest('[data-map-nrg-use]') : null;
      if (nrgUseBtn) {
        const u = nrgUseBtn.getAttribute('data-map-nrg-use') || '';
        const cur = state.nrg.filters.uses || [];
        const on = cur.indexOf(u) >= 0;
        state.nrg.filters.uses = on ? cur.filter((x) => x !== u) : cur.concat([u]);
        commitNrgFilters();
        state.nrg.info = null;
        syncNrgMarkers();
        renderOverlay();
        return;
      }
      const nrgSizeBtn = ev.target && ev.target.closest ? ev.target.closest('[data-map-nrg-size]') : null;
      if (nrgSizeBtn) {
        const k = nrgSizeBtn.getAttribute('data-map-nrg-size') || '';
        const cur = (state.nrg.filters && state.nrg.filters.size) || '';
        state.nrg.filters.size = (cur === k) ? '' : k;
        commitNrgFilters();
        state.nrg.info = null;
        syncNrgMarkers();
        renderOverlay();
        return;
      }
      const ffBtn = ev.target && ev.target.closest ? ev.target.closest('[data-map-ff-toggle]') : null;
      if (ffBtn) {
        if (typeof opts.onFfToggle === 'function') opts.onFfToggle();
        return;
      }
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-map-legend-chip]') : null;
      if (!btn) return;
      const key = btn.getAttribute('data-map-legend-chip');
      if (key && typeof opts.onCategoryClick === 'function') opts.onCategoryClick(key);
    });
    // 실거래 필터: 기간(시작/끝 월) 셀렉트 변경
    overlay.addEventListener('change', (ev) => {
      const t = ev.target;
      if (!t || typeof t.getAttribute !== 'function') return;
      const which = t.getAttribute('data-map-nrg-from') !== null ? 'from' : (t.getAttribute('data-map-nrg-to') !== null ? 'to' : '');
      if (!which) return;
      const v = String(t.value || '');
      state.nrg.filters[which] = /^\d{6}$/.test(v) ? v : '';
      // 시작 > 끝 이면 서로 맞춰 준다
      const f = state.nrg.filters;
      if (f.from && f.to && f.from > f.to) {
        if (which === 'from') f.to = f.from; else f.from = f.to;
      }
      commitNrgFilters();
      state.nrg.info = null;
      syncNrgMarkers();
      renderOverlay();
    });
    container.appendChild(overlay);
    if (state.mode === 'fallback') container.setAttribute('data-map-provider', 'fallback');

    const badgeOf = (key) => {
      if (!state.badges) return null;
      if (typeof state.badges.get === 'function') return state.badges.get(key) || null;
      return state.badges[key] || null;
    };

    const markerSig = (b, kind, selected) => kind + '|' + (selected ? '1' : '0') + '|' + String((b && b.mapLabel) || '') + '|' + String((b && b.mapColor) || '') + '|' + ((b && b.mapProposal) ? '1' : '0');

    const syncMarkers = () => {
      if (!state.map) return;
      const seen = new Set();
      state.buildings.forEach((b) => {
        if (!b || !b.key) return;
        const c = coordOf(b);
        if (!c) return;
        seen.add(b.key);
        const act = badgeOf(b.key);
        const kind = b.mapKind === 'branch' ? 'branch' : (b.mapLabel ? 'managed' : (act && act.proposalCount > 0 ? 'proposal' : (act && act.count > 0 ? 'activity' : 'default')));
        const selected = !!(state.selected && String(state.selected.key) === String(b.key));
        const sig = markerSig(b, kind, selected);
        let rec = state.markers.get(b.key);
        if (!rec) {
          const marker = new root.naver.maps.Marker({
            position: new root.naver.maps.LatLng(c.lat, c.lng),
            map: state.map,
            icon: iconFor(b, kind, selected),
            title: b.name || b.address || b.key
          });
          marker.__building = b;
          root.naver.maps.Event.addListener(marker, 'click', () => {
            const cur = marker.__building;
            if (cur && typeof opts.onSelect === 'function') opts.onSelect(cur);
          });
          rec = { marker: marker, sig: sig, lat: c.lat, lng: c.lng };
          state.markers.set(b.key, rec);
        } else {
          rec.marker.__building = b;
          if (rec.lat !== c.lat || rec.lng !== c.lng) {
            rec.marker.setPosition(new root.naver.maps.LatLng(c.lat, c.lng));
            rec.lat = c.lat; rec.lng = c.lng;
          }
          if (rec.sig !== sig) {
            rec.marker.setIcon(iconFor(b, kind, selected));
            rec.sig = sig;
          }
        }
        const z = selected ? 100 : (kind === 'proposal' ? 30 : (kind === 'branch' ? 22 : (b.mapLabel ? ((b && b.mapProposal) ? 28 : 25) : (kind === 'activity' ? 20 : 10))));
        if (typeof rec.marker.setZIndex === 'function') rec.marker.setZIndex(z);
      });
      state.markers.forEach((rec, key) => {
        if (!seen.has(key)) {
          try { rec.marker.setMap(null); } catch (e) {}
          state.markers.delete(key);
        }
      });
    };

    // ── 상업용건물 매매 실거래 레이어 (줌별 묶음 평균 평당가) ──────────
    const nrgBounds = () => {
      try {
        if (!state.map || typeof state.map.getBounds !== 'function') return null;
        const b = state.map.getBounds();
        if (!b) return null;
        const min = (typeof b.getMin === 'function') ? b.getMin() : (typeof b.getSW === 'function' ? b.getSW() : null);
        const max = (typeof b.getMax === 'function') ? b.getMax() : (typeof b.getNE === 'function' ? b.getNE() : null);
        if (!min || !max) return null;
        const minLat = Number(min.lat()), maxLat = Number(max.lat());
        const minLng = Number(min.lng()), maxLng = Number(max.lng());
        if (!isFinite(minLat) || !isFinite(maxLat) || !isFinite(minLng) || !isFinite(maxLng) || maxLat <= minLat || maxLng <= minLng) return null;
        const padLat = (maxLat - minLat) * 0.12, padLng = (maxLng - minLng) * 0.12;
        return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng };
      } catch (e) { return null; }
    };

    const clearNrgMarkers = () => {
      state.nrg.markers.forEach((rec) => { try { rec.marker.setMap(null); } catch (e) {} });
      state.nrg.markers.clear();
    };

    // 필터 패널의 용도 목록 (거래 데이터에서 한 번만 계산)
    const nrgUseList = () => {
      if (state.nrg._uses) return state.nrg._uses;
      const set = new Set();
      (state.nrg.deals || []).forEach((d) => { if (d && d.use) set.add(String(d.use)); });
      state.nrg._uses = Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'));
      return state.nrg._uses;
    };

    let nrgSyncTimer = null;
    const scheduleNrgSync = () => {
      if (!state.nrg.visible) return;
      if (nrgSyncTimer) clearTimeout(nrgSyncTimer);
      nrgSyncTimer = setTimeout(() => { nrgSyncTimer = null; syncNrgMarkers(); renderOverlay(); }, 80);
    };

    const syncNrgMarkers = () => {
      const n = state.nrg;
      if (!state.map) return;
      const Core = root.FastFiveLeads;
      if (!n.visible || !n.deals.length || !Core || typeof Core.aggregateNrgDeals !== 'function') {
        clearNrgMarkers();
        n.clusters = []; n.total = 0; n.avg = 0;
        return;
      }
      const zoom = (typeof state.map.getZoom === 'function') ? (Number(state.map.getZoom()) || 11) : 11;
      const bounds = nrgBounds();
      // 필터(기간·용도)가 그대로면 걸러낸 목록을 재사용한다 — 줌·이동마다 21,250건을 다시 훑지 않게
      const f = n.filters || {};
      const filterKey = String(f.from || '') + '|' + String(f.to || '') + '|' +
        (Array.isArray(f.uses) ? f.uses.filter(Boolean).map(String).sort().join(',') : '') + '|' + String(f.size || '');
      if (n._filterKey !== filterKey || !Array.isArray(n._filteredList)) {
        n._filteredList = (typeof Core.filterNrgDeals === 'function') ? Core.filterNrgDeals(n.deals, n.filters) : n.deals;
        n._filterKey = filterKey;
      }
      const filtered = n._filteredList;
      n.filteredCount = filtered.length;
      const res = Core.aggregateNrgDeals(filtered, zoom, bounds ? { bounds: bounds } : undefined);
      n.clusters = res.clusters; n.grid = res.grid; n.total = res.total; n.avg = res.avg; n.zoom = zoom;
      if (n.info && !res.clusters.some((c) => c.key === n.info.key)) n.info = null;
      const seen = new Set();
      res.clusters.forEach((c) => {
        seen.add(c.key);
        const selected = !!(n.info && n.info.key === c.key);
        const sig = c.count + '|' + c.avg + '|' + c.precMin + '|' + (selected ? '1' : '0') + '|' + c.lat + ',' + c.lng;
        let rec = n.markers.get(c.key);
        if (!rec) {
          const marker = new root.naver.maps.Marker({
            position: new root.naver.maps.LatLng(c.lat, c.lng),
            map: state.map,
            icon: nrgIconFor(c, selected),
            title: '평당 ' + (Core.nrgFormatPrice ? Core.nrgFormatPrice(c.avg, true) : c.avg) + ' · ' + c.count + '건'
          });
          marker.__nrg = c;
          root.naver.maps.Event.addListener(marker, 'click', () => {
            const cur = marker.__nrg;
            if (!cur) return;
            const z = (typeof state.map.getZoom === 'function') ? (Number(state.map.getZoom()) || 11) : 11;
            const indZ = Core.NRG_INDIVIDUAL_ZOOM || 18;
            if (cur.count > 1 && z < indZ) {
              // 묶음 클릭 → 확대해서 더 잘게 나눈다
              try {
                state.map.setCenter(new root.naver.maps.LatLng(cur.lat, cur.lng));
                state.map.setZoom(Math.min(indZ, z + 2));
              } catch (e) {}
              n.info = null;
              syncNrgMarkers();
              renderOverlay();
              return;
            }
            n.info = cur;
            syncNrgMarkers();
            renderOverlay();
          });
          rec = { marker: marker, sig: sig };
          n.markers.set(c.key, rec);
        } else {
          rec.marker.__nrg = c;
          if (rec.sig !== sig) {
            try { rec.marker.setPosition(new root.naver.maps.LatLng(c.lat, c.lng)); } catch (e) {}
            try { rec.marker.setIcon(nrgIconFor(c, selected)); } catch (e) {}
            rec.sig = sig;
          }
        }
        if (typeof rec.marker.setZIndex === 'function') rec.marker.setZIndex(selected ? 8 : 6);
      });
      n.markers.forEach((rec, key) => {
        if (!seen.has(key)) {
          try { rec.marker.setMap(null); } catch (e) {}
          n.markers.delete(key);
        }
      });
    };

    const renderOverlay = () => {
      if (!overlay) return;
      const total = state.buildings.length;
      const withCoords = total ? state.buildings.reduce((n, b) => n + (coordOf(b) ? 1 : 0), 0) : state.markers.size;
      const sel = state.selected;
      let html = '';

      if (state.mode === 'fallback') {
        html += '<div data-map-provider="fallback" data-map-status="fallback" class="absolute inset-0 flex items-center justify-center p-4" style="pointer-events:auto">' +
          '<div class="max-w-md text-center rounded-xl bg-white/95 border border-slate-200 shadow-sm px-4 py-3">' +
            '<div class="text-[13px] font-extrabold text-slate-800">네이버 지도를 표시하지 못했습니다</div>' +
            '<div class="mt-1 text-[11px] leading-relaxed text-slate-500">' + esc(state.reason || '잠시 후 새로고침해 주세요.') + '</div>' +
            '<div class="mt-1.5 text-[11px] text-slate-400">현재 목록 <b class="tabular-nums">' + esc(total.toLocaleString('ko-KR')) + '건</b></div>' +
          '</div></div>';
        overlay.innerHTML = html;
        return;
      }

      // 범례·카테고리 칩 (왼쪽 위) — clickable 이면 클릭해 필터
      const legend = Array.isArray(state.legend) ? state.legend : [];
      const ffToggle = state.ffToggle;
      const dealToggle = state.nrg ? state.nrg.toggle : null;
      if (legend.length || ffToggle || dealToggle) {
        const legendHtml = legend.map((it) => {
          const active = !!it.active;
          const clickable = !!it.clickable;
          const cls = 'inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[10.5px] font-bold shadow-sm ' +
            (active ? 'bg-fastfive-main text-white border-fastfive-main' : 'bg-white/95 text-slate-700 border-slate-200 hover:bg-slate-50');
          const dot = '<span style="width:8px;height:8px;border-radius:9999px;background:' + esc(it.color || COLORS.default) + ';display:inline-block;border:1px solid ' + (active ? 'rgba(255,255,255,.8)' : 'transparent') + '"></span>';
          const label = esc(it.label || it.key || '');
          if (clickable) {
            return '<button type="button" data-map-legend-chip="' + esc(it.key || '') + '" data-active="' + (active ? 'true' : 'false') + '" class="' + cls + '" style="pointer-events:auto;cursor:pointer">' + dot + label + '</button>';
          }
          return '<span class="' + cls + '">' + dot + label + '</span>';
        }).join('');
        // FF지점 지도 표시 on/off 스위치 (범례 오른쪽 끝) — FF지점 마커만 따로 켜고 끈다
        const ffOn = !!(ffToggle && ffToggle.on);
        const ffHtml = ffToggle
          ? '<button type="button" data-map-ff-toggle="1" data-active="' + (ffOn ? 'true' : 'false') + '" title="FF지점 지도 표시 켜기/끄기" ' +
            'class="inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[10.5px] font-extrabold shadow-sm ' +
            (ffOn ? 'bg-white text-rose-600 border-rose-300 hover:bg-rose-50' : 'bg-white/90 text-slate-400 border-slate-200 hover:bg-slate-50') + '" ' +
            'style="pointer-events:auto;cursor:pointer">' +
            '<span style="width:18px;height:10px;border-radius:9999px;background:' + (ffOn ? COLORS.branch : '#CBD5E1') + ';display:inline-flex;align-items:center;padding:1px;box-sizing:border-box">' +
            '<span style="width:8px;height:8px;border-radius:9999px;background:#fff;display:inline-block;margin-left:' + (ffOn ? '8px' : '0') + '"></span></span>' +
            'FF지점 ' + (ffOn ? 'ON' : 'OFF') + '</button>'
          : '';
        // 상업용건물 매매 실거래 레이어 on/off 스위치
        const nrgOn = !!(dealToggle && dealToggle.on);
        const dealHtml = dealToggle
          ? '<button type="button" data-map-nrg-toggle="1" data-active="' + (nrgOn ? 'true' : 'false') + '" title="상업용건물 매매 실거래 지도 표시 켜기/끄기" ' +
            'class="inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[10.5px] font-extrabold shadow-sm ' +
            (nrgOn ? 'bg-white text-cyan-800 border-cyan-300 hover:bg-cyan-50' : 'bg-white/90 text-slate-400 border-slate-200 hover:bg-slate-50') + '" ' +
            'style="pointer-events:auto;cursor:pointer">' +
            '<span style="width:18px;height:10px;border-radius:9999px;background:' + (nrgOn ? COLORS.nrg : '#CBD5E1') + ';display:inline-flex;align-items:center;padding:1px;box-sizing:border-box">' +
            '<span style="width:8px;height:8px;border-radius:9999px;background:#fff;display:inline-block;margin-left:' + (nrgOn ? '8px' : '0') + '"></span></span>' +
            '실거래 ' + (nrgOn ? 'ON' : 'OFF') + '</button>'
          : '';
        // 실거래 필터(기간·용도) 버튼 + 패널
        const nrgL = state.nrg;
        const nrgReady = !!(nrgOn && nrgL && nrgL.deals && nrgL.deals.length);
        const nrgMonths = (() => {
          const src = (nrgL.meta && Array.isArray(nrgL.meta.months)) ? nrgL.meta.months.map(String).filter((m) => /^\d{6}$/.test(m)) : [];
          if (src.length) return src;
          const s = new Set();
          (nrgL.deals || []).forEach((d) => { const ym = Math.floor((Number(d && d.date) || 0) / 100); if (ym >= 100001) s.add(String(ym)); });
          return Array.from(s).sort();
        })();
        const fCur = nrgL.filters || { from: '', to: '', uses: [], size: '' };
        const fDefFrom = nrgMonths.length ? nrgMonths[0] : '';
        const fDefTo = nrgMonths.length ? nrgMonths[nrgMonths.length - 1] : '';
        const fFrom = fCur.from || fDefFrom;
        const fTo = fCur.to || fDefTo;
        const fUses = Array.isArray(fCur.uses) ? fCur.uses : [];
        const fSize = String(fCur.size || '');
        const fActive = !!((fCur.from && fCur.from !== fDefFrom) || (fCur.to && fCur.to !== fDefTo) || fUses.length || fSize);
        const filterBtn = nrgReady
          ? '<button type="button" data-map-nrg-filter="1" data-active="' + (nrgL.filterOpen ? 'true' : 'false') + '" title="상업 실거래 기간·용도 필터" ' +
            'class="inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[10.5px] font-extrabold shadow-sm ' +
            (fActive ? 'bg-cyan-50 text-cyan-800 border-cyan-400' : 'bg-white/95 text-slate-600 border-slate-200 hover:bg-slate-50') + '" ' +
            'style="pointer-events:auto;cursor:pointer">필터' + (fActive ? ' ●' : '') + '</button>'
          : '';
        let filterPanel = '';
        if (nrgReady && nrgL.filterOpen) {
          const monOpts = (sel) => nrgMonths.map((m) => {
            const lbl = m.slice(0, 4) + '.' + m.slice(4, 6);
            return '<option value="' + esc(m) + '"' + (m === sel ? ' selected' : '') + '>' + esc(lbl) + '</option>';
          }).join('');
          const useList = nrgUseList();
          const useChips = useList.map((u) => {
            const on = fUses.indexOf(u) >= 0;
            return '<button type="button" data-map-nrg-use="' + esc(u) + '" data-active="' + (on ? 'true' : 'false') + '" ' +
              'class="px-1.5 py-0.5 rounded-full border text-[10px] font-bold ' +
              (on ? 'bg-cyan-600 text-white border-cyan-600' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50') + '" ' +
              'style="pointer-events:auto;cursor:pointer">' + esc(u) + '</button>';
          }).join('');
          const sizeBands = (root.FastFiveLeads && Array.isArray(root.FastFiveLeads.NRG_SIZE_BANDS)) ? root.FastFiveLeads.NRG_SIZE_BANDS : [];
          const sizeChips = '<button type="button" data-map-nrg-size="" data-active="' + (!fSize ? 'true' : 'false') + '" ' +
            'class="px-1.5 py-0.5 rounded-full border text-[10px] font-bold ' +
            (!fSize ? 'bg-cyan-600 text-white border-cyan-600' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50') + '" ' +
            'style="pointer-events:auto;cursor:pointer">전체</button>' +
            sizeBands.map((b) => {
              const on = fSize === b.key;
              return '<button type="button" data-map-nrg-size="' + esc(b.key) + '" data-active="' + (on ? 'true' : 'false') + '" ' +
                'class="px-1.5 py-0.5 rounded-full border text-[10px] font-bold ' +
                (on ? 'bg-cyan-600 text-white border-cyan-600' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50') + '" ' +
                'style="pointer-events:auto;cursor:pointer">' + esc(b.label) + '</button>';
            }).join('');
          const shownN = (typeof nrgL.filteredCount === 'number') ? nrgL.filteredCount : nrgL.deals.length;
          filterPanel = '<div data-map-nrg-filter-panel="1" class="w-full rounded-xl bg-white/97 border border-cyan-200 shadow-sm px-2.5 py-2 text-[10.5px] text-slate-700" style="pointer-events:auto">' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              '<span class="font-extrabold text-slate-800">기간</span>' +
              '<select data-map-nrg-from="1" aria-label="시작 월" class="rounded border border-slate-300 bg-white px-1 py-0.5 text-[10.5px] font-bold text-slate-700" style="pointer-events:auto;cursor:pointer">' + monOpts(fFrom) + '</select>' +
              '<span class="text-slate-400">~</span>' +
              '<select data-map-nrg-to="1" aria-label="끝 월" class="rounded border border-slate-300 bg-white px-1 py-0.5 text-[10.5px] font-bold text-slate-700" style="pointer-events:auto;cursor:pointer">' + monOpts(fTo) + '</select>' +
              '<span class="ml-1 font-extrabold text-slate-800">용도</span>' + useChips +
              '<button type="button" data-map-nrg-filter-reset="1" title="필터 초기화" class="ml-1 px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[10px] font-bold text-slate-600 hover:bg-slate-50" style="pointer-events:auto;cursor:pointer">초기화</button>' +
              '<button type="button" data-map-nrg-filter-close="1" title="필터 닫기" class="ml-auto px-1.5 py-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100" style="pointer-events:auto;cursor:pointer">✕</button>' +
            '</div>' +
            '<div class="mt-1 flex flex-wrap items-center gap-1.5">' +
              '<span class="font-extrabold text-slate-800">연면적</span>' + sizeChips +
              '<span class="text-[10px] text-slate-400">거래 건물의 연면적 기준</span>' +
            '</div>' +
            '<div class="mt-1 text-[10px] text-slate-500">표시 <b class="tabular-nums text-slate-800" data-map-nrg-filter-count="' + esc(shownN) + '">' + esc(Number(shownN).toLocaleString('ko-KR')) + '건</b>' +
              ' / 전체 <b class="tabular-nums text-slate-700">' + esc(Number(nrgL.deals.length).toLocaleString('ko-KR')) + '건</b>' +
              ' · 용도는 여러 개 고르면 합쳐서 평균을 냅니다</div>' +
          '</div>';
        }
        html += '<div class="absolute left-2 top-2 flex flex-wrap items-center gap-1.5 max-w-[85%]" data-map-legend="1">' + legendHtml + ffHtml + dealHtml + filterBtn + filterPanel + '</div>';
      }

      // 하단: 선택 정보 + 변환 상태 + 건수
      let bottom = '';
      if (sel) {
        bottom += '<div data-map-selected="1" class="self-start inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/95 border border-slate-200 shadow-sm text-[11px] font-bold text-slate-800 max-w-full">' +
          '<span class="truncate">' + esc(sel.name || '(건물명 없음)') + ' · ' + esc(sel.address || '') + '</span></div>';
      }
      // 실거래 개별 거래 상세 카드 (마커 클릭)
      const nrg = state.nrg;
      const CoreNrg = root.FastFiveLeads;
      if (nrg && nrg.info && Array.isArray(nrg.info.deals) && nrg.info.deals.length) {
        const d0 = nrg.info.deals[0];
        const fmtPrice = (CoreNrg && CoreNrg.nrgFormatPrice) ? CoreNrg.nrgFormatPrice : ((v) => String(v || ''));
        const amount = (CoreNrg && CoreNrg.nrgAmountLabel) ? CoreNrg.nrgAmountLabel(d0.amt) : ((Number(d0.amt) || 0).toLocaleString('ko-KR') + '만원');
        const dateLbl = (CoreNrg && CoreNrg.nrgDateLabel) ? CoreNrg.nrgDateLabel(d0.date) : '';
        const py = (Number(d0.ar) * 0.3025).toFixed(1);
        const dealLbl = ['중개거래', '직거래', '기타'][Number(d0.deal) || 0] || '';
        const precLbl = (CoreNrg && CoreNrg.NRG_PREC_LABEL && CoreNrg.NRG_PREC_LABEL[d0.prec]) || '위치 근사';
        const place = [d0.dong, d0.jibun].filter(Boolean).join(' ');
        const line3 = [
          amount, '연면적 ' + (Number(d0.ar) || 0).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '㎡(' + py + '평)',
          d0.use || '', (d0.floor !== null && d0.floor !== undefined ? d0.floor + '층' : ''), dealLbl, dateLbl
        ].filter(Boolean).join(' · ');
        bottom += '<div data-map-nrg-info="1" class="self-start bg-white/97 border border-cyan-200 rounded-xl shadow-sm px-3 py-2 text-[11px] text-slate-700 max-w-full pointer-events-auto">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="font-extrabold text-slate-900 text-[12px]">평당 ' + esc(fmtPrice(nrg.info.avg, true)) +
              '<span class="ml-1 font-bold text-slate-500">' + esc(amount) + '</span></div>' +
            '<button type="button" data-map-nrg-close="1" title="닫기" class="shrink-0 px-1.5 -mt-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100" style="pointer-events:auto;cursor:pointer">✕</button>' +
          '</div>' +
          '<div class="mt-0.5 font-bold text-slate-800">' + esc(place) + (d0.name ? ' · ' + esc(d0.name) : '') + '</div>' +
          '<div class="text-slate-600">' + esc(line3) + '</div>' +
          '<div class="text-[10px] text-slate-400 mt-0.5">' + esc(d0.road || '') + (d0.road ? ' · ' : '') + '위치 ' + esc(precLbl) + '</div>' +
          '</div>';
      }
      if (state.geo && state.geo.text) {
        const kind = state.geo.kind || 'loading';
        const cls = kind === 'off' || kind === 'error'
          ? 'bg-rose-50 border-rose-200 text-rose-700'
          : 'bg-white/95 border-slate-200 text-slate-600';
        bottom += '<div data-map-geo="' + esc(kind) + '" class="self-start inline-flex px-2.5 py-1.5 rounded-lg border shadow-sm text-[11px] font-semibold max-w-full">' + esc(state.geo.text) + '</div>';
      }
      let countHtml = '';
      if (Array.isArray(state.countParts) && state.countParts.length) {
        countHtml = state.countParts.map((p) => esc(p.label || '') + ' <b class="tabular-nums text-slate-700">' +
          esc((Number(p.count) || 0).toLocaleString('ko-KR')) + esc(p.unit || '건') + '</b>').join(' · ');
      } else {
        countHtml = esc(state.entityLabel || '건물') + ' <b class="tabular-nums text-slate-700">' + esc(total.toLocaleString('ko-KR')) + '건</b>';
      }
      bottom += '<div data-map-status="' + esc(state.mode) + '" class="self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200 text-[10.5px] text-slate-500 shadow-sm">' +
        countHtml + ' · 마커 <b class="tabular-nums text-slate-700">' + esc(state.markers.size.toLocaleString('ko-KR')) + '개</b>' +
        (withCoords && withCoords !== total ? ' · 좌표 보유 ' + esc(withCoords.toLocaleString('ko-KR')) + '건' : '') +
        '</div>';
      // 실거래 레이어 현황 (켜져 있을 때): 전체 건수 · 기간 · 평균 평당가 · 보이는 묶음 수
      if (nrg && nrg.visible && nrg.deals && nrg.deals.length) {
        const fmtPrice = (CoreNrg && CoreNrg.nrgFormatPrice) ? CoreNrg.nrgFormatPrice : ((v) => String(v || ''));
        const months = (nrg.meta && Array.isArray(nrg.meta.months)) ? nrg.meta.months.map(String).filter((m) => /^\d{6}$/.test(m)) : [];
        const monLbl = (m) => { const t = String(m || ''); return /^\d{6}$/.test(t) ? t.slice(0, 4) + '.' + t.slice(4, 6) : t; };
        const fst = nrg.filters || { from: '', to: '', uses: [], size: '' };
        const defFrom = months.length ? months[0] : '';
        const defTo = months.length ? months[months.length - 1] : '';
        const rFrom = fst.from || defFrom, rTo = fst.to || defTo;
        const range = rFrom ? (monLbl(rFrom) + '~' + monLbl(rTo || rFrom)) : '';
        const filteredOn = !!((fst.from && fst.from !== defFrom) || (fst.to && fst.to !== defTo) || (Array.isArray(fst.uses) && fst.uses.length) || fst.size);
        const shownN = (typeof nrg.filteredCount === 'number') ? nrg.filteredCount : nrg.deals.length;
        const partial = Number(nrg.total || 0) < shownN;
        bottom += '<div data-map-nrg-status="' + esc(nrg.total) + '" data-map-nrg-filtered="' + (filteredOn ? '1' : '0') + '" title="평균 평당가 = 보이는 거래의 거래금액 합계 ÷ 면적 합계 (면적 가중)" class="self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50/95 border border-cyan-200 text-[10.5px] text-cyan-900 shadow-sm">' +
          '상업 실거래 <b class="tabular-nums">' + esc(shownN.toLocaleString('ko-KR')) + '건</b>' +
          (filteredOn ? ' <span class="text-cyan-700/70">(전체 ' + esc(nrg.deals.length.toLocaleString('ko-KR')) + '건 중)</span>' : '') +
          (range ? ' · ' + esc(range) : '') +
          (shownN ? ((partial ? ' · 보이는 평균 ' : ' · 평균 ') + '<b class="tabular-nums">' + esc(fmtPrice(nrg.avg, true)) + '</b>') : ' · 조건에 맞는 거래 없음') +
          ' · 묶음 <b class="tabular-nums">' + esc((nrg.clusters ? nrg.clusters.length : 0).toLocaleString('ko-KR')) + '개</b>' +
          '</div>';
      }
      html += '<div class="absolute left-2 right-2 bottom-2 flex flex-col gap-1 items-start">' + bottom + '</div>';
      overlay.innerHTML = html;
    };

    const api = {
      provider: 'naver',
      isPlaceholder: false,
      setBuildings(list, meta) {
        state.buildings = Array.isArray(list) ? list : [];
        if (meta && meta.totalMatched !== undefined) state.totalMatched = Number(meta.totalMatched) || 0;
        else state.totalMatched = state.buildings.length;
        if (meta && meta.entityLabel) state.entityLabel = String(meta.entityLabel);
        state.countParts = (meta && Array.isArray(meta.countParts)) ? meta.countParts : null;
        if (state.selected && !state.buildings.some((b) => b && String(b.key) === String(state.selected.key))) state.selected = null;
        syncMarkers();
        renderOverlay();
      },
      setBadges(byKey) {
        state.badges = byKey || null;
      },
      setLegend(items) {
        state.legend = Array.isArray(items) ? items : [];
        renderOverlay();
      },
      setFfToggle(info) {
        state.ffToggle = info ? { on: !!info.on } : null;
        renderOverlay();
      },
      setDealToggle(info) {
        state.nrg.toggle = info ? { on: !!info.on } : null;
        renderOverlay();
      },
      // 상업용건물 매매 실거래 — deals(leads-core parseNrgFile 결과)와 표시 여부
      setDeals(deals, options) {
        const o = options || {};
        state.nrg.deals = Array.isArray(deals) ? deals : [];
        state.nrg._uses = null;
        if (o.meta !== undefined) state.nrg.meta = o.meta || null;
        state.nrg.visible = !!o.visible && state.nrg.deals.length > 0;
        state.nrg.filteredCount = state.nrg.deals.length;
        state.nrg._filterKey = null;
        state.nrg._filteredList = null;
        if (!state.nrg.visible) state.nrg.info = null;
        syncNrgMarkers();
        renderOverlay();
      },
      getNrgView() {
        return {
          visible: !!state.nrg.visible,
          zoom: state.nrg.zoom,
          grid: state.nrg.grid,
          total: state.nrg.total,
          avg: state.nrg.avg,
          clusters: (state.nrg.clusters || []).map((c) => ({
            key: c.key, lat: c.lat, lng: c.lng, count: c.count, avg: c.avg, min: c.min, max: c.max, precMin: c.precMin
          }))
        };
      },
      getNrgFilters() {
        const f = state.nrg.filters || {};
        return {
          from: /^\d{6}$/.test(String(f.from || '')) ? String(f.from) : '',
          to: /^\d{6}$/.test(String(f.to || '')) ? String(f.to) : '',
          uses: Array.isArray(f.uses) ? f.uses.map(String).filter(Boolean) : [],
          size: String(f.size || '')
        };
      },
      // 계정 설정 복원용 — 실거래 필터를 바깥에서 지정한다
      setNrgFilters(filters) {
        const Core = root.FastFiveLeads;
        const bands = (Core && Array.isArray(Core.NRG_SIZE_BANDS)) ? Core.NRG_SIZE_BANDS : [];
        const o = (filters && typeof filters === 'object') ? filters : {};
        const size = String(o.size || '');
        state.nrg.filters = {
          from: /^\d{6}$/.test(String(o.from || '')) ? String(o.from) : '',
          to: /^\d{6}$/.test(String(o.to || '')) ? String(o.to) : '',
          uses: Array.isArray(o.uses) ? o.uses.map(String).filter(Boolean) : [],
          size: (size && bands.some((b) => b.key === size)) ? size : ''
        };
        saveNrgFilters(state.nrg.filters);
        state.nrg.info = null;
        syncNrgMarkers();
        renderOverlay();
      },
      setGeoStatus(info) {
        state.geo = { kind: (info && info.kind) || 'ok', text: (info && info.text) || '' };
        renderOverlay();
      },
      focus(building) {
        state.selected = building || null;
        syncMarkers();
        renderOverlay();
        if (building && state.map) {
          const c = coordOf(building);
          if (c) {
            const pos = new root.naver.maps.LatLng(c.lat, c.lng);
            state.map.panTo(pos);
            if (state.map.getZoom() < 15) state.map.setZoom(15);
          }
        }
      },
      fitToMarkers() {
        if (!state.map) return 0;
        const pts = [];
        state.markers.forEach((rec) => pts.push(new root.naver.maps.LatLng(rec.lat, rec.lng)));
        if (!pts.length) return 0;
        if (pts.length === 1) {
          state.map.setCenter(pts[0]);
          if (state.map.getZoom() < 15) state.map.setZoom(16);
          return 1;
        }
        try {
          const bounds = new root.naver.maps.LatLngBounds();
          pts.forEach((p) => bounds.extend(p));
          state.map.fitBounds(bounds);
          if (state.map.getZoom() > 17) state.map.setZoom(17);
        } catch (e) {}
        return pts.length;
      },
      getState() {
        return {
          provider: state.mode === 'fallback' ? 'fallback' : 'naver',
          buildings: state.buildings.length,
          markers: state.markers.size,
          selectedKey: state.selected ? state.selected.key : null,
          hasCoords: state.markers.size > 0,
          totalMatched: state.totalMatched,
          geo: state.geo && state.geo.kind ? state.geo.kind : 'ok',
          entityLabel: state.entityLabel,
          nrgDeals: state.nrg.deals.length,
          nrgVisible: !!state.nrg.visible,
          nrgMarkers: state.nrg.markers.size,
          nrgClusters: (state.nrg.clusters || []).length
        };
      },
      destroy() {
        state.markers.forEach((rec) => { try { rec.marker.setMap(null); } catch (e) {} });
        state.markers.clear();
        clearNrgMarkers();
        if (nrgSyncTimer) { clearTimeout(nrgSyncTimer); nrgSyncTimer = null; }
        container.innerHTML = '';
        state.map = null;
      }
    };

    renderOverlay();
    return api;
  };

  root.FastFiveLeadsMap = { provider: 'naver', create: create };
})(typeof window !== 'undefined' ? window : globalThis);
