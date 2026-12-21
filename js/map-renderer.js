/**
 * map-renderer.js — Executive Presentation Vector Map Renderer
 * Reads immutable site-master.json + dynamic agro-plan.json.
 * Supports multi-dimensional Story Lenses (overview, water, planting, processing) with clean visual focus.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

function ptsStr(coords) {
  return coords.map(p => `${p[0]},${p[1]}`).join(' ');
}

function lerpPt(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

// Which domains/master categories each Story Lens emphasizes
const LENS_CONFIG = {
  overview: {
    master: ['parcel', 'neighbor', 'water', 'building', 'hazard', 'road', 'nativeTrees'],
    domains: ['earthwork', 'water', 'boundary', 'planting', 'electrical', 'structure', 'zone']
  },
  water: {
    master: ['parcel', 'water', 'hazard', 'road'],
    domains: ['water', 'earthwork']
  },
  planting: {
    master: ['parcel', 'neighbor', 'water', 'nativeTrees'],
    domains: ['planting', 'zone', 'boundary']
  },
  processing: {
    master: ['parcel', 'road', 'hazard', 'building'],
    domains: ['structure', 'earthwork', 'electrical', 'water']
  }
};

export class MapRenderer {
  constructor(svgEl, master, geo, callbacks) {
    this.svg = svgEl;
    this.master = master;
    this.geo = geo;
    this.cb = callbacks;
    this.plotPoly = master.objects.find(o => o.id === 'plot-114').coords;

    const [vx, vy, vw, vh] = master.calibration.defaultViewBox;
    this.baseViewBox = { x: vx, y: vy, w: vw, h: vh };
    this.vb = { ...this.baseViewBox };

    this._initDefs();
    this._bindPanZoom();
  }

  _initDefs() {
    this.svg.innerHTML = '';
    const defs = el('defs');

    const patGrid = el('pattern', { id: 'cad-grid-10m', width: 10, height: 10, patternUnits: 'userSpaceOnUse' });
    patGrid.appendChild(el('path', { d: 'M 10 0 L 0 0 0 10', fill: 'none', stroke: '#e5e3dc', 'stroke-width': 0.28 }));
    defs.appendChild(patGrid);

    const patHazard = el('pattern', { id: 'hazard-hatch', width: 4.5, height: 4.5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    patHazard.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 4.5, stroke: '#b91c1c', 'stroke-width': 0.65, 'stroke-opacity': 0.32 }));
    defs.appendChild(patHazard);

    const mkArrow = (id, color) => {
      const m = el('marker', { id, viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 4.5, markerHeight: 4.5, orient: 'auto-start-reverse' });
      m.appendChild(el('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }));
      return m;
    };
    defs.appendChild(mkArrow('arrow-water', '#0284c7'));
    defs.appendChild(mkArrow('arrow-runoff', '#b91c1c'));

    const clip = el('clipPath', { id: 'canvas-clip' });
    clip.appendChild(el('rect', { x: 0, y: 0, width: this.master.calibration.canvasWidthM, height: this.master.calibration.canvasHeightM }));
    defs.appendChild(clip);

    this.svg.appendChild(defs);

    this.root = el('g', { id: 'map-root' });
    this.layers = {
      bg: el('g', { id: 'layer-bg' }),
      sat: el('g', { id: 'layer-sat' }),
      deed: el('g', { id: 'layer-deed', 'clip-path': 'url(#canvas-clip)' }),
      master: el('g', { id: 'layer-master' }),
      features: el('g', { id: 'layer-features' }),
      nativeTrees: el('g', { id: 'layer-native-trees' }),
      dims: el('g', { id: 'layer-dims' }),
      pins: el('g', { id: 'layer-pins' }),
      labels: el('g', { id: 'layer-labels' })
    };
    Object.values(this.layers).forEach(g => this.root.appendChild(g));
    this.svg.appendChild(this.root);

    this._renderStaticBase();
    this.applyViewBox();
  }

  _renderStaticBase() {
    const cal = this.master.calibration;
    this.layers.bg.appendChild(el('rect', { x: -40, y: -60, width: cal.canvasWidthM + 100, height: cal.canvasHeightM + 120, fill: '#f6f5f0' }));
    this.layers.bg.appendChild(el('rect', { x: -40, y: -60, width: cal.canvasWidthM + 100, height: cal.canvasHeightM + 120, fill: 'url(#cad-grid-10m)' }));

    const bm = cal.baseMaps;
    this.satCleanEl = el('image', {
      href: bm.clean.href, x: bm.clean.x, y: bm.clean.y,
      width: bm.clean.width, height: bm.clean.height,
      preserveAspectRatio: 'none', opacity: 0.88
    });
    this.layers.sat.appendChild(this.satCleanEl);

    this.deedImgEl = el('image', {
      href: bm.deedScan.href, x: 0, y: 0,
      width: bm.deedScan.width, height: bm.deedScan.height,
      transform: bm.deedScan.matrix, opacity: 0.50,
      style: 'pointer-events:none'
    });
    this.layers.deed.appendChild(this.deedImgEl);
  }

  render(state, plan) {
    const lens = LENS_CONFIG[state.lens] || LENS_CONFIG.overview;
    const isVectorOnly = state.mapMode === 'vector';
    const isDeedCompare = state.mapMode === 'deed';

    this.satCleanEl.classList.toggle('is-hidden', isVectorOnly);
    this.satCleanEl.setAttribute('opacity', isDeedCompare ? 0.82 : 0.88);
    this.layers.deed.classList.toggle('is-hidden', !isDeedCompare);

    // 1. Master Polygons
    this.layers.master.innerHTML = '';
    this.layers.labels.innerHTML = '';

    for (const obj of this.master.objects) {
      const isPlot115Combined = Boolean(state.combinePlots && obj.id === 'brother-plot-115');
      const isPondCombined = Boolean(state.combinePlots && obj.id === 'brother-pond');
      const emphasized = isPlot115Combined
        ? lens.master.includes('parcel')
        : lens.master.includes(obj.category);
      const isSelected = state.selectedId === obj.id;
      const g = el('g', {
        class: `map-obj ${isSelected ? 'is-selected' : ''}`,
        opacity: emphasized ? 1 : 0.22
      });
      const st = obj.style || {};

      if (obj.geometry === 'polygon') {
        const fill = obj.category === 'hazard'
          ? 'url(#hazard-hatch)'
          : (isPlot115Combined ? '#0f766e' : (st.fill || '#1b4332'));
        g.appendChild(el('polygon', {
          points: ptsStr(obj.coords),
          fill,
          'fill-opacity': obj.category === 'hazard'
            ? 1
            : (isVectorOnly ? Math.min(0.45, (st.fillOpacity ?? 0.2) + 0.12) : (isPlot115Combined ? 0.12 : (st.fillOpacity ?? 0.16))),
          stroke: isSelected
            ? '#b45309'
            : ((obj.id === 'plot-114' || isPlot115Combined) ? '#1b4332' : (st.stroke || '#475569')),
          'stroke-width': isSelected
            ? 2.2
            : ((obj.id === 'plot-114' || isPlot115Combined) ? 1.5 : (isPondCombined ? 1.4 : (st.strokeWidth || 0.9))),
          'stroke-dasharray': isPlot115Combined ? null : (st.dash || null)
        }));

        if (obj.category === 'hazard' && emphasized) {
          [[100, 134, 89, 131], [93, 156, 82, 153], [86, 178, 75, 175]].forEach(([x1, y1, x2, y2]) => {
            g.appendChild(el('line', { x1, y1, x2, y2, stroke: '#b91c1c', 'stroke-width': 0.95, 'marker-end': 'url(#arrow-runoff)' }));
          });
        }

        if (emphasized) {
          const [cx, cy] = this.geo.centroid(obj.coords);
          const shortLabels = {
            'brother-plot-115': isPlot115Combined ? 'แปลง 115 (รวมโครงการ ~8.5 ไร่)' : 'แปลงข้างเคียง (115)',
            'brother-pond': isPondCombined ? 'สระหลักโครงการ (~18×36 ม. ลึก 5 ม.)' : 'สระน้ำลึก 5 ม. (~18×36 ม.)',
            'brother-house': 'อาคารเดิม (แปลง 115)',
            'health-center-compound': 'สถานีอนามัยบ้านตาล (+2 ม.)',
            'highway-2091': 'ทล.2091'
          };
          if (shortLabels[obj.id]) {
            this.layers.labels.appendChild(el('text', {
              x: cx, y: isPlot115Combined ? cy - 26 : cy, 'text-anchor': 'middle', 'font-size': 3.1, 'font-weight': 700,
              fill: isVectorOnly ? '#1e293b' : '#ffffff',
              stroke: isVectorOnly ? '#ffffff' : '#0f172a',
              'stroke-width': 0.8, 'paint-order': 'stroke', style: 'pointer-events:none'
            }, shortLabels[obj.id]));
          }
        }
      } else if (obj.geometry === 'polyline') {
        g.appendChild(el('polyline', {
          points: ptsStr(obj.coords), fill: 'none',
          stroke: isSelected ? '#b45309' : (st.stroke || '#ec4899'),
          'stroke-width': isSelected ? 3.2 : (st.strokeWidth || 2.4),
          'stroke-dasharray': st.dash || null,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round'
        }));
      }

      g.addEventListener('click', e => {
        e.stopPropagation();
        this.cb.onSelect({ kind: 'master', item: obj });
      });
      this.layers.master.appendChild(g);
    }

    // 2. Dynamic Plan Features
    this.layers.features.innerHTML = '';
    for (const f of plan.features) {
      if (f.hidden) continue;
      if (f.combinedOnly && !state.combinePlots) continue;
      if (f.singleOnly && state.combinePlots) continue;
      if (f.phase > state.phase) continue;
      if (f.untilPhase && state.phase > f.untilPhase) continue;

      const emphasized = lens.domains.includes(f.domain);
      const isSelected = state.selectedId === f.id;
      const g = el('g', {
        class: `map-obj ${isSelected ? 'is-selected' : ''}`,
        opacity: emphasized ? 1 : 0.16
      });
      const st = f.style || {};

      if (f.geometry === 'polygon' && Array.isArray(f.coords)) {
        g.appendChild(el('polygon', {
          points: ptsStr(f.coords),
          fill: st.fill || '#1b4332',
          'fill-opacity': st.fillOpacity ?? 0.22,
          stroke: isSelected ? '#b45309' : (st.stroke || '#1b4332'),
          'stroke-width': isSelected ? 2.1 : (st.strokeWidth || 1.0),
          'stroke-dasharray': st.dash || null
        }));
        if (f.id === 'zone-processing-hub-1rai' && emphasized) {
          const [cx, cy] = this.geo.centroid(f.coords);
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy - 1.5, 'text-anchor': 'middle', 'font-size': 3.0, 'font-weight': 700,
            fill: '#ffffff', stroke: '#4c1d95', 'stroke-width': 0.8, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, 'โซนโรงเรือน / ตากเมล็ด / แปรรูป'));
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy + 2.6, 'text-anchor': 'middle', 'font-size': 2.6, 'font-weight': 700,
            fill: '#ede9fe', stroke: '#4c1d95', 'stroke-width': 0.65, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, '(กันพื้นที่ ~1.0 ไร่)'));
        }
        if (f.id === 'zone-cattle-pasture-north' && emphasized && state.lens === 'planting') {
          const [cx, cy] = this.geo.centroid(f.coords);
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy, 'text-anchor': 'middle', 'font-size': 3.2, 'font-weight': 700,
            fill: '#ecfccb', stroke: '#1a2e05', 'stroke-width': 0.8, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, 'ทุ่งหญ้าเปิดโล่ง (~10 ปี)'));
        }
        if (f.id === 'combined-upstream-hub-600sqm' && emphasized) {
          const [cx, cy] = this.geo.centroid(f.coords);
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy - 1.2, 'text-anchor': 'middle', 'font-size': 2.6, 'font-weight': 700,
            fill: '#ffffff', stroke: '#4c1d95', 'stroke-width': 0.75, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, 'โซนหมัก / ตาก / วานิลลา'));
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy + 2.3, 'text-anchor': 'middle', 'font-size': 2.2, 'font-weight': 700,
            fill: '#ede9fe', stroke: '#4c1d95', 'stroke-width': 0.6, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, '(~1.5 งาน • ลดจาก 1 ไร่)'));
        }
        if (f.id === 'combined-house-cafe-zone' && emphasized) {
          const [cx, cy] = this.geo.centroid(f.coords);
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy - 1.2, 'text-anchor': 'middle', 'font-size': 2.7, 'font-weight': 700,
            fill: '#ffffff', stroke: '#831843', 'stroke-width': 0.75, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, 'โซนบ้านพัก & คาเฟ่'));
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy + 2.3, 'text-anchor': 'middle', 'font-size': 2.2, 'font-weight': 700,
            fill: '#fce7f3', stroke: '#831843', 'stroke-width': 0.6, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, '(~2.1 งาน • ติด ทล.2091)'));
        }
        const badgeLabels = {
          'planA-livestock-veg-zone': ['ผัก + ปลา + ไก่/เป็ด', '(รายได้สั้น–กลาง)', '#78350f'],
          'combined-livestock-veg-pond': ['ผัก + ปลา + ไก่/เป็ด', '(ริมสระตรงข้ามบ้าน)', '#78350f'],
          'planA-hydro-dome': ['โดมผักไฮโดรฯ', '(+พื้นที่ขยาย)', '#164e63'],
          'combined-hydro-dome-115': ['โดมผักไฮโดรฯ & ส่วนขยาย', '(ข้างคาเฟ่ฝั่งอนามัย)', '#164e63'],
          'planA-poc-sandbox': ['โซนทดลอง POC', '(Agri-Tech Sandbox)', '#831843'],
          'combined-poc-sandbox-115': ['โซนทดลอง POC', '(Agri-Tech Sandbox)', '#831843']
        };
        if (badgeLabels[f.id] && emphasized) {
          const [cx, cy] = this.geo.centroid(f.coords);
          const [line1, line2, strokeCol] = badgeLabels[f.id];
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy - 1.0, 'text-anchor': 'middle', 'font-size': 2.45, 'font-weight': 700,
            fill: '#ffffff', stroke: strokeCol, 'stroke-width': 0.72, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, line1));
          this.layers.labels.appendChild(el('text', {
            x: cx, y: cy + 2.1, 'text-anchor': 'middle', 'font-size': 2.0, 'font-weight': 700,
            fill: '#f8fafc', stroke: strokeCol, 'stroke-width': 0.58, 'paint-order': 'stroke', style: 'pointer-events:none'
          }, line2));
        }
      } else if (f.geometry === 'polyline' && Array.isArray(f.coords)) {
        if (st.bermWidth) {
          g.appendChild(el('polyline', {
            points: ptsStr(f.coords), fill: 'none', stroke: '#d97706',
            'stroke-width': st.bermWidth, 'stroke-opacity': 0.30, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
          }));
        }
        g.appendChild(el('polyline', {
          points: ptsStr(f.coords), fill: 'none',
          stroke: isSelected ? '#b45309' : (st.stroke || '#0284c7'),
          'stroke-width': isSelected ? (st.strokeWidth || 2) + 1.0 : (st.strokeWidth || 2),
          'stroke-opacity': st.opacity ?? 0.92,
          'stroke-dasharray': st.dash || null,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round',
          'marker-end': st.arrowEnd ? 'url(#arrow-water)' : null
        }));
        if (st.centerline) {
          g.appendChild(el('polyline', {
            points: ptsStr(f.coords), fill: 'none', stroke: '#ffffff',
            'stroke-width': 0.42, 'stroke-dasharray': '3 2'
          }));
        }
      } else if (f.geometry === 'point' && Array.isArray(f.coord)) {
        const [x, y] = f.coord;
        const r = f.radius || 4.0;
        g.appendChild(el('circle', {
          cx: x, cy: y, r,
          fill: st.color || '#0284c7',
          stroke: isSelected ? '#b45309' : '#ffffff',
          'stroke-width': isSelected ? 1.5 : 0.8
        }));
        g.appendChild(el('circle', { cx: x, cy: y, r: r * 0.35, fill: '#ffffff' }));
      } else if (f.geometry === 'tree-row' && f.start && f.end) {
        const rows = f.rows || 1;
        const [ox, oy] = f.rowOffset || [0, 0];
        const count = Math.max(1, f.count || 1);
        let idx = 0;
        for (let r = 0; r < rows; r++) {
          for (let i = 0; i < count; i++) {
            const t = count === 1 ? 0.5 : i / (count - 1);
            const [bx, by] = lerpPt(f.start, f.end, t);
            const x = bx + r * ox;
            const y = by + r * oy;
            if (f.skipYRange && y > f.skipYRange[0] && y < f.skipYRange[1]) continue;
            const fill = (st.altColor && idx % 2 === 1) ? st.altColor : (st.color || '#15803d');
            g.appendChild(el('circle', {
              cx: x.toFixed(2), cy: y.toFixed(2), r: f.radius || 1.5,
              fill, stroke: isSelected ? '#b45309' : (st.stroke || '#ffffff'),
              'stroke-width': isSelected ? 0.9 : 0.35
            }));
            if (f.cattleGuardBox && state.phase < 15 && emphasized) {
              const s = f.cattleGuardBox;
              g.appendChild(el('rect', {
                x: (x - s / 2).toFixed(2), y: (y - s / 2).toFixed(2), width: s, height: s, rx: 0.7,
                fill: 'none', stroke: '#f59e0b', 'stroke-width': 0.65, 'stroke-dasharray': '1.2 0.7'
              }));
            }
            idx++;
          }
        }
      } else if (f.geometry === 'tree-grid') {
        const step = f.step || 4.8;
        const poly = Array.isArray(f.polygon) ? f.polygon : this.plotPoly;
        const isCustomPoly = Array.isArray(f.polygon);
        const bb = this.geo.bbox(poly);
        const padX = isCustomPoly ? 3 : 6;
        const padTop = isCustomPoly ? 4 : 12;
        const padBot = isCustomPoly ? 3 : 8;
        const inset = isCustomPoly ? 2.5 : 5;
        const activeHubId = state.combinePlots ? 'combined-upstream-hub-600sqm' : 'zone-processing-hub-1rai';
        const excludeIds = state.combinePlots
          ? [activeHubId, 'combined-livestock-veg-pond', 'combined-hydro-dome-115', 'combined-poc-sandbox-115']
          : [activeHubId, 'planA-livestock-veg-zone', 'planA-hydro-dome', 'planA-poc-sandbox'];
        const excludePolys = plan.features
          .filter(item => excludeIds.includes(item.id) && item.phase <= state.phase && Array.isArray(item.coords))
          .map(item => item.coords);

        for (let x = bb.minX + padX; x <= bb.maxX - padX; x += step) {
          for (let y = bb.minY + padTop; y <= bb.maxY - padBot; y += step) {
            if (f.excludeYRange && y > f.excludeYRange[0] && y < f.excludeYRange[1]) continue;
            if (f.excludePoint && !state.combinePlots) {
              const [ex, ey, er] = f.excludePoint;
              if (Math.hypot(x - ex, y - ey) < er) continue;
            }
            if (excludePolys.some(ep => this.geo.pointInPoly(x, y, ep))) continue;

            if (this.geo.pointInPoly(x, y, poly) &&
                this.geo.pointInPoly(x - inset, y, poly) &&
                this.geo.pointInPoly(x + inset, y, poly) &&
                this.geo.pointInPoly(x, y - inset, poly) &&
                this.geo.pointInPoly(x, y + inset, poly)) {
              g.appendChild(el('circle', {
                cx: x.toFixed(2), cy: y.toFixed(2), r: f.radius || 1.25,
                fill: st.color || '#78350f',
                stroke: isSelected ? '#b45309' : '#fef3c7',
                'stroke-width': 0.25
              }));
            }
          }
        }
      }

      g.addEventListener('click', e => {
        e.stopPropagation();
        this.cb.onSelect({ kind: 'feature', item: f });
      });
      this.layers.features.appendChild(g);
    }

    // 3. Native 7 Trees
    this.layers.nativeTrees.innerHTML = '';
    const treesEmph = lens.master.includes('nativeTrees');
    for (const t of this.master.nativeTrees) {
      const isSelected = state.selectedId === t.id;
      const g = el('g', { class: `map-obj ${isSelected ? 'is-selected' : ''}`, opacity: treesEmph ? 1 : 0.2 });
      g.appendChild(el('circle', {
        cx: t.coord[0], cy: t.coord[1], r: t.radius,
        fill: '#14532d', 'fill-opacity': 0.85,
        stroke: isSelected ? '#b45309' : '#dcfce7',
        'stroke-width': isSelected ? 1.2 : 0.55
      }));
      g.addEventListener('click', e => {
        e.stopPropagation();
        this.cb.onSelect({ kind: 'nativeTree', item: t });
      });
      this.layers.nativeTrees.appendChild(g);
    }

    // 4. Clean Survey Pins & Edge Lengths
    this.layers.pins.innerHTML = '';
    this.layers.dims.innerHTML = '';
    const pins = this.master.pins;
    pins.forEach((p, idx) => {
      const nxt = pins[(idx + 1) % pins.length];
      const len = Math.hypot(nxt.coord[0] - p.coord[0], nxt.coord[1] - p.coord[1]);
      const mid = lerpPt(p.coord, nxt.coord, 0.5);
      const ang = Math.atan2(nxt.coord[1] - p.coord[1], nxt.coord[0] - p.coord[0]) * 180 / Math.PI;
      const norm = (ang > 90 || ang < -90) ? ang + 180 : ang;

      this.layers.dims.appendChild(el('text', {
        x: mid[0], y: mid[1] - 1.6, 'text-anchor': 'middle',
        'font-size': 2.6, 'font-weight': 700,
        fill: isVectorOnly ? '#334155' : '#f8fafc',
        stroke: isVectorOnly ? '#ffffff' : '#0f172a',
        'stroke-width': 0.65, 'paint-order': 'stroke',
        transform: `rotate(${norm.toFixed(1)} ${mid[0].toFixed(1)} ${mid[1].toFixed(1)})`
      }, `${len.toFixed(0)} ม.`));

      const isSelected = state.selectedId === p.id;
      const g = el('g', { class: `map-obj ${isSelected ? 'is-selected' : ''}` });
      g.appendChild(el('circle', {
        cx: p.coord[0], cy: p.coord[1], r: isSelected ? 2.5 : 1.75,
        fill: isSelected ? '#b45309' : '#facc15',
        stroke: '#0f172a', 'stroke-width': 0.55
      }));
      g.addEventListener('click', e => {
        e.stopPropagation();
        this.cb.onSelect({ kind: 'pin', item: p, nextPin: nxt, edgeLen: len });
      });
      this.layers.pins.appendChild(g);
    });
  }

  zoomToCoords(coords) {
    const bb = this.geo.bbox(coords);
    const pad = Math.max(24, Math.max(bb.w, bb.h) * 0.45);
    const ratio = this.baseViewBox.h / this.baseViewBox.w;
    let w = Math.max(60, bb.w + pad * 2);
    let h = Math.max(60 * ratio, bb.h + pad * 2);
    if (h / w > ratio) w = h / ratio;
    else h = w * ratio;
    this.vb = { x: bb.minX + bb.w / 2 - w / 2, y: bb.minY + bb.h / 2 - h / 2, w, h };
    this.applyViewBox();
  }

  zoom(factor) {
    const nw = Math.min(310, Math.max(42, this.vb.w * factor));
    const nh = nw * (this.baseViewBox.h / this.baseViewBox.w);
    this.vb.x += (this.vb.w - nw) / 2;
    this.vb.y += (this.vb.h - nh) / 2;
    this.vb.w = nw;
    this.vb.h = nh;
    this.applyViewBox();
  }

  resetView() {
    this.vb = { ...this.baseViewBox };
    this.applyViewBox();
  }

  applyViewBox() {
    this.svg.setAttribute('viewBox', `${this.vb.x.toFixed(2)} ${this.vb.y.toFixed(2)} ${this.vb.w.toFixed(2)} ${this.vb.h.toFixed(2)}`);
  }

  _clientToSvg(clientX, clientY) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const res = pt.matrixTransform(this.svg.getScreenCTM().inverse());
    return [res.x, res.y];
  }

  _bindPanZoom() {
    let panning = false;
    let moved = false;
    let start = [0, 0];

    this.svg.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoom(e.deltaY > 0 ? 1.14 : 0.88);
    }, { passive: false });

    this.svg.addEventListener('pointerdown', e => {
      if (e.target.closest('.map-obj')) return;
      panning = true;
      moved = false;
      start = [e.clientX, e.clientY];
      this.svg.setPointerCapture(e.pointerId);
    });

    this.svg.addEventListener('pointermove', e => {
      const [sx, sy] = this._clientToSvg(e.clientX, e.clientY);
      this.cb.onHoverCoord(sx, sy);

      if (!panning) return;
      const rect = this.svg.getBoundingClientRect();
      const dx = (e.clientX - start[0]) * (this.vb.w / rect.width);
      const dy = (e.clientY - start[1]) * (this.vb.h / rect.height);
      if (Math.hypot(dx, dy) > 0.3) moved = true;
      this.vb.x -= dx;
      this.vb.y -= dy;
      start = [e.clientX, e.clientY];
      this.applyViewBox();
    });

    this.svg.addEventListener('pointerup', () => {
      if (panning && !moved) this.cb.onClearSelection();
      panning = false;
    });
  }
}
