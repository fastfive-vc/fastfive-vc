#!/usr/bin/env node
// 건축물대장 물건찾기 — leads-core.js · fetch-bldrgst.mjs 순수 로직 검증 (Node)
//
// 사용법: node tools/test-leads.mjs
// · 실제 건축물대장 API 호출·실제 Google Drive 접근은 여기서 검증하지 않는다(NOT TESTED).
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fetchMod from './fetch-bldrgst.mjs';
import * as nrgMod from './fetch-nrg.mjs';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const core = require(path.join(here, '..', 'web', 'leads-core.js'));

let total = 0;
let failed = 0;
function check(name, ok, detail) {
  total++;
  if (!ok) failed++;
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined && detail !== '' ? ' | ' + String(detail) : ''));
}

// ── 1. 압축 행 풀기 (leads-core.decodeRow) ──
{
  const meta = {
    district: '강남구',
    dongs: ['역삼동', '개포동'],
    purposes: ['공동주택', '업무시설']
  };
  // [key, name, road, jibun, dongIdx, bldDong, purposeIdx, totArea, platArea, archArea, grnd, ugrnd, approved, height, hhld]
  const b = core.decodeRow([1024113220, '테스트빌딩', '테헤란로 123', '역삼동 109-16', 1, 'A동', 2, 1234.5, 500.25, 300.5, 7, 2, '2003-01-13', 31.2, 12], meta);
  check('decodeRow: 키는 문자열로', b.key === '1024113220' && typeof b.key === 'string', b.key);
  check('decodeRow: 도로명주소 복원', b.road === '서울특별시 강남구 테헤란로 123 (역삼동)', b.road);
  check('decodeRow: 지번주소 복원', b.jibun === '서울특별시 강남구 역삼동 109-16번지', b.jibun);
  check('decodeRow: 법정동·주용도 인덱스 복원', b.dong === '역삼동' && b.use === '업무시설', b.dong + '/' + b.use);
  check('decodeRow: 수치 필드', b.totArea === 1234.5 && b.platArea === 500.25 && b.archArea === 300.5 && b.floorsAbove === 7 && b.floorsBelow === 2 && b.height === 31.2 && b.households === 12);
  check('decodeRow: 사용승인일·주소·검색문', b.approved === '2003-01-13' && b.address === '서울특별시 강남구 테헤란로 123 (역삼동)' && b.searchText.indexOf('테헤란로') >= 0 && b.searchText.indexOf('업무시설') >= 0);
  const b2 = core.decodeRow([5, '', '', '', 0, '', 0, 0, 0, 0, 0, 0, '', 0, 0], meta);
  check('decodeRow: 빈 인덱스·빈 주소', b2.dong === '' && b2.use === '' && b2.road === '' && b2.jibun === '' && b2.address === '');
  // 이미 '서울'로 시작하는 비압축 주소는 그대로 둔다
  const b3 = core.decodeRow(['9', 'x', '서울특별시 강남구 테헤란로 1', '서울특별시 강남구 역삼동 1번지', '역삼동', '', '업무시설', 10, 1, 1, 1, 0, '', 0, 0], meta);
  check('decodeRow: 라벨 형식(비압축) 행도 그대로 풀림', b3.road === '서울특별시 강남구 테헤란로 1' && b3.dong === '역삼동' && b3.use === '업무시설', b3.road + '/' + b3.dong + '/' + b3.use);
  const bSeoulForest = core.decodeRow([8, '숲빌딩', '서울숲길 46-1', '성수동1가 668-1', 1, '', 1, 100, 50, 40, 4, 1, '2020-01-01', 12, 0], { district: '성동구', dongs: ['성수동1가'], purposes: ['업무시설'] });
  check('decodeRow: 도로명이 서울숲길처럼 서울로 시작해도 전체 주소로 복원', bSeoulForest.road === '서울특별시 성동구 서울숲길 46-1 (성수동1가)' && bSeoulForest.jibun === '서울특별시 성동구 성수동1가 668-1번지', bSeoulForest.road + ' / ' + bSeoulForest.jibun);
  const parsed = core.parseDistrictFile({ district: '강남구', dongs: meta.dongs, purposes: meta.purposes, items: [[1, 'A', '로 1', '역삼동 1', 1, '', 1, 10, 1, 1, 2, 0, '2000-01-01', 5, 0]] });
  check('parseDistrictFile: 구·항목 수', parsed.district === '강남구' && parsed.count === 1 && parsed.items[0].name === 'A');
}

// ── 2. 평·숫자·날짜 서식 ──
check('평 환산(0.3025): 100㎡ → 30.25평', core.sqmToPyung(100) === 30.25, core.sqmToPyung(100));
check('평→㎡: 30.25평 → 100㎡', Math.abs(core.pyungToSqm(30.25) - 100) < 1e-6, core.pyungToSqm(30.25));
check('formatNumber 천단위', core.formatNumber(1234567.89, 1) === '1,234,567.9' && core.formatNumber(1234, 0) === '1,234', core.formatNumber(1234567.89, 1));
check('formatSqm·formatPyung', core.formatSqm(1234.5) === '1,234.5㎡' && core.formatPyung(100) === '30.3평', core.formatPyung(100));
check('todayString 날짜 형식', core.todayString(new Date(2026, 11, 24, 15, 30)) === '2026-12-24', core.todayString(new Date(2026, 11, 24)));
check('isValidDateString', core.isValidDateString('2026-12-24') === true && core.isValidDateString('2026-02-30') === false && core.isValidDateString('2026/12/24') === false && core.isValidDateString('') === false);

// ── 3. 검색·필터·정렬·페이지네이션 ──
{
  const meta = { district: '강남구', dongs: ['역삼동', '개포동', '신사동'], purposes: ['업무시설', '공동주택', '단독주택'] };
  const rows = [
    [1, '강남파이낸스', '테헤란로 152', '역삼동 737', 1, '', 1, 120000, 12000, 9000, 45, 6, '2001-05-10', 200, 0],
    [2, '개포아파트', '개포로 100', '개포동 12', 2, '101동', 2, 85000, 30000, 3000, 20, 2, '1995-11-20', 60, 320],
    [3, '역삼빌라', '역삼로 20', '역삼동 200', 1, '', 3, 1200, 400, 200, 4, 0, '2018-03-02', 12, 6],
    [4, '노후상가', '개포로 5', '개포동 7', 2, '', 1, 300, 150, 140, 2, 0, '1980-06-01', 7, 0]
  ];
  const items = rows.map((r) => core.decodeRow(r, meta));
  const act = new Map([['3', { count: 1, proposalCount: 0, lastDate: '2026-12-24' }], ['2', { count: 2, proposalCount: 1, lastDate: '2026-12-20' }]]);
  const f = (over) => core.filterBuildings(items, over || {});

  check('filter: 빈 조건은 전체', f().length === 4);
  check('filter: 주소 검색(테헤란로)', f({ query: '테헤란로' }).map((b) => b.key).join(',') === '1');
  check('filter: 건물명 검색(아파트)', f({ query: '아파트' }).map((b) => b.key).join(',') === '2');
  check('filter: 동 검색(역삼동)', f({ query: '역삼동' }).map((b) => b.key).join(',') === '3,1' || f({ query: '역삼동' }).length === 2);
  check('filter: 여러 낱말 AND(강남구 테헤란로)', f({ query: '강남구 테헤란로' }).map((b) => b.key).join(',') === '1');
  check('filter: 안 맞는 낱말 포함 → 0', f({ query: '테헤란로 노원구' }).length === 0);
  check('filter: 주용도(업무시설)', f({ purpose: '업무시설' }).map((b) => b.key).sort().join(',') === '1,4');
  check('filter: 연면적 최소(5000)', f({ areaMin: 5000 }).map((b) => b.key).sort().join(',') === '1,2');
  check('filter: 연면적 최대(1200)', f({ areaMax: 1200 }).map((b) => b.key).sort().join(',') === '3,4');
  check('filter: 연면적 범위(1000~2000)', f({ areaMin: 1000, areaMax: 2000 }).map((b) => b.key).join(',') === '3');
  check('filter: 대지면적 최소(5000)', f({ landMin: 5000 }).map((b) => b.key).sort().join(',') === '1,2');
  check('filter: 지상층 최소(20)', f({ floorsMin: 20 }).map((b) => b.key).sort().join(',') === '1,2');
  check('filter: 지상층 최대(4)', f({ floorsMax: 4 }).map((b) => b.key).sort().join(',') === '3,4');
  check('filter: 사용승인 연도(2010~2026)', f({ yearMin: 2010, yearMax: 2026 }).map((b) => b.key).join(',') === '3');
  check('filter: 사용승인 연도 최소(2000)', f({ yearMin: 2000 }).map((b) => b.key).sort().join(',') === '1,3');
  check('filter: 사용승인 연도 최대(1999)', f({ yearMax: 1999 }).map((b) => b.key).sort().join(',') === '2,4');
  check('filter: 제안서 발송만', f({ proposalOnly: true, activitiesByKey: act }).map((b) => b.key).join(',') === '2');
  check('filter: 활동 있는 건물만', f({ activityOnly: true, activitiesByKey: act }).map((b) => b.key).sort().join(',') === '2,3');
  check('filter: 검색+필터 결합(역삼 + 업무)', f({ query: '역삼', purpose: '업무시설' }).map((b) => b.key).join(',') === '1');

  check('sort 기본(연면적 큰 순)', core.sortBuildings(items).map((b) => b.key).join(',') === '1,2,3,4');
  check('sort 연면적 작은 순', core.sortBuildings(items, 'areaAsc').map((b) => b.key).join(',') === '4,3,2,1');
  check('sort 지상층 높은 순', core.sortBuildings(items, 'floorsDesc').map((b) => b.key).join(',') === '1,2,3,4');
  check('sort 사용승인 최신 순', core.sortBuildings(items, 'approvedDesc').map((b) => b.key).join(',') === '3,1,2,4');
  check('sort 사용승인 오래된 순', core.sortBuildings(items, 'approvedAsc').map((b) => b.key).join(',') === '4,2,1,3');
  const pg = core.paginate(items, 2, 2);
  check('paginate 2페이지·2개씩', pg.page === 2 && pg.pages === 2 && pg.total === 4 && pg.items.map((b) => b.key).join(',') === '3,4');
  const pgOver = core.paginate(items, 99, 3);
  check('paginate 범위 밖 페이지 → 마지막 페이지로 보정', pgOver.page === 2 && pgOver.items.length === 1);

  // 페이지 선택 정렬(pageBuildings): 서울 전체처럼 큰 목록도 현재 페이지에 보일 50건만 골라 정렬한다
  const many = [];
  for (let i = 0; i < 4500; i++) {
    many.push({
      key: String(i), name: '건물' + (i % 37), address: '주소' + (i % 11),
      totArea: (i * 7) % 100, floorsAbove: i % 9,
      approved: (i % 5) ? '2020-01-0' + ((i % 9) + 1) : ''
    });
  }
  let pbSame = true;
  ['areaDesc', 'areaAsc', 'floorsDesc', 'approvedDesc', 'approvedAsc', 'address', 'name'].forEach((k) => {
    const full = core.sortBuildings(many, k);
    [1, 2, 30, 90].forEach((pnum) => {
      const a = core.paginate(full, pnum, 50);
      const b = core.pageBuildings(many, k, pnum, 50);
      if (a.page !== b.page || a.pages !== b.pages || a.total !== b.total ||
          a.items.map((x) => x.key).join(',') !== b.items.map((x) => x.key).join(',')) pbSame = false;
    });
  });
  check('pageBuildings: 큰 목록도 sortBuildings+paginate 와 같은 페이지 결과(모든 정렬·여러 페이지)', pbSame);
  const pbOver = core.pageBuildings(many, 'areaDesc', 9999, 50);
  check('pageBuildings: 범위 밖 페이지 → 마지막 페이지로 보정', pbOver.page === pbOver.pages && pbOver.items.length === 50 && pbOver.total === 4500);
  const pbTie = core.pageBuildings(many, 'areaAsc', 3, 50);
  const tieFull = core.paginate(core.sortBuildings(many, 'areaAsc'), 3, 50);
  check('pageBuildings: 같은 면적 동률도 정렬과 같은 순서', pbTie.items.map((x) => x.key).join(',') === tieFull.items.map((x) => x.key).join(','));
  check('sortBuildings: areaAsc 동률에서 이름·키 순서 유지', core.sortBuildings(items, 'areaAsc').map((b) => b.key).join(',') === '4,3,2,1');
}

