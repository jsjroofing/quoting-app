import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, walkLeakWizardToQuote, savedReports } from './helpers.mjs';

// Pins the money path. All expected figures are hand-computed from the
// documented formulas with the hardcoded default rates:
//   labour $400/hr, gutter-clean $230/hr, admin $127/day, harness $160/man/day
// Every test here loads the app offline (no prices.json), so those defaults
// are exactly what applies.

// ─────────────────────────────────────────────────────────────────
// Hours → days conversion (8 hrs = 1 day, rounds UP, minimum 1 day)
// ─────────────────────────────────────────────────────────────────

test('hoursToDays rounds up to whole days with a 1-day minimum', async () => {
  const window = await loadApp();
  assert.equal(window.hoursToDays(0), 1);
  assert.equal(window.hoursToDays(1), 1);
  assert.equal(window.hoursToDays(8), 1);
  assert.equal(window.hoursToDays(9), 2);
  assert.equal(window.hoursToDays(16), 2);
  assert.equal(window.hoursToDays(17), 3);
});

test('admin cost is flat per day; harness cost is per tradesman per day', async () => {
  const window = await loadApp();
  assert.equal(window.calcAdminCost(2), 127);       // 1 day
  assert.equal(window.calcAdminCost(9), 254);       // 2 days
  assert.equal(window.calcHarnessCost(2, 2), 320);  // 2 men × 1 day × $160
  assert.equal(window.calcHarnessCost(3, 9), 960);  // 3 men × 2 days × $160
});

// ─────────────────────────────────────────────────────────────────
// Leak repair quote pricing
// ─────────────────────────────────────────────────────────────────

test('leak quote: labour + admin + harness with default 2 men × 2 hours (no GST line — pinned behaviour)', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.generateReport();
  // 2×2×$400 = $1600 labour + $127 admin + $320 harness = $2047
  const quote = window.document.getElementById('quote-output').value;
  assert.match(quote, /Estimated total: \$2047\.00/);
});

test('leak quote: priced materials are marked up ÷ 0.3', async () => {
  const window = await loadApp();
  window.setItemPrice('Replace broken tiles', 30);
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.addQuoteItem(); // defaults to first repair item: "Replace broken tiles"
  window.document.getElementById('qi-qty-1').value = '2';
  window.generateReport();
  // materials 2 × $30 = $60 → ÷0.3 = $200; total 1600 + 200 + 127 + 320 = $2247
  const quote = window.document.getElementById('quote-output').value;
  assert.match(quote, /Estimated total: \$2247\.00/);
  // The admin breakdown records both raw and marked-up materials
  const breakdown = savedReports(window)[0].adminBreakdown;
  assert.match(breakdown, /Materials \(cost\): \$60\.00/);
  assert.match(breakdown, /Materials \(marked up ÷ 0\.3\): \$200\.00/);
});

test('leak quote: unpriced items contribute nothing to the total', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.addQuoteItem(); // "Replace broken tiles" — no price set anywhere
  window.generateReport();
  const quote = window.document.getElementById('quote-output').value;
  assert.match(quote, /Estimated total: \$2047\.00/);
  assert.doesNotMatch(savedReports(window)[0].adminBreakdown, /Materials/);
});

test('leak quote: a device labour-rate override is used', async () => {
  const window = await loadApp({ seedStorage: { jsj_labour_rate: '500' } });
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.generateReport();
  // 2×2×$500 = $2000 + $127 + $320 = $2447
  const quote = window.document.getElementById('quote-output').value;
  assert.match(quote, /Estimated total: \$2447\.00/);
});

test('leak quote: multi-day jobs multiply admin and harness by days', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.document.getElementById('labour-time').value = '2 days';
  window.generateReport();
  // 2 men × 16 hrs × $400 = $12800 + admin $127×2 + harness $160×2×2 = $13694
  const quote = window.document.getElementById('quote-output').value;
  assert.match(quote, /Estimated total: \$13694\.00/);
});

// ─────────────────────────────────────────────────────────────────
// Gutter clean / roof report quote pricing (GC rate + GST)
// ─────────────────────────────────────────────────────────────────

function walkGutterToGenerate(window, roof = 'Metal') {
  window.openSection('gutter-gc');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.setGCRoof(roof);
  window.setGCAccess('Single storey');
  window.gcGoSec(3);
  window.gcGoSec(4);
  window.generateGutterQuote();
}

test('gutter clean quote: labour × GC rate + GST + admin + harness', async () => {
  const window = await loadApp();
  walkGutterToGenerate(window);
  // 2×3×$230 = $1380 + GST $138 + admin $127 + harness $320 = $1965
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Estimated total: \$1965\.00 inc\. GST/);
});

test('roof report quote uses the same GC-rate formula', async () => {
  const window = await loadApp();
  window.openSection('gutter-rr');
  window.setGCRRRoof('Metal');
  window.setGCRRAccess('Single storey');
  window.gcGoSec('r2');
  window.generateRoofReportQuote();
  // Defaults 2 men × 3 hours: same arithmetic as above = $1965
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Estimated total: \$1965\.00 inc\. GST/);
});
