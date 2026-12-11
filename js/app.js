/**
 * app.js — Smart Agro Executive Presentation Controller
 * Pure read-only presentation layer driven by static JSON in data/ (managed in repo/backend).
 */

import { createGeo } from './geo.js';
import { MapRenderer } from './map-renderer.js';

const LENS_CAPTIONS = {
  overview: 'ภาพรวมการพัฒนาพื้นที่จากขอบนอกเข้าสู่ด้านใน (Perimeter-First) พร้อมกันพื้นที่ ~1 ไร่มุมถนนสีแดงสำหรับโรงเรือนและแปรรูป',
  water: 'มุมมองระบบน้ำ: ดักน้ำฝนไหลบ่าจากเนินถมสถานีอนามัย (+2 ม.) ระบายออกทางสาธารณะฝั่งซ้าย และใช้คลองไส้ไก่เก็บความชื้นรอบขอบแปลง',
  planting: 'มุมมองพื้นที่ปลูกและเลี้ยงวัว: เว้นพื้นที่ตรงกลางให้พี่ชายปล่อยวัวเดินเล็มหญ้าได้ตามปกติ 12 ปี โดยล้อมคอกไม้ไผ่กันเฉพาะแนวปลูกขอบแปลง',
  processing: 'มุมมองโซนแปรรูป & เส้นทางเข้าออก: เชื่อมจากทางหลวง 2091 เข้าสู่ถนนสีแดง 5.0 ม. และโซนกันพื้นที่ 1 ไร่สำหรับโรงเรือน ลานตาก และคาเฟ่'
};

const state = {
  tab: 'map',
  phase: 1,
  lens: 'overview',
  mapMode: 'clean', // 'clean' | 'vector' | 'deed'
  selectedId: null,
  selectedContext: null,
  kbCategory: 'all',
  kbQuery: '',
  kbArticleSlug: null,
  roiScenario: 'base'
};

let master = null;
let plan = null;
let biz = null;
let dossier = null;
let kb = null;
let kbBlog = null;
let geo = null;
let map = null;

async function init() {
  const [mRes, pRes, bRes, rRes, kRes, blogRes] = await Promise.all([
    fetch('data/site-master.json'),
    fetch('data/agro-plan.json'),
    fetch('data/business-plan.json'),
    fetch('data/research-dossier.json'),
    fetch('data/kb-showcase.json'),
    fetch('data/kb-blog.json')
  ]);
  master = await mRes.json();
  plan = await pRes.json();
  biz = await bRes.json();
  dossier = await rRes.json();
  kb = await kRes.json();
  kbBlog = await blogRes.json();

  geo = createGeo(master.calibration);
  map = new MapRenderer(document.getElementById('masterplan-svg'), master, geo, {
    onSelect: ctx => {
      state.selectedId = ctx.item.id;
      state.selectedContext = ctx;
      renderMap();
      renderDrawer();
    },
    onClearSelection: () => {
      state.selectedId = null;
      state.selectedContext = null;
      renderMap();
      renderDrawer();
    },
    onHoverCoord: (x, y) => {
      const g = geo.metersToGps(x, y);
      document.getElementById('map-gps-line').textContent = `พิกัดบนแผนที่: ${g.dms} (${g.lat.toFixed(5)}, ${g.lon.toFixed(5)})`;
    }
  });

  bindNavigation();
  bindMapControls();
  renderMap();
  renderRoadmapTab();
  renderProductsTab();
  renderBusinessTab();
  renderResearchTab();
  initKbBlogTab();
  syncRouteFromHash();
  window.addEventListener('hashchange', syncRouteFromHash);
}

// ==================== NAVIGATION ====================
function switchTab(tabId) {
  state.tab = tabId;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.view-section').forEach(s => s.classList.toggle('active', s.id === `tab-${tabId}`));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bindNavigation() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      if (target === 'kb' && state.tab === 'kb' && state.kbArticleSlug) {
        closeKbArticle();
        return;
      }
      switchTab(target);
      if (target === 'kb') {
        if (!state.kbArticleSlug) history.replaceState(null, '', '#kb');
      } else if (location.hash.startsWith('#kb')) {
        history.replaceState(null, '', `#${target}`);
      }
    });
  });
}

// ==================== TAB 1: MAP SHOWCASE ====================
function bindMapControls() {
  const phaseContainer = document.getElementById('phase-selector');
  phaseContainer.innerHTML = '';
  plan.phases.forEach(p => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `seg-btn ${state.phase === p.id ? 'active' : ''}`;
    btn.dataset.phase = p.id;
    btn.textContent = p.label;
    btn.addEventListener('click', () => {
      state.phase = p.id;
      document.querySelectorAll('#phase-selector .seg-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.phase) === state.phase));
      renderMap();
    });
    phaseContainer.appendChild(btn);
  });

  document.querySelectorAll('#lens-selector .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.lens = btn.dataset.lens;
      document.querySelectorAll('#lens-selector .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.lens === state.lens));
      renderMap();
    });
  });

  document.querySelectorAll('.mode-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.mapMode = btn.dataset.mode;
      document.querySelectorAll('.mode-pill').forEach(b => b.classList.toggle('active', b.dataset.mode === state.mapMode));
      renderMap();
    });
  });

  document.getElementById('btn-zoom-in').addEventListener('click', () => map.zoom(0.8));
  document.getElementById('btn-zoom-out').addEventListener('click', () => map.zoom(1.25));
  document.getElementById('btn-zoom-reset').addEventListener('click', () => map.resetView());
}

