// DirençHarita — Main Application Controller
// © 2026 Sefa Yılmaz (@sefayilmaz-bio)

import { createI18n } from './i18n.js';
import {
  DEFAULT_ODE_PARAMS,
  analyzeLandscape,
  buildAuditJSON,
  formatCfu,
  formatMic,
  generatePresetLog2Mics,
  simulateCollateralCycling,
  toBits
} from './engine.js';
import { HypercubeCanvas } from './canvas_hypercube.js';
import { CyclingCanvas } from './canvas_cycling.js';

const i18n = createI18n('tr');

const state = {
  activePanel: 'hypercube', // 'hypercube' | 'epistasis' | 'cycling'
  presetId: 'tem_bottleneck',
  isCustomEdited: false,
  log2Mics: generatePresetLog2Mics('tem_bottleneck'),
  fixationMode: 'proportional', // 'proportional' | 'equal'
  selectedNode: 16, // start focused on '10000' (L1 gateway) so user sees interesting neighbors immediately
  pinnedPath: null, // array of genotype indices
  pinnedPathLabel: '',
  showDownhill: true,
  showLabels: true,
  epiFilter: 'all', // 'all' | 'reciprocalSign' | 'simpleSign' | 'magnitude' | 'additive'

  odeParams: { ...DEFAULT_ODE_PARAMS },
  odePreset: 'optimal',
  odeYScale: 'log' // 'log' | 'linear'
};

let currentAnalysis = null;
let currentOde = null;
let hypercubeView = null;
let cyclingView = null;

// ======================== DOM REFERENCES ========================
const $ = (id) => document.getElementById(id);

const dom = {
  btnLangToggle: $('btnLangToggle'),
  langBadge: $('langBadge'),
  btnExportJson: $('btnExportJson'),
  btnResetPreset: $('btnResetPreset'),

  tabs: document.querySelectorAll('.lab-tab'),
  sidebarLandscape: $('sidebarLandscape'),
  sidebarCycling: $('sidebarCycling'),
  landscapeKpiStrip: $('landscapeKpiStrip'),
  panelHypercube: $('panelHypercube'),
  panelEpistasis: $('panelEpistasis'),
  panelCycling: $('panelCycling'),

  presetBtns: document.querySelectorAll('[data-preset]'),
  fixBtns: document.querySelectorAll('[data-fix]'),
  fixationEqDisplay: $('fixationEqDisplay'),

  customEditedBadge: $('customEditedBadge'),
  bitBtns: document.querySelectorAll('.bit-btn'),
  inspBits: $('inspBits'),
  inspHamming: $('inspHamming'),
  inspLoci: $('inspLoci'),
  inspVisit: $('inspVisit'),
  inspStatus: $('inspStatus'),
  sliderLog2Mic: $('sliderLog2Mic'),
  outLog2Mic: $('outLog2Mic'),
  inputMicVal: $('inputMicVal'),
  inspNeighborsBody: $('inspNeighborsBody'),

  kpiAccessibleVal: $('kpiAccessibleVal'),
  kpiAccessiblePct: $('kpiAccessiblePct'),
  kpiPeaksVal: $('kpiPeaksVal'),
  kpiPeaksSub: $('kpiPeaksSub'),
  kpiSignEpiVal: $('kpiSignEpiVal'),
  kpiSignEpiSub: $('kpiSignEpiSub'),
  kpiGlobalAbsVal: $('kpiGlobalAbsVal'),
  kpiNeffVal: $('kpiNeffVal'),
  kpiEntropySub: $('kpiEntropySub'),

  chkShowDownhill: $('chkShowDownhill'),
  chkShowLabels: $('chkShowLabels'),
  pinnedPathBanner: $('pinnedPathBanner'),
  pinnedPathText: $('pinnedPathText'),
  btnClearPin: $('btnClearPin'),
  canvasHypercube: $('canvasHypercube'),

  auditAccCount: $('auditAccCount'),
  auditBlockCount: $('auditBlockCount'),
  auditTopBottleneck: $('auditTopBottleneck'),
  epiStackedBar: $('epiStackedBar'),
  epiCountsGrid: $('epiCountsGrid'),
  epiFilterPills: document.querySelectorAll('[data-filter]'),
  epiSquaresBody: $('epiSquaresBody'),
  sswmPeaksList: $('sswmPeaksList'),
  sswmTrajBody: $('sswmTrajBody'),

  odePresetBtns: document.querySelectorAll('[data-ode-preset]'),
  odeGamma: $('odeGamma'),
  outOdeGamma: $('outOdeGamma'),
  odeTau: $('odeTau'),
  outOdeTau: $('outOdeTau'),
  odeR: $('odeR'),
  outOdeR: $('outOdeR'),
  odeDelta: $('odeDelta'),
  outOdeDelta: $('outOdeDelta'),
  odeCost: $('odeCost'),
  outOdeCost: $('outOdeCost'),
  odeLogMu: $('odeLogMu'),
  outOdeLogMu: $('outOdeLogMu'),
  odeHorizon: $('odeHorizon'),
  outOdeHorizon: $('outOdeHorizon'),
  yScaleBtns: document.querySelectorAll('[data-scale]'),

  odeCritGammaVal: $('odeCritGammaVal'),
  odeGammaCompare: $('odeGammaCompare'),
  odeLambdaVal: $('odeLambdaVal'),
  odeMonoEndVal: $('odeMonoEndVal'),
  odeCycleEndVal: $('odeCycleEndVal'),
  odeVerdictVal: $('odeVerdictVal'),
  odeEradTimeSub: $('odeEradTimeSub'),
  canvasCycling: $('canvasCycling')
};

