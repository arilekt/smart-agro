/**
 * scripts/validate-data.mjs
 * Backend/CI validation script — verifies site-master.json, agro-plan.json, and business-plan.json
 * before deploying the presentation site to GitHub Pages.
 */

import fs from 'node:fs';

function readJson(path) {
  const raw = fs.readFileSync(path, 'utf8');
  return JSON.parse(raw);
}

const master = readJson('data/site-master.json');
const plan = readJson('data/agro-plan.json');
const biz = readJson('data/business-plan.json');
const research = readJson('data/research-dossier.json');
const kb = readJson('data/kb-showcase.json');
const kbBlog = readJson('data/kb-blog.json');

if (!Array.isArray(master.pins) || master.pins.length !== 7) {
  throw new Error(`Expected 7 survey pins in site-master.json, got ${master.pins?.length}`);
}
if (!master.objects?.some(o => o.id === 'plot-114')) {
  throw new Error('Missing plot-114 polygon in site-master.json');
}
if (!Array.isArray(plan.features) || plan.features.length === 0) {
  throw new Error('Missing features in agro-plan.json');
}
for (const f of plan.features) {
  if (!f.id || !f.name || !f.domain || !f.geometry) {
    throw new Error(`Invalid feature record: ${JSON.stringify(f)}`);
  }
  if (!plan.domains[f.domain]) {
    throw new Error(`Unknown domain "${f.domain}" on feature "${f.id}"`);
  }
}
if (!Array.isArray(biz.cashflowTimeline) || !Array.isArray(biz.breakEvenScenarios)) {
  throw new Error('Missing cashflowTimeline or breakEvenScenarios in business-plan.json');
}
if (!Array.isArray(kbBlog.articles) || kbBlog.articles.length === 0) {
  throw new Error('Missing articles in kb-blog.json');
}

console.log(
  `VALIDATE_OK | master_objects=${master.objects.length} pins=${master.pins.length} plan_features=${plan.features.length} breakeven_rows=${biz.breakEvenScenarios.length} kb_articles=${kbBlog.articles.length}`
);
