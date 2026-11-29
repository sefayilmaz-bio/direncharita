// DirençHarita — Exact 5-Locus Fitness Landscape, Epistasis, SSWM Markov & Collateral Sensitivity RK4 ODE Engine
// © 2026 Sefa Yılmaz (@sefayilmaz-bio)
// Verified Scientific References ONLY:
//   - Weinreich et al., Science 2006 (PMID 16601193)
//   - Imamovic & Sommer, Sci Transl Med 2013 (PMID 24068739)

export const LOCUS_NAMES = ['L1', 'L2', 'L3', 'L4', 'L5'];

/** Convert integer genotype 0..31 to 5-bit binary string '00000'..'11111' (MSB=L1, LSB=L5) */
export function toBits(g) {
  return (g & 31).toString(2).padStart(5, '0');
}

/** Hamming distance from WT '00000' (number of 1 bits) */
export function hammingWeight(g) {
  let x = g & 31;
  let c = 0;
  while (x) {
    c += x & 1;
    x >>= 1;
  }
  return c;
}

/** Return array of mutated locus names, e.g., ['L1', 'L3'] */
export function mutatedLoci(g) {
  const res = [];
  for (let idx = 0; idx < 5; idx++) {
    if ((g >> (4 - idx)) & 1) res.push(LOCUS_NAMES[idx]);
  }
  return res;
}

/** Return locus name flipped between two Hamming-1 neighbors a and b */
export function diffLocusName(a, b) {
  const diff = a ^ b;
  for (let idx = 0; idx < 5; idx++) {
    if (diff === (1 << (4 - idx))) return LOCUS_NAMES[idx];
  }
  return '?';
}

/** Format MIC cleanly for scientific readout */
export function formatMic(mic) {
  if (!Number.isFinite(mic)) return '—';
  if (mic >= 100) return mic.toFixed(0);
  if (mic >= 10) return mic.toFixed(1);
  if (mic >= 1) return mic.toFixed(2);
  return mic.toFixed(3);
}