// ======================== I18N SYNC ========================
function applyTranslations() {
  document.documentElement.lang = i18n.getLang();
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    el.textContent = i18n.t(key);
  });
  dom.langBadge.textContent = i18n.t('langLabel');
  dom.btnLangToggle.title = i18n.t('langTitle');
  dom.fixationEqDisplay.textContent = state.fixationMode === 'proportional'
    ? i18n.t('fixEqProp')
    : i18n.t('fixEqEqual');
}

// ======================== LANDSCAPE UPDATE PIPELINE ========================
function recomputeLandscape() {
  currentAnalysis = analyzeLandscape(state.log2Mics, state.fixationMode);
  renderLandscapeKPIs();
  renderInspector();
  renderEpistasisPanel();
  syncHypercubeCanvas();
}

function renderLandscapeKPIs() {
  const a = currentAnalysis;
  const lang = i18n.getLang();

  dom.kpiAccessibleVal.textContent = `${a.accessibleCount} / 120`;
  dom.kpiAccessiblePct.textContent = `${((a.accessibleCount / 120) * 100).toFixed(1)}% · ${i18n.t('kpiAccessibleSub')}`;

  dom.kpiPeaksVal.textContent = String(a.peaks.length);
  if (a.trapPeaks.length === 0) {
    dom.kpiPeaksSub.textContent = lang === 'tr'
      ? `Yalnızca küresel (${toBits(a.globalPeak)})`
      : `Global only (${toBits(a.globalPeak)})`;
  } else {
    dom.kpiPeaksSub.textContent = lang === 'tr'
      ? `Küresel + ${a.trapPeaks.length} tuzak (${a.trapPeaks.map(toBits).join(', ')})`
      : `Global + ${a.trapPeaks.length} trap (${a.trapPeaks.map(toBits).join(', ')})`;
  }

  const signTotal = a.epistasisCounts.simpleSign + a.epistasisCounts.reciprocalSign;
  dom.kpiSignEpiVal.textContent = `${signTotal} / 80`;
  dom.kpiSignEpiSub.textContent = lang === 'tr'
    ? `${a.epistasisCounts.reciprocalSign} karşılıklı · ${a.epistasisCounts.simpleSign} tek yönlü`
    : `${a.epistasisCounts.reciprocalSign} reciprocal · ${a.epistasisCounts.simpleSign} simple`;

  dom.kpiGlobalAbsVal.textContent = `${(a.globalAbsorptionProb * 100).toFixed(1)}%`;
  dom.kpiNeffVal.textContent = a.effectivePaths.toFixed(2);
  dom.kpiEntropySub.textContent = `H = ${a.entropy.toFixed(2)} bit`;
}

