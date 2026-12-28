/* FASTFIVE 물건관리 — 지도 영역 (Naver Maps v3)
 *
 * 페이지(leads.js)는 아래 인터페이스만 호출한다:
 *
 *   const map = FastFiveLeadsMap.create(container, { onSelect(building) })
 *   map.setBuildings(list, { totalMatched })  // 현재 목록(좌표가 있는 건물만 마커로)
 *   map.setBadges(byKey)                       // 활동 요약 Map (제안서 발송 등)
 *   map.setLegend(items)                       // [{ label, color }] — 작업모드 범례
 *   map.setGeoStatus({ kind, text })           // 주소→좌표 변환 상태 표시
 *   map.focus(building)                        // 선택한 건물로 이동·강조
 *   map.fitToMarkers()                         // 현재 마커 전체가 보이도록 맞춤
 *   map.getState()                             // { provider, buildings, markers, selectedKey, hasCoords }
 *   map.destroy()
 *
 * · Naver Maps JS v3 (maps.js?ncpKeyId=...) 스크립트는 leads.html 에서 먼저 로드한다.
 * · 건축물대장 데이터에는 좌표가 없어서 leads.js 가 주소를 지오코딩해 building.lat/lng 를 채워 준다.
 * · 관리 물건은 building.mapLabel(작업/설계/…), building.mapColor 로 라벨 마커를 그린다.
 */
(function (root) {
  'use strict';

  const esc = (v) => String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const SEOUL_CENTER = { lat: 37.5665, lng: 126.9780 };
  const COLORS = { default: '#1B8C66', activity: '#2563EB', proposal: '#10543D', selected: '#F59E0B', branch: '#E11D48' };

  const hasNaver = () => !!(root.naver && root.naver.maps && typeof root.naver.maps.Map === 'function');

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
      map: null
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
      if (legend.length || ffToggle) {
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
        html += '<div class="absolute left-2 top-2 flex flex-wrap items-center gap-1.5 max-w-[85%]" data-map-legend="1">' + legendHtml + ffHtml + '</div>';
      }

      // 하단: 선택 정보 + 변환 상태 + 건수
      let bottom = '';
      if (sel) {
        bottom += '<div data-map-selected="1" class="self-start inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/95 border border-slate-200 shadow-sm text-[11px] font-bold text-slate-800 max-w-full">' +
          '<span class="truncate">' + esc(sel.name || '(건물명 없음)') + ' · ' + esc(sel.address || '') + '</span></div>';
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
          entityLabel: state.entityLabel
        };
      },
      destroy() {
        state.markers.forEach((rec) => { try { rec.marker.setMap(null); } catch (e) {} });
        state.markers.clear();
        container.innerHTML = '';
        state.map = null;
      }
    };

    renderOverlay();
    return api;
  };

  root.FastFiveLeadsMap = { provider: 'naver', create: create };
})(typeof window !== 'undefined' ? window : globalThis);
