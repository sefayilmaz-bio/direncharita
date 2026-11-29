// DirençHarita — Interactive High-DPI 6-Layer 5-Locus Fitness Hypercube Canvas
// © 2026 Sefa Yılmaz (@sefayilmaz-bio)

import { formatMic, hammingWeight, mutatedLoci, toBits } from './engine.js';

/** Topographic elevation color scale (low MIC sage-parchment -> ochre -> deep vermilion) */
function fitnessColor(t) {
  const clamped = Math.max(0, Math.min(1, t));
  const stops = [
    [0.00, [226, 232, 213]], // pale sage parchment
    [0.32, [145, 179, 122]], // lichen olive
    [0.62, [217, 155, 56]],  // copper ochre
    [0.84, [214, 96, 42]],   // rust vermilion
    [1.00, [152, 38, 28]]    // deep crimson
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (clamped <= t1) {
      const u = (clamped - t0) / (t1 - t0 || 1);
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * u);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * u);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * u);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  return 'rgb(152, 38, 28)';
}

/** Draw crisp directional chevron arrow along a cubic Bezier at parameter t */
function drawBezierArrow(ctx, x0, y0, cx1, cy1, cx2, cy2, x1, y1, t, size, color) {
  const mt = 1 - t;
  const x = mt * mt * mt * x0 + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * x1;
  const y = mt * mt * mt * y0 + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * y1;
  const dx = 3 * mt * mt * (cx1 - x0) + 6 * mt * t * (cx2 - cx1) + 3 * t * t * (x1 - cx2);
  const dy = 3 * mt * mt * (cy1 - y0) + 6 * mt * t * (cy2 - cy1) + 3 * t * t * (y1 - cy2);
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.75, -size * 0.58);
  ctx.lineTo(-size * 0.42, 0);
  ctx.lineTo(-size * 0.75, size * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class HypercubeCanvas {
  constructor(canvas, i18n, { onSelectNode } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.i18n = i18n;
    this.onSelectNode = onSelectNode || (() => {});

    this.analysis = null;
    this.selectedNode = 0;
    this.hoveredNode = null;
    this.pinnedPath = null; // array of genotypes e.g. [0, 16, 20, ...]
    this.showDownhill = true;
    this.showLabels = true;

    this.nodes = []; // layout positions [{ g, x, y, r, layer, normF }]
    this.width = 760;
    this.height = 580;
    this.dpr = 1;
    this.rafId = null;

    // Pre-group genotypes by Hamming distance in clean descending bit order (minimizes crossings)
    this.layers = [[], [], [], [], [], []];
    for (let g = 0; g < 32; g++) {
      this.layers[hammingWeight(g)].push(g);
    }
    for (let d = 0; d <= 5; d++) {
      this.layers[d].sort((a, b) => b - a);
    }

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
    const getPos = (evt) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: evt.clientX - rect.left,
        y: evt.clientY - rect.top
      };
    };

    const hitTest = (mx, my) => {
      let best = null;
      let bestDist = Infinity;
      for (const n of this.nodes) {
        const dx = mx - n.x;
        const dy = my - n.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= Math.max(n.r + 7, 16) && dist < bestDist) {
          best = n.g;
          bestDist = dist;
        }
      }
      return best;
    };

    this.canvas.addEventListener('mousemove', (evt) => {
      const { x, y } = getPos(evt);
      const hit = hitTest(x, y);
      if (hit !== this.hoveredNode) {
        this.hoveredNode = hit;
        this.canvas.style.cursor = hit !== null ? 'pointer' : 'default';
        this.render();
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      if (this.hoveredNode !== null) {
        this.hoveredNode = null;
        this.canvas.style.cursor = 'default';
        this.render();
      }
    });

    this.canvas.addEventListener('click', (evt) => {
      const { x, y } = getPos(evt);
      const hit = hitTest(x, y);
      if (hit !== null) {
        this.selectedNode = hit;
        this.onSelectNode(hit);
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
    // Tall enough for 10 non-overlapping nodes in d=2, d=3
    this.height = this.width < 520 ? 500 : 590;

    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  setData(analysis, { selectedNode, pinnedPath, showDownhill, showLabels } = {}) {
    this.analysis = analysis;
    if (selectedNode !== undefined) this.selectedNode = selectedNode;
    if (pinnedPath !== undefined) this.pinnedPath = pinnedPath;
    if (showDownhill !== undefined) this.showDownhill = showDownhill;
    if (showLabels !== undefined) this.showLabels = showLabels;
    this.resize();
    this.render();
  }

  _computeLayout() {
    if (!this.analysis) return;
    const padX = this.width < 500 ? 34 : 58;
    const padTop = 44;
    const padBottom = 56;
    const plotW = this.width - padX * 2;
    const plotH = this.height - padTop - padBottom;

    const minF = this.analysis.minF;
    const spanF = Math.max(1e-6, this.analysis.maxF - minF);
    const minR = this.width < 500 ? 7 : 8.5;
    const maxR = this.width < 500 ? 12 : 14.5;

    this.nodes = new Array(32);
    for (let d = 0; d <= 5; d++) {
      const layerNodes = this.layers[d];
      const count = layerNodes.length;
      const x = padX + (d / 5) * plotW;

      for (let i = 0; i < count; i++) {
        const g = layerNodes[i];
        const y = count === 1
          ? padTop + plotH * 0.5
          : padTop + ((i + 0.5) / count) * plotH;
        const gData = this.analysis.genotypes[g];
        const normF = (gData.log2Mic - minF) / spanF;
        const r = minR + normF * (maxR - minR);
        this.nodes[g] = { g, x, y, r, layer: d, normF, data: gData };
      }
    }
  }

  render() {
    if (!this.analysis) return;
    if (this.canvas.width === 0 || this.canvas.height === 0) this.resize();
    this._computeLayout();

    const ctx = this.ctx;
    const t = (k) => this.i18n.t(k);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Archival Cartographic Background
    ctx.fillStyle = '#FCFBF7';
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle cartographic dot-grid texture
    ctx.fillStyle = 'rgba(130, 120, 102, 0.14)';
    const gridStep = 24;
    for (let gx = 16; gx < this.width; gx += gridStep) {
      for (let gy = 38; gy < this.height - 46; gy += gridStep) {
        ctx.fillRect(gx, gy, 1, 1);
      }
    }

    // 2. Vertical Hamming Layer Meridians & Header Labels
    const padX = this.width < 500 ? 34 : 58;
    const padTop = 44;
    const padBottom = 56;
    const plotW = this.width - padX * 2;

    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let d = 0; d <= 5; d++) {
      const lx = padX + (d / 5) * plotW;
      ctx.save();
      ctx.strokeStyle = 'rgba(154, 143, 124, 0.25)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(lx, padTop - 8);
      ctx.lineTo(lx, this.height - padBottom + 10);
      ctx.stroke();
      ctx.restore();

      const label = d === 0 ? t('c1LayerWT') : d === 5 ? t('c1LayerFinal') : `${t('c1LayerPrefix')}${d}`;
      ctx.fillStyle = d === 0 || d === 5 ? '#1F2421' : '#5E594E';
      ctx.fillText(label, lx, 20);
    }

    // Build lookup sets for pinned path & hovered node neighborhood
    const pinnedEdgeSet = new Set();
    const pinnedNodeSet = new Set();
    if (this.pinnedPath && this.pinnedPath.length > 1) {
      for (let i = 0; i < this.pinnedPath.length; i++) {
        pinnedNodeSet.add(this.pinnedPath[i]);
        if (i < this.pinnedPath.length - 1) {
          pinnedEdgeSet.add(`${this.pinnedPath[i]}->${this.pinnedPath[i + 1]}`);
        }
      }
    }

    const focusNode = this.hoveredNode !== null ? this.hoveredNode : null;
    const hasPinned = pinnedEdgeSet.size > 0;

    // Helper for cubic Bezier control points between two Hamming-adjacent nodes
    const edgeCoords = (a, b) => {
      const na = this.nodes[a];
      const nb = this.nodes[b];
      const dx = nb.x - na.x;
      const cx1 = na.x + dx * 0.44;
      const cy1 = na.y;
      const cx2 = nb.x - dx * 0.44;
      const cy2 = nb.y;
      return [na.x, na.y, cx1, cy1, cx2, cy2, nb.x, nb.y];
    };

    // 3. Draw Undirected Downhill/Valley Edges first (subtle dashed)
    if (this.showDownhill) {
      ctx.save();
      ctx.setLineDash([3, 4]);
      for (let g = 0; g < 32; g++) {
        for (let idx = 0; idx < 5; idx++) {
          const nb = g ^ (1 << (4 - idx));
          if (nb <= g) continue; // draw each undirected pair once
          const fg = this.analysis.genotypes[g].log2Mic;
          const fn = this.analysis.genotypes[nb].log2Mic;
          // If an edge is strictly downhill in the forward direction (nb > g, fn <= fg)
          // and has no forward uphill flow, draw valley guide
          const fwdUphill = fn > fg + 1e-9;
          const revUphill = fg > fn + 1e-9;
          if (!fwdUphill && !revUphill) {
            // Flat edge
            const [x0, y0, cx1, cy1, cx2, cy2, x1, y1] = edgeCoords(g, nb);
            ctx.strokeStyle = 'rgba(130, 122, 108, 0.24)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
            ctx.stroke();
          } else if (!fwdUphill) {
            // Downhill going forward (g -> nb), i.e., valley blocking forward mutation
            const isFocusEdge = focusNode === g || focusNode === nb;
            const [x0, y0, cx1, cy1, cx2, cy2, x1, y1] = edgeCoords(g, nb);
            ctx.strokeStyle = isFocusEdge
              ? 'rgba(194, 65, 12, 0.52)'
              : hasPinned ? 'rgba(130, 122, 108, 0.11)' : 'rgba(130, 122, 108, 0.20)';
            ctx.lineWidth = isFocusEdge ? 1.5 : 0.85;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // 4. Draw Uphill Directed SSWM Edges (f_to > f_from)
    for (let g = 0; g < 32; g++) {
      const ups = this.analysis.transitions[g];
      for (const edge of ups) {
        const to = edge.to;
        const flux = this.analysis.edgeFlux.get(`${g}->${to}`) || 0;
        const isReverse = hammingWeight(to) < hammingWeight(g);
        const isPinned = pinnedEdgeSet.has(`${g}->${to}`);
        const isFocus = focusNode === g || focusNode === to;

        // Skip reverse uphill edges unless they carry flux, are pinned, or hovered
        if (isReverse && flux < 1e-5 && !isPinned && !isFocus) continue;

        const [x0, y0, cx1, cy1, cx2, cy2, x1, y1] = edgeCoords(g, to);
        ctx.save();
        if (isPinned) {
          ctx.strokeStyle = '#0F766E';
          ctx.lineWidth = 3.8;
        } else if (isFocus) {
          ctx.strokeStyle = isReverse ? '#B45309' : '#2D5A27';
          ctx.lineWidth = 2.4 + 2.5 * Math.sqrt(flux);
        } else {
          const baseAlpha = hasPinned ? 0.14 : (0.18 + 0.78 * Math.min(1, Math.pow(flux, 0.42)));
          ctx.strokeStyle = isReverse
            ? `rgba(180, 83, 9, ${Math.min(0.85, baseAlpha + 0.15)})`
            : `rgba(45, 90, 39, ${baseAlpha})`;
          ctx.lineWidth = flux > 1e-5 ? (1.1 + 4.4 * Math.sqrt(flux)) : 0.9;
        }

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
        ctx.stroke();

        // Directional chevron on significant SSWM flow, focused, or pinned edges
        if (isPinned || isFocus || flux >= 0.025) {
          const arrowColor = isPinned ? '#0F766E' : isReverse ? '#B45309' : '#2D5A27';
          const arrowSize = isPinned ? 6.5 : isFocus ? 5.2 : (3.6 + 2.4 * Math.sqrt(flux));
          drawBezierArrow(ctx, x0, y0, cx1, cy1, cx2, cy2, x1, y1, 0.56, arrowSize, arrowColor);
        }
        ctx.restore();
      }
    }

    // 5. Draw 32 Genotype Nodes
    const showAllLabels = this.showLabels && this.width >= 440;
    for (let g = 0; g < 32; g++) {
      const n = this.nodes[g];
      const gd = n.data;
      const isSelected = g === this.selectedNode;
      const isHovered = g === this.hoveredNode;
      const isPinnedNode = pinnedNodeSet.has(g);

      ctx.save();

      // Peak halos
      if (gd.isGlobalPeak) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#2D5A27';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 8.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (gd.isLocalTrap) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#C2410C';
        ctx.lineWidth = 2.3;
        ctx.setLineDash([4, 2.5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Pinned path ring
      if (isPinnedNode) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#0F766E';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      // Selected crosshair ring
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 4.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#0F766E';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Hover glow
      if (isHovered) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 118, 110, 0.14)';
        ctx.fill();
      }

      // Main Node Circle
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = fitnessColor(n.normF);
      ctx.fill();

      ctx.strokeStyle = isSelected ? '#0F766E' : gd.isLocalTrap ? '#9A3412' : '#2C2A24';
      ctx.lineWidth = isSelected || isHovered ? 2.1 : 1.2;
      ctx.stroke();

      // Tiny inner white pip for WT '00000' or star dot for Global Peak
      if (g === 0) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#1F2421';
        ctx.fill();
      } else if (gd.isGlobalPeak) {
        ctx.fillStyle = '#FCFBF7';
        ctx.font = '700 10px "DM Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', n.x, n.y + 0.5);
      } else if (gd.isLocalTrap) {
        ctx.fillStyle = '#FCFBF7';
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', n.x, n.y + 0.5);
      }

      // Non-overlapping genotype binary label beneath node
      const mustLabel = isSelected || isHovered || isPinnedNode || gd.isPeak || g === 0 || g === 31;
      if (showAllLabels || mustLabel) {
        ctx.font = (mustLabel ? '700 ' : '500 ') + '9.5px "JetBrains Mono", monospace';
        const txt = gd.bits;
        const tw = ctx.measureText(txt).width;
        const ly = n.y + n.r + 9.5;

        // Crisp translucent parchment pill to prevent edge bleed-through
        ctx.fillStyle = isSelected ? 'rgba(15, 118, 110, 0.92)' : 'rgba(252, 251, 247, 0.88)';
        const px = n.x - tw / 2 - 3;
        const py = ly - 6;
        ctx.fillRect(px, py, tw + 6, 12);

        ctx.fillStyle = isSelected ? '#FCFBF7' : gd.isLocalTrap ? '#9A3412' : '#2A2823';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, n.x, ly);
      }

      ctx.restore();
    }

    // 6. Bottom Cartographic Colorbar Legend (log2(MIC) scale)
    this._drawColorbar(ctx);

    // 7. Interactive Hover Tooltip (non-clipping)
    if (this.hoveredNode !== null) {
      this._drawTooltip(ctx, this.nodes[this.hoveredNode]);
    }

    ctx.restore();
  }

  _drawColorbar(ctx) {
    const barW = Math.min(220, this.width - 140);
    const barH = 9;
    const x0 = Math.round((this.width - barW) / 2);
    const y0 = this.height - 26;

    const grad = ctx.createLinearGradient(x0, 0, x0 + barW, 0);
    grad.addColorStop(0.0, fitnessColor(0));
    grad.addColorStop(0.32, fitnessColor(0.32));
    grad.addColorStop(0.62, fitnessColor(0.62));
    grad.addColorStop(0.84, fitnessColor(0.84));
    grad.addColorStop(1.0, fitnessColor(1));

    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(x0, y0, barW, barH);
    ctx.strokeStyle = '#9A8F7C';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x0, y0, barW, barH);

    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#4A463D';
    ctx.textBaseline = 'middle';

    const minLabel = `${this.analysis.minF.toFixed(1)} (${formatMic(Math.pow(2, this.analysis.minF))})`;
    const maxLabel = `${this.analysis.maxF.toFixed(1)} (${formatMic(Math.pow(2, this.analysis.maxF))})`;

    ctx.textAlign = 'right';
    ctx.fillText(minLabel, x0 - 8, y0 + barH / 2);

    ctx.textAlign = 'left';
    ctx.fillText(maxLabel, x0 + barW + 8, y0 + barH / 2);

    ctx.textAlign = 'center';
    ctx.font = '600 9.5px "DM Sans", sans-serif';
    ctx.fillStyle = '#5E594E';
    ctx.fillText(`${this.i18n.t('c1ColorbarTitle')} [µg/mL]`, x0 + barW / 2, y0 - 8);
    ctx.restore();
  }

  _drawTooltip(ctx, node) {
    const t = (k) => this.i18n.t(k);
    const gd = node.data;
    const lociStr = gd.loci.length ? gd.loci.join('+') : t('lblWildType');
    const statusStr = gd.isGlobalPeak
      ? t('statusGlobalPeak')
      : gd.isLocalTrap
        ? t('statusLocalTrap')
        : gd.uphillCount > 0 ? t('statusUpSlope') : t('statusValley');

    const lines = [
      `${gd.bits}  [d=${gd.hamming} · ${lociStr}]`,
      `${t('c1TipMic')}: ${formatMic(gd.mic)} µg/mL   (${t('c1TipFitness')}: ${gd.log2Mic.toFixed(2)})`,
      `${t('c1TipVisit')}: ${(gd.visitProb * 100).toFixed(1)}%   ·   ${t('c1TipUpNeighbors')}: ${gd.uphillCount}/5`,
      `${statusStr} — ${t('c1TipClickEdit')}`
    ];

    ctx.save();
    ctx.font = '600 11px "JetBrains Mono", monospace';
    let maxW = 0;
    for (let i = 0; i < lines.length; i++) {
      ctx.font = i === 0
        ? '700 11.5px "JetBrains Mono", monospace'
        : i === 3
          ? '500 10.5px "DM Sans", sans-serif'
          : '500 10.5px "JetBrains Mono", monospace';
      maxW = Math.max(maxW, ctx.measureText(lines[i]).width);
    }

    const pad = 10;
    const lineH = 16;
    const boxW = maxW + pad * 2;
    const boxH = lines.length * lineH + pad * 2 - 2;

    let bx = node.x + node.r + 14;
    let by = node.y - boxH / 2;
    if (bx + boxW > this.width - 10) bx = node.x - node.r - 14 - boxW;
    if (bx < 8) bx = 8;
    if (by < 8) by = 8;
    if (by + boxH > this.height - 8) by = this.height - boxH - 8;

    // Shadowed dark olive tactical card
    ctx.shadowColor = 'rgba(31, 36, 33, 0.22)';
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

    ctx.strokeStyle = gd.isLocalTrap ? '#EA580C' : gd.isGlobalPeak ? '#65A30D' : '#4B554E';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (let i = 0; i < lines.length; i++) {
      if (i === 0) {
        ctx.font = '700 11.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#F6F3EC';
      } else if (i === 3) {
        ctx.font = '500 10.5px "DM Sans", sans-serif';
        ctx.fillStyle = gd.isLocalTrap ? '#FDBA74' : gd.isGlobalPeak ? '#BEF264' : '#99F6E4';
      } else {
        ctx.font = '500 10.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#D6D2C4';
      }
      ctx.fillText(lines[i], bx + pad, by + pad + i * lineH);
    }
    ctx.restore();
  }
}