function renderMap() {
  map.render(state, plan);
  const ph = plan.phases.find(p => p.id === state.phase) || plan.phases[0];
  document.getElementById('caption-title').textContent = ph.title;
  document.getElementById('caption-body').textContent = state.lens === 'overview' ? ph.summary : LENS_CAPTIONS[state.lens];
}

function renderDrawer() {
  const drawer = document.getElementById('story-drawer');
  const ctx = state.selectedContext;
  if (!ctx) {
    drawer.classList.add('is-hidden');
    return;
  }

  let badge = 'ข้อมูลพื้นที่';
  let title = '';
  let desc = '';
  let specs = [];
  let gmapsUrl = null;
  let zoomCoords = null;

  if (ctx.kind === 'pin') {
    const p = ctx.item;
    const g = geo.metersToGps(p.coord[0], p.coord[1]);
    badge = `หลักหมุดโฉนด ${p.id}`;
    title = p.role;
    desc = `จุดอ้างอิงแนวเขตโฉนดเลขที่ 31678 (แปลง 114) ระยะถึงหมุดถัดไป ${ctx.nextPin.id} ประมาณ ${ctx.edgeLen.toFixed(1)} เมตร`;
    specs = [
      ['พิกัด GPS', g.dms],
      ['ระยะด้านถัดไป', `${ctx.edgeLen.toFixed(1)} เมตร`]
    ];
    gmapsUrl = `https://www.google.com/maps?q=${g.lat.toFixed(6)},${g.lon.toFixed(6)}`;
    zoomCoords = [p.coord];
  } else if (ctx.kind === 'nativeTree') {
    const t = ctx.item;
    const g = geo.metersToGps(t.coord[0], t.coord[1]);
    badge = 'ต้นไม้ใหญ่เดิมในพื้นที่';
    title = t.name;
    desc = 'เก็บรักษาต้นไม้ใหญ่ดั้งเดิมทั้ง 7 ต้นตามแนวคันนาไว้ทั้งหมด เพื่อให้ร่มเงาเริ่มต้นและช่วยรักษาความชื้นในดิน';
    specs = [['รัศมีทรงพุ่มประมาณ', `${t.radius} เมตร`]];
    gmapsUrl = `https://www.google.com/maps?q=${g.lat.toFixed(6)},${g.lon.toFixed(6)}`;
    zoomCoords = [t.coord];
  } else {
    const item = ctx.item;
    const isFeature = ctx.kind === 'feature';
    badge = isFeature ? (plan.domains[item.domain]?.label || 'แผนพัฒนา') : 'พื้นที่รอบแปลง';
    title = item.name;
    desc = item.notes || '';

    if (item.geometry === 'polygon' && item.coords) {
      const area = geo.polygonArea(item.coords);
      const [cx, cy] = geo.centroid(item.coords);
      const g = geo.metersToGps(cx, cy);
      specs.push(['ขนาดพื้นที่ประมาณ', `${geo.sqmToThaiRai(area)} (${Math.round(area).toLocaleString()} ตร.ม.)`]);
      gmapsUrl = `https://www.google.com/maps?q=${g.lat.toFixed(6)},${g.lon.toFixed(6)}`;
      zoomCoords = item.coords;
    } else if (item.geometry === 'polyline' && item.coords) {
      specs.push(['ความยาวแนว', `${geo.polylineLength(item.coords).toFixed(1)} เมตร`]);
      zoomCoords = item.coords;
    } else if (item.geometry === 'point' && item.coord) {
      const g = geo.metersToGps(item.coord[0], item.coord[1]);
      gmapsUrl = `https://www.google.com/maps?q=${g.lat.toFixed(6)},${g.lon.toFixed(6)}`;
      zoomCoords = [item.coord];
    } else if (item.geometry === 'tree-row' && item.start && item.end) {
      specs.push(['จำนวนจุดปลูก', `${(item.count || 1) * (item.rows || 1)} จุด`]);
      zoomCoords = [item.start, item.end];
    }

    if (item.phase) specs.push(['ช่วงเวลาดำเนินการ', item.phase === 15 ? 'ปีที่ 12–15 (ก่อนเกษียณ)' : `ปีที่ ${item.phase}`]);
    if (item.specs) {
      const labels = {
        species: 'สายพันธุ์', spacing: 'ระยะปลูก', budget: 'งบประมาณ',
        protection: 'การป้องกัน', depth: 'ความลึก', flow: 'ทิศทางน้ำ',
        area: 'พื้นที่กันไว้', usage: 'การใช้ประโยชน์', products: 'การแปรรูป'
      };
      for (const [k, v] of Object.entries(item.specs)) {
        if (labels[k]) specs.push([labels[k], v]);
      }
    }
  }

  drawer.innerHTML = `
    <div class="drawer-head">
      <div>
        <span class="tag-pill">${badge}</span>
        <div class="drawer-title">${title}</div>
      </div>
      <button type="button" class="drawer-close" id="btn-close-drawer" aria-label="ปิดรายละเอียด">✕</button>
    </div>
    <p class="drawer-desc">${desc}</p>
    ${specs.length ? `<ul class="spec-list">${specs.map(([k, v]) => `<li><span class="k">${k}</span><span class="v tabular">${v}</span></li>`).join('')}</ul>` : ''}
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">
      ${zoomCoords ? '<button type="button" class="btn-link" id="btn-drawer-zoom">ขยายดูจุดนี้</button>' : ''}
      ${gmapsUrl ? `<a class="btn-link" href="${gmapsUrl}" target="_blank" rel="noopener">เปิดใน Google Maps ↗</a>` : ''}
    </div>
  `;
  drawer.classList.remove('is-hidden');

  document.getElementById('btn-close-drawer').addEventListener('click', () => {
    state.selectedId = null;
    state.selectedContext = null;
    renderMap();
    renderDrawer();
  });
  if (zoomCoords) {
    document.getElementById('btn-drawer-zoom').addEventListener('click', () => map.zoomToCoords(zoomCoords));
  }
}

