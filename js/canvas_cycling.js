// DirençHarita — Interactive High-DPI Collateral Sensitivity 2-Drug Cycling ODE Canvas
// © 2026 Sefa Yılmaz (@sefayilmaz-bio)

import { formatCfu } from './engine.js';

export class CyclingCanvas {
  constructor(canvas, i18n) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.i18n = i18n;

    this.odeResult = null;
    this.yScale = 'log'; // 'log' | 'linear'
    this.hoverIdx = null;

    this.width = 760;
    this.height = 440;
    this.dpr = 1;
    this.rafId = null;
    this.plotRect = { left: 66, top: 36, right: 20, bottom: 48, w: 674, h: 356 };

    this._bindEvents();
    this._setupResizeObserver();
  }

  _setupResizeObserver() {
    this.resizeObserver = new ResizeObserver(() => {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame(() => {
        this.rafId = null;
        this.resize();
        this.render();
      });
    });
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  _bindEvents() {
    this.canvas.addEventListener('mousemove', (evt) => {
      if (!this.odeResult) return;
      const rect = this.canvas.getBoundingClientRect();
      const mx = evt.clientX - rect.left;
      const my = evt.clientY - rect.top;
      const pr = this.plotRect;

      if (mx >= pr.left && mx <= pr.left + pr.w && my >= pr.top && my <= pr.top + pr.h) {
        const series = this.odeResult.cycling.series;
        const frac = (mx - pr.left) / pr.w;
        const targetT = frac * this.odeResult.params.T;
        let bestIdx = 0;
        let bestDiff = Infinity;
        for (let i = 0; i < series.length; i++) {
          const diff = Math.abs(series[i].t - targetT);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestIdx = i;
          }
        }
        if (bestIdx !== this.hoverIdx) {
          this.hoverIdx = bestIdx;
          this.render();
        }
      } else if (this.hoverIdx !== null) {
        this.hoverIdx = null;
        this.render();
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      if (this.hoverIdx !== null) {
        this.hoverIdx = null;
        this.render();
      }
    });
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width < 40) return;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = this.width < 520 ? 370 : 440;

    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    const left = this.width < 480 ? 54 : 68;
    const right = 20;
    const top = 34;
    const bottom = 46;
    this.plotRect = {
      left,
      top,
      right,
      bottom,
      w: Math.max(100, this.width - left - right),
      h: Math.max(100, this.height - top - bottom)
    };
  }

  setData(odeResult, yScale) {
    this.odeResult = odeResult;
    if (yScale) this.yScale = yScale;
    this.resize();
    this.render();
  }

  _mapX(tVal) {
    const T = this.odeResult.params.T;
    return this.plotRect.left + (tVal / T) * this.plotRect.w;
  }

  _mapY(cfu) {
    const pr = this.plotRect;
    const K = this.odeResult.params.K;
    if (this.yScale === 'linear') {
      const frac = Math.max(0, Math.min(1.05, cfu / K));
      return pr.top + pr.h * (1 - frac / 1.05);
    }
    // Log10 scale: [-0.5, 9.5]
    const minLog = -0.5;
    const maxLog = 9.5;
    const logVal = cfu > 1e-1 ? Math.log10(cfu) : minLog;
    const clamped = Math.max(minLog, Math.min(maxLog, logVal));
    return pr.top + pr.h * (1 - (clamped - minLog) / (maxLog - minLog));
  }

  render() {
    if (!this.odeResult) return;
    if (this.canvas.width === 0 || this.canvas.height === 0) this.resize();

    const ctx = this.ctx;
    const pr = this.plotRect;
    const t = (k) => this.i18n.t(k);
    const p = this.odeResult.params;
    const cyc = this.odeResult.cycling.series;
    const mono = this.odeResult.monoA.series;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Archival parchment fill
    ctx.fillStyle = '#FCFBF7';
    ctx.fillRect(0, 0, this.width, this.height);

    // 2. Shaded Alternating Drug Schedule Bands (Drug A = teal tint, Drug B = ochre tint)
    const numBands = Math.ceil(p.T / p.tau);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pr.left, pr.top, pr.w, pr.h);
    ctx.clip();

    for (let i = 0; i < numBands; i++) {
      const t0 = i * p.tau;
      const t1 = Math.min(p.T, (i + 1) * p.tau);
      const x0 = this._mapX(t0);
      const x1 = this._mapX(t1);
      const isA = i % 2 === 0;

      ctx.fillStyle = isA ? 'rgba(15, 118, 110, 0.075)' : 'rgba(180, 83, 9, 0.075)';
      ctx.fillRect(x0, pr.top, x1 - x0, pr.h);

      // Subtle vertical switch boundary hairline
      if (i > 0) {
        ctx.strokeStyle = 'rgba(120, 113, 102, 0.22)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(x0, pr.top);
        ctx.lineTo(x0, pr.top + pr.h);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();

    // Top band headers ('A' / 'B') — skip if bands are too narrow to avoid label collisions
    const bandPxW = (p.tau / p.T) * pr.w;
    ctx.save();
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelStep = bandPxW >= 20 ? 1 : Math.ceil(22 / Math.max(1, bandPxW));
    for (let i = 0; i < numBands; i += labelStep) {
      const t0 = i * p.tau;
      const t1 = Math.min(p.T, (i + 1) * p.tau);
      const xc = (this._mapX(t0) + this._mapX(t1)) * 0.5;
      if (xc < pr.left + 8 || xc > pr.left + pr.w - 8) continue;
      const isA = i % 2 === 0;
      const lbl = bandPxW >= 54 ? (isA ? t('c2DrugA') : t('c2DrugB')) : (isA ? 'A' : 'B');
      ctx.fillStyle = isA ? '#0F766E' : '#B45309';
      ctx.fillText(lbl, xc, pr.top - 12);
    }
    ctx.restore();

    // 3. Horizontal Gridlines & Y-Axis Ticks
    ctx.save();
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    if (this.yScale === 'log') {
      const ticks = [0, 2, 4, 6, 8, 9];
      for (const exp of ticks) {
        const y = this._mapY(Math.pow(10, exp));
        ctx.strokeStyle = exp === 0 ? 'rgba(194, 65, 12, 0.45)' : 'rgba(145, 136, 120, 0.22)';
        ctx.lineWidth = exp === 0 ? 1.2 : 1;
        ctx.setLineDash(exp === 0 ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(pr.left, y);
        ctx.lineTo(pr.left + pr.w, y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = exp === 0 ? '#C2410C' : '#57534A';
        ctx.fillText(`10^${exp}`, pr.left - 8, y);
      }

      // Eradication threshold inline badge at 10^0 = 1 CFU/mL
      const yExt = this._mapY(1);
      ctx.font = '600 9.5px "DM Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#C2410C';
      ctx.fillText(t('c2ExtLine'), pr.left + pr.w - 6, yExt - 8);
    } else {
      const pcts = [0, 25, 50, 75, 100];
      for (const pct of pcts) {
        const y = this._mapY((pct / 100) * p.K);
        ctx.strokeStyle = 'rgba(145, 136, 120, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pr.left, y);
        ctx.lineTo(pr.left + pr.w, y);
        ctx.stroke();

        ctx.fillStyle = '#57534A';
        ctx.fillText(`${pct}%`, pr.left - 8, y);
      }
    }
    ctx.restore();

    // 4. X-Axis Ticks
    ctx.save();
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#57534A';
    const xTickStep = p.T <= 96 ? 12 : p.T <= 192 ? 24 : 48;
    for (let tv = 0; tv <= p.T + 1e-6; tv += xTickStep) {
      const x = this._mapX(tv);
      ctx.strokeStyle = 'rgba(100, 95, 85, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, pr.top + pr.h);
      ctx.lineTo(x, pr.top + pr.h + 5);
      ctx.stroke();
      ctx.fillText(`${Math.round(tv)}`, x, pr.top + pr.h + 8);
    }
    ctx.restore();

    // Axis Titles
    ctx.save();
    ctx.font = '600 10.5px "DM Sans", sans-serif';
    ctx.fillStyle = '#3F3B33';
    ctx.textAlign = 'center';
    ctx.fillText(t('c2XTime'), pr.left + pr.w * 0.5, this.height - 14);

    ctx.translate(15, pr.top + pr.h * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(this.yScale === 'log' ? t('c2YLog') : t('c2YLin'), 0, 0);
    ctx.restore();

    // Plot Border
    ctx.strokeStyle = '#BDB4A3';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(pr.left, pr.top, pr.w, pr.h);

    // 5. Draw Curves inside Clipped Plot Area
    ctx.save();
    ctx.beginPath();
    ctx.rect(pr.left, pr.top, pr.w, pr.h);
    ctx.clip();

    const drawSeries = (arr, accessor, color, width, dash = []) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i < arr.length; i++) {
        const x = this._mapX(arr[i].t);
        const y = this._mapY(accessor(arr[i]));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    // Monotherapy A reference (dashed charcoal)
    drawSeries(mono, d => d.total, '#52525B', 2.0, [6, 4]);
    // Subpopulations under Cycling
    drawSeries(cyc, d => d.S, '#4D7C0F', 1.7);
    drawSeries(cyc, d => d.RA, '#0F766E', 2.1);
    drawSeries(cyc, d => d.RB, '#B45309', 2.1);
    drawSeries(cyc, d => d.RAB, '#C2410C', 2.6);
    // Cycling Total (crisp charcoal-olive envelope)
    drawSeries(cyc, d => d.total, '#1F2421', 2.5);

    ctx.restore();

    // 6. Interactive Hover Crosshair & Tooltip (time-aligned Mono A lookup)
    if (this.hoverIdx !== null && cyc[this.hoverIdx]) {
      const cPt = cyc[this.hoverIdx];
      let mPt = mono[0];
      let bestDt = Infinity;
      for (let i = 0; i < mono.length; i++) {
        const dt = Math.abs(mono[i].t - cPt.t);
        if (dt < bestDt) {
          bestDt = dt;
          mPt = mono[i];
        }
      }
      this._drawHover(ctx, cPt, mPt);
    }

    ctx.restore();
  }

  _drawHover(ctx, cPt, mPt) {
    const pr = this.plotRect;
    const t = (k) => this.i18n.t(k);
    const x = this._mapX(cPt.t);

    // Vertical hairline
    ctx.save();
    ctx.strokeStyle = 'rgba(31, 36, 33, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pr.top);
    ctx.lineTo(x, pr.top + pr.h);
    ctx.stroke();
    ctx.setLineDash([]);

    // Data point dots
    const pts = [
      { v: mPt.total, c: '#52525B' },
      { v: cPt.total, c: '#1F2421' },
      { v: cPt.S, c: '#4D7C0F' },
      { v: cPt.RA, c: '#0F766E' },
      { v: cPt.RB, c: '#B45309' },
      { v: cPt.RAB, c: '#C2410C' }
    ];
    for (const pt of pts) {
      const y = this._mapY(pt.v);
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = pt.c;
      ctx.fill();
      ctx.strokeStyle = '#FCFBF7';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Floating tactical tooltip
    const drugLbl = cPt.drug === 'A' ? t('c2DrugA') : t('c2DrugB');
    const rows = [
      { label: `t = ${cPt.t.toFixed(1)} ${t('c2TipHour')}  ·  ${t('c2TipActiveDrug')}: ${drugLbl}`, val: '', color: '#F6F3EC', bold: true },
      { label: t('c2SerMono'), val: `${formatCfu(mPt.total)} CFU/mL`, color: '#D4D4D8' },
      { label: t('c2SerCycleTot'), val: `${formatCfu(cPt.total)} CFU/mL`, color: '#FEF3C7' },
      { label: t('c2SerS'), val: formatCfu(cPt.S), color: '#BEF264' },
      { label: t('c2SerRA'), val: formatCfu(cPt.RA), color: '#5EEAD4' },
      { label: t('c2SerRB'), val: formatCfu(cPt.RB), color: '#FCD34D' },
      { label: t('c2SerRAB'), val: formatCfu(cPt.RAB), color: '#FB923C' }
    ];

    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    let maxW = 0;
    for (const r of rows) {
      const w = ctx.measureText(r.val ? `${r.label}:  ${r.val}` : r.label).width;
      if (w > maxW) maxW = w;
    }

    const pad = 10;
    const lineH = 15.5;
    const boxW = maxW + pad * 2 + 8;
    const boxH = rows.length * lineH + pad * 2 - 2;

    let bx = x + 14;
    if (bx + boxW > pr.left + pr.w - 4) bx = x - 14 - boxW;
    if (bx < pr.left + 4) bx = pr.left + 4;
    const by = pr.top + 10;

    ctx.shadowColor = 'rgba(31, 36, 33, 0.24)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#1F2421';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(bx, by, boxW, boxH, 6);
    } else {
      ctx.rect(bx, by, boxW, boxH);
    }
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.strokeStyle = cPt.drug === 'A' ? '#0F766E' : '#B45309';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textBaseline = 'top';
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const ry = by + pad + i * lineH;
      ctx.font = r.bold ? '700 10.5px "JetBrains Mono", monospace' : '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = r.color;
      if (!r.val) {
        ctx.textAlign = 'left';
        ctx.fillText(r.label, bx + pad, ry);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(r.label, bx + pad, ry);
        ctx.textAlign = 'right';
        ctx.fillText(r.val, bx + boxW - pad, ry);
      }
    }
    ctx.restore();
  }
}