function renderInspector() {
  const a = currentAnalysis;
  const g = state.selectedNode;
  const gd = a.genotypes[g];

  dom.customEditedBadge.classList.toggle('hidden', !state.isCustomEdited);

  // Update 5 bit buttons
  dom.bitBtns.forEach((btn) => {
    const idx = Number(btn.getAttribute('data-locus'));
    const bitOn = ((g >> (4 - idx)) & 1) === 1;
    btn.classList.toggle('is-on', bitOn);
    btn.querySelector('.bit-val').textContent = bitOn ? '1' : '0';
  });

  dom.inspBits.textContent = gd.bits;
  dom.inspHamming.textContent = `d = ${gd.hamming} / 5`;
  dom.inspLoci.textContent = gd.loci.length ? gd.loci.join(' + ') : i18n.t('lblWildType');
  dom.inspVisit.textContent = `${(gd.visitProb * 100).toFixed(2)}%`;

  // Status pill
  dom.inspStatus.className = 'status-pill';
  if (gd.isGlobalPeak) {
    dom.inspStatus.textContent = i18n.t('statusGlobalPeak');
    dom.inspStatus.classList.add('is-global');
  } else if (gd.isLocalTrap) {
    dom.inspStatus.textContent = i18n.t('statusLocalTrap');
    dom.inspStatus.classList.add('is-trap');
  } else if (gd.uphillCount > 0) {
    dom.inspStatus.textContent = i18n.t('statusUpSlope');
    dom.inspStatus.classList.add('is-slope');
  } else {
    dom.inspStatus.textContent = i18n.t('statusValley');
    dom.inspStatus.classList.add('is-valley');
  }

  // Sync slider & MIC input without clobbering active typing
  dom.sliderLog2Mic.value = String(Math.max(-4.5, Math.min(11.5, gd.log2Mic)));
  dom.outLog2Mic.textContent = gd.log2Mic.toFixed(2);
  if (document.activeElement !== dom.inputMicVal) {
    dom.inputMicVal.value = formatMic(gd.mic);
  }

  // Neighbors table
  const frag = document.createDocumentFragment();
  for (const nb of gd.neighbors) {
    const tr = document.createElement('tr');
    const signStr = nb.deltaF >= 0 ? `+${nb.deltaF.toFixed(2)}` : nb.deltaF.toFixed(2);
    const dfClass = nb.deltaF > 1e-9 ? 'text-forest' : nb.deltaF < -1e-9 ? 'text-vermilion' : '';
    const arrow = nb.isForward ? '+' : '−';
    tr.innerHTML = `
      <td>${arrow}${nb.locus}</td>
      <td>${nb.bits}</td>
      <td class="${dfClass}">${signStr}</td>
      <td>${nb.transProb > 0 ? `${(nb.transProb * 100).toFixed(1)}%` : '—'}</td>
    `;
    tr.addEventListener('click', () => {
      state.selectedNode = nb.genotype;
      renderInspector();
      syncHypercubeCanvas();
    });
    frag.appendChild(tr);
  }
  dom.inspNeighborsBody.innerHTML = '';
  dom.inspNeighborsBody.appendChild(frag);
}