// ── 4. 활동 요약·검증·레코드·대시보드 URL ──
{
  const acts = [
    { id: 'a1', buildingKey: '10', type: 'call', content: '통화', date: '2026-12-20', createdAt: '2026-12-20T01:00:00Z' },
    { id: 'a2', buildingKey: '10', type: 'proposal', content: '제안서 1', date: '2026-12-22', createdAt: '2026-12-22T02:00:00Z', proposalFile: { fileId: 'f1', fileName: '서울시_강남구_역삼동_1_261222_v1.json', district: '강남구', addressLabel: '서울시 강남구 역삼동 1' } },
    { id: 'a3', buildingKey: '10', type: 'proposal', content: '제안서 2', date: '2026-12-24', createdAt: '2026-12-24T03:00:00Z', proposalFile: { fileId: 'f2', fileName: '서울시_강남구_역삼동_1_261224_v1.json', district: '강남구', addressLabel: '서울시 강남구 역삼동 1' } },
    { id: 'a4', buildingKey: '20', type: 'note', content: '메모', date: '2026-12-21', createdAt: '2026-12-21T01:00:00Z' },
    { id: 'bad' }
  ];
  const map = core.summarizeActivities(acts);
  const s10 = map.get('10');
  check('summarizeActivities: 건물별 count·proposalCount', s10.count === 3 && s10.proposalCount === 2 && map.get('20').count === 1 && map.get('20').proposalCount === 0);
  check('summarizeActivities: 최근 활동 날짜', s10.lastDate === '2026-12-24');
  check('summarizeActivities: 최신 제안서(latestProposal)', s10.latestProposal && s10.latestProposal.proposalFile.fileId === 'f2', s10.latestProposal && s10.latestProposal.id);
  check('summarizeActivities: 활동 정렬(날짜 내림차순)', s10.items.map((a) => a.id).join(',') === 'a3,a2,a1');
  check('activitiesForBuilding: 해당 건물만 최신순', core.activitiesForBuilding(acts, '10').map((a) => a.id).join(',') === 'a3,a2,a1' && core.activitiesForBuilding(acts, '99').length === 0);
  check('isProposalActivity·typeLabel', core.isProposalActivity({ type: 'proposal' }) === true && core.isProposalActivity({ type: 'call', proposalFile: { fileId: 'x' } }) === true && core.isProposalActivity({ type: 'call' }) === false && core.activityTypeLabel('meeting') === '미팅');

  check('validateActivityInput: 통화+내용 OK', core.validateActivityInput({ type: 'call', content: '통화 내용', date: '2026-12-24' }).ok === true);
  check('validateActivityInput: 내용 없음 → 오류', core.validateActivityInput({ type: 'call', content: '   ', date: '2026-12-24' }).ok === false);
  check('validateActivityInput: 날짜 잘못 → 오류', core.validateActivityInput({ type: 'call', content: 'x', date: '2026/12/24' }).ok === false);
  check('validateActivityInput: 종류 잘못 → 오류', core.validateActivityInput({ type: 'fax', content: 'x', date: '2026-12-24' }).ok === false);
  check('validateActivityInput: 제안서는 연결 파일 필요', core.validateActivityInput({ type: 'proposal', content: '발송', date: '2026-12-24' }).ok === false && core.validateActivityInput({ type: 'proposal', content: '발송', date: '2026-12-24', proposalFile: { fileId: 'f1' } }).ok === true);
  check('validateActivityInput: 제안서는 연결 파일이 있으면 내용 비어도 OK', core.validateActivityInput({ type: 'proposal', content: '', date: '2026-12-24', proposalFile: { fileId: 'f1' } }).ok === true);

  const rec = core.buildActivityRecord({
    buildingKey: '10', address: '서울특별시 강남구 역삼동 1', buildingName: '빌딩', district: '강남구',
    type: 'proposal', content: ' 제안서 발송 ', date: '2026-12-24', userEmail: 'kim@fastfive.co.kr', userName: '김민지',
    proposalFile: { fileId: 'f1', fileName: 'a.json', district: '강남구', addressLabel: '서울시 강남구 역삼동 1', extra: 'x' }
  }, { now: new Date('2026-12-24T05:00:00Z') });
  check('buildActivityRecord: id·createdAt·내용 trim', !!rec.id && /^act_/.test(rec.id) && rec.createdAt === '2026-12-24T05:00:00.000Z' && rec.content === '제안서 발송');
  check('buildActivityRecord: proposalFile 는 정해진 필드만', rec.proposalFile && rec.proposalFile.fileId === 'f1' && rec.proposalFile.fileName === 'a.json' && rec.proposalFile.extra === undefined && Object.keys(rec.proposalFile).length === 4, JSON.stringify(rec.proposalFile));
  const recNoProp = core.buildActivityRecord({ buildingKey: '1', type: 'note', content: '메모' }, { now: new Date(2026, 11, 24) });
  check('buildActivityRecord: 날짜 기본=오늘, proposalFile 없음', recNoProp.date === '2026-12-24' && recNoProp.proposalFile === undefined && recNoProp.id !== rec.id);

  // 활동 날짜+시간
  check('validateActivityInput: 시간 있으면 OK', core.validateActivityInput({ type: 'call', content: 'x', date: '2026-12-24', time: '09:30' }).ok === true);
  check('validateActivityInput: 시간 형식 잘못 → 오류', core.validateActivityInput({ type: 'call', content: 'x', date: '2026-12-24', time: '25:99' }).ok === false && core.validateActivityInput({ type: 'call', content: 'x', date: '2026-12-24', time: '9시' }).ok === false);
  const recTime = core.buildActivityRecord({ buildingKey: '1', type: 'call', content: '통화', date: '2026-12-24', time: '14:05' }, { now: new Date('2026-12-24T05:00:00Z') });
  check('buildActivityRecord: 지정한 time 보존', recTime.time === '14:05', recTime.time);
  check('buildActivityRecord: time 없으면 현재 시각 HH:MM 기본값', /^([01]\d|2[0-3]):[0-5]\d$/.test(recNoProp.time || ''), recNoProp.time);
  check('activityTime·activityDateTimeLabel: time 필드 우선', core.activityTime({ date: '2026-12-24', time: '08:15' }) === '08:15' && core.activityDateTimeLabel({ date: '2026-12-24', time: '08:15' }) === '2026-12-24 08:15');
  check('activityTime: 기존 기록(time 없음) → createdAt 시각 HH:MM', /^([01]\d|2[0-3]):[0-5]\d$/.test(core.activityTime({ date: '2026-12-24', createdAt: '2026-12-24T05:00:00.000Z' }) || ''));
  const sameDay = [
    { id: 'm', buildingKey: 'k1', date: '2026-12-24', time: '09:00', createdAt: '2026-12-24T00:10:00Z' },
    { id: 'n', buildingKey: 'k1', date: '2026-12-24', time: '15:30', createdAt: '2026-12-24T00:05:00Z' }
  ];
  check('활동 정렬: 같은 날은 시간 내림차순', core.activitiesForBuilding(sameDay, 'k1').map((a) => a.id).join(',') === 'n,m');

  const url = core.buildDashboardUrl({ fileId: 'f1', district: '강남구', fileName: '서울시_강남구_역삼동_1_261224_v1.json' });
  const u = new URL('https://x/' + url);
  check('buildDashboardUrl: driveFile·district·fileName 파라미터', url.indexOf('index.html?') === 0 && u.searchParams.get('driveFile') === 'f1' && u.searchParams.get('district') === '강남구' && u.searchParams.get('fileName') === '서울시_강남구_역삼동_1_261224_v1.json', url);
  check('buildDashboardUrl: 빈 값은 빠짐', core.buildDashboardUrl({ fileId: 'f9' }) === 'index.html?driveFile=f9');

  const districts = [
    { name: '강남구', dongs: ['역삼동', '신사동'] },
    { name: '은평구', dongs: ['신사동', '응암동'] },
    { name: '송파구', dongs: ['잠실동', '석촌동'] }
  ];
  check('detectDistrictFromQuery: 구 이름 우선', core.detectDistrictFromQuery('서울시 강남구 테헤란로 123', districts) === '강남구');
  check('detectDistrictFromQuery: 동 이름(유일)', core.detectDistrictFromQuery('잠실동 123-4', districts) === '송파구');
  check('detectDistrictFromQuery: 동 이름 부분(역삼)', core.detectDistrictFromQuery('역삼 123', districts) === '강남구');
  check('detectDistrictFromQuery: 여러 구에 있는 동(신사동)은 추정 안 함', core.detectDistrictFromQuery('신사동 100', districts) === '');
  check('detectDistrictFromQuery: 구 없는 도로명 → 없음', core.detectDistrictFromQuery('테헤란로 152', districts) === '');
  check('districtFileUrl: 한글 파일명 인코딩', core.districtFileUrl('leads', '서울_강남구.json') === 'leads/' + encodeURIComponent('서울_강남구.json'));
}

