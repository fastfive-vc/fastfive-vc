/* FASTFIVE 밸류애드 사업성검토 — 계산 모델 (순수 계산, DOM/React 의존 없음)
 * 브라우저: <script src="calc.js"></script> → window.FastFiveCalc
 * Node 테스트: const calc = require('./calc.js')
 */
(function (root) {
  'use strict';

  const SQM_TO_PYUNG = 0.3025;

  const getFloorLevel = (name) => {
    const str = (name || '').replace(/\s/g, '').toLowerCase();
    const match = str.match(/\d+/);
    let num = match ? parseInt(match[0], 10) : 0;
    if (str.includes('지하') || str.includes('b')) return -num;
    if (str.includes('옥상') || str.includes('루프탑') || str.includes('탑')) return 1000 + num;
    return num;
  };

  const sortFloorsList = (floorsArr) => {
    return [...floorsArr].sort((a, b) => getFloorLevel(b.name) - getFloorLevel(a.name));
  };


  // 철거비·공사비·TI·컨설팅비는 만원 단위로 계산·표시한다 (천원 이하는 0)
  const roundManwon = (v) => Math.round((Number(v) || 0) / 10000) * 10000;
  // 사업비 자동 단가 (원/평) — 연면적·전용면적에 곱해 자동 입력
  const COST_UNIT = {
    demolition: 650000,     // 철거비: 기존 건물 지상층 평당 65만원
    construction: 9500000,  // 건축공사비: 연면적 평당 950만원
    tiOffice: 3500000,      // 공유오피스 TI: 전용면적 평당 350만원
    consulting: 450000      // 컨설팅: 연면적 평당 45만원 = 450,000원
  };

  function computeAltMetrics(alt, landAreaSqm, existingAboveAreaSqm) {
    const sortedFloors = sortFloorsList(alt.floors || []);
    const aboveFloors = sortedFloors.filter(f => f.isAboveGround);
    const belowFloors = sortedFloors.filter(f => !f.isAboveGround);

    const buildingAreaSqm = Number(alt.buildingAreaSqm) || 0;

    const totalGrossAreaSqm = sortedFloors.reduce((sum, f) => sum + (Number(f.areaSqm) || 0), 0);
    const totalFarAreaSqm = sortedFloors
      .filter(f => f.isAboveGround && !f.excludeFromFar)
      .reduce((sum, f) => sum + (Number(f.areaSqm) || 0), 0);
    const farExcludedAreaSqm = sortedFloors
      .filter(f => f.isAboveGround && f.excludeFromFar)
      .reduce((sum, f) => sum + (Number(f.areaSqm) || 0), 0);
    const totalExclusiveAreaSqm = sortedFloors.reduce((sum, f) => sum + (Number(f.exclusiveAreaSqm) || 0), 0);

    const landAreaPyung = landAreaSqm * SQM_TO_PYUNG;
    const buildingAreaPyung = buildingAreaSqm * SQM_TO_PYUNG;
    const totalGrossAreaPyung = totalGrossAreaSqm * SQM_TO_PYUNG;
    const totalFarAreaPyung = totalFarAreaSqm * SQM_TO_PYUNG;
    const totalExclusiveAreaPyung = totalExclusiveAreaSqm * SQM_TO_PYUNG;

    const bcr = landAreaSqm > 0 ? (buildingAreaSqm / landAreaSqm) * 100 : 0;
    const far = landAreaSqm > 0 ? (totalFarAreaSqm / landAreaSqm) * 100 : 0;
    const exclusiveRatio = totalGrossAreaSqm > 0 ? (totalExclusiveAreaSqm / totalGrossAreaSqm) * 100 : 0;

    const periodDemolition = Number(alt.periodDemolition) || 0;
    const periodDesign = Number(alt.periodDesign) || 0;
    const periodConstruction = Number(alt.periodConstruction) || 0;
    const periodInterior = Number(alt.periodInterior) || 0;
    const totalPeriodMonths = periodDesign + periodConstruction + periodInterior; // 철거·설계 병행으로 설계기간만 합산

    const effectivePurchaseCost = alt.usePurchase ? (Number(alt.purchasePrice) || 0) : 0;
    const loanEnabled = alt.useLoan !== false;

    const pureConstructionCost =
      (Number(alt.constructionCost) || 0) +
      (Number(alt.tiCost) || 0);

    const totalProjectCost =
      effectivePurchaseCost +
      (Number(alt.demolitionCost) || 0) +
      (Number(alt.constructionCost) || 0) +
      (Number(alt.tiCost) || 0) +
      (Number(alt.consultingCost) || 0) +
      (Number(alt.otherCost) || 0);

    // 1) 매입금액 대비 대출 (월 이자 산출)
    const purchaseLoanAmount = (alt.usePurchase && loanEnabled)
      ? effectivePurchaseCost * ((Number(alt.purchaseLoanRatio) || 0) / 100)
      : 0;
    const purchaseAnnualInterest = purchaseLoanAmount * ((Number(alt.purchaseInterestRate) || 0) / 100);
    const purchaseMonthlyInterest = purchaseAnnualInterest / 12;
    const purchasePeriodInterest = purchaseMonthlyInterest * totalPeriodMonths;

    // 2) 공사비 대출 (TI 포함 ON/OFF + 건축공사기간 기성고 안분 월 이자/기간 이자)
    const constructionLoanBase =
      (Number(alt.constructionCost) || 0) +
      (alt.includeTiInConstructionLoan ? (Number(alt.tiCost) || 0) : 0);
    const constructionLoanAmount = loanEnabled
      ? constructionLoanBase * ((Number(alt.constructionLoanRatio) || 0) / 100)
      : 0;
    const constructionAnnualRate = (Number(alt.constructionInterestRate) || 0) / 100;

    let constructionPeriodInterest = 0;
    const monthlyDrawdownSchedule = [];
    if (periodConstruction > 0 && constructionLoanAmount > 0) {
      const monthlyRate = constructionAnnualRate / 12;
      for (let k = 1; k <= periodConstruction; k++) {
        const progressRatio = k / periodConstruction;
        const drawnBalance = constructionLoanAmount * progressRatio;
        const monthInterest = drawnBalance * monthlyRate;
        constructionPeriodInterest += monthInterest;
        monthlyDrawdownSchedule.push({
          month: k,
          progressPct: parseFloat((progressRatio * 100).toFixed(1)),
          drawnBalance,
          monthInterest
        });
      }
    }
    const constructionAnnualInterest = constructionLoanAmount * constructionAnnualRate;
    const constructionFullMonthlyInterest = constructionAnnualInterest / 12;
    const constructionAvgMonthlyInterest = periodConstruction > 0
      ? constructionPeriodInterest / periodConstruction
      : 0;

    // 총 대출금액 및 월 이자
    const totalLoanAmount = purchaseLoanAmount + constructionLoanAmount;
    const totalAnnualInterest = purchaseAnnualInterest + constructionAnnualInterest;
    const totalMonthlyInterest = purchaseMonthlyInterest + constructionFullMonthlyInterest;
    const totalPeriodInterest = purchasePeriodInterest + constructionPeriodInterest;

    const equityAmount = totalProjectCost - totalLoanAmount;

    const calcLandUnit = (c) => (landAreaPyung > 0 ? Math.round(c / landAreaPyung) : 0);
    const calcGrossUnit = (c) => (totalGrossAreaPyung > 0 ? Math.round(c / totalGrossAreaPyung) : 0);
    const calcExclUnit = (c) => (totalExclusiveAreaPyung > 0 ? Math.round(c / totalExclusiveAreaPyung) : 0);

    const existingAboveAreaPyung = (Number(existingAboveAreaSqm) || 0) * SQM_TO_PYUNG;
    const calcExistingUnit = (c) => (existingAboveAreaPyung > 0 ? Math.round(c / existingAboveAreaPyung) : calcGrossUnit(c));
    const units = {
      purchase: calcLandUnit(effectivePurchaseCost),
      demolition: calcExistingUnit(alt.demolitionCost || 0),
      construction: calcGrossUnit(alt.constructionCost || 0),
      ti: calcExclUnit(alt.tiCost || 0),
      consulting: calcGrossUnit(alt.consultingCost || 0),
      other: calcGrossUnit(alt.otherCost || 0),
      pureConstruction: calcGrossUnit(pureConstructionCost),
      total: calcGrossUnit(totalProjectCost)
    };

    const autoCostSuggestion = {
      construction: roundManwon(totalGrossAreaPyung * COST_UNIT.construction),
      ti: roundManwon(totalExclusiveAreaPyung * COST_UNIT.tiOffice),
      consulting: roundManwon(totalGrossAreaPyung * COST_UNIT.consulting)
    };

    const capRate = Number(alt.capRate) || 0;
    const makeScenario = (key, label, shortLabel, monthly, barColor, saleBarColor) => {
      const m = Number(monthly) || 0;
      const annual = m * 12;
      const yieldRate = totalProjectCost > 0 ? (annual / totalProjectCost) * 100 : 0;
      const salePrice = capRate > 0 ? annual / (capRate / 100) : 0;
      const devProfit = salePrice - totalProjectCost;
      return { key, label, shortLabel, monthly: m, annual, yieldRate, salePrice, devProfit, barColor, saleBarColor };
    };

    const rawScenarios = [];
    if (alt.useMarket !== false) {
      rawScenarios.push(makeScenario('market', '주변 시세 기준', '주변 시세', alt.rentMarket, '#94A3B8', '#64748B'));
    }
    if (alt.useFixed) {
      rawScenarios.push(makeScenario('fixed', '고정임대료 기준', '고정임대료', alt.rentFixed, '#2E8B6E', '#1E6650'));
    }
    if (alt.useMG) {
      rawScenarios.push(makeScenario('mg', 'MG(최소보장) 기준', 'MG 보장', alt.rentMG, '#1B8C66', '#1B8C66'));
    }
    if (alt.useConsign) {
      rawScenarios.push(makeScenario('consign', '위탁운영 100% 기준', '위탁 100%', alt.rentConsign, '#10543D', '#0B3A2A'));
    }
    if (rawScenarios.length === 0) {
      rawScenarios.push(makeScenario('market', '주변 시세 기준', '주변 시세', alt.rentMarket, '#94A3B8', '#64748B'));
    }

    const activeScenarios = rawScenarios.map((sc, idx) => ({
      ...sc,
      isPrimary: idx === rawScenarios.length - 1
    }));
    const primaryScenario = activeScenarios[activeScenarios.length - 1];

    return {
      sortedFloors,
      aboveCount: (() => {
        const lv = [...new Set(aboveFloors.map(f => getFloorLevel(f.name)).filter(x => x >= 1 && x < 1000))];
        return lv.length ? Math.max(...lv) : aboveFloors.length;
      })(),
      belowCount: belowFloors.length,
      buildingAreaSqm,
      buildingAreaPyung,
      totalGrossAreaSqm,
      totalGrossAreaPyung,
      totalFarAreaSqm,
      totalFarAreaPyung,
      farExcludedAreaSqm,
      totalExclusiveAreaSqm,
      totalExclusiveAreaPyung,
      landAreaPyung,
      bcr,
      far,
      exclusiveRatio,
      loanEnabled,
      periodDemolition,
      periodDesign,
      periodConstruction,
      periodInterior,
      totalPeriodMonths,
      effectivePurchaseCost,
      pureConstructionCost,
      totalProjectCost,
      purchaseLoanAmount,
      purchaseAnnualInterest,
      purchaseMonthlyInterest,
      purchasePeriodInterest,
      constructionLoanBase,
      constructionLoanAmount,
      constructionAnnualInterest,
      constructionFullMonthlyInterest,
      constructionAvgMonthlyInterest,
      constructionPeriodInterest,
      monthlyDrawdownSchedule,
      totalLoanAmount,
      totalAnnualInterest,
      totalMonthlyInterest,
      totalPeriodInterest,
      equityAmount,
      units,
      autoCostSuggestion,
      activeScenarios,
      primaryScenario
    };
  }



  const api = { SQM_TO_PYUNG, getFloorLevel, sortFloorsList, roundManwon, COST_UNIT, computeAltMetrics };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FastFiveCalc = api;
})(typeof window !== 'undefined' ? window : globalThis);