function renderEpistasisPanel() {
  const a = currentAnalysis;
  const ec = a.epistasisCounts;
  const lang = i18n.getLang();

  // 120-path summary
  dom.auditAccCount.textContent = `${a.accessibleCount} / 120 (${((a.accessibleCount / 120) * 100).toFixed(1)}%)`;
  dom.auditBlockCount.textContent = `${120 - a.accessibleCount} / 120`;
  dom.auditTopBottleneck.textContent = a.topBottleneck
    ? `${a.topBottleneck.label} · ${a.topBottleneck.count}×`
    : i18n.t('noBottleneck');

  // Stacked bar
  const segs = [
    { cls: 'sb-add', count: ec.additive },
    { cls: 'sb-mag', count: ec.magnitude },
    { cls: 'sb-sign', count: ec.simpleSign },
    { cls: 'sb-recip', count: ec.reciprocalSign }
  ];
  dom.epiStackedBar.innerHTML = segs
    .filter(s => s.count > 0)
    .map(s => `<div class="sb-seg ${s.cls}" style="width:${(s.count / 80) * 100}%"></div>`)
    .join('');

  // Count chips
  const chips = [
    { color: '#65A30D', label: i18n.t('epiAdditive'), val: ec.additive },
    { color: '#0F766E', label: i18n.t('epiMagnitude'), val: ec.magnitude },
    { color: '#D97706', label: i18n.t('epiSimpleSign'), val: ec.simpleSign },
    { color: '#C2410C', label: i18n.t('epiReciprocal'), val: ec.reciprocalSign }
  ];
  dom.epiCountsGrid.innerHTML = chips.map(c => `
    <div class="epi-chip">
      <span><i class="epi-dot" style="background:${c.color}"></i>${c.label}</span>
      <strong>${c.val}</strong>
    </div>
  `).join('');

  // 80 squares filtered table
  const typeLabelMap = {
    additive: i18n.t('epiAdditive'),
    magnitude: i18n.t('epiMagnitude'),
    simpleSign: i18n.t('epiSimpleSign'),
    reciprocalSign: i18n.t('epiReciprocal')
  };
  const filteredSquares = state.epiFilter === 'all'
    ? a.squares
    : a.squares.filter(s => s.type === state.epiFilter);

  const sqFrag = document.createDocumentFragment();
  for (const sq of filteredSquares) {
    const tr = document.createElement('tr');
    const epsStr = sq.eps >= 0 ? `+${sq.eps.toFixed(2)}` : sq.eps.toFixed(2);
    tr.innerHTML = `
      <td>${sq.locusI},${sq.locusJ} | ${sq.background}</td>
      <td>${sq.bits00}→${sq.bits11}</td>
      <td>${epsStr}</td>
      <td><span class="epi-tag ${sq.type}">${typeLabelMap[sq.type]}</span></td>
    `;
    tr.addEventListener('click', () => {
      state.selectedNode = sq.g00;
      renderInspector();
      syncHypercubeCanvas();
    });
    sqFrag.appendChild(tr);
  }
  dom.epiSquaresBody.innerHTML = '';
  dom.epiSquaresBody.appendChild(sqFrag);

  // SSWM Peak Absorption bars
  dom.sswmPeaksList.innerHTML = a.peakAbsorption.map(p => {
    const pct = (p.prob * 100).toFixed(1);
    const role = p.isGlobal
      ? (lang === 'tr' ? 'Küresel Zirve' : 'Global Peak')
      : (lang === 'tr' ? 'Yerel Tuzak Zirve' : 'Local Trap Peak');
    const cls = p.isGlobal ? 'is-global' : 'is-trap';
    return `
      <div class="peak-bar-item">
        <div class="peak-bar-top">
          <span><strong>${p.bits}</strong> (d=${p.hamming}, MIC ${formatMic(p.mic)} µg/mL) · <em>${role}</em></span>
          <strong class="mono-strong">${pct}%</strong>
        </div>
        <div class="peak-track">
          <div class="peak-fill ${cls}" style="width:${Math.max(1.5, p.prob * 100)}%"></div>
        </div>
      </div>
    `;
  }).join('');

  // Top Realized SSWM Trajectories (top 25)
  const trajFrag = document.createDocumentFragment();
  const topTrajs = a.realizedTrajectories.slice(0, 25);
  topTrajs.forEach((traj, idx) => {
    const tr = document.createElement('tr');
    const isPinned = state.pinnedPath && state.pinnedPath.join(',') === traj.genotypes.join(',');
    if (isPinned) tr.classList.add('is-pinned');
    const targetCls = traj.reachedGlobal ? 'text-forest' : 'text-vermilion';
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td>${traj.lociOrder.join(' → ')}</td>
      <td>${(traj.prob * 100).toFixed(2)}%</td>
      <td class="${targetCls}">${traj.terminalBits}</td>
    `;
    tr.addEventListener('click', () => {
      state.pinnedPath = traj.genotypes.slice();
      state.pinnedPathLabel = `${traj.lociOrder.join(' → ')} (${(traj.prob * 100).toFixed(1)}% · ${traj.terminalBits})`;
      switchPanel('hypercube');
      syncHypercubeCanvas();
      renderEpistasisPanel();
    });
    trajFrag.appendChild(tr);
  });
  dom.sswmTrajBody.innerHTML = '';
  dom.sswmTrajBody.appendChild(trajFrag);
}

function syncHypercubeCanvas() {
  const hasPin = Boolean(state.pinnedPath && state.pinnedPath.length > 1);
  dom.pinnedPathBanner.classList.toggle('hidden', !hasPin);
  if (hasPin) dom.pinnedPathText.textContent = state.pinnedPathLabel;

  if (hypercubeView) {
    hypercubeView.setData(currentAnalysis, {
      selectedNode: state.selectedNode,
      pinnedPath: state.pinnedPath,
      showDownhill: state.showDownhill,
      showLabels: state.showLabels
    });
  }
}

// ======================== COLLATERAL SENSITIVITY ODE PIPELINE ========================
function recomputeOde() {
  currentOde = simulateCollateralCycling(state.odeParams);
  renderOdeTelemetry();
  if (cyclingView) {
    cyclingView.setData(currentOde, state.odeYScale);
  }
}

function syncOdeSlidersFromState() {
  const p = state.odeParams;
  dom.odeGamma.value = String(p.gamma);
  dom.outOdeGamma.textContent = p.gamma.toFixed(2);
  dom.odeTau.value = String(p.tau);
  dom.outOdeTau.textContent = `${p.tau} h`;
  dom.odeR.value = String(p.r);
  dom.outOdeR.textContent = p.r.toFixed(2);
  dom.odeDelta.value = String(p.delta0);
  dom.outOdeDelta.textContent = p.delta0.toFixed(2);
  dom.odeCost.value = String(p.cA);
  dom.outOdeCost.textContent = p.cA.toFixed(2);
  dom.odeLogMu.value = String(p.log10Mu);
  dom.outOdeLogMu.textContent = p.log10Mu.toFixed(1);
  dom.odeHorizon.value = String(p.T);
  dom.outOdeHorizon.textContent = `${p.T} h`;
}

function renderOdeTelemetry() {
  const o = currentOde;
  const lang = i18n.getLang();

  dom.odeCritGammaVal.textContent = o.gammaCrit.toFixed(2);
  const aboveCrit = o.params.gamma > o.gammaCrit;
  dom.odeGammaCompare.textContent = aboveCrit
    ? (lang === 'tr' ? `γ (${o.params.gamma.toFixed(2)}) > γ_krit ✓` : `γ (${o.params.gamma.toFixed(2)}) > γ_crit ✓`)
    : (lang === 'tr' ? `γ (${o.params.gamma.toFixed(2)}) ≤ γ_krit ✕` : `γ (${o.params.gamma.toFixed(2)}) ≤ γ_crit ✕`);

  const lamSign = o.lambdaBar >= 0 ? '+' : '';
  dom.odeLambdaVal.textContent = `${lamSign}${o.lambdaBar.toFixed(3)} h⁻¹`;
  dom.odeLambdaVal.className = 'kpi-value ' + (o.lambdaBar < 0 ? 'text-forest' : 'text-vermilion');

  dom.odeMonoEndVal.textContent = formatCfu(o.monoA.final.total);
  dom.odeCycleEndVal.textContent = formatCfu(o.cycling.final.total);

  const vCard = dom.odeVerdictVal.closest('.kpi-verdict-card');
  vCard.classList.remove('is-good', 'is-warn', 'is-bad');

  if (o.verdict === 'ERADICATION') {
    dom.odeVerdictVal.textContent = i18n.t('verdictEradication');
    vCard.classList.add('is-good');
    dom.odeEradTimeSub.textContent = o.cycling.eradicationTime !== null
      ? (lang === 'tr' ? `Eradikasyon: ~${o.cycling.eradicationTime.toFixed(0)} saat` : `Eradicated: ~${o.cycling.eradicationTime.toFixed(0)} h`)
      : '';
  } else if (o.verdict === 'SUPPRESSED') {
    dom.odeVerdictVal.textContent = i18n.t('verdictSuppressed');
    vCard.classList.add('is-warn');
    dom.odeEradTimeSub.textContent = lang === 'tr' ? 'Düşük kararlı yük' : 'Low residual burden';
  } else if (o.verdict === 'DOUBLE_RESISTANT_ESCAPE') {
    dom.odeVerdictVal.textContent = i18n.t('verdictRabEscape');
    vCard.classList.add('is-bad');
    dom.odeEradTimeSub.textContent = `R_AB = ${formatCfu(o.cycling.final.RAB)}`;
  } else {
    dom.odeVerdictVal.textContent = i18n.t('verdictPersistence');
    vCard.classList.add('is-bad');
    dom.odeEradTimeSub.textContent = lang === 'tr' ? 'λ̄ > 0 veya yetersiz γ' : 'λ̄ > 0 or insufficient γ';
  }
}

// ======================== PANEL NAVIGATION ========================
function switchPanel(panelName) {
  state.activePanel = panelName;

  dom.tabs.forEach((btn) => {
    const active = btn.getAttribute('data-panel') === panelName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  const isCycling = panelName === 'cycling';
  dom.sidebarLandscape.classList.toggle('hidden', isCycling);
  dom.sidebarCycling.classList.toggle('hidden', !isCycling);
  dom.landscapeKpiStrip.classList.toggle('hidden', isCycling);

  dom.panelHypercube.classList.toggle('hidden', panelName !== 'hypercube');
  dom.panelEpistasis.classList.toggle('hidden', panelName !== 'epistasis');
  dom.panelCycling.classList.toggle('hidden', panelName !== 'cycling');

  requestAnimationFrame(() => {
    if (panelName === 'hypercube' && hypercubeView) {
      hypercubeView.resize();
      hypercubeView.render();
    } else if (panelName === 'cycling' && cyclingView) {
      cyclingView.resize();
      cyclingView.render();
    }
  });
}

// ======================== EVENT LISTENERS ========================
function bindEvents() {
  // Language switch
  dom.btnLangToggle.addEventListener('click', () => {
    i18n.toggle();
    applyTranslations();
    renderLandscapeKPIs();
    renderInspector();
    renderEpistasisPanel();
    renderOdeTelemetry();
    if (hypercubeView) hypercubeView.render();
    if (cyclingView) cyclingView.render();
  });

  // Panel tabs
  dom.tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      switchPanel(tab.getAttribute('data-panel'));
    });
  });

  // Landscape presets
  dom.presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-preset');
      state.presetId = pid;
      state.isCustomEdited = false;
      state.log2Mics = generatePresetLog2Mics(pid);
      state.pinnedPath = null;
      state.pinnedPathLabel = '';
      state.selectedNode = pid === 'local_trap' ? 24 : 16; // focus '11000' trap on Preset 2!

      dom.presetBtns.forEach(b => b.classList.toggle('active', b === btn));
      recomputeLandscape();
    });
  });

  // Reset preset
  dom.btnResetPreset.addEventListener('click', () => {
    state.isCustomEdited = false;
    state.log2Mics = generatePresetLog2Mics(state.presetId);
    state.pinnedPath = null;
    state.pinnedPathLabel = '';
    recomputeLandscape();
  });

  // Fixation rule segmented toggle
  dom.fixBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.fixationMode = btn.getAttribute('data-fix');
      dom.fixBtns.forEach(b => b.classList.toggle('active', b === btn));
      dom.fixationEqDisplay.textContent = state.fixationMode === 'proportional'
        ? i18n.t('fixEqProp')
        : i18n.t('fixEqEqual');
      recomputeLandscape();
    });
  });

  // 5-bit genotype toggle buttons
  dom.bitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-locus'));
      state.selectedNode = state.selectedNode ^ (1 << (4 - idx));
      renderInspector();
      syncHypercubeCanvas();
    });
  });

  // Live log2(MIC) slider
  dom.sliderLog2Mic.addEventListener('input', () => {
    const val = parseFloat(dom.sliderLog2Mic.value);
    if (!Number.isFinite(val)) return;
    state.log2Mics[state.selectedNode] = val;
    state.isCustomEdited = true;
    recomputeLandscape();
  });

  // Live numeric MIC input
  dom.inputMicVal.addEventListener('change', () => {
    const raw = parseFloat(dom.inputMicVal.value);
    if (!Number.isFinite(raw) || raw <= 0) {
      renderInspector();
      return;
    }
    const clamped = Math.max(0.044, Math.min(2896, raw));
    state.log2Mics[state.selectedNode] = Math.log2(clamped);
    state.isCustomEdited = true;
    recomputeLandscape();
  });

  // Canvas 1 toggles
  dom.chkShowDownhill.addEventListener('change', () => {
    state.showDownhill = dom.chkShowDownhill.checked;
    syncHypercubeCanvas();
  });
  dom.chkShowLabels.addEventListener('change', () => {
    state.showLabels = dom.chkShowLabels.checked;
    syncHypercubeCanvas();
  });
  dom.btnClearPin.addEventListener('click', () => {
    state.pinnedPath = null;
    state.pinnedPathLabel = '';
    syncHypercubeCanvas();
    renderEpistasisPanel();
  });

  // Epistasis filter pills
  dom.epiFilterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      state.epiFilter = pill.getAttribute('data-filter');
      dom.epiFilterPills.forEach(p => p.classList.toggle('active', p === pill));
      renderEpistasisPanel();
    });
  });

  // ODE Quick Scenario Presets
  dom.odePresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-ode-preset');
      state.odePreset = pid;
      dom.odePresetBtns.forEach(b => b.classList.toggle('active', b === btn));

      if (pid === 'optimal') {
        state.odeParams = { ...DEFAULT_ODE_PARAMS, gamma: 0.80, tau: 18, log10Mu: -7.7 };
      } else if (pid === 'no_cs') {
        state.odeParams = { ...DEFAULT_ODE_PARAMS, gamma: 0.00, tau: 18, log10Mu: -7.7 };
      } else if (pid === 'slow_switch') {
        state.odeParams = { ...DEFAULT_ODE_PARAMS, gamma: 0.80, tau: 42, log10Mu: -7.7 };
      }
      syncOdeSlidersFromState();
      recomputeOde();
    });
  });

  // ODE parameter sliders
  const bindOdeSlider = (el, key, formatter) => {
    el.addEventListener('input', () => {
      const v = parseFloat(el.value);
      if (!Number.isFinite(v)) return;
      if (key === 'cA') {
        state.odeParams.cA = v;
        state.odeParams.cB = v;
        state.odeParams.cAB = Math.min(0.45, v * 2.2);
      } else {
        state.odeParams[key] = v;
      }
      formatter(v);
      dom.odePresetBtns.forEach(b => b.classList.remove('active'));
      recomputeOde();
    });
  };

  bindOdeSlider(dom.odeGamma, 'gamma', v => { dom.outOdeGamma.textContent = v.toFixed(2); });
  bindOdeSlider(dom.odeTau, 'tau', v => { dom.outOdeTau.textContent = `${v} h`; });
  bindOdeSlider(dom.odeR, 'r', v => { dom.outOdeR.textContent = v.toFixed(2); });
  bindOdeSlider(dom.odeDelta, 'delta0', v => { dom.outOdeDelta.textContent = v.toFixed(2); });
  bindOdeSlider(dom.odeCost, 'cA', v => { dom.outOdeCost.textContent = v.toFixed(2); });
  bindOdeSlider(dom.odeLogMu, 'log10Mu', v => { dom.outOdeLogMu.textContent = v.toFixed(1); });
  bindOdeSlider(dom.odeHorizon, 'T', v => { dom.outOdeHorizon.textContent = `${v} h`; });

  // ODE Y-scale segmented toggle
  dom.yScaleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.odeYScale = btn.getAttribute('data-scale');
      dom.yScaleBtns.forEach(b => b.classList.toggle('active', b === btn));
      if (cyclingView) cyclingView.setData(currentOde, state.odeYScale);
    });
  });

  // JSON Audit Export
  dom.btnExportJson.addEventListener('click', () => {
    const payload = buildAuditJSON(state, currentAnalysis, currentOde);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `direncharita-audit-${state.presetId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}

// ======================== BOOTSTRAP ========================
function init() {
  hypercubeView = new HypercubeCanvas(dom.canvasHypercube, i18n, {
    onSelectNode(g) {
      state.selectedNode = g;
      renderInspector();
    }
  });
  cyclingView = new CyclingCanvas(dom.canvasCycling, i18n);

  applyTranslations();
  bindEvents();
  syncOdeSlidersFromState();
  recomputeLandscape();
  recomputeOde();
}

init();