// ── 4-2. 팀원 명단·담당자 보정·활동로그 (2026-12-28) ──
{
  check('TEAM_MEMBERS: vc이름.xlsx 명단 7명', core.TEAM_MEMBERS.length === 7 && core.teamMemberByEmail('jb.youk@fastfive.co.kr').name === '육재복');
  check('teamMemberByEmail: 대소문자·공백 무시', core.teamMemberByEmail(' JK.PARK@fastfive.co.kr ').name === '박재규');
  check('teamMemberByName: 명단에 없는 이름 → null', core.teamMemberByName('홍길동') === null && core.teamMemberByName('김정호').email === 'jungho.k@fastfive.co.kr');
  check('teamMemberFromValue: 이름·이메일·이메일 앞부분 모두 매칭', core.teamMemberFromValue('김영도').email === 'youngdo.k@fastfive.co.kr' && core.teamMemberFromValue('ty.lee@fastfive.co.kr').name === '이태연' && core.teamMemberFromValue('gw.jun').name === '전계웅');
  const r1 = core.reconcileManagedManager({ buildingKey: '1', manager: '김정호' });
  check('reconcileManagedManager: 이름만 있는 기존 물건 → managerEmail 보정', r1.manager === '김정호' && r1.managerEmail === 'jungho.k@fastfive.co.kr');
  const r2 = core.reconcileManagedManager({ buildingKey: '1', manager: '', managerEmail: 'Junseok.K@fastfive.co.kr' });
  check('reconcileManagedManager: 이메일만 있으면 한글 이름 보정', r2.manager === '김준석' && r2.managerEmail === 'junseok.k@fastfive.co.kr');
  const r3 = core.reconcileManagedManager({ buildingKey: '1', manager: '홍길동', managerEmail: '' });
  check('reconcileManagedManager: 명단에 없는 기존 이름은 그대로 둔다', r3.manager === '홍길동' && r3.managerEmail === '');
  check('isManagedByEmail: 내 담당 판별(이메일 대소문자 무시)', core.isManagedByEmail({ manager: '박재규' }, 'JK.PARK@fastfive.co.kr') === true && core.isManagedByEmail({ manager: '김정호' }, 'jk.park@fastfive.co.kr') === false);
  check('activityUserName: userEmail 명단 매칭 → 한글 이름', core.activityUserName({ userEmail: 'youngdo.k@fastfive.co.kr', userName: 'youngdo.k' }) === '김영도');
  check('activityUserName: userName이 이메일 앞부분만 있어도 한글 이름', core.activityUserName({ userEmail: '', userName: 'jb.youk' }) === '육재복');
  check('activityUserName: 명단에 없으면 저장된 이름·이메일 앞부분 유지', core.activityUserName({ userEmail: 'guest@other.com', userName: 'guest' }) === 'guest' && core.activityUserName({ userEmail: 'guest@other.com', userName: '' }) === 'guest');
  check('userNameForEmail: 새 기록은 명단 한글 이름으로 저장', core.userNameForEmail('ty.lee@fastfive.co.kr') === '이태연' && core.userNameForEmail('new@other.com') === 'new');
  const acts = [
    { id: 'a', buildingKey: 'k1', type: 'call', date: '2026-12-24', time: '09:00', createdAt: '2026-12-24T00:10:00Z' },
    { id: 'b', buildingKey: 'k1', type: 'meeting', date: '2026-12-24', time: '15:30', createdAt: '2026-12-24T00:05:00Z' },
    { id: 'c', buildingKey: 'k2', type: 'proposal', date: '2026-12-25', time: '10:00', createdAt: '2026-12-25T01:00:00Z', proposalFile: { fileId: 'f1', fileName: 'a.json' } },
    { id: 'd', buildingKey: 'k2', type: 'note', date: '2026-12-23', time: '08:00', createdAt: '2026-12-23T00:00:00Z' },
    { id: 'e', buildingKey: 'k3', type: 'call', date: '2026-12-26', time: '11:00', createdAt: '2026-12-26T02:00:00Z', proposalFile: { fileId: 'f2', fileName: 'b.json' } }
  ];
  check('sortActivities: 활동 날짜·시간 최신순', core.sortActivities(acts).map((a) => a.id).join(',') === 'e,c,b,a,d');
  check('sortActivities: 같은 날짜·시간이면 입력 시각(createdAt) 최신순', core.sortActivities([
    { id: 'x', type: 'call', date: '2026-12-24', time: '09:00', createdAt: '2026-12-24T00:01:00Z' },
    { id: 'y', type: 'call', date: '2026-12-24', time: '09:00', createdAt: '2026-12-24T00:09:00Z' }
  ]).map((a) => a.id).join(',') === 'y,x');
  check('activityTypeCounts: 전체·유형별 건수', JSON.stringify(core.activityTypeCounts(acts)) === JSON.stringify({ all: 5, call: 2, meeting: 1, proposal: 2, note: 1 }));
  check('filterActivities: 유형별 필터도 같은 최신순', core.filterActivities(acts, 'call').map((a) => a.id).join(',') === 'e,a' && core.filterActivities(acts, 'meeting').map((a) => a.id).join(',') === 'b' && core.filterActivities(acts, 'all').map((a) => a.id).join(',') === 'e,c,b,a,d');
  check('filterActivities: 제안서 유형은 제안서 파일이 연결된 기록도 포함', core.filterActivities(acts, 'proposal').map((a) => a.id).join(',') === 'e,c');
}