/** Format scientific notation cleanly for CFU/mL */
export function formatCfu(val) {
  if (!Number.isFinite(val) || val < 1e-3) return '< 1';
  if (val < 1) return '< 1';
  if (val < 1000) return val.toFixed(0);
  const exp = Math.floor(Math.log10(val));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}×10^${exp}`;
}

/**
 * 3 Mechanistic Parametric Presets (NOT raw Weinreich Table S1 measurements;
 * exact mathematical models illustrating sign epistasis bottleneck, reciprocal-sign trap, and additive control).
 */
export function generatePresetLog2Mics(presetId) {
  const arr = new Array(32);

  if (presetId === 'tem_bottleneck') {
    // Preset 1: Severe Sign Epistasis (TEM-Like Bottleneck)
    // Exact properties: 18/120 accessible paths, 1 global peak (11111),
    // 80 squares: 24 additive, 28 magnitude, 24 simple sign, 4 reciprocal sign.
    for (let g = 0; g < 32; g++) {
      const b1 = (g >> 4) & 1;
      const b2 = (g >> 3) & 1;
      const b3 = (g >> 2) & 1;
      const b4 = (g >> 1) & 1;
      const b5 = g & 1;
      let val = -2.0;
      val += 2.8 * b1;
      val += 1.3 * b2;
      val += (-1.1 + 3.1 * b1) * b3;
      val += (-0.8 + 0.7 * b1 + 0.2 * b2 + 1.8 * b1 * b3) * b4;
      val += (-0.9 + 0.8 * b1 + 1.8 * b2 + 1.1 * b3 * b4) * b5;
      val += 0.6 * b1 * b2 * b3 * b4 * b5;
      val += 0.03 * b1 + 0.05 * b2 + 0.02 * b3 + 0.04 * b4 + 0.01 * b5;
      arr[g] = Math.round(val * 10000) / 10000;
    }
    return arr;
  }

  if (presetId === 'local_trap') {
    // Preset 2: Reciprocal Sign Epistasis (Local Peak Trap at d=2 '11000')
    // Exact properties: 24/120 accessible paths, 2 peaks ('11000' local trap + '11111' global),
    // 80 squares: 3 additive, 47 magnitude, 12 simple sign, 18 reciprocal sign;
    // SSWM proportional gets trapped in '11000' with 57.1% probability.
    for (let g = 0; g < 32; g++) {
      const b1 = (g >> 4) & 1;
      const b2 = (g >> 3) & 1;
      const b3 = (g >> 2) & 1;
      const b4 = (g >> 1) & 1;
      const b5 = g & 1;
      let val = -2.0;
      val += 2.2 * b1 + 2.0 * b2 + 1.3 * b1 * b2;
      val += 1.0 * b3 + 1.15 * b4 + 0.95 * b5 + 0.7 * b3 * b4 * b5;
      const s12 = b1 + b2;
      const s345 = b3 + b4 + b5;
      if (s12 > 0 && s345 > 0) {
        if (s345 < 3) {
          val -= 2.35 * s12 * (s345 === 1 ? 1.0 : 0.92);
        } else {
          val += 0.9 * b1 + 1.0 * b2 + 0.8 * b1 * b2;
        }
      }
      val += 0.02 * b1 + 0.03 * b2 + 0.01 * b3 + 0.04 * b4 + 0.05 * b5;
      arr[g] = Math.round(val * 10000) / 10000;
    }
    return arr;
  }

  // Preset 3: Smooth Additive Control (120/120 accessible, 80/80 strictly additive)
  const weights = [2.5, 2.0, 1.75, 1.5, 1.25];
  for (let g = 0; g < 32; g++) {
    let val = -2.0;
    for (let idx = 0; idx < 5; idx++) {
      if ((g >> (4 - idx)) & 1) val += weights[idx];
    }
    arr[g] = val;
  }
  return arr;
}

/** Generate all 120 permutations of [0, 1, 2, 3, 4] (locus indices L1..L5) */
const PERMUTATIONS_5 = (() => {
  const result = [];
  function permute(arr, start) {
    if (start === arr.length) {
      result.push(arr.slice());
      return;
    }
    for (let i = start; i < arr.length; i++) {
      [arr[start], arr[i]] = [arr[i], arr[start]];
      permute(arr, start + 1);
      [arr[start], arr[i]] = [arr[i], arr[start]];
    }
  }
  permute([0, 1, 2, 3, 4], 0);
  return result;
})();

/**
 * Full Exact Combinatorial, Epistasis & SSWM Absorbing Markov Chain Analysis
 * @param {number[]} log2Mics Length-32 array of fitness values f(g) = log2(MIC_g)
 * @param {'proportional'|'equal'} fixationMode SSWM transition kernel
 */
export function analyzeLandscape(log2Mics, fixationMode = 'proportional') {
  const EPS = 1e-9;
  const f = log2Mics.slice(0, 32);
  const mics = f.map(v => Math.pow(2, v));

  // Global fitness range
  let minF = Infinity;
  let maxF = -Infinity;
  let globalPeak = 0;
  for (let g = 0; g < 32; g++) {
    if (f[g] < minF) minF = f[g];
    if (f[g] > maxF) {
      maxF = f[g];
      globalPeak = g;
    }
  }

  // 1. Identify local peaks and build full 5-neighbor transition table
  const peaks = [];
  const trapPeaks = [];
  const transitions = new Array(32); // transitions[g] = [{ to, locus, deltaF, prob }]

  for (let g = 0; g < 32; g++) {
    const uphill = [];
    let isPeak = true;
    for (let idx = 0; idx < 5; idx++) {
      const bit = 1 << (4 - idx);
      const nb = g ^ bit;
      const df = f[nb] - f[g];
      if (df > EPS) {
        isPeak = false;
        uphill.push({ to: nb, locusIdx: idx, locus: LOCUS_NAMES[idx], deltaF: df, prob: 0 });
      } else if (Math.abs(df) <= EPS) {
        // Tie is not a strict peak if another neighbor equals it
        isPeak = false;
      }
    }

    if (uphill.length > 0) {
      if (fixationMode === 'equal') {
        const p = 1 / uphill.length;
        for (const u of uphill) u.prob = p;
      } else {
        const totalDf = uphill.reduce((acc, u) => acc + u.deltaF, 0);
        for (const u of uphill) u.prob = totalDf > 0 ? u.deltaF / totalDf : 0;
      }
    }

    transitions[g] = uphill;
    if (isPeak) {
      peaks.push(g);
      if (g !== globalPeak) trapPeaks.push(g);
    }
  }

  // 2. Exact SSWM Absorbing Markov Chain on the uphill DAG
  // Because transitions only go strictly uphill (f[nb] > f[g]), sorting by ascending f[g]
  // yields a valid topological order for exact visitation & edge flux propagation!
  const topoOrder = Array.from({ length: 32 }, (_, i) => i).sort((a, b) => f[a] - f[b]);
  const visitProb = new Array(32).fill(0);
  visitProb[0] = 1.0;

  const edgeFlux = new Map(); // key "from->to" => flux
  for (const g of topoOrder) {
    const pg = visitProb[g];
    if (pg <= 0) continue;
    for (const edge of transitions[g]) {
      const flux = pg * edge.prob;
      visitProb[edge.to] += flux;
      edgeFlux.set(`${g}->${edge.to}`, flux);
    }
  }

  // Absorbing states: any genotype with 0 uphill transitions (peaks or flat saddles)
  const peakAbsorption = [];
  for (let g = 0; g < 32; g++) {
    if (transitions[g].length === 0 && (visitProb[g] > 0 || peaks.includes(g))) {
      peakAbsorption.push({
        genotype: g,
        bits: toBits(g),
        hamming: hammingWeight(g),
        log2Mic: f[g],
        mic: mics[g],
        prob: visitProb[g],
        isGlobal: g === globalPeak,
        isPeak: peaks.includes(g)
      });
    }
  }
  peakAbsorption.sort((a, b) => b.prob - a.prob || b.log2Mic - a.log2Mic);

  // 3. Enumerate ALL realized uphill trajectories from 00000 to absorbing peaks
  const realizedTrajectories = [];
  const MAX_WALKS = 8000;
  function dfsWalk(curr, path, lociSeq, prob) {
    if (realizedTrajectories.length >= MAX_WALKS) return;
    const ups = transitions[curr];
    if (ups.length === 0) {
      realizedTrajectories.push({
        genotypes: path.slice(),
        bitsSeq: path.map(toBits),
        lociOrder: lociSeq.slice(),
        prob,
        terminal: curr,
        terminalBits: toBits(curr),
        reachedGlobal: curr === globalPeak,
        reachesQuintuple: curr === 31,
        isShortest: path.length === 6 && curr === 31
      });
      return;
    }
    for (const edge of ups) {
      path.push(edge.to);
      const isRev = ((curr >> (4 - edge.locusIdx)) & 1) === 1;
      lociSeq.push(isRev ? `−${edge.locus}` : `+${edge.locus}`);
      dfsWalk(edge.to, path, lociSeq, prob * edge.prob);
      lociSeq.pop();
      path.pop();
    }
  }
  dfsWalk(0, [0], [], 1.0);
  realizedTrajectories.sort((a, b) => b.prob - a.prob);

  // Shannon Entropy H and Effective Number of Evolutionary Pathways N_eff = 2^H
  let entropy = 0;
  for (const traj of realizedTrajectories) {
    if (traj.prob > 1e-15) {
      entropy -= traj.prob * Math.log2(traj.prob);
    }
  }
  const effectivePaths = Math.pow(2, entropy);

  // 4. Enumerate ALL 5! = 120 shortest forward pathways (00000 -> 11111)
  const shortestPaths = [];
  let accessibleCount = 0;
  const bottleneckCounts = new Map();

  for (const perm of PERMUTATIONS_5) {
    let g = 0;
    const seq = [0];
    const mutOrder = [];
    let accessible = true;
    let firstBottleneck = null;
    let sswmProb = 1.0;

    for (let step = 0; step < 5; step++) {
      const locusIdx = perm[step];
      const bit = 1 << (4 - locusIdx);
      const nextG = g | bit;
      const df = f[nextG] - f[g];
      mutOrder.push(LOCUS_NAMES[locusIdx]);
      seq.push(nextG);

      if (df <= EPS) {
        if (accessible) {
          accessible = false;
          firstBottleneck = { from: g, to: nextG, locus: LOCUS_NAMES[locusIdx], deltaF: df };
          const bKey = `${toBits(g)}→${toBits(nextG)} (${LOCUS_NAMES[locusIdx]})`;
          bottleneckCounts.set(bKey, (bottleneckCounts.get(bKey) || 0) + 1);
        }
        sswmProb = 0;
      } else if (accessible) {
        const edgeObj = transitions[g].find(e => e.to === nextG);
        sswmProb *= edgeObj ? edgeObj.prob : 0;
      }
      g = nextG;
    }

    if (accessible) accessibleCount++;
    shortestPaths.push({
      genotypes: seq,
      bitsSeq: seq.map(toBits),
      mutOrder,
      accessible,
      sswmProb,
      firstBottleneck
    });
  }

  shortestPaths.sort((a, b) => {
    if (a.accessible !== b.accessible) return a.accessible ? -1 : 1;
    return b.sswmProb - a.sswmProb;
  });

  // Top bottleneck edge
  let topBottleneck = null;
  for (const [label, count] of bottleneckCounts.entries()) {
    if (!topBottleneck || count > topBottleneck.count) {
      topBottleneck = { label, count };
    }
  }

  // 5. Exact 80-Square (2D Face) Epistasis Classification across Q_5
  // C(5, 2) * 2^3 = 10 * 8 = 80 squares
  const squares = [];
  const epistasisCounts = { additive: 0, magnitude: 0, simpleSign: 0, reciprocalSign: 0 };

  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) {
      const others = [];
      for (let k = 0; k < 5; k++) {
        if (k !== i && k !== j) others.push(k);
      }
      const bitI = 1 << (4 - i);
      const bitJ = 1 << (4 - j);

      for (let mask = 0; mask < 8; mask++) {
        let base = 0;
        const bgChars = ['*', '*', '*', '*', '*'];
        bgChars[i] = '·';
        bgChars[j] = '·';
        for (let idx = 0; idx < 3; idx++) {
          const val = (mask >> (2 - idx)) & 1;
          const locusK = others[idx];
          bgChars[locusK] = String(val);
          if (val) base |= (1 << (4 - locusK));
        }

        const g00 = base;
        const g10 = base | bitI;
        const g01 = base | bitJ;
        const g11 = base | bitI | bitJ;

        const f00 = f[g00];
        const f10 = f[g10];
        const f01 = f[g01];
        const f11 = f[g11];

        const dI0 = f10 - f00;
        const dI1 = f11 - f01;
        const dJ0 = f01 - f00;
        const dJ1 = f11 - f10;
        const eps = f11 - f10 - f01 + f00;

        const signFlipI = (dI0 * dI1) < -1e-9;
        const signFlipJ = (dJ0 * dJ1) < -1e-9;

        let type;
        if (signFlipI && signFlipJ) {
          type = 'reciprocalSign';
        } else if (signFlipI || signFlipJ) {
          type = 'simpleSign';
        } else if (Math.abs(eps) > 1e-6) {
          type = 'magnitude';
        } else {
          type = 'additive';
        }

        epistasisCounts[type]++;
        squares.push({
          locusI: LOCUS_NAMES[i],
          locusJ: LOCUS_NAMES[j],
          background: bgChars.join(''),
          g00, g10, g01, g11,
          bits00: toBits(g00),
          bits10: toBits(g10),
          bits01: toBits(g01),
          bits11: toBits(g11),
          dI0, dI1, dJ0, dJ1,
          eps,
          type
        });
      }
    }
  }

  // Sort squares: reciprocal sign first, then simple sign, then magnitude by |eps| desc
  const typeRank = { reciprocalSign: 0, simpleSign: 1, magnitude: 2, additive: 3 };
  squares.sort((a, b) => typeRank[a.type] - typeRank[b.type] || Math.abs(b.eps) - Math.abs(a.eps));

  // Build genotype summary table (0..31)
  const genotypes = [];
  for (let g = 0; g < 32; g++) {
    const neighbors = [];
    for (let idx = 0; idx < 5; idx++) {
      const nb = g ^ (1 << (4 - idx));
      const df = f[nb] - f[g];
      const edgeObj = transitions[g].find(e => e.to === nb);
      neighbors.push({
        genotype: nb,
        bits: toBits(nb),
        locus: LOCUS_NAMES[idx],
        isForward: nb > g,
        log2Mic: f[nb],
        mic: mics[nb],
        deltaF: df,
        transProb: edgeObj ? edgeObj.prob : 0
      });
    }
    genotypes.push({
      genotype: g,
      bits: toBits(g),
      hamming: hammingWeight(g),
      loci: mutatedLoci(g),
      log2Mic: f[g],
      mic: mics[g],
      isPeak: peaks.includes(g),
      isGlobalPeak: g === globalPeak,
      isLocalTrap: peaks.includes(g) && g !== globalPeak,
      visitProb: visitProb[g],
      uphillCount: transitions[g].length,
      neighbors
    });
  }

  const globalAbsorptionProb = visitProb[globalPeak] || 0;
  const quintupleAbsorptionProb = visitProb[31] || 0;

  return {
    fixationMode,
    minF,
    maxF,
    globalPeak,
    peaks,
    trapPeaks,
    genotypes,
    transitions,
    edgeFlux,
    peakAbsorption,
    globalAbsorptionProb,
    quintupleAbsorptionProb,
    realizedTrajectories,
    entropy,
    effectivePaths,
    shortestPaths,
    accessibleCount,
    topBottleneck,
    squares,
    epistasisCounts
  };
}

/**
 * Exact 4th-order Runge-Kutta (RK4) Collateral Sensitivity 2-Drug Cycling Ecological ODE
 * Inspired by Imamovic & Sommer, Sci Transl Med 2013 (PMID 24068739).
 *
 * Subpopulations:
 *   S(t)    : Sensitive wild-type
 *   R_A(t)  : Drug-A resistant (collaterally sensitive to Drug B with factor gamma)
 *   R_B(t)  : Drug-B resistant (collaterally sensitive to Drug A with factor gamma)
 *   R_AB(t) : Double-resistant mutant (arises via replication-coupled de novo mutation mu)
 */
export const DEFAULT_ODE_PARAMS = {
  r: 0.70,          // Basal growth rate (h^-1)
  K: 1e9,           // Carrying capacity (CFU/mL)
  cA: 0.08,         // Fitness cost of R_A
  cB: 0.08,         // Fitness cost of R_B
  cAB: 0.18,        // Combined fitness cost of R_AB
  delta0: 0.95,     // Baseline drug kill rate on sensitive cells (h^-1)
  rho: 0.12,        // Residual kill fraction on resistant strain under its resistant drug
  rhoAB: 0.10,      // Residual kill fraction on double-resistant R_AB
  gamma: 0.80,      // Collateral sensitivity amplification: k_CS = delta0 * (1 + gamma)
  log10Mu: -7.7,    // Mutation rate log10(mu) => ~2e-8 per division
  tau: 18,          // Switching period (hours)
  T: 192,           // Simulation horizon (hours = 8 days)
  S0: 1e7,          // Initial sensitive burden (CFU/mL)
  RA0: 200,         // Pre-existing A-resistant subpopulation (CFU/mL)
  RB0: 200,         // Pre-existing B-resistant subpopulation (CFU/mL)
  RAB0: 0           // Initial double-resistant subpopulation
};

export function simulateCollateralCycling(userParams = {}) {
  const p = { ...DEFAULT_ODE_PARAMS, ...userParams };
  const mu = Math.pow(10, p.log10Mu);
  const dt = 0.25; // RK4 integration step (hours), exact alignment at switches
  const extThresh = 1.0; // Finite-cell division threshold (1 CFU/mL)

  function runMode(mode) {
    let y = [p.S0, p.RA0, p.RB0, p.RAB0];
    const series = [];

    function drugState(t) {
      if (mode === 'monoA') return [1.0, 0.0];
      if (mode === 'monoB') return [0.0, 1.0];
      const idx = Math.floor(t / p.tau + 1e-12);
      return (idx % 2 === 0) ? [1.0, 0.0] : [0.0, 1.0];
    }

    function deriv(st, uA, uB) {
      const [S, RA, RB, RAB] = st;
      const vS = S >= extThresh ? S : 0;
      const vRA = RA >= extThresh ? RA : 0;
      const vRB = RB >= extThresh ? RB : 0;
      const vRAB = RAB >= extThresh ? RAB : 0;

      const N = Math.max(0, S) + Math.max(0, RA) + Math.max(0, RB) + Math.max(0, RAB);
      const L = Math.max(0, 1 - N / p.K);

      const gS = p.r * L;
      const gA = p.r * (1 - p.cA) * L;
      const gB = p.r * (1 - p.cB) * L;
      const gAB = p.r * (1 - p.cAB) * L;

      const kS = p.delta0 * (uA + uB);
      const kA = p.rho * p.delta0 * uA + p.delta0 * (1 + p.gamma) * uB;
      const kB = p.delta0 * (1 + p.gamma) * uA + p.rho * p.delta0 * uB;
      const kAB = p.rhoAB * p.delta0 * (uA + uB);

      const dS = (1 - 2 * mu) * gS * vS - kS * S;
      const dRA = mu * gS * vS + (1 - mu) * gA * vRA - kA * RA;
      const dRB = mu * gS * vS + (1 - mu) * gB * vRB - kB * RB;
      const dRAB = mu * gA * vRA + mu * gB * vRB + gAB * vRAB - kAB * RAB;
      return [dS, dRA, dRB, dRAB];
    }

    function pushPoint(t, st) {
      const [uA] = drugState(t);
      const S = Math.max(0, st[0]);
      const RA = Math.max(0, st[1]);
      const RB = Math.max(0, st[2]);
      const RAB = Math.max(0, st[3]);
      series.push({
        t,
        S, RA, RB, RAB,
        total: S + RA + RB + RAB,
        drug: uA > 0.5 ? 'A' : 'B'
      });
    }

    let t = 0;
    let nextRecord = 0;
    const recordStep = Math.max(0.5, p.T / 384);
    pushPoint(0, y);
    nextRecord = recordStep;

    let eradicationTime = null;

    while (t < p.T - 1e-12) {
      let h = Math.min(dt, p.T - t);
      if (mode === 'cycling') {
        const nextSw = (Math.floor(t / p.tau + 1e-12) + 1) * p.tau;
        if (nextSw - t > 1e-9 && nextSw - t < h) {
          h = nextSw - t;
        }
      }

      const [uA, uB] = drugState(t + 0.5 * h);
      const k1 = deriv(y, uA, uB);
      const y2 = [
        Math.max(0, y[0] + 0.5 * h * k1[0]),
        Math.max(0, y[1] + 0.5 * h * k1[1]),
        Math.max(0, y[2] + 0.5 * h * k1[2]),
        Math.max(0, y[3] + 0.5 * h * k1[3])
      ];
      const k2 = deriv(y2, uA, uB);
      const y3 = [
        Math.max(0, y[0] + 0.5 * h * k2[0]),
        Math.max(0, y[1] + 0.5 * h * k2[1]),
        Math.max(0, y[2] + 0.5 * h * k2[2]),
        Math.max(0, y[3] + 0.5 * h * k2[3])
      ];
      const k3 = deriv(y3, uA, uB);
      const y4 = [
        Math.max(0, y[0] + h * k3[0]),
        Math.max(0, y[1] + h * k3[1]),
        Math.max(0, y[2] + h * k3[2]),
        Math.max(0, y[3] + h * k3[3])
      ];
      const k4 = deriv(y4, uA, uB);

      y = [
        Math.max(0, y[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])),
        Math.max(0, y[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])),
        Math.max(0, y[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])),
        Math.max(0, y[3] + (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]))
      ];
      t += h;

      const totNow = y[0] + y[1] + y[2] + y[3];
      if (eradicationTime === null && totNow < extThresh) {
        eradicationTime = t;
      }

      if (t >= nextRecord - 1e-9 || t >= p.T - 1e-9) {
        pushPoint(t, y);
        nextRecord = t + recordStep;
      }
    }

    return { series, final: series[series.length - 1], eradicationTime };
  }

  const cycling = runMode('cycling');
  const monoA = runMode('monoA');

  // Exact analytical log-phase cycle-average exponent for single-resistant strains
  // lambda_bar = r*(1 - cA) - delta0*(1 + rho + gamma)/2
  const gammaCrit = (2 * p.r * (1 - p.cA)) / p.delta0 - (1 + p.rho);
  const lambdaBar = p.r * (1 - p.cA) - 0.5 * p.delta0 * (1 + p.rho + p.gamma);

  // Ecological outcome verdict for Cycling
  const end = cycling.final;
  let verdict = 'CYCLING_PERSISTENCE';
  if (end.total < 1.0) {
    verdict = 'ERADICATION';
  } else if (end.RAB >= 1e3 && end.RAB > 0.5 * end.total) {
    verdict = 'DOUBLE_RESISTANT_ESCAPE';
  } else if (end.total < 1e4) {
    verdict = 'SUPPRESSED';
  }

  return {
    params: { ...p, mu },
    cycling,
    monoA,
    gammaCrit,
    lambdaBar,
    verdict
  };
}

/**
 * Build complete structured JSON audit export for the 32-genotype landscape & 120-path accessibility
 */
export function buildAuditJSON(state, analysis, odeResult) {
  return {
    application: 'DirençHarita',
    author: 'Sefa Yılmaz (@sefayilmaz-bio)',
    exportedAt: new Date().toISOString(),
    disclaimer: 'Research & educational mechanistic simulator. Presets are parametric mechanistic models, not raw experimental Table S1 assays. Not for clinical diagnosis or treatment.',
    verifiedReferences: [
      { pmid: '16601193', citation: 'Weinreich et al., Science 2006;312(5770):111-114' },
      { pmid: '24068739', citation: 'Imamovic & Sommer, Sci Transl Med 2013;5(204):204ra132' }
    ],
    landscapeConfig: {
      presetId: state.presetId,
      isCustomEdited: state.isCustomEdited,
      fixationMode: state.fixationMode
    },
    summaryMetrics: {
      totalGenotypes: 32,
      totalShortestPaths: 120,
      accessibleShortestPaths: analysis.accessibleCount,
      accessibilityPercent: Number(((analysis.accessibleCount / 120) * 100).toFixed(2)),
      localPeakCount: analysis.peaks.length,
      globalPeak: toBits(analysis.globalPeak),
      localTrapPeaks: analysis.trapPeaks.map(toBits),
      globalAbsorptionProbSSWM: Number(analysis.globalAbsorptionProb.toFixed(6)),
      shannonEntropyBits: Number(analysis.entropy.toFixed(4)),
      effectivePathways: Number(analysis.effectivePaths.toFixed(3)),
      epistasis80Squares: analysis.epistasisCounts
    },
    genotypes32: analysis.genotypes.map(g => ({
      index: g.genotype,
      bits: g.bits,
      hammingDistance: g.hamming,
      mutatedLoci: g.loci,
      log2MIC: Number(g.log2Mic.toFixed(4)),
      MIC_ug_mL: Number(g.mic.toFixed(4)),
      isGlobalPeak: g.isGlobalPeak,
      isLocalTrapPeak: g.isLocalTrap,
      sswmVisitProbability: Number(g.visitProb.toFixed(6))
    })),
    sswmPeakAbsorption: analysis.peakAbsorption.map(p => ({
      bits: p.bits,
      hammingDistance: p.hamming,
      MIC_ug_mL: Number(p.mic.toFixed(4)),
      isGlobalPeak: p.isGlobal,
      absorptionProbability: Number(p.prob.toFixed(6))
    })),
    shortestPaths120Audit: analysis.shortestPaths.map((p, idx) => ({
      rank: idx + 1,
      accessible: p.accessible,
      mutationOrder: p.mutOrder.join(' -> '),
      genotypeSequence: p.bitsSeq,
      sswmProbability: Number(p.sswmProb.toFixed(6)),
      firstBottleneck: p.firstBottleneck
        ? `${toBits(p.firstBottleneck.from)}->${toBits(p.firstBottleneck.to)} (${p.firstBottleneck.locus}, dF=${p.firstBottleneck.deltaF.toFixed(3)})`
        : null
    })),
    epistasisSquares80: analysis.squares.map(s => ({
      lociPair: `${s.locusI}-${s.locusJ}`,
      background: s.background,
      corners: [s.bits00, s.bits10, s.bits01, s.bits11],
      epsilon: Number(s.eps.toFixed(5)),
      classification: s.type
    })),
    collateralCyclingSnapshot: odeResult ? {
      parameters: odeResult.params,
      gammaCritical: Number(odeResult.gammaCrit.toFixed(4)),
      cycleAverageExponent: Number(odeResult.lambdaBar.toFixed(4)),
      verdict: odeResult.verdict,
      monotherapyAFinalTotalCFU: Number(odeResult.monoA.final.total.toFixed(2)),
      cyclingFinalTotalCFU: Number(odeResult.cycling.final.total.toFixed(4))
    } : null
  };
}
