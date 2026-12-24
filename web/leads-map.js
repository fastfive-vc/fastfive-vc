/* FASTFIVE 건축물대장 물건찾기 — 지도 영역 (플레이스홀더)
 *
 * 이번 1차 버전은 지도 영역을 비워 둔다. Naver 지도는 키 발급 후 이 파일을 교체해 붙인다.
 * 페이지(leads.js)는 아래 인터페이스만 호출한다:
 *
 *   const map = FastFiveLeadsMap.create(container, { onSelect(building) })
 *   map.setBuildings(list)      // 현재 검색 결과(좌표가 있으면 마커로 표시) — 지금은 개수만 표시
 *   map.setBadges(byKey)        // 활동 요약 Map (제안서 발송 등 표시용) — 지금은 미사용
 *   map.focus(building)         // 선택한 건물로 이동 — 지금은 선택 표시만
 *   map.getState()              // { provider, buildings, selectedKey, hasCoords }
 *   map.destroy()
 *
 * 나중에 Naver 지도를 붙일 때: create() 안에서 naver.maps.Map(container, {...}) 을 만들고
 * setBuildings() 에서 building.lat/lng 가 있는 건물만 Marker 로 그리고, focus() 에서 setCenter() 한다.
 * 데이터(web/leads/서울_<구>.json)에는 아직 좌표 필드가 없다 — 좌표 소스를 붙이면
 * leads-core.js 의 decodeRow 가 lat/lng 를 채우고 지도 모듈이 그대로 읽을 수 있게만 해 둔다.
 */
(function (root) {
  'use strict';

  const esc = (v) => String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const create = (container, options) => {
    if (!container) throw new Error('지도 컨테이너가 없습니다.');
    const opts = options || {};
    const state = { provider: 'placeholder', buildings: [], selected: null, badges: null };

    const render = () => {
      const total = state.buildings.length;
      const withCoords = state.buildings.reduce((n, b) => n + (b && b.lat && b.lng ? 1 : 0), 0);
      const selectedText = state.selected
        ? ('선택: ' + esc(state.selected.name || '(건물명 없음)') + ' · ' + esc(state.selected.address || ''))
        : '검색 결과의 건물을 누르면 이곳에 선택 정보가 표시됩니다.';
      container.innerHTML =
        '<div data-map-provider="placeholder" data-map-status="placeholder" class="relative h-full w-full rounded-xl border border-dashed border-fastfive-light/50 bg-fastfive-bg/60 overflow-hidden">' +
          '<div class="absolute inset-0 opacity-60" style="background-image:linear-gradient(#d7e3de 1px, transparent 1px),linear-gradient(90deg, #d7e3de 1px, transparent 1px);background-size:34px 34px"></div>' +
          '<div class="relative h-full w-full flex flex-col items-center justify-center text-center px-4 py-4">' +
            '<div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-fastfive-light/40 text-[11px] font-extrabold text-fastfive-main shadow-sm">' +
              '<span class="w-1.5 h-1.5 rounded-full bg-fastfive-light"></span> 지도 자리 (Naver 지도 추후 연결)' +
            '</div>' +
            '<div class="mt-2 text-[15px] md:text-base font-extrabold text-slate-800">지도 영역은 비워 두었습니다</div>' +
            '<div class="mt-1 text-[12px] md:text-[13px] text-slate-500 max-w-xl leading-relaxed">' +
              'Naver 지도는 키 발급 후 이 컨테이너에 연결됩니다. 지금은 아래 검색·필터·목록으로 물건을 찾아 주세요.' +
            '</div>' +
            '<div class="mt-2 text-[11px] text-slate-400">건축물대장 표제부 데이터에는 좌표가 없습니다 · 현재 목록 <b class="tabular-nums text-slate-500">' + esc(total.toLocaleString('ko-KR')) + '건</b> · 좌표 보유 <b class="tabular-nums text-slate-500">' + esc(withCoords.toLocaleString('ko-KR')) + '건</b></div>' +
            '<div class="mt-1.5 text-[11px] text-fastfive-main font-bold truncate max-w-full" data-map-selection="1">' + selectedText + '</div>' +
          '</div>' +
        '</div>';
    };

    const api = {
      isPlaceholder: true,
      provider: 'placeholder',
      setBuildings(list) {
        state.buildings = Array.isArray(list) ? list : [];
        if (state.selected && !state.buildings.some((b) => b && b.key === state.selected.key)) state.selected = null;
        render();
      },
      setBadges(byKey) {
        state.badges = byKey || null;
      },
      focus(building) {
        state.selected = building || null;
        render();
        if (state.selected && typeof opts.onSelect === 'function') {
          // 목록을 넘겨받은 지도(나중의 Naver 지도)에서 마커 클릭을 흉내 낼 때도 같은 경로를 쓴다
        }
      },
      getState() {
        return {
          provider: state.provider,
          buildings: state.buildings.length,
          selectedKey: state.selected ? state.selected.key : null,
          hasCoords: state.buildings.some((b) => b && b.lat && b.lng)
        };
      },
      destroy() {
        container.innerHTML = '';
      }
    };

    render();
    return api;
  };

  root.FastFiveLeadsMap = { provider: 'placeholder', create: create };
})(typeof window !== 'undefined' ? window : globalThis);