// ── 5. 수집 스크립트 (fetch-bldrgst.mjs) ──
{
  const table = fetchMod.loadSeoulDongTable();
  check('서울 법정동 표: 25개 구·467개 동', table.districts.length === 25 && table.districts.reduce((n, d) => n + d.dongs.length, 0) === 467, table.districts.length + '/' + table.districts.reduce((n, d) => n + d.dongs.length, 0));
  const gn = table.districts.filter((d) => d.name === '강남구')[0];
  check('법정동 표: 강남구 sigunguCd 11680 · 역삼동 10100', gn && gn.sigunguCd === '11680' && gn.dongs.some((d) => d.code === '10100' && d.name === '역삼동'));

  check('formatApproved: YYYYMMDD → YYYY-MM-DD', fetchMod.formatApproved('20030113') === '2003-01-13' && fetchMod.formatApproved('') === '' && fetchMod.formatApproved('2003-01-13') === '2003-01-13');

  const item = {
    sigunguCd: '11680', bjdongCd: '10100', mgmBldrgstPk: 1024113220, bldNm: ' 테스트빌딩 ',
    newPlatPlc: '서울특별시 강남구 테헤란로 123 (역삼동)', platPlc: '서울특별시 강남구 역삼동 109-16번지',
    dongNm: 'A동', mainPurpsCdNm: '업무시설', totArea: 1234.567, platArea: 500.25, archArea: 300.5,
    grndFlrCnt: 7, ugrndFlrCnt: 2, useAprDay: '20030113', heit: 31.234, hhldCnt: 12
  };
  const row = fetchMod.compactRow(item, '역삼동');
  check('compactRow: 컬럼 순서·값', row.length === fetchMod.COLUMNS.length && row[0] === '1024113220' && row[1] === '테스트빌딩' && row[4] === '역삼동' && row[5] === 'A동' && row[6] === '업무시설' && row[7] === 1234.57 && row[8] === 500.25 && row[10] === 7 && row[11] === 2 && row[12] === '2003-01-13' && row[13] === 31.23 && row[14] === 12, JSON.stringify(row));
  const noKey = fetchMod.compactRow({ sigunguCd: '11680', bjdongCd: '10100', bun: '0109', ji: '0016', dongNm: '', bldNm: 'x' }, '역삼동');
  check('compactRow: 관리번호 없으면 주소 조합 키', noKey && noKey[0] === '11680-10100-0109-0016', noKey && noKey[0]);
  check('compactRow: 빈 객체 → null', fetchMod.compactRow({}, '역삼동') === null && fetchMod.compactRow(null, '역삼동') === null);

  const dd = fetchMod.dedupeRows([['k1', 'a'], ['k2', 'b'], ['k1', 'c'], ['', 'd']]);
  check('dedupeRows: 첫 행 우선·중복/빈 키 제거', dd.rows.length === 2 && dd.rows[0][1] === 'a' && dd.removed === 2, JSON.stringify(dd));

  const okJson = JSON.stringify({ response: { header: { resultCode: '00', resultMsg: 'NORMAL SERVICE' }, body: { numOfRows: '100', pageNo: '1', totalCount: '250', items: { item: [{ a: 1 }, { a: 2 }] } } } });
  const pOk = fetchMod.parseApiResponse(okJson, 200);
  check('parseApiResponse: 정상 응답 items·totalCount·numRows', pOk.ok === true && pOk.items.length === 2 && pOk.totalCount === 250 && pOk.numRows === 100, JSON.stringify({ total: pOk.totalCount, numRows: pOk.numRows }));
  const singleJson = JSON.stringify({ response: { header: { resultCode: '00' }, body: { totalCount: '1', numOfRows: '100', items: { item: { a: 1 } } } } });
  const pSingle = fetchMod.parseApiResponse(singleJson, 200);
  check('parseApiResponse: item 단일 객체도 배열로', pSingle.ok === true && Array.isArray(pSingle.items) && pSingle.items.length === 1);
  const noData = fetchMod.parseApiResponse(JSON.stringify({ response: { header: { resultCode: '03', resultMsg: 'NODATA_ERROR' }, body: { totalCount: '0' } } }), 200);
  check('parseApiResponse: resultCode 03 → 빈 결과(재시도 안 함)', noData.ok === true && noData.items.length === 0 && noData.totalCount === 0);
  const gw = fetchMod.parseApiResponse(JSON.stringify({ OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg: 'SERVICETIMEOUT_ERROR', returnAuthMsg: '서비스 연결실패 에러', returnReasonCode: '05' } } }), 503);
  check('parseApiResponse: 게이트웨이 타임아웃 05 → 재시도 대상', gw.ok === false && gw.retryable === true && gw.reasonCode === '05' && /서비스 연결실패/.test(gw.reason));
  const badJson = fetchMod.parseApiResponse('<html>err</html>', 200);
  check('parseApiResponse: 깨진/빈 응답 → 재시도', badJson.ok === false && badJson.retryable === true && fetchMod.parseApiResponse('', 500).retryable === true);
  const otherCode = fetchMod.parseApiResponse(JSON.stringify({ response: { header: { resultCode: '99', resultMsg: 'ERROR' } } }), 200);
  check('parseApiResponse: 기타 resultCode → 재시도', otherCode.ok === false && otherCode.retryable === true);

  // 22자리 큰 관리번호(mgmBldrgstPk) — JSON.parse 정밀도 손실 없이 문자열로 보존
  const rawBig = '{"response":{"header":{"resultCode":"00"},"body":{"totalCount":"1","numOfRows":"100","items":{"item":[{"mgmBldrgstPk":1000000000000000060121,"bldNm":"신축빌딩","platPlc":"서울특별시 종로구 관철동 19-22번지","newPlatPlc":"서울특별시 종로구 우정국로2길 32 (관철동)","useAprDay":"20220817","mainPurpsCdNm":"업무시설","totArea":1470.28}]}}}}';
  check('JSON.parse 만 쓰면 22자리 관리번호가 뭉개진다(문제 재현)', String(JSON.parse(rawBig).response.body.items.item[0].mgmBldrgstPk) === '1e+21', String(JSON.parse(rawBig).response.body.items.item[0].mgmBldrgstPk));
  const pBig = fetchMod.parseApiResponse(rawBig, 200);
  check('parseApiResponse: 16자리 이상 관리번호는 정확한 문자열로 보존', pBig.ok === true && pBig.items[0].mgmBldrgstPk === '1000000000000000060121' && typeof pBig.items[0].mgmBldrgstPk === 'string', String(pBig.items[0] && pBig.items[0].mgmBldrgstPk));
  const rowBig = fetchMod.compactRow(pBig.items[0], '관철동');
  check('compactRow: 22자리 키 그대로', rowBig[0] === '1000000000000000060121', String(rowBig[0]));
  const encBig = fetchMod.encodeDistrictPayload({ district: '종로구', sigunguCd: '11110', dongs: ['관철동'], purposes: ['업무시설'], items: [rowBig, ['1002127015', '기존빌딩', '서울특별시 종로구 종로 1 (관철동)', '서울특별시 종로구 관철동 5-1번지', '관철동', '', '업무시설', 100, 50, 40, 3, 1, '1970-01-01', 10, 0]] });
  check('encodeDistrictPayload: 22자리 키는 숫자로 바꾸지 않는다(문자열 유지)', encBig.items[0][0] === '1000000000000000060121' && typeof encBig.items[0][0] === 'string' && typeof encBig.items[1][0] === 'number', JSON.stringify([typeof encBig.items[0][0], encBig.items[0][0]]));
  const decBig = core.parseDistrictFile(encBig);
  check('큰 키 왕복: decode 후에도 두 건물 키가 서로 다르다', decBig.items[0].key === '1000000000000000060121' && decBig.items[1].key === '1002127015' && decBig.items[0].key !== decBig.items[1].key);

  // fetchPage: 첫 요청 503 게이트웨이 → 재시도 후 성공
  const sleeps = [];
  let calls = 0;
  const stubFetch = async (url) => {
    calls++;
    if (calls === 1) return new Response(JSON.stringify({ OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg: 'timeout', returnReasonCode: '05' } } }), { status: 503 });
    return new Response(okJson, { status: 200 });
  };
  const pRetry = await fetchMod.fetchPage({ serviceKey: 'KEY', sigunguCd: '11680', bjdongCd: '10100', pageNo: 1, fetchImpl: stubFetch, sleep: async (ms) => { sleeps.push(ms); } });
  check('fetchPage: 05 타임아웃 1회 → 백오프 후 재시도 성공', pRetry.ok === true && calls === 2 && sleeps.length === 1 && sleeps[0] >= 1000, JSON.stringify({ calls, sleeps }));
  // 키 인코딩 보존
  const urls = [];
  await fetchMod.fetchPage({ serviceKey: 'abc%2Bdef', sigunguCd: '11680', bjdongCd: '10100', pageNo: 1, fetchImpl: async (u) => { urls.push(u); return new Response(okJson, { status: 200 }); }, sleep: async () => {} });
  check('fetchPage: serviceKey 원문 보존·sigungu/bjdong/pageNo', urls[0].indexOf('serviceKey=abc%2Bdef&') >= 0 && urls[0].indexOf('sigunguCd=11680') >= 0 && urls[0].indexOf('bjdongCd=10100') >= 0 && urls[0].indexOf('pageNo=1') >= 0 && urls[0].indexOf('_type=json') >= 0, urls[0]);

  // 재시도 소진 → 실패
  let exhausted = 0;
  const pFail = await fetchMod.fetchPage({ serviceKey: 'K', sigunguCd: '1', bjdongCd: '2', pageNo: 1, retries: 3, fetchImpl: async () => { exhausted++; return new Response('', { status: 503 }); }, sleep: async () => {} });
  check('fetchPage: 빈 응답 계속 → 재시도 3회 후 실패', pFail.ok === false && exhausted === 3, JSON.stringify({ exhausted }));

  // fetchDong: 250행 (응답 numRows=100) → 3페이지
  let pageCalls = [];
  const makeItem = (i) => ({ sigunguCd: '11680', bjdongCd: '10100', mgmBldrgstPk: 1000 + i, platPlc: '서울특별시 강남구 역삼동 ' + i + '번지', useAprDay: '20000101', totArea: 100 + i });
  const pagedFetch = async (url) => {
    const u = new URL(url);
    const pageNo = Number(u.searchParams.get('pageNo'));
    pageCalls.push(pageNo);
    const start = (pageNo - 1) * 100;
    const count = Math.max(0, Math.min(100, 250 - start));
    const items = [];
    for (let i = 0; i < count; i++) items.push(makeItem(start + i));
    return new Response(JSON.stringify({ response: { header: { resultCode: '00' }, body: { numOfRows: '100', pageNo: String(pageNo), totalCount: '250', items: { item: items } } } }), { status: 200 });
  };
  const dong = await fetchMod.fetchDong({ serviceKey: 'K', sigunguCd: '11680', bjdongCd: '10100', dongName: '역삼동', numOfRows: 1000, fetchImpl: pagedFetch, sleep: async () => {} });
  check('fetchDong: totalCount 250·응답 100행 → 3페이지·250행', dong.ok === true && dong.pages === 3 && dong.rows.length === 250 && pageCalls.join(',') === '1,2,3', JSON.stringify({ pages: dong.pages, rows: dong.rows.length, pageCalls }));
  pageCalls = [];
  const dongLimited = await fetchMod.fetchDong({ serviceKey: 'K', sigunguCd: '11680', bjdongCd: '10100', dongName: '역삼동', numOfRows: 1000, maxPages: 2, fetchImpl: pagedFetch, sleep: async () => {} });
  check('fetchDong: maxPages 제한', dongLimited.pages === 2 && dongLimited.rows.length === 200 && pageCalls.join(',') === '1,2');

  // encodeDistrictPayload (축약·인덱스)
  const labelRows = [
    ['1024113220', '테스트빌딩', '서울특별시 강남구 테헤란로 123 (역삼동)', '서울특별시 강남구 역삼동 109-16번지', '역삼동', '테스트빌딩', '업무시설', 1234.5, 500, 300, 7, 2, '2003-01-13', 31.2, 0],
    ['1024113221', '다른빌딩', '', '서울특별시 강남구 개포동 12-3번지', '개포동', 'B동', '공동주택', 500, 200, 100, 5, 1, '1990-01-01', 15, 20]
  ];
  const encoded = fetchMod.encodeDistrictPayload({ district: '강남구', sigunguCd: '11680', generatedAt: '2026-12-24', source: 'x', columns: fetchMod.COLUMNS, count: 2, dongs: ['역삼동', '개포동'], purposes: ['공동주택', '업무시설'], items: labelRows });
  check('encodeDistrictPayload: 접두·접미 제거·동/용도 인덱스·bldDong 중복 제거', encoded.items[0][2] === '테헤란로 123' && encoded.items[0][3] === '역삼동 109-16' && encoded.items[0][4] === 1 && encoded.items[0][6] === 2 && encoded.items[0][5] === '', JSON.stringify(encoded.items[0]));
  check('encodeDistrictPayload: 숫자 키·bldDong 유지(다를 때)·도로명 빈 값', encoded.items[0][0] === 1024113220 && encoded.items[1][5] === 'B동' && encoded.items[1][2] === '' && encoded.items[1][3] === '개포동 12-3');
  const reDecoded = core.parseDistrictFile(encoded);
  check('encode → decode 왕복: 주소·건물명·면적 복원', reDecoded.items[0].road === '서울특별시 강남구 테헤란로 123 (역삼동)' && reDecoded.items[0].jibun === '서울특별시 강남구 역삼동 109-16번지' && reDecoded.items[0].use === '업무시설' && reDecoded.items[0].totArea === 1234.5 && reDecoded.items[1].jibun === '서울특별시 강남구 개포동 12-3번지' && reDecoded.items[0].key === '1024113220', reDecoded.items[0].road + ' / ' + reDecoded.items[1].jibun);
  const again = fetchMod.encodeDistrictPayload(encoded);
  check('encodeDistrictPayload: 두 번 호출해도 그대로(멱등)', JSON.stringify(again.items) === JSON.stringify(encoded.items));
  const compactSize = JSON.stringify(encoded.items).length;
  const labelSize = JSON.stringify(labelRows).length;
  check('인코딩 후 행 JSON 이 더 작다', compactSize < labelSize, compactSize + ' < ' + labelSize);

  // buildIndex 통합 (임시 폴더)
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'ff-leads-'));
  try {
    const p1 = fetchMod.buildDistrictPayload({ name: '강남구', sigunguCd: '11680', dongs: [{ code: '10100', name: '역삼동' }, { code: '10300', name: '개포동' }] }, labelRows.map((r) => r.slice()), '2026-12-24T00:00:00.000Z');
    fetchMod.writeDistrictFile(tmp, p1);
    const p2 = fetchMod.buildDistrictPayload({ name: '송파구', sigunguCd: '11710', dongs: [{ code: '10100', name: '잠실동' }] }, [['99', '송파빌딩', '서울특별시 송파구 올림픽로 1 (잠실동)', '서울특별시 송파구 잠실동 1번지', '잠실동', '', '업무시설', 900, 100, 50, 10, 1, '2010-10-10', 40, 0]], '2026-12-24T00:00:00.000Z');
    fetchMod.writeDistrictFile(tmp, p2);
    const idx = fetchMod.buildIndex(tmp, table, '2026-12-24T00:00:00.000Z');
    check('buildIndex: 구별 파일 요약(개수·용량·용도·동)과 총계', idx.districtCount === 2 && idx.totalCount === 3 && idx.totalBytes > 0 && idx.districts[0].name === '강남구' && idx.districts[0].count === 2 && idx.districts[0].file === '서울_강남구.json' && idx.districts[0].purposes.indexOf('업무시설') >= 0 && idx.districts[0].dongs.indexOf('역삼동') >= 0, JSON.stringify({ dc: idx.districtCount, tc: idx.totalCount }));
    check('index.json 파일 생성', existsSync(path.join(tmp, 'index.json')));
    const fileJson = JSON.parse(readFileSync(path.join(tmp, '서울_강남구.json'), 'utf8'));
    check('구 JSON 파일: columns·count·items', fileJson.columns.length === 15 && fileJson.count === 2 && fileJson.items.length === 2 && fileJson.source.indexOf('건축물대장') >= 0);
    const reencode = fetchMod.reencodeDistrictFile(tmp, '강남구');
    check('reencodeDistrictFile: 이미 압축된 파일 그대로', reencode && reencode.count === 2);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ── 6. 실제 수집 데이터가 있으면 표본 검증 (없으면 건너뜀) ──
{
  const leadsDir = path.join(here, '..', 'web', 'leads');
  const idxFile = path.join(leadsDir, 'index.json');
  if (existsSync(idxFile)) {
    const idx = JSON.parse(readFileSync(idxFile, 'utf8'));
    check('실데이터 index.json: 구 목록·총계', Array.isArray(idx.districts) && idx.districts.length > 0 && idx.totalCount > 0, idx.districts.length + '개 구 / ' + idx.totalCount + '건');
    const d0 = idx.districts[0];
    const payload = JSON.parse(readFileSync(path.join(leadsDir, d0.file), 'utf8'));
    const parsed = core.parseDistrictFile(payload);
    check('실데이터 구 파일: count 일치·주소 복원', parsed.count === d0.count && parsed.count === payload.items.length && parsed.items.every((b) => !b.road || b.road.indexOf('서울특별시 ') === 0) && parsed.items.every((b) => !b.jibun || b.jibun.indexOf('서울특별시 ') === 0), parsed.count + ' / ' + d0.file);
    const one = parsed.items.find((b) => b.road && b.totArea > 0);
    const hits = core.filterBuildings(parsed.items, { query: one.road.split(' ').slice(2, 3).join(' ') || one.name });
    check('실데이터 검색 동작(도로명 일부로 조회)', hits.length > 0 && hits.some((b) => b.key === one.key), hits.length + '건');
    const sorted = core.sortBuildings(parsed.items, 'areaDesc');
    check('실데이터 연면적 내림차순 정렬', sorted.length === parsed.items.length && (sorted.length < 2 || sorted[0].totArea >= sorted[1].totArea));
  } else {
    console.log('SKIP | web/leads/index.json 없음 — 실데이터 표본 검증은 수집 후 실행');
  }
}

// ── 7. 우리 물건 관리(등급·작업모드·주소 지오코딩 검색어) ──
{
  check('작업모드 6종 순서(상담중 포함)', core.WORK_MODES.map((w) => w.key).join(',') === '상담중,설계중,건축중,보류,건축완료,입점완료', core.WORK_MODES.map((w) => w.key).join(','));
  check('작업모드 옛 이름 보정: 작업중→상담중', core.normalizeWorkMode('작업중') === '상담중' && core.workModeMeta('작업중').key === '상담중' && core.workModeMeta('작업중').short === '상담' && core.normalizeWorkMode('설계중') === '설계중');
  check('작업모드 short·color', core.workModeMeta('설계중').short === '설계' && core.workModeMeta('입점완료').short === '입점' && core.workModeMeta('없는모드').key === '상담중');
  check('등급 목록 A·B·C·N·FF·D', core.GRADES.join(',') === 'A,B,C,N,FF,D');
  check('등급 색·배지', core.gradeColor('A') === '#EF4444' && core.gradeColor('FF') === '#2563EB' && core.GRADE_BADGES.FF.indexOf('blue') >= 0);
  check('물건 입력 검증: 물건명 필수', core.validateManagedInput({ name: '' }).ok === false && core.validateManagedInput({ name: '  ' }).message === '물건명을 입력해 주세요.');
  check('물건 입력 검증: 작업모드·등급', core.validateManagedInput({ name: '강남4호점', workMode: '설계중', grade: 'A' }).ok === true && core.validateManagedInput({ name: 'x', workMode: '이상한모드' }).ok === false && core.validateManagedInput({ name: 'x', grade: 'Z' }).ok === false);

  // 이미지 항목(카테고리) 헬퍼 — 기본 항목·이름 검증·묶기·대표 1장
  check('기본 이미지 항목 조감도·평면도', core.DEFAULT_IMAGE_CATEGORIES.join(',') === '조감도,평면도', core.DEFAULT_IMAGE_CATEGORIES.join(','));
  check('항목 이름 검증: 빈값', core.validateImageCategoryName({ name: '  ', categories: ['조감도'] }).ok === false && core.validateImageCategoryName({ name: '  ', categories: ['조감도'] }).message === '항목 이름을 입력해 주세요.');
  check('항목 이름 검증: 중복', core.validateImageCategoryName({ name: '조감도', categories: ['조감도', '평면도'] }).ok === false && core.validateImageCategoryName({ name: '조감도', categories: ['조감도', '평면도'] }).message === '이미 같은 항목이 있습니다.');
  check('항목 이름 검증: 자기 이름 편집 허용·길이 제한·앞뒤 공백 제거', core.validateImageCategoryName({ name: '조감도', categories: ['조감도', '평면도'], current: '조감도' }).ok === true && core.validateImageCategoryName({ name: '가'.repeat(21), categories: [] }).ok === false && core.validateImageCategoryName({ name: ' 투시도 ', categories: [] }).name === '투시도');
  const grouped = core.groupImagesByCategory([
    { fileId: 'a', category: '평면도' },
    { fileId: 'b', category: '조감도' },
    { fileId: 'c', category: '투시도' },
    { fileId: 'd' }
  ], ['조감도', '평면도']);
  check('이미지를 항목 순서대로 묶기(목록 밖 항목·항목 없는 이미지 처리)',
    grouped.length === 3 && grouped[0].category === '조감도' && grouped[0].images.length === 2 && grouped[1].category === '평면도' && grouped[1].images[0].fileId === 'a' && grouped[2].category === '투시도',
    JSON.stringify(grouped.map((g) => [g.category, g.images.length])));
  const cov = core.ensureSingleCover([{ isCover: true }, { isCover: true }, {}]);
  check('대표 이미지 1장 보장(여러 장이면 첫 장만)', cov[0].isCover === true && cov[1].isCover === false && cov[2].isCover === false);
  const cov2 = core.ensureSingleCover([{}, {}]);
  check('대표가 없으면 첫 이미지가 대표', cov2[0].isCover === true && cov2[1].isCover === false);

  const g1 = core.geocodeQueryFor({ road: '서울특별시 강남구 개포로109길 69 (개포동)', jibun: '서울특별시 강남구 개포동 12-2번지' });
  check('지오코딩 검색어: 도로명 우선 + 괄호 동 제거', g1 && g1.type === 'road' && g1.query === '서울특별시 강남구 개포로109길 69', JSON.stringify(g1));
  const g2 = core.geocodeQueryFor({ road: '', jibun: '서울특별시 강남구 개포동 12-2번지' });
  check('지오코딩 검색어: 도로명 없으면 지번(parcel)·번지 제거', g2 && g2.type === 'parcel' && g2.query === '서울특별시 강남구 개포동 12-2', JSON.stringify(g2));
  check('지오코딩 검색어: 주소 없음 → null', core.geocodeQueryFor({}) === null && core.geocodeQueryFor(null) === null);

  // FF지점 주소 정규화(오타 보정 · 괄호/층 제거 · 도로명/지번 추출)
  const n1 = core.normalizeBranchAddress('서울특별시특별시 강서구 공항대로 337, 지상1층~4층 (태현빌딩)');
  check('FF주소: 서울특별시특별시 보정 + 도로명', n1 && n1.type === 'road' && n1.query === '서울특별시 강서구 공항대로 337', JSON.stringify(n1));
  const n2 = core.normalizeBranchAddress('서울특별시시 중구 삼일대로 343, 11층 (대신파이낸스센터)');
  check('FF주소: 서울특별시시 보정', n2 && n2.query === '서울특별시 중구 삼일대로 343', JSON.stringify(n2));
  const n3 = core.normalizeBranchAddress('서울 성북구 동소문로 284, 길음 서희스타힐스');
  check('FF주소: 서울 구 보정', n3 && n3.query === '서울특별시 성북구 동소문로 284', JSON.stringify(n3));
  const n4 = core.normalizeBranchAddress('서울특별시 강남구 논현동 6-10, 6-6 및 6-2번지, 5~8층');
  check('FF주소: 지번 주소(parcel)', n4 && n4.type === 'parcel' && n4.query === '서울특별시 강남구 논현동 6-10', JSON.stringify(n4));
  const n5 = core.normalizeBranchAddress('서울특별시 강남구 삼성동 테헤란로 87길 36, 24층 (삼성동, 공항타워)');
  check('FF주소: 동 끼인 도로명 정리 + 길', n5 && n5.query === '서울특별시 강남구 테헤란로 87길 36', JSON.stringify(n5));
  const n6 = core.normalizeBranchAddress('서울특별시 마포구 홍익로5안길 28, 4층~6층 (서교동, 스퀘어빌)');
  check('FF주소: 안길·가길 도로명', n6 && n6.query === '서울특별시 마포구 홍익로5안길 28', JSON.stringify(n6));
  const n7 = core.normalizeBranchAddress('서울특별시 성동구 뚝섬로17가길 49, 지하1층~2층 (성수동, 베이스성수)');
  check('FF주소: 가길 도로명', n7 && n7.query === '서울특별시 성동구 뚝섬로17가길 49', JSON.stringify(n7));
  check('FF주소: 빈 주소 → null', core.normalizeBranchAddress('') === null && core.normalizeBranchAddress(null) === null);
}

// ── 8. 드라이브 제안서(건축규모검토 JSON) → VC매물 자동 등록 (2026-12-28) ──
{
  // 주소 비교 키
  check('주소 비교 키: 서울특별시/서울시·괄호·번지·기호 제거',
    core.normalizeAddressKey('서울특별시 송파구 석촌동 286-1번지') === core.normalizeAddressKey('서울시 송파구 석촌동 286-1') &&
    core.normalizeAddressKey('서울특별시 송파구 송파대로 423 (석촌동)') === '서울송파구송파대로423',
    core.normalizeAddressKey('서울특별시 송파구 석촌동 286-1번지') + ' / ' + core.normalizeAddressKey('서울특별시 송파구 송파대로 423 (석촌동)'));
  check('주소에서 구·법정동 추출', core.districtOfAddress('서울시 송파구 석촌동 286-1') === '송파구' && core.districtOfAddress('경기도 성남시 분당구') === '분당구' && core.districtOfAddress('') === '' && core.dongOfAddress('서울시 송파구 석촌동 286-1') === '석촌동' && core.dongOfAddress('서울시 강남구 테헤란로 152') === '');
  check('제안서 슬러그·파일명 비교 키', core.proposalSlugOf({ fileName: '서울시_송파구_석촌동_286-1_261224_v1.1.json' }) === '서울시_송파구_석촌동_286-1' && core.proposalFileSlugKey('서울시_송파구_석촌동_286-1_261224_v1.1.json') === core.normalizeAddressKey('서울시 송파구 석촌동 286-1'));

  // 딜 모델 JSON 샘플 (대시보드 저장 JSON 구조)
  const proposal = {
    projectTitle: '석촌역 신축 및 패스트파이브 입점 프로젝트',
    address: '서울시 송파구 석촌동 286-1',
    zoning: ['제2종일반주거지역', '준주거지역'],
    landAreaSqm: 434.8,
    alts: [
      { id: 'alt1', enabled: true, title: '신축 개발안', buildingAreaSqm: 260, floors: [
        { name: '지하 2층', isAboveGround: false, areaSqm: 267, usage: '전기실, 기계식주차' },
        { name: '지하 1층', isAboveGround: false, areaSqm: 134, usage: '업무시설(사무소)' },
        { name: '1층', isAboveGround: true, areaSqm: 103, usage: '업무시설(사무소)' },
        { name: '2층', isAboveGround: true, areaSqm: 260, usage: '업무시설(사무소)' },
        { name: '3층', isAboveGround: true, areaSqm: 260, usage: '근린생활시설' }
      ] },
      { id: 'alt2', enabled: false, buildingAreaSqm: 100, floors: [] }
    ]
  };
  const mapMeta = { fileId: 'f-1', fileName: '서울시_송파구_석촌동_286-1_261224_v1.1.json', district: '송파구', slug: '서울시_송파구_석촌동_286-1', addressLabel: '서울시 송파구 석촌동 286-1', dateLabel: '2026-12-24', version: 'v1.1', userEmail: 'kim@fastfive.co.kr' };
  const mapped = core.mapProposalToManaged(proposal, mapMeta);
  const rec = mapped.record;
  check('제안서 → VC매물 매핑: 이름·주소·구·동·작업모드',
    rec.name === '석촌역 신축 및 패스트파이브 입점 프로젝트' && rec.address === '서울시 송파구 석촌동 286-1' && rec.district === '송파구' && rec.dong === '석촌동' && rec.workMode === '상담중' && rec.grade === '' && rec.manager === '',
    JSON.stringify({ name: rec.name, district: rec.district, dong: rec.dong }));
  check('제안서 → VC매물 매핑: 딜 모델 요약(대표 enabled 검토안만)',
    mapped.summary.landArea === 434.8 && mapped.summary.altCount === 2 && mapped.summary.enabledAltCount === 1 &&
    mapped.summary.totArea === 1024 && mapped.summary.archArea === 260 &&
    mapped.summary.floorsAbove === 3 && mapped.summary.floorsBelow === 2 && mapped.summary.use === '업무시설',
    JSON.stringify(mapped.summary));
  check('제안서 → VC매물 매핑: snapshot·메모(대지·용도지역·검토안 수·파일명)',
    rec.snapshot.totArea === 1024 && rec.snapshot.platArea === 434.8 && rec.snapshot.archArea === 260 &&
    rec.snapshot.floorsAbove === 3 && rec.snapshot.floorsBelow === 2 && rec.snapshot.use === '업무시설' &&
    rec.note.indexOf('드라이브 제안서에서 자동 등록') === 0 && rec.note.indexOf('대지 434.8㎡') >= 0 &&
    rec.note.indexOf('용도지역 제2종일반주거지역, 준주거지역') >= 0 && rec.note.indexOf('검토안 2개') >= 0 && rec.note.indexOf(mapMeta.fileName) >= 0,
    rec.note);
  check('제안서 → VC매물 매핑: 제안서 파일 연결·생성자·기본 이미지 항목·buildingKey',
    rec.proposalFile && rec.proposalFile.fileId === 'f-1' && rec.proposalFile.fileName === mapMeta.fileName &&
    rec.proposalFile.district === '송파구' && rec.proposalFile.addressLabel === '서울시 송파구 석촌동 286-1' &&
    rec.buildingKey === 'proposal:서울시_송파구_석촌동_286-1' && rec.createdBy === 'kim@fastfive.co.kr' &&
    rec.imageCategories.join(',') === '조감도,평면도' && Array.isArray(rec.images) && rec.images.length === 0,
    JSON.stringify({ key: rec.buildingKey, pf: rec.proposalFile }));

  const mappedNoAddr = core.mapProposalToManaged({ projectTitle: '제목만 있는 제안서', alts: [] }, { fileId: 'f-2', fileName: '서울시_강남구_역삼동_1_261224_v1.json', addressLabel: '서울시 강남구 역삼동 1', district: '강남구' });
  check('주소 없는 제안서는 슬러그 주소로 폴백', mappedNoAddr.record.address === '서울시 강남구 역삼동 1' && mappedNoAddr.record.district === '강남구' && mappedNoAddr.record.name === '제목만 있는 제안서', JSON.stringify(mappedNoAddr.record).slice(0, 120));
  let mapErr = null;
  try { core.mapProposalToManaged({ foo: 1 }, {}); } catch (e) { mapErr = e; }
  check('제안서 매핑: 주소·프로젝트명 없으면 오류', !!mapErr && /주소와 프로젝트명/.test(mapErr.message || ''));
  let mapErr2 = null;
  try { core.mapProposalToManaged(null, {}); } catch (e) { mapErr2 = e; }
  check('제안서 매핑: null → 오류', !!mapErr2);

  // 이미 등록된 매물 판별 — buildingKey / 연결 제안서 fileId / 파일명 슬러그 / 주소(jibun 포함)
  const existing = [
    { id: 'p1', buildingKey: '102518192', name: '석촌동빌딩', address: '서울특별시 송파구 송파대로 423 (석촌동)', jibun: '서울특별시 송파구 석촌동 286-1번지', proposalFile: { fileId: 'f-1', fileName: '서울시_송파구_석촌동_286-1_261224_v1.1.json' } },
    { id: 'p2', buildingKey: 'proposal:서울시_강남구_역삼동_1', name: '역삼 물건' }
  ];
  const dupAddr = core.managedDuplicateMatch(existing, { buildingKey: 'proposal:new-slug', address: '서울시 송파구 석촌동 286-1' });
  check('이미 등록 판별: 번지·서울시 표기 차이 나는 같은 주소(jibun)',
    !!dupAddr && dupAddr.item.id === 'p1' && dupAddr.reason === 'address', JSON.stringify(dupAddr && { id: dupAddr.item.id, reason: dupAddr.reason }));
  const dupKey = core.managedDuplicateMatch(existing, { buildingKey: 'proposal:서울시_강남구_역삼동_1', address: '다른 주소' });
  check('이미 등록 판별: 같은 buildingKey', !!dupKey && dupKey.item.id === 'p2' && dupKey.reason === 'buildingKey', dupKey && dupKey.reason);
  const dupFile = core.managedDuplicateMatch(existing, { buildingKey: 'proposal:x', address: '새 주소', proposalFile: { fileId: 'f-1', fileName: 'x_v2.json' } });
  check('이미 등록 판별: 같은 제안서 fileId', !!dupFile && dupFile.item.id === 'p1' && dupFile.reason === 'proposalFile', dupFile && dupFile.reason);
  const dupSlug = core.managedDuplicateMatch(existing, { buildingKey: 'proposal:y', address: '새 주소', slug: '서울시_송파구_석촌동_286-1', fileName: '서울시_송파구_석촌동_286-1_261225_v1.json' });
  check('이미 등록 판별: 같은 주소 슬러그(새 버전 파일이어도)', !!dupSlug && dupSlug.item.id === 'p1' && dupSlug.reason === 'fileName', dupSlug && dupSlug.reason);
  const dupNone = core.managedDuplicateMatch(existing, { buildingKey: 'proposal:새로운', address: '서울시 마포구 합정동 1-1', slug: '서울시_마포구_합정동_1-1', fileName: '서울시_마포구_합정동_1-1_261225_v1.json' });
  check('새 물건은 중복 아님', dupNone === null);

  // 저장된 제안서 파일 목록 → 같은 슬러그의 최신 날짜·버전만 고르기
  const files = [
    { fileId: 'old', fileName: '서울시_송파구_석촌동_286-1_261223_v1.json', district: '송파구', slug: '서울시_송파구_석촌동_286-1', addressLabel: '서울시 송파구 석촌동 286-1', date: '261223', dateLabel: '2026-12-23', major: 1, minor: 0, version: 'v1' },
    { fileId: 'v11', fileName: '서울시_송파구_석촌동_286-1_261224_v1.1.json', district: '송파구', slug: '서울시_송파구_석촌동_286-1', addressLabel: '서울시 송파구 석촌동 286-1', date: '261224', dateLabel: '2026-12-24', major: 1, minor: 1, version: 'v1.1' },
    { fileId: 'v1', fileName: '서울시_송파구_석촌동_286-1_261224_v1.json', district: '송파구', slug: '서울시_송파구_석촌동_286-1', addressLabel: '서울시 송파구 석촌동 286-1', date: '261224', dateLabel: '2026-12-24', major: 1, minor: 0, version: 'v1' },
    { fileId: 'other', fileName: '서울시_강남구_역삼동_1_261220_v2.json', district: '강남구', slug: '서울시_강남구_역삼동_1', addressLabel: '서울시 강남구 역삼동 1', date: '261220', dateLabel: '2026-12-20', major: 2, minor: 0, version: 'v2' }
  ];
  const latest = core.latestProposalProjects(files);
  check('제안서 최신 버전만 추리기(슬러그별 최신 날짜→major→minor, 가나다순)',
    latest.length === 2 && latest.map((x) => x.fileId).join(',') === 'other,v11', latest.map((x) => x.fileId).join(','));
  check('제안서 목록 빈 배열·null 안전', core.latestProposalProjects([]).length === 0 && core.latestProposalProjects(null).length === 0);
}

// ── 8. 상업용건물 매매 실거래 (fetch-nrg.mjs · leads-core NRG) ──
{
  // XML 파싱
  const xml = '<?xml version="1.0"?><response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header>' +
    '<body><items><item><sggCd>11680</sggCd><sggNm>강남구</sggNm><umdNm>역삼동</umdNm><jibun>825-2</jibun>' +
    '<dealAmount>550,000</dealAmount><buildingAr>1234.5</buildingAr><plottageAr>456.7</plottageAr><floor>3</floor>' +
    '<dealYear>2026</dealYear><dealMonth>11</dealMonth><dealDay>5</dealDay><dealingGbn>중개거래</dealingGbn>' +
    '<buildingType>일반</buildingType><buildingUse>업무</buildingUse><cdealType> </cdealType><shareDealingType> </shareDealingType>' +
    '<buildYear>1998</buildYear></item><item><sggCd>11680</sggCd><umdNm>논현동</umdNm><jibun>7*</jibun>' +
    '<dealAmount>13,000</dealAmount><buildingAr>21.4</buildingAr><buildingType>집합</buildingType><buildingUse>판매</buildingUse>' +
    '<dealYear>2026</dealYear><dealMonth>12</dealMonth><dealDay>1</dealDay><dealingGbn>직거래</dealingGbn><cdealType>O</cdealType>' +
    '<plottageAr> </plottageAr></item></items><totalCount>2</totalCount></body></response>';
  const pxml = nrgMod.parseNrgXml(xml);
  check('NRG XML 파싱: resultCode 000·totalCount·items 2건', pxml.ok && pxml.resultCode === '000' && pxml.totalCount === 2 && pxml.items.length === 2);
  check('NRG XML 파싱: 필드 값(쉼표 금액·빈 값 trim)', pxml.items[0].dealAmount === '550,000' && pxml.items[0].buildingUse === '업무' && pxml.items[1].cdealType === 'O');
  const pxmlErr = nrgMod.parseNrgXml('{"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"returnReasonCode":"05"}}}');
  check('NRG XML 파싱: 오류 봉투 → retryable', !pxmlErr.ok && pxmlErr.retryable === true && /gateway:05/.test(pxmlErr.reason));
  const pxmlNo = nrgMod.parseNrgXml('<response><header><resultCode>03</resultCode><resultMsg>NO DATA</resultMsg></header><body/></response>');
  check('NRG XML 파싱: resultCode 03 → 빈 결과 성공', pxmlNo.ok === true && pxmlNo.items.length === 0);

  // 최근 N개월
  const m12 = nrgMod.recentMonths(12, '202612');
  check('NRG 최근 12개월: 202601~202612', m12.length === 12 && m12[0] === '202601' && m12[11] === '202612');
  const m3 = nrgMod.recentMonths(3, '202601');
  check('NRG 최근 N개월: 연도 넘김(202601 기준 3개월)', m3.join(',') === '202511,202512,202601', m3.join(','));

  // 지번·도로명 정규화
  const pjExact = nrgMod.parseJibunMask('724');
  const pjMask = nrgMod.parseJibunMask('7*');
  const pjSan = nrgMod.parseJibunMask('산12-3');
  check('지번 파싱: exact·mask·산', pjExact && pjExact.kind === 'exact' && pjExact.bun === '724'
    && pjMask && pjMask.kind === 'mask' && pjMask.prefix === '7' && pjMask.len === 2
    && pjSan && pjSan.san === true && pjSan.kind === 'exact' && pjSan.bun === '12' && pjSan.ji === '3');
  check('지번 파싱: 전체 마스킹·빈 값은 null', nrgMod.parseJibunMask('*') === null && nrgMod.parseJibunMask('') === null);
  const rk = nrgMod.roadKeyOf('테헤란로 406');
  check('도로명주소 파싱: 도로명+번호', rk && rk.street === '테헤란로' && rk.num === '406', JSON.stringify(rk));
  check('도로명 번호 정규화: 035-13 → 35-13', nrgMod.normalizeRoadNumber('035-13') === '35-13');

  // 건축물대장 인덱스 + 마스킹 거래 매칭
  const regJson = {
    district: '강남구', dongs: ['역삼동', '논현동'], purposes: ['업무시설', '제2종근린생활시설', '판매시설'],
    items: [
      [1, '에이빌딩', '테헤란로 100', '역삼동 724', 1, '', 1, 5000, 900, 800, 15, 2, '1998-01-01', 50, 0],
      [2, '비빌딩', '테헤란로 102', '역삼동 725', 1, '', 1, 3000, 400, 500, 8, 1, '2005-01-01', 30, 0],
      [3, '씨상가', '강남대로 10', '논현동 70', 2, '', 2, 800, 300, 250, 5, 1, '2010-01-01', 20, 0],
      [4, '디상가', '강남대로 12', '논현동 75', 2, '', 2, 1200, 600, 400, 7, 1, '2012-01-01', 25, 0],
      [5, '이상가', '강남대로 14', '논현동 75', 2, '2동', 3, 1200, 600, 400, 7, 1, '2012-01-01', 25, 0]
    ]
  };
  const regIdx = nrgMod.buildRegisterIndex(regJson);
  const mExact = nrgMod.matchRegisterRoad({ umdNm: '역삼동', jibun: '724', dealAmount: '1000', buildingAr: '5000', buildingType: '일반', buildingUse: '업무' }, regIdx);
  check('지번 정확 매칭 → 도로명주소', mExact.road === '테헤란로 100' && mExact.name === '에이빌딩', JSON.stringify(mExact));
  // 마스킹 '7*' → 논현동 70/75 후보 중 대지면적 0.5㎡ 이내·연면적 일치·연도 일치 후보 선택
  const mMask = nrgMod.matchRegisterRoad({
    umdNm: '논현동', jibun: '7*', buildingAr: '800', plottageAr: '300', buildYear: '2010', floor: '3',
    buildingType: '일반', buildingUse: '제2종근린생활'
  }, regIdx);
  check('마스킹 지번 점수 매칭 → 씨상가(강남대로 10)', mMask.road === '강남대로 10' && mMask.name === '씨상가', JSON.stringify(mMask));
  // 같은 지번(75)에 두 건물이 있고 근거가 모두 같으면 동점 → 단정하지 않는다
  const mAmbig = nrgMod.matchRegisterRoad({
    umdNm: '논현동', jibun: '75', buildingAr: '1', plottageAr: '9999', buildYear: '1999',
    buildingType: '집합', buildingUse: '숙박'
  }, regIdx);
  check('같은 지번 복수 건물·근거 부족 → 도로 단정 안 함(동점 허용)', mAmbig.road === '' && /ambig/.test(mAmbig.how), JSON.stringify(mAmbgSafe(mAmbig)));
  function mAmbgSafe(x) { return x || {}; }
  // 지상층수를 넘는 층은 후보에서 제외
  const pickedFloor = nrgMod.pickCandidate({ buildingAr: '800', plottageAr: '300', floor: 6, buildingType: '일반', buildingUse: '제2종근린생활' },
    [regIdx.byKey.get('논현동|70-0')[0], regIdx.byKey.get('논현동|75-0')[0]]);
  check('층수 초과 후보 제외(지상 5층 건물에 6층 거래)', pickedFloor && pickedFloor.candidate && pickedFloor.candidate.name === '디상가', JSON.stringify(pickedFloor && pickedFloor.candidate && pickedFloor.candidate.name));

  // OSM 인덱스·좌표 보간
  const osmEls = [
    { type: 'node', lat: 37.50000, lon: 127.03000, tags: { 'addr:street': '테헤란로', 'addr:housenumber': '100', 'addr:subdistrict': '역삼동' } },
    { type: 'way', center: { lat: 37.50200, lon: 127.03200 }, tags: { 'addr:street': '테헤란로', 'addr:housenumber': '110', 'addr:subdistrict': '역삼동' } },
    { type: 'node', lat: 37.50400, lon: 127.03400, tags: { 'addr:street': '테헤란로', 'addr:housenumber': '120', 'addr:subdistrict': '역삼동' } },
    { type: 'node', lat: 37.50010, lon: 127.03010, tags: { 'addr:street': '테헤란로', 'addr:housenumber': '100-2' } },
    { type: 'node', lat: 37.51000, lon: 127.05000, tags: { 'addr:street': '다른로', 'addr:housenumber': '1' } }
  ];
  const osmIdx = nrgMod.buildOsmDistrictIndex(osmEls);
  const pExact = nrgMod.streetPointFor(osmIdx.streets, '테헤란로 110');
  check('OSM 좌표: 번지 정확 일치(prec 1)', pExact && pExact.prec === 1 && pExact.lat === 37.502 && pExact.lng === 127.032, JSON.stringify(pExact));
  const pInterp = nrgMod.streetPointFor(osmIdx.streets, '테헤란로 105');
  check('OSM 좌표: 인접 번지 보간(105 → 100과 110 중간, prec 2)', pInterp && pInterp.prec === 2 && Math.abs(pInterp.lat - 37.501) < 0.00002 && Math.abs(pInterp.lng - 127.031) < 0.00002, JSON.stringify(pInterp));
  const pSameBase = nrgMod.streetPointFor(osmIdx.streets, '테헤란로 100-9');
  check('OSM 좌표: 같은 본번 인접(prec 2)', pSameBase && pSameBase.prec === 2 && Math.abs(pSameBase.lat - 37.50005) < 0.0001, JSON.stringify(pSameBase));
  const pFar = nrgMod.streetPointFor(osmIdx.streets, '테헤란로 120');
  check('OSM 좌표: 정확 일치(prec 1) 다른 점', pFar && pFar.prec === 1 && pFar.lat === 37.504);
  check('OSM 좌표: 없는 도로는 null', nrgMod.streetPointFor(osmIdx.streets, '없는로 1') === null);
  check('OSM 동 중심점 계산(역삼동)', osmIdx.dongCentroids['역삼동'] && Math.abs(osmIdx.dongCentroids['역삼동'][0] - (37.50000 + 37.50200 + 37.50400) / 3) < 0.0001);

  // 좌표 확정: 도로 매칭 → prec 1, 미매칭 → 동 중심 prec 3
  const resolved = nrgMod.resolveDistrictDeals([
    { umdNm: '역삼동', jibun: '724', buildingAr: '5000', plottageAr: '900', buildYear: '1998', floor: 3, buildingType: '일반', buildingUse: '업무', dealAmount: 1000, date: 20261105 },
    { umdNm: '역삼동', jibun: '999-99', buildingAr: '777', plottageAr: '1777', buildingType: '일반', buildingUse: '숙박', dealAmount: 1000, date: 20261106 }
  ], { regIndex: regIdx, osm: osmIdx });
  check('좌표 확정: 도로 매칭 거래 prec 1(테헤란로 100)', resolved[0].prec === 1 && resolved[0].road === '테헤란로 100' && Math.abs(resolved[0].lat - 37.50005) < 0.0001, JSON.stringify(resolved[0]));
  check('좌표 확정: 지번 미매칭 거래 → 동 중심(prec 3)', resolved[1].prec === 3 && resolved[1].lat === osmIdx.dongCentroids['역삼동'][0] && resolved[1].lng === osmIdx.dongCentroids['역삼동'][1], JSON.stringify(resolved[1]));

  // parseDeal: 해제 제외·지분 포함·필드 변환
  const d1 = nrgMod.parseDeal(pxml.items[0]);
  const dCancelled = nrgMod.parseDeal({ ...pxml.items[1], sggCd: '11680', umdNm: '논현동', dealAmount: '13000', buildingAr: '21.4', dealYear: '2026', dealMonth: '12', dealDay: '1', cdealType: 'O' });
  check('parseDeal: 일반 거래 파싱', d1 && d1.dealAmount === 550000 && d1.buildingAr === 1234.5 && d1.date === 20261105 && d1.btype === 0 && d1.deal === 0 && d1.floor === 3, JSON.stringify(d1));
  check('parseDeal: 계약 해제(cdealType O) 제외', dCancelled === null);
  const dShare = nrgMod.parseDeal({ ...pxml.items[0], shareDealingType: '지분' });
  check('parseDeal: 지분 거래는 포함', !!dShare && dShare.dealAmount === 550000);

  // leads-core: 파일 디코딩·평당가·집계
  const nrgJson = {
    generatedAt: '2026-12-30T00:00:00Z', source: 'test', months: ['202601', '202612'],
    districts: ['강남구'], dongs: ['역삼동', '논현동'], uses: ['업무', '판매'],
    columns: ['lat', 'lng', 'prec', 'amt', 'ar', 'land', 'date', 'gu', 'dong', 'jibun', 'use', 'btype', 'floor', 'deal', 'name', 'road'],
    items: [
      [37.5000, 127.0300, 1, 100000, 330.5785, 900, 20261105, 0, 0, '724', 0, 0, 3, 0, '에이빌딩', '테헤란로 100'],   // 100평 → 1000만원/평
      [37.5001, 127.0301, 1, 300000, 330.5785, 900, 20261106, 0, 0, '725', 0, 0, 3, 1, '비빌딩', '테헤란로 102'],   // 100평 → 3000만원/평
      [37.5200, 127.0600, 2, 50000, 100, 60, 20261201, 0, 1, '70', 1, 1, 1, 0, '씨상가', '강남대로 10']             // 30.25평 → 1652.9만원/평
    ]
  };
  const parsed = core.parseNrgFile(nrgJson);
  check('NRG 파일 디코딩: 3건·메타', parsed.deals.length === 3 && parsed.meta.months.length === 2 && parsed.deals[0].gu === '강남구' && parsed.deals[1].dong === '역삼동' && parsed.deals[2].use === '판매' && parsed.deals[2].btype === 1);
  check('평당가 계산: 100평 1억원 → 1,000만원/평', Math.abs(core.nrgPricePerPyung({ amt: 100000, ar: 330.5785 }) - 1000) < 0.05, core.nrgPricePerPyung({ amt: 100000, ar: 330.5785 }));
  check('평당가 계산: 금액·면적 없으면 null', core.nrgPricePerPyung({ amt: 0, ar: 100 }) === null && core.nrgPricePerPyung({ amt: 100, ar: 0 }) === null);

  check('줌 격자 크기: z9 0.2 · z10 0.1 · z11 0.05 · z12 0.025 · z17 0.00078125 · z18 개별(0)',
    core.nrgGridSizeForZoom(9) === 0.2 && core.nrgGridSizeForZoom(10) === 0.1 && core.nrgGridSizeForZoom(11) === 0.05 &&
    core.nrgGridSizeForZoom(12) === 0.025 && Math.abs(core.nrgGridSizeForZoom(17) - 0.00078125) < 1e-9 &&
    core.nrgGridSizeForZoom(18) === 0 && core.nrgGridSizeForZoom(20) === 0 && core.NRG_INDIVIDUAL_ZOOM === 18,
    'z11=' + core.nrgGridSizeForZoom(11) + ', z17=' + core.nrgGridSizeForZoom(17));

  // 줌 경계: z11 격자 0.05° — 37.5000/0.05=750, 37.5001/0.05=750.002 → 같은 격자, 127.0300/0.05=2540.6 vs 127.0600/0.05=2541.2 → 다른 격자.
  // z18 부터 개별 거래(그 아래 z17 격자 0.00078125° ≈ 87m 는 아직 묶는다).
  const deals = parsed.deals;
  const agg11 = core.aggregateNrgDeals(deals, 11);
  check('집계 z11: 역삼동 2건 → 1묶음(평균은 면적가중: (100000+300000)/(200평)=2,000만원/평), 논현동 1묶음',
    agg11.clusters.length === 2 && agg11.total === 3 &&
    agg11.clusters.some((c) => c.count === 2 && c.avg === 2000 && c.min === 1000 && c.max === 3000),
    JSON.stringify(agg11.clusters.map((c) => ({ count: c.count, avg: c.avg, min: c.min, max: c.max }))));
  const agg17 = core.aggregateNrgDeals(deals, 17);
  check('집계 z17: 아직 묶음(개별 아님) — 가까운 2건이 1묶음·나머지 1건', agg17.individual === false && agg17.clusters.length === 2 && agg17.clusters.some((c) => c.count === 2), JSON.stringify(agg17.clusters.map((c) => c.count)));
  const agg18 = core.aggregateNrgDeals(deals, 18);
  check('집계 z18: 개별 거래 3개 마커(각 count 1)', agg18.individual === true && agg18.clusters.length === 3 && agg18.clusters.every((c) => c.count === 1));
  const aggBounds = core.aggregateNrgDeals(deals, 11, { bounds: { minLat: 37.49, maxLat: 37.51, minLng: 127.02, maxLng: 127.04 } });
  check('집계 bounds(보이는 영역만): 역삼동 2건만', aggBounds.total === 2 && aggBounds.clusters.length === 1 && aggBounds.clusters[0].count === 2);
  // 줌이 올라갈수록 묶음이 잘게 나뉜다: 먼 거래를 한 격자에 넣이 않도록 0.002° 이격한 거래 1건 추가
  const wider = deals.concat([{ ...deals[0], lat: 37.5000, lng: 127.0300, amt: 200000, ar: 330.5785 }]);
  const splitA = core.aggregateNrgDeals(wider, 13); // 0.0125 → 역삼 3건 1묶음, 논현 1건 1묶음
  const splitB = core.aggregateNrgDeals(wider, 18);
  check('줌인할수록 세분화(z13 묶음 2개 < z18 마커 4개)', splitA.clusters.length === 2 && splitA.clusters.length < splitB.clusters.length && splitB.clusters.length === 4, splitA.clusters.length + '/' + splitB.clusters.length);
  check('집계 안전: 빈 배열·null', core.aggregateNrgDeals(null, 12).clusters.length === 0 && core.aggregateNrgDeals([], 12).total === 0);

  // 기간·용도 필터
  const fAll = core.filterNrgDeals(deals, { from: '', to: '', uses: [] });
  check('필터 없음: 원본 그대로 3건', fAll.length === 3 && fAll !== deals);
  const fPeriod = core.filterNrgDeals(deals, { from: '202612', to: '202612' });
  check('필터 기간(2026.12만): 판매 1건', fPeriod.length === 1 && fPeriod[0].use === '판매');
  const fUse = core.filterNrgDeals(deals, { uses: ['업무'] });
  check('필터 용도(업무): 2건', fUse.length === 2 && fUse.every((d) => d.use === '업무'));
  const fBoth = core.filterNrgDeals(deals, { from: '202611', to: '202611', uses: ['판매'] });
  check('필터 기간+용도(2026.11·판매): 0건', fBoth.length === 0);
  const fMulti = core.filterNrgDeals(deals, { uses: ['판매', '업무'] });
  check('필터 용도 여러 개(업무+판매): 합쳐서 3건', fMulti.length === 3);
  const fAgg = core.aggregateNrgDeals(fUse, 11);
  check('필터 후 집계: 업무 2건 → 1묶음 평균 2,000만원/평', fAgg.total === 2 && fAgg.clusters.length === 1 && fAgg.clusters[0].avg === 2000);
  check('필터 안전: null·이상한 값', core.filterNrgDeals(null, { from: '202601' }).length === 0 && core.filterNrgDeals(deals, { from: 'abc' }).length === 3);

  // 연면적 규모 구간 필터
  check('NRG_SIZE_BANDS 4구간(평 기준)', core.NRG_SIZE_BANDS.length === 4 && core.NRG_SIZE_BANDS[0].key === 'lt100' && core.NRG_SIZE_BANDS[3].key === 'gte1000' && core.NRG_SIZE_BANDS[3].max === Infinity);
  const sizeDeals = [
    { ar: 100, date: 20261101, use: '업무' },     // 30평
    { ar: 500, date: 20261101, use: '업무' },     // 151평
    { ar: 2000, date: 20261101, use: '판매' },    // 605평
    { ar: 5000, date: 20261101, use: '업무' }     // 1,512평
  ];
  check('연면적 필터: 100평 미만 → 1건(30평)', core.filterNrgDeals(sizeDeals, { size: 'lt100' }).length === 1 && core.filterNrgDeals(sizeDeals, { size: 'lt100' })[0].ar === 100);
  check('연면적 필터: 100~300평 → 1건(151평)', core.filterNrgDeals(sizeDeals, { size: '100-300' }).length === 1 && core.filterNrgDeals(sizeDeals, { size: '100-300' })[0].ar === 500);
  check('연면적 필터: 300~1,000평 → 1건(605평)', core.filterNrgDeals(sizeDeals, { size: '300-1000' }).length === 1 && core.filterNrgDeals(sizeDeals, { size: '300-1000' })[0].ar === 2000);
  check('연면적 필터: 1,000평 이상 → 1건(1,512평)', core.filterNrgDeals(sizeDeals, { size: 'gte1000' }).length === 1 && core.filterNrgDeals(sizeDeals, { size: 'gte1000' })[0].ar === 5000);
  check('연면적 필터: 기간·용도와 함께(업무·1,000평 이상) → 1건', core.filterNrgDeals(sizeDeals, { size: 'gte1000', uses: ['업무'] }).length === 1 && core.filterNrgDeals(sizeDeals, { size: 'gte1000', uses: ['판매'] }).length === 0);
  check('연면적 필터: 모르는 구간값·빈 값은 전체', core.filterNrgDeals(sizeDeals, { size: 'xxx' }).length === 4 && core.filterNrgDeals(sizeDeals, { size: '' }).length === 4);

  check('평당가 표시: 2,540만 / 2,540만원/평 / 1.2억 / 1.2억원/평',
    core.nrgFormatPrice(2540) === '2,540만' && core.nrgFormatPrice(2540, true) === '2,540만원/평' &&
    core.nrgFormatPrice(12345) === '1.2억' && core.nrgFormatPrice(12345, true) === '1.2억원/평' &&
    core.nrgFormatPrice(100000) === '10억', core.nrgFormatPrice(2540, true) + '/' + core.nrgFormatPrice(12345, true));
  check('거래금액 표시: 12.3억원 / 5,500만원 / 100억원',
    core.nrgAmountLabel(123000) === '12.3억원' && core.nrgAmountLabel(5500) === '5,500만원' && core.nrgAmountLabel(1000000) === '100억원',
    core.nrgAmountLabel(123000) + '/' + core.nrgAmountLabel(5500));
  check('거래일 표시: 20261105 → 2026.11.05', core.nrgDateLabel(20261105) === '2026.11.05' && core.nrgDateLabel(0) === '');
  check('위치 정밀도 라벨', core.NRG_PREC_LABEL[1] === '도로명주소 일치' && /동 중심/.test(core.NRG_PREC_LABEL[3]));

  // 실제 생성된 web/leads/nrg-deals.json 파일 검증
  const realPath = path.join(here, '..', 'web', 'leads', 'nrg-deals.json');
  check('실데이터 nrg-deals.json 존재', existsSync(realPath));
  if (existsSync(realPath)) {
    const realParsed = core.parseNrgFile(JSON.parse(readFileSync(realPath, 'utf8')));
    const rd = realParsed.deals;
    check('실데이터 24개월·건수 15,000건 이상', realParsed.meta.months.length >= 24 && rd.length >= 15000, rd.length + '건');
    const inSeoul = rd.every((d) => d.lat >= 37.3 && d.lat <= 37.8 && d.lng >= 126.7 && d.lng <= 127.3);
    const precOk = rd.every((d) => d.prec >= 1 && d.prec <= 3);
    const ppOk = rd.every((d) => d.pp > 0 && d.pp < 200000);
    check('실데이터 좌표 서울 범위·정밀도 1~3·평당가 정상', inSeoul && precOk && ppOk);
    const exactShare = rd.filter((d) => d.prec === 1).length / rd.length;
    check('실데이터 정밀도 분포(도로명주소 일치 40% 이상)', exactShare >= 0.4, Math.round(exactShare * 1000) / 10 + '%');
    const realAgg = core.aggregateNrgDeals(rd, 11);
    check('실데이터 z11 집계: 묶음 15~40개(한 단계 더 묶음), 전체 평균 평당가 1,000~6,000만원/평', realAgg.clusters.length >= 15 && realAgg.clusters.length <= 40 && realAgg.avg >= 1000 && realAgg.avg <= 6000,
      '묶음 ' + realAgg.clusters.length + ', 평균 ' + realAgg.avg + '만/평');
    const realAgg18 = core.aggregateNrgDeals(rd, 18);
    check('실데이터 z18: 개별 거래 마커 수 = 거래 수', realAgg18.clusters.length === rd.length && realAgg18.individual === true, realAgg18.clusters.length);
    const realFiltered = core.filterNrgDeals(rd, { from: '202601', to: '202612', uses: ['업무'] });
    check('실데이터 필터(2026년·업무): 전체보다 적고 업무만', realFiltered.length > 500 && realFiltered.length < rd.length && realFiltered.every((d) => d.use === '업무' && d.date >= 20260101), realFiltered.length + '건');
    const sizeCounts = {};
    ['lt100', '100-300', '300-1000', 'gte1000'].forEach((k) => { sizeCounts[k] = core.filterNrgDeals(rd, { size: k }).length; });
    check('실데이터 연면적 구간 합 = 전체(21,250) · 1,000평 이상 186건',
      sizeCounts.lt100 + sizeCounts['100-300'] + sizeCounts['300-1000'] + sizeCounts.gte1000 === rd.length && sizeCounts.gte1000 === 186 && sizeCounts.lt100 === 18510,
      JSON.stringify(sizeCounts));
    check('실데이터 1,000평 이상 평균 평당가 = 전체 평균보다 낮음(3,224 vs 3,570)',
      Math.round(core.aggregateNrgDeals(core.filterNrgDeals(rd, { size: 'gte1000' }), 11).avg) === 3224 && Math.round(core.aggregateNrgDeals(rd, 11).avg) === 3570);
  }
}

// 화면에만 합쳐 보여 줄 물건 기록(leads/extra-properties.json) — 물건목록.json 쓰기 권한 제약 대체
{
  const core = require('../web/leads-core.js');
  const baseProps = [{ buildingKey: '111', name: '기존' }];
  const merged = core.mergeManagedExtras(baseProps, { properties: [{ buildingKey: '102413707', name: '논현동 66-3' }] });
  check('mergeManagedExtras: 없는 buildingKey 는 덧붙임(원본 배열 불변)',
    merged.length === 2 && merged[1].buildingKey === '102413707' && baseProps.length === 1, merged.length);
  const dedup = core.mergeManagedExtras([{ buildingKey: '102413707', name: 'Drive본' }], [{ buildingKey: '102413707', name: '화면본' }]);
  check('mergeManagedExtras: 같은 buildingKey 는 Drive 기록 우선(중복 추가 없음)', dedup.length === 1 && dedup[0].name === 'Drive본', JSON.stringify(dedup));
  check('mergeManagedExtras: 배열/빈 값/잘못된 항목 안전 처리',
    core.mergeManagedExtras(null, null).length === 0 && core.mergeManagedExtras([], [{ name: '키없음' }]).length === 0 &&
    core.mergeManagedExtras([], [{ buildingKey: '222' }, { buildingKey: '222' }]).length === 1);
  const realExtra = JSON.parse(readFileSync(path.join(here, '..', 'web', 'leads', 'extra-properties.json'), 'utf8'));
  const realList = Array.isArray(realExtra) ? realExtra : realExtra.properties;
  const rec = (realList || []).find((p) => p && p.buildingKey === '102413707');
  check('실데이터 extra-properties.json: 논현동 66-3 기록(담당 육재복·제안서 파일 연결·좌표)',
    !!rec && rec.manager === '육재복' && rec.proposalFile && rec.proposalFile.fileName === '서울시_강남구_논현동_66-3_261231_v1.json' &&
    rec.lat > 37 && rec.lng > 126, rec && rec.name);
}

// 가상 조감도 프롬프트 — 제안서 건축규모(대표 검토안)를 실사형 4:3 프롬프트로 정리
{
  const core = require('../web/leads-core.js');
  const sample = {
    projectTitle: '논현동 66-3 신축 및 패스트파이브 입점 프로젝트',
    address: '서울시 강남구 논현동 66-3',
    zoning: ['제3종일반주거지역'],
    landAreaSqm: 283.4,
    alts: [
      { enabled: true, title: '패스트파이브 입점형 신축안', buildingAreaSqm: 141, floors: [
        { name: '지하 1층', isAboveGround: false, areaSqm: 140, usage: '근린생활시설' },
        { name: '1층', isAboveGround: true, areaSqm: 61, usage: '근린생활시설(상가)' },
        { name: '2층', isAboveGround: true, areaSqm: 141, usage: '근린생활시설' },
        { name: '7층', isAboveGround: true, areaSqm: 92, usage: '근린생활시설' }
      ] },
      { enabled: false, title: '빈 대안', buildingAreaSqm: 999, floors: [] }
    ]
  };
  const out = core.virtualCoverPrompt(sample, { name: '논현동 66-3', address: '서울시 강남구 논현동 66-3' });
  check('virtualCoverPrompt: 제목·주소·대지·건축면적·연면적·규모·용도지역·주용도 반영',
    out.title === '논현동 66-3 신축 및 패스트파이브 입점 프로젝트' && out.address === '서울시 강남구 논현동 66-3' &&
    /대지면적 283\.4㎡ \(85\.7평\)/.test(out.prompt) && /건축면적 141\.0㎡/.test(out.prompt) &&
    /연면적 434㎡/.test(out.prompt) && /규모: 지상 3층 \/ 지하 1층/.test(out.prompt) &&
    /용도지역: 제3종일반주거지역/.test(out.prompt) && /주용도: 근린생활시설/.test(out.prompt),
    out.prompt.slice(0, 260));
  check('virtualCoverPrompt: 층별 구성은 지상층만(괄호 용도 제거)·비활성 검토안 제외',
    /층별 구성: 1층 근린생활시설 61㎡, 2층 근린생활시설 141㎡, 7층 근린생활시설 92㎡/.test(out.prompt) &&
    !/999|빈 대안/.test(out.prompt) && /검토안: 패스트파이브 입점형 신축안/.test(out.prompt),
    out.prompt.slice(0, 420));
  check('virtualCoverPrompt: 실사형 4:3·가상 조감도 고지·워터마크 금지 문구',
    /실사형/.test(out.prompt) && /4:3/.test(out.prompt) && /가상 조감도/.test(out.prompt) && /워터마크 없이/.test(out.prompt));
  check('virtualCoverPrompt: summary 반환(층수·연면적·용도지역)',
    out.summary && out.summary.floorsAbove === 3 && out.summary.floorsBelow === 1 && out.summary.totArea === 434 && out.summary.landArea === 283.4 && out.summary.zoning.join(',') === '제3종일반주거지역', JSON.stringify(out.summary));
  const empty = core.virtualCoverPrompt(null, { name: '이름만 있는 물건', address: '서울시 중구 1' });
  check('virtualCoverPrompt: 제안서 빈 값도 안전(이름·주소로 프롬프트 생성)',
    /이름만 있는 물건/.test(empty.prompt) && /위치: 서울시 중구 1/.test(empty.prompt) && empty.summary.totArea === 0 && /가상 조감도/.test(empty.prompt), empty.prompt.slice(0, 160));
}

console.log('\nchecks=' + total + ' fails=' + failed);
process.exitCode = failed > 0 ? 1 : 0;