// ==================== TAB 2: ROADMAP & BUDGET ====================
function renderRoadmapTab() {
  const timeline = document.getElementById('phase-timeline');
  timeline.innerHTML = plan.phases.map(p => `
    <article class="phase-card ${p.id === 15 ? 'highlight' : ''}">
      <div class="yr">${p.label}</div>
      <h3>${p.short}</h3>
      <p>${p.summary}</p>
      <div class="foot">
        <span>${p.budget ? 'งบ ' + p.budget.toLocaleString() + ' บ.' : 'ลงทุนเฟสเกษียณ'}</span>
        <span style="color:var(--primary)">${p.brotherBurden}</span>
      </div>
    </article>
  `).join('');

  const totalBudget = plan.budgetItems.reduce((s, b) => s + b.amount, 0);
  const barsEl = document.getElementById('budget-bars');
  const starterPhaseIds = [...new Set(plan.budgetItems.map(b => b.phase))];
  barsEl.innerHTML = starterPhaseIds.map(pid => {
    const ph = plan.phases.find(p => p.id === pid);
    const sum = plan.budgetItems.filter(b => b.phase === pid).reduce((s, x) => s + x.amount, 0);
    const pct = Math.round((sum / totalBudget) * 100);
    return `
      <div class="budget-row">
        <div class="budget-head"><span>${ph ? `${ph.label} — ${ph.short}` : `ปีที่ ${pid}`}</span><span class="tabular">${sum.toLocaleString()} บาท (${pct}%)</span></div>
        <div class="bar-bg"><div class="bar-val" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');

  const tbody = document.getElementById('budget-table-body');
  tbody.innerHTML = plan.budgetItems.map(it => `
    <tr>
      <td class="tabular" style="white-space:nowrap;font-weight:600;color:var(--primary)">ปี ${it.phase} • ${it.trip}</td>
      <td>${it.item}</td>
      <td class="tabular" style="text-align:right;font-weight:700;white-space:nowrap">${it.amount.toLocaleString()} บ.</td>
    </tr>
  `).join('');

  const master15 = biz.masterBudget15Yr || [];
  const total15 = master15.reduce((s, r) => s + r.amount, 0);
  document.getElementById('master-budget-15yr-body').innerHTML = master15.map(r => `
    <tr>
      <td style="white-space:nowrap;font-weight:600;color:var(--primary)">${r.phase}</td>
      <td><strong>${r.category}</strong></td>
      <td style="font-size:0.82rem;color:var(--fg-muted)">${r.basis}</td>
      <td class="tabular" style="text-align:right;font-weight:700;white-space:nowrap">${r.amount.toLocaleString()} บ.</td>
    </tr>
  `).join('') + `
    <tr style="background:var(--primary-soft)">
      <td colspan="3"><strong>รวมกรอบงบประมาณทั้งโครงการ 15 ปี (ตั้งสมมติฐานรายได้ปีที่ 1–15 = 0 บาท)</strong></td>
      <td class="tabular" style="text-align:right;font-weight:700;color:var(--primary)">${total15.toLocaleString()} บาท</td>
    </tr>
  `;

  document.getElementById('brother-guide-grid').innerHTML = plan.brotherChecks.map(b => `
    <div class="info-item">
      <h4>${b.title}</h4>
      <p><strong>สังเกต:</strong> ${b.watch}</p>
      <div class="meta">แนวทาง: ${b.action}</div>
    </div>
  `).join('');

  document.getElementById('trip-playbook-list').innerHTML = (kb.tripPlaybook || []).map((yr, idx) => `
    <details class="deep-card" ${idx === 0 ? 'open' : ''}>
      <summary>
        <span>${yr.year}</span>
        <span class="tag-pill tabular">${yr.budget}</span>
      </summary>
      <div class="deep-card-body">
        <div class="trip-grid">
          ${yr.trips.map(tr => `
            <div class="trip-box">
              <h4><span>${tr.when}</span><span class="tabular" style="color:var(--accent)">${tr.cost}</span></h4>
              <ul>${tr.tasks.map(t => `<li>${t}</li>`).join('')}</ul>
            </div>
          `).join('')}
        </div>
      </div>
    </details>
  `).join('');
}

// ==================== TAB 3: PRODUCTS & SPECIES ====================
function renderProductsTab() {
  document.getElementById('processing-cards').innerHTML = biz.processingLine.map(pr => `
    <div class="info-item">
      <h4>${pr.name}</h4>
      <p>${pr.ingredients}</p>
      <div class="meta">${pr.margin}</div>
    </div>
  `).join('');

  document.getElementById('hub-layout-grid').innerHTML = (biz.hubLayout1Rai || []).map(h => `
    <div class="info-item">
      <h4>${h.zone}</h4>
      <p>${h.detail}</p>
      <div class="meta tabular">พื้นที่ประมาณ ${h.area}</div>
    </div>
  `).join('');

  document.getElementById('crop-playbooks-list').innerHTML = (kb.cropPlaybooks || []).map((cp, idx) => `
    <details class="deep-card" ${idx < 3 ? 'open' : ''}>
      <summary>
        <span>${cp.name}</span>
        <span class="tag-pill">${cp.phase}</span>
      </summary>
      <div class="deep-card-body">
        <dl class="deep-kv">
          <dt>ผลผลิต &amp; มูลค่า</dt><dd>${cp.yield}</dd>
          <dt>การปลูก &amp; การดูแล</dt><dd>${cp.cultivation}</dd>
          <dt>การแปรรูป</dt><dd>${cp.processing}</dd>
          <dt>แหล่งความรู้ / ข้อควรระวัง</dt><dd>${cp.partner}</dd>
        </dl>
      </div>
    </details>
  `).join('');

  document.getElementById('zerowaste-body').innerHTML = (kb.zeroWasteLoop || []).map(z => `
    <tr>
      <td><strong>${z.input}</strong></td>
      <td>${z.process}</td>
      <td style="color:var(--primary);font-weight:600">${z.output}</td>
    </tr>
  `).join('');

  document.getElementById('machines-body').innerHTML = (kb.chocolateMachines || []).map(m => `
    <tr>
      <td><strong>${m.model}</strong></td>
      <td>${m.capacity}</td>
      <td class="tabular" style="white-space:nowrap">${m.power}</td>
      <td class="tabular" style="font-weight:700;color:var(--primary);white-space:nowrap">${m.price}</td>
      <td style="font-size:0.82rem;color:var(--fg-muted)">${m.note}</td>
    </tr>
  `).join('');

  const tbody = document.getElementById('species-body');
  tbody.innerHTML = '';
  plan.speciesCatalog.forEach(sp => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${sp.name}</strong></td>
      <td class="tabular" style="white-space:nowrap">ปีที่ ${sp.phase}</td>
      <td>${sp.qty}</td>
      <td>${sp.spacing}</td>
      <td>${sp.zone}</td>
      <td>${sp.role}</td>
      <td><button type="button" class="btn-link">ดูบนแผนผัง</button></td>
    `;
    tr.querySelector('button').addEventListener('click', () => {
      const f = plan.features.find(x => x.id === sp.featureId);
      if (f) {
        state.phase = Math.max(state.phase, f.phase);
        state.lens = 'planting';
        state.selectedId = f.id;
        state.selectedContext = { kind: 'feature', item: f };
        document.querySelectorAll('#phase-selector .seg-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.phase) === state.phase));
        document.querySelectorAll('#lens-selector .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.lens === state.lens));
        switchTab('map');
        renderMap();
        renderDrawer();
      }
    });
    tbody.appendChild(tr);
  });
}

// ==================== TAB 4: BUSINESS PLAN & REVENUE FORECAST ====================
function renderBusinessTab() {
  document.getElementById('biz-kpis').innerHTML = biz.highlights.map(h => `
    <div class="kpi-tile">
      <div class="label">${h.label}</div>
      <div class="val tabular">${h.value}</div>
      <div class="sub">${h.sub}</div>
    </div>
  `).join('');

  renderCashflowChart();
  renderRoiSection();

  document.getElementById('revenue-streams-body').innerHTML = (biz.breakEvenScenarios || []).map(r => `
    <tr>
      <td><strong>${r.product}</strong></td>
      <td class="tabular" style="white-space:nowrap">${r.marketPriceRef}</td>
      <td>${r.estGrossMargin}</td>
      <td style="font-weight:700;color:var(--primary)">${r.volumeToCover8kMonth}</td>
      <td style="font-size:0.82rem;color:var(--fg-muted)">${r.realityNote}</td>
    </tr>
  `).join('');

  document.getElementById('marketing-grid').innerHTML = biz.marketingStrategy.map(m => `
    <div class="info-item">
      <h4>${m.channel}</h4>
      <p>${m.detail}</p>
    </div>
  `).join('');

  document.getElementById('accounting-grid').innerHTML = biz.accountingRules.map(a => `
    <div class="info-item">
      <h4>${a.topic}</h4>
      <p>${a.detail}</p>
    </div>
  `).join('');

  document.getElementById('premium-skus-body').innerHTML = (kb.premiumSkus || []).map(s => `
    <tr>
      <td><strong>${s.sku}</strong></td>
      <td class="tabular" style="font-weight:700;color:var(--primary);white-space:nowrap">${s.valuePerKg}</td>
      <td style="white-space:nowrap">${s.shelfLife}</td>
      <td>${s.logistics}</td>
      <td style="font-size:0.82rem;color:var(--fg-muted)">${s.target}</td>
    </tr>
  `).join('');

  document.getElementById('cert-infra-grid').innerHTML = (kb.certAndInfraRules || []).map(c => `
    <div class="info-item">
      <h4>${c.topic}</h4>
      <p>${c.detail}</p>
    </div>
  `).join('');

  document.getElementById('risk-matrix-body').innerHTML = (biz.riskMatrix || []).map(r => `
    <tr>
      <td><strong>${r.risk}</strong></td>
      <td style="white-space:nowrap"><span class="tag-pill ${r.impact === 'สูง' ? 'amber' : ''}">${r.impact}</span></td>
      <td>${r.mitigation}</td>
    </tr>
  `).join('');

  document.getElementById('tech-roadmap-list').innerHTML = (biz.smartTechRoadmap || []).map(t => `
    <div class="info-item">
      <h4>${t.phase} — ${t.mode}</h4>
      <p>${t.detail}</p>
    </div>
  `).join('');

  document.getElementById('legal-tax-list').innerHTML = (biz.legalAndTax || []).map(l => `
    <div class="info-item">
      <h4>${l.topic}</h4>
      <p>${l.detail}</p>
    </div>
  `).join('');

  document.getElementById('biz-disclaimer').textContent = biz.disclaimer;
}

// ==================== TAB 5: RESEARCH & EXPANSION ====================
function renderResearchTab() {
  document.getElementById('research-macro-grid').innerHTML = (dossier.macroThesis || []).map(m => `
    <div class="info-item">
      <span class="tag-pill">${m.outlook}</span>
      <h4>${m.crop}</h4>
      <p>${m.globalFact}</p>
      <div class="meta">กลยุทธ์ของเรา: ${m.implication}</div>
    </div>
  `).join('');

  document.getElementById('research-agronomy-grid').innerHTML = (dossier.agronomyFindings || []).map(a => `
    <div class="info-item" style="${a.tone === 'warn' ? 'background:var(--danger-soft);border-color:#fecaca' : ''}">
      <span class="tag-pill ${a.tone === 'warn' ? 'amber' : ''}">${a.verdict}</span>
      <h4 style="${a.tone === 'warn' ? 'color:var(--danger)' : ''}">${a.crop}</h4>
      <p>${a.detail}</p>
      <div class="meta">คำแนะนำ: ${a.recommendation}</div>
    </div>
  `).join('');

  document.getElementById('research-expansion-body').innerHTML = (dossier.expansionPlan || []).map(e => `
    <tr>
      <td><strong>${e.parcel}</strong></td>
      <td><span class="tag-pill">${e.role}</span></td>
      <td style="white-space:nowrap">${e.timeline}</td>
      <td>${e.strategy}</td>
    </tr>
  `).join('');

  document.getElementById('research-consult-body').innerHTML = (dossier.consultPartners || []).map(c => `
    <tr>
      <td><strong>${c.org}</strong></td>
      <td style="color:var(--fg-muted)">${c.unit}</td>
      <td>${c.services}</td>
    </tr>
  `).join('');
}

function renderCashflowChart() {
  const data = biz.cashflowTimeline;
  const W = 800, H = 315;
  const pad = { top: 42, right: 64, bottom: 56, left: 62 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const maxVal = 400000;
  const maxCum = 1000000;

  const yPos = v => pad.top + plotH - (v / maxVal) * plotH;
  const yCum = v => pad.top + plotH - (v / maxCum) * plotH;
  const groupW = plotW / data.length;

  let gridSvg = '';
  for (let v = 0; v <= 400000; v += 100000) {
    const y = yPos(v);
    gridSvg += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="#e4e1d8" stroke-dasharray="3 3" />`;
    gridSvg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#57534e">${v === 0 ? '0' : (v / 1000) + 'k'}</text>`;
  }
  for (let c = 0; c <= 1000000; c += 250000) {
    const y = yCum(c);
    gridSvg += `<text x="${W - pad.right + 8}" y="${y + 4}" text-anchor="start" font-size="10.5" fill="#b91c1c">${c === 0 ? '0' : (c / 1000) + 'k'}</text>`;
  }

  let barsSvg = '';
  let cum = 0;
  const cumPoints = [];
  data.forEach((d, i) => {
    const cx = pad.left + i * groupW + groupW / 2;
    const bw = 24;
    const capexH = (d.capex / maxVal) * plotH;
    const opexH = (d.opex / maxVal) * plotH;
    cum += d.capex + d.opex;
    const topBarY = Math.min(d.capex > 0 ? yPos(d.capex) : pad.top + plotH, d.opex > 0 ? yPos(d.opex) : pad.top + plotH);
    cumPoints.push({ x: cx, y: yCum(cum), val: cum, topBarY });

    // Capex bar (forest green)
    if (d.capex > 0) {
      barsSvg += `<rect x="${cx - bw - 3}" y="${yPos(d.capex)}" width="${bw}" height="${Math.max(3, capexH)}" rx="4" fill="#1b4332" />`;
      barsSvg += `<text x="${cx - bw / 2 - 3}" y="${yPos(d.capex) - 6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1b4332">${Math.round(d.capex / 1000)}k</text>`;
    }

    // Opex / R&D Burn bar (warm ochre)
    if (d.opex > 0) {
      barsSvg += `<rect x="${cx + 3}" y="${yPos(d.opex)}" width="${bw}" height="${Math.max(3, opexH)}" rx="4" fill="#b45309" opacity="0.88" />`;
      barsSvg += `<text x="${cx + bw / 2 + 3}" y="${yPos(d.opex) - 6}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#92400e">${Math.round(d.opex / 1000)}k</text>`;
    }

    // Labels
    barsSvg += `<text x="${cx}" y="${H - 30}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1c1917">${d.period}</text>`;
    barsSvg += `<text x="${cx}" y="${H - 14}" text-anchor="middle" font-size="10.5" fill="#57534e">${d.yearsBE}</text>`;
  });

  const linePath = cumPoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const dotsSvg = cumPoints.map(p => {
    // Avoid collision with bar labels by placing red badge cleanly above dot (or higher if close to bar top)
    let labelY = p.y - 11;
    if (Math.abs(labelY - (p.topBarY - 6)) < 16) {
      labelY = Math.min(labelY, p.topBarY - 22);
    }
    labelY = Math.max(pad.top + 8, labelY);
    return `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="#b91c1c" stroke="#fff" stroke-width="1.5" />
      <rect x="${(p.x - 24).toFixed(1)}" y="${(labelY - 10).toFixed(1)}" width="48" height="14" rx="4" fill="#fef2f2" stroke="#fecaca" stroke-width="0.8" />
      <text x="${p.x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#b91c1c">${Math.round(p.val / 1000)}k</text>
    `;
  }).join('');

  document.getElementById('cashflow-chart').innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="กราฟงบลงทุน Capex ค่าดูแล/R&D Burn และยอดใช้จ่ายสะสม 15 ปี">
      ${gridSvg}
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${W - pad.right}" y2="${pad.top + plotH}" stroke="#a8a29e" />
      ${barsSvg}
      <path d="${linePath}" fill="none" stroke="#b91c1c" stroke-width="2.2" stroke-dasharray="5 3" />
      ${dotsSvg}
      <g transform="translate(${pad.left}, 14)">
        <rect x="0" y="-6" width="11" height="11" rx="2" fill="#1b4332" />
        <text x="16" y="4" font-size="11.5" fill="#57534e">งบลงทุนโครงสร้าง (Capex)</text>
        <rect x="180" y="-6" width="11" height="11" rx="2" fill="#b45309" opacity="0.88" />
        <text x="196" y="4" font-size="11.5" fill="#57534e">ค่าดูแล &amp; งบเผา R&amp;D (Opex/Burn)</text>
        <line x1="400" y1="0" x2="424" y2="0" stroke="#b91c1c" stroke-width="2.2" stroke-dasharray="5 3" />
        <text x="430" y="4" font-size="11.5" fill="#b91c1c">ยอดใช้จ่ายสะสม (แกนขวา 0–1M)</text>
      </g>
    </svg>
  `;
}

function renderRoiSection() {
  const scenarios = biz.roiScenarios || [];
  if (scenarios.length === 0) return;

  const tabsEl = document.getElementById('roi-scenario-tabs');
  tabsEl.innerHTML = scenarios.map(sc => `
    <button type="button" class="roi-tab-btn ${state.roiScenario === sc.id ? 'active' : ''}" data-sc="${sc.id}">${sc.label}</button>
  `).join('');

  tabsEl.querySelectorAll('.roi-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.roiScenario = btn.dataset.sc;
      tabsEl.querySelectorAll('.roi-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.sc === state.roiScenario));
      drawRoiChart();
    });
  });

  drawRoiChart();
}

function drawRoiChart() {
  const scenarios = biz.roiScenarios || [];
  const sc = scenarios.find(s => s.id === state.roiScenario) || scenarios[0];
  if (!sc) return;

  const pts = sc.points;
  const W = 800, H = 310;
  const pad = { top: 38, right: 28, bottom: 44, left: 72 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const minY = -1000000;
  const maxY = 600000;
  const yScale = v => pad.top + ((maxY - v) / (maxY - minY)) * plotH;
  const yZero = yScale(0);
  const stepX = plotW / (pts.length - 1);

  let gridSvg = '';
  for (let v = -1000000; v <= 600000; v += 200000) {
    const y = yScale(v);
    const isZero = v === 0;
    gridSvg += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${isZero ? '#1c1917' : '#e4e1d8'}" stroke-width="${isZero ? 1.4 : 1}" ${isZero ? '' : 'stroke-dasharray="3 3"'} />`;
    gridSvg += `<text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" font-weight="${isZero ? '700' : '400'}" fill="${isZero ? '#1c1917' : '#57534e'}">${v === 0 ? '0 (คุ้มทุน)' : (v / 1000) + 'k'}</text>`;
  }

  let revBarsSvg = '';
  const lineCoords = pts.map((p, idx) => {
    const x = pad.left + idx * stepX;
    const y = yScale(p.cumNet);
    if (p.rev > 0) {
      const topRev = yScale(p.rev);
      const hRev = yZero - topRev;
      revBarsSvg += `<rect x="${(x - 11).toFixed(1)}" y="${topRev.toFixed(1)}" width="22" height="${Math.max(2, hRev).toFixed(1)}" rx="3" fill="#10b981" opacity="0.32" />`;
      revBarsSvg += `<text x="${x.toFixed(1)}" y="${(topRev - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#047857">+${Math.round(p.rev / 1000)}k</text>`;
    }
    return { x, y, p };
  });

  // Area under/over 0 for J-curve
  const pathD = lineCoords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');

  const dotsAndLabels = lineCoords.map((c, i) => {
    const isPos = c.p.cumNet >= 0;
    const color = isPos ? '#1b4332' : '#b91c1c';
    const showVal = i === 0 || i === 3 || i === 5 || i === pts.length - 1 || (i > 5 && i % 2 === 1);
    const lblY = isPos ? c.y - 10 : c.y + 16;
    return `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.2" fill="${color}" stroke="#fff" stroke-width="1.5" />
      ${showVal ? `<text x="${c.x.toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="${color}">${c.p.cumNet >= 0 ? '+' : ''}${Math.round(c.p.cumNet / 1000)}k</text>` : ''}
      <text x="${c.x.toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="11" font-weight="600" fill="#1c1917">${c.p.yr}</text>
    `;
  }).join('');

  document.getElementById('roi-chart').innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="กราฟเส้น ROI และกระแสเงินสดสุทธิสะสม 20 ปี">
      ${gridSvg}
      ${revBarsSvg}
      <path d="${pathD}" fill="none" stroke="#1b4332" stroke-width="2.5" />
      ${dotsAndLabels}
      <g transform="translate(${pad.left}, 14)">
        <rect x="0" y="-6" width="12" height="11" rx="2" fill="#10b981" opacity="0.45" />
        <text x="18" y="4" font-size="11.5" fill="#57534e">รายได้คาดการณ์ต่อปี (เริ่มมีจริงหลังปี 13–15)</text>
        <line x1="275" y1="0" x2="300" y2="0" stroke="#1b4332" stroke-width="2.5" />
        <text x="306" y="4" font-size="11.5" fill="#1c1917">กระแสเงินสดสุทธิสะสม (J-Curve: แดง=ยังไม่คืนทุน, เขียว=คืนทุนแล้ว)</text>
      </g>
    </svg>
  `;

  document.getElementById('roi-summary-kpis').innerHTML = `
    <div class="roi-kpi-box"><div class="k">จุดติดลบเงินสดสูงสุด (Max Cash Out)</div><div class="v neg tabular">${sc.maxCashOut}</div></div>
    <div class="roi-kpi-box"><div class="k">ระยะเวลาคืนทุนเงินสด (Payback)</div><div class="v tabular">${sc.paybackYear}</div></div>
    <div class="roi-kpi-box"><div class="k">กระแสเงินสดสุทธิหลังสูตรนิ่ง</div><div class="v pos tabular">${sc.steadyNetPerYr}</div></div>
  `;

  document.getElementById('roi-scenario-note').textContent = sc.summary;
}

// ==================== TAB 6: KNOWLEDGE BASE BLOG ====================
function initKbBlogTab() {
  if (!kbBlog) return;

  const searchInput = document.getElementById('kb-search-input');
  searchInput.addEventListener('input', e => {
    state.kbQuery = e.target.value.trim().toLowerCase();
    renderKbArticleGrid();
  });

  document.getElementById('kb-back-btn').addEventListener('click', () => {
    closeKbArticle();
  });

  renderKbCategoryPills();
  renderKbArticleGrid();
}

function renderKbCategoryPills() {
  const container = document.getElementById('kb-category-pills');
  const counts = { all: kbBlog.articles.length };
  kbBlog.articles.forEach(a => {
    counts[a.category] = (counts[a.category] || 0) + 1;
  });

  container.innerHTML = kbBlog.categories.map(cat => `
    <button type="button" class="kb-pill ${state.kbCategory === cat.id ? 'active' : ''}" data-cat="${cat.id}">
      ${cat.label} (${counts[cat.id] || 0})
    </button>
  `).join('');

  container.querySelectorAll('.kb-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.kbCategory = btn.dataset.cat;
      container.querySelectorAll('.kb-pill').forEach(b => b.classList.toggle('active', b.dataset.cat === state.kbCategory));
      renderKbArticleGrid();
    });
  });
}

function getFilteredKbArticles() {
  return kbBlog.articles.filter(a => {
    if (state.kbCategory !== 'all' && a.category !== state.kbCategory) return false;
    if (!state.kbQuery) return true;
    const haystack = `${a.title} ${a.summary} ${a.categoryLabel} ${(a.tags || []).join(' ')}`.toLowerCase();
    return haystack.includes(state.kbQuery) || a.html.toLowerCase().includes(state.kbQuery);
  });
}

function renderKbArticleGrid() {
  const list = getFilteredKbArticles();
  const countEl = document.getElementById('kb-result-count');
  countEl.textContent = `แสดง ${list.length} จาก ${kbBlog.articles.length} บทความ`;

  const grid = document.getElementById('kb-articles-grid');
  if (list.length === 0) {
    grid.innerHTML = `<div class="kb-empty">ไม่พบบทความที่ตรงกับคำค้น "${state.kbQuery}" ลองเปลี่ยนคำค้นหรือเลือกหมวดหมู่ "ทั้งหมด"</div>`;
    return;
  }

  grid.innerHTML = list.map(a => `
    <article class="kb-card ${a.featured ? 'is-featured' : ''}" data-slug="${a.slug}" tabindex="0" role="button" aria-label="อ่านบทความ ${a.title}">
      <div class="kb-card-top">
        <span class="kb-cat-badge" data-cat="${a.category}">${a.categoryLabel}</span>
        <span class="kb-read-time tabular">อ่าน ~${a.readMinutes} นาที</span>
      </div>
      <h2 class="kb-card-title">${a.title}</h2>
      <p class="kb-card-summary">${a.summary}</p>
      <div class="kb-card-tags">
        ${(a.tags || []).slice(0, 4).map(t => `<span class="kb-tag">#${t}</span>`).join('')}
      </div>
      <div class="kb-card-cta">
        <span>${a.readTag || 'อ่านฉบับเต็ม'}</span>
        <span>อ่านบทความ →</span>
      </div>
    </article>
  `).join('');

  grid.querySelectorAll('.kb-card').forEach(card => {
    const open = () => openKbArticle(card.dataset.slug, true);
    card.addEventListener('click', open);
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });
}

function openKbArticle(slug, updateHash = true) {
  const idx = kbBlog.articles.findIndex(a => a.slug === slug);
  if (idx === -1) return;
  const article = kbBlog.articles[idx];
  state.kbArticleSlug = slug;

  document.getElementById('kb-list-view').classList.add('is-hidden');
  document.getElementById('kb-reader-view').classList.remove('is-hidden');

  document.getElementById('kb-reader-meta-top').innerHTML = `
    <span class="kb-cat-badge" data-cat="${article.category}">${article.categoryLabel}</span>
    <span style="margin-left:10px">อ่าน ~${article.readMinutes} นาที</span>
  `;

  document.getElementById('kb-reader-header').innerHTML = `
    <span class="kb-eyebrow">${article.readTag || 'KNOWLEDGE BASE'}</span>
    <h1>${article.title}</h1>
    <p class="kb-article-lead">${article.summary}</p>
    <div class="kb-card-tags">
      ${(article.tags || []).map(t => `<span class="kb-tag">#${t}</span>`).join('')}
    </div>
  `;

  document.getElementById('kb-reader-body').innerHTML = article.html;

  const tocEl = document.getElementById('kb-reader-toc');
  const tocAside = tocEl.closest('.kb-toc-aside');
  if (article.toc && article.toc.length > 0) {
    tocAside.classList.remove('is-hidden');
    tocEl.innerHTML = article.toc.map(item => `
      <a class="kb-toc-link" href="#${item.id}" data-target="${item.id}">${item.text}</a>
    `).join('');
    tocEl.querySelectorAll('.kb-toc-link').forEach(link => {
      link.addEventListener('click', e => {
        e.preventDefault();
        const target = document.getElementById(link.dataset.target);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  } else {
    tocAside.classList.add('is-hidden');
  }

  const prev = kbBlog.articles[idx - 1];
  const next = kbBlog.articles[idx + 1];
  document.getElementById('kb-reader-nav').innerHTML = `
    ${prev ? `<button type="button" class="kb-nav-card prev" data-slug="${prev.slug}"><div class="kb-nav-dir">← บทความก่อนหน้า</div><div class="kb-nav-title">${prev.title}</div></button>` : '<div></div>'}
    ${next ? `<button type="button" class="kb-nav-card next" data-slug="${next.slug}"><div class="kb-nav-dir">บทความถัดไป →</div><div class="kb-nav-title">${next.title}</div></button>` : '<div></div>'}
  `;
  document.querySelectorAll('#kb-reader-nav .kb-nav-card').forEach(btn => {
    btn.addEventListener('click', () => openKbArticle(btn.dataset.slug, true));
  });

  if (updateHash) {
    history.pushState(null, '', `#kb/${slug}`);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closeKbArticle(updateHash = true) {
  state.kbArticleSlug = null;
  document.getElementById('kb-reader-view').classList.add('is-hidden');
  document.getElementById('kb-list-view').classList.remove('is-hidden');
  if (updateHash) {
    history.pushState(null, '', '#kb');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function syncRouteFromHash() {
  const hash = location.hash.replace(/^#/, '');
  if (!hash) return;
  if (hash === 'kb') {
    switchTab('kb');
    closeKbArticle(false);
  } else if (hash.startsWith('kb/')) {
    const slug = hash.slice(3);
    switchTab('kb');
    openKbArticle(slug, false);
  } else if (['map', 'roadmap', 'products', 'business', 'research'].includes(hash)) {
    switchTab(hash);
  }
}

init();
