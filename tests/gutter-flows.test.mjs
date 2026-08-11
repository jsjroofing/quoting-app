import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, savedReports } from './helpers.mjs';

// The gutter clean quoting paths: scope text per screen type, the two-quote
// "fully screened — debris filled" option, the poor-roof inspection upsell,
// repairs found during the clean, and make-safe works.

function openGutterAtRoofStep(window, section = 'gutter-gc', screen = 'none') {
  window.openSection(section);
  window.setGCScreen(screen);
  window.gcGoSec(2);
  window.setGCRoof('Metal');
  window.setGCAccess('Single storey');
  return window;
}

// ─────────────────────────────────────────────────────────────────
// Scope text varies by leaf screen type
// ─────────────────────────────────────────────────────────────────

test('no leaf screen gets the full hand-pick scope', async () => {
  const window = await loadApp();
  openGutterAtRoofStep(window, 'gutter-gc', 'none');
  window.gcGoSec(3); window.gcGoSec(4);
  window.generateGutterQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Cleaned gutterlines \(hand picked\) & bagged all debris/);
  assert.match(quote, /Cleared down pipe nozzles with tongs/);
  assert.doesNotMatch(quote, /Debris cleared from top of leaf screen/);
});

test('fully screened gets the top-clean-only scope', async () => {
  const window = await loadApp();
  openGutterAtRoofStep(window, 'gutter-gc', 'full');
  window.gcGoSec(3); window.gcGoSec(4);
  window.generateGutterQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Debris cleared from top of leaf screen/);
  assert.doesNotMatch(quote, /hand picked/);
});

test('partly screened gets both hand-picking and screen-top clearing', async () => {
  const window = await loadApp();
  openGutterAtRoofStep(window, 'gutter-gc', 'partial');
  window.gcGoSec(3); window.gcGoSec(4);
  window.generateGutterQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /hand picked/);
  assert.match(quote, /Debris cleared from top of leaf screen/);
});

// ─────────────────────────────────────────────────────────────────
// "Fully screened — debris filled" produces two independently priced quotes
// ─────────────────────────────────────────────────────────────────

test('debris-filled screens generate two separately priced quote options', async () => {
  const window = await loadApp();
  openGutterAtRoofStep(window, 'gutter-gc', 'full-debris');
  window.gcGoSec(3);
  window.gcGoSec(4);
  window.generateGutterQuote();

  const q1 = window.document.getElementById('gutter-output').value;
  const q2 = window.document.getElementById('gutter-output-q2').value;
  assert.ok(!window.document.getElementById('gc-out-q2-section').classList.contains('hidden'), 'option 2 must be visible');
  assert.match(q1, /Option 1: Clear debris from top of screens only/);
  assert.match(q2, /Option 2: Flip leaf screens, clean gutters & reinstall screens/);
  assert.match(q2, /Leaf screens removed and set aside/);
  assert.match(q2, /Leaf screens reinstalled/);

  // Option 1 defaults to 3 hrs, option 2 to 4 hrs — so option 2 must cost more
  // Q1: 2×3×230 = 1380 +138 GST +127 admin +320 harness = 1965
  // Q2: 2×4×230 = 1840 +184 GST +127 admin +320 harness = 2471
  assert.match(q1, /Estimated total: \$1965\.00 inc\. GST/);
  assert.match(q2, /Estimated total: \$2471\.00 inc\. GST/);
});

test('non-debris screens hide the second quote', async () => {
  const window = await loadApp();
  openGutterAtRoofStep(window, 'gutter-gc', 'none');
  window.gcGoSec(3); window.gcGoSec(4);
  window.generateGutterQuote();
  assert.ok(window.document.getElementById('gc-out-q2-section').classList.contains('hidden'));
});

// ─────────────────────────────────────────────────────────────────
// Poor roof condition → roof inspection upsell at 35%
// ─────────────────────────────────────────────────────────────────

test('poor roof condition adds the inspection recommendation at 35% of the total', async () => {
  const window = await loadApp();
  openGutterAtRoofStep(window, 'gutter-gc', 'none');
  window.gcGoSec(3); window.gcGoSec(4);
  window.setGCPoorRoof(true);
  window.generateGutterQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /observed the roof to be in poor condition/);
  // 35% of $1965 = $687.75, GST $68.78
  assert.match(quote, /Optional roof inspection — \$687\.75 \+ GST \(\$68\.78\)/);
  // The upsell sits above the scheduling details, not after them
  assert.ok(quote.indexOf('Optional roof inspection') < quote.indexOf('── Scheduling Details ──'));
});

test('the poor-roof upsell is suppressed when a roof report is already quoted', async () => {
  const window = await loadApp();
  window.openSection('gutter-both');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.setGCRoof('Metal');
  window.setGCAccess('Single storey');
  window.gcGoSec(3);
  window.gcGoSec(4);
  // Entering step 4 in "both" mode must hide and force-off the upsell
  assert.ok(window.document.getElementById('gc-poor-condition-wrap').classList.contains('hidden'));
  window.generateGutterQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.doesNotMatch(quote, /Optional roof inspection/);
  assert.match(quote, /Scope of Works — Gutter Clean & Roof Report/);
  assert.match(quote, /Full roof inspection completed/);
});

// ─────────────────────────────────────────────────────────────────
// Repairs found during the clean — separate scope, urgent/preventative split
// ─────────────────────────────────────────────────────────────────

test('repairs found are appended as their own priced scope of works', async () => {
  const window = await loadApp();
  window.setItemPrice('Broken tiles', 12);
  window.openSection('gutter-gc');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.setGCRoof('Tile');            // tile roof → tile repair checklist
  window.setGCAccess('Single storey');
  window.gcGoSec(3); window.gcGoSec(4);
  window.setGCRepairsYN(true);
  window.riSetQty('gc-repairs', 'broken_tiles', 5);
  window.document.getElementById('gc-repairs-location').value = 'Block B';
  window.gcAdvanceFromFinishingUp();   // routes to step 4b
  window.generateGutterQuote();

  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Scope of Works — Repairs Found During Gutter Clean/);
  assert.match(quote, /Location: Block B/);
  assert.match(quote, /- Broken tiles x 5 tiles/);
  // repairs labour 2×2×230 = 920 + GST 92 + materials (5×12)/0.3=200 + admin 127 + harness 320 = 1659
  assert.match(quote, /Estimated total: \$1659\.00 inc\. GST/);
});

test('urgent repair items are split out from preventative ones', async () => {
  const window = await loadApp();
  window.openSection('gutter-gc');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.setGCRoof('Tile');
  window.setGCAccess('Single storey');
  window.gcGoSec(3); window.gcGoSec(4);
  window.setGCRepairsYN(true);
  window.riSetQty('gc-repairs', 'broken_tiles', 5);
  window.riSetQty('gc-repairs', 'valley_clips', 3);
  window.gcAdvanceFromFinishingUp();
  window.setGCRepairsUrgency(true);
  window.gcToggleRepairUrgent('broken_tiles', true);
  window.generateGutterQuote();

  const quote = window.document.getElementById('gutter-output').value;
  const urgentIdx = quote.indexOf('⚠ Priority Items — Urgent Attention Required');
  const preventIdx = quote.indexOf('Preventative Maintenance — Remaining Items');
  assert.ok(urgentIdx > -1 && preventIdx > urgentIdx, 'urgent block should come first');
  const urgentBlock = quote.slice(urgentIdx, preventIdx);
  assert.match(urgentBlock, /Broken tiles x 5/);
  assert.doesNotMatch(urgentBlock, /Valley clips/);
  assert.match(quote.slice(preventIdx), /Valley clips x 3/);
});

test('preventative-only repairs carry the hold-off timeframe', async () => {
  const window = await loadApp();
  window.openSection('gutter-gc');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.setGCRoof('Tile');
  window.setGCAccess('Single storey');
  window.gcGoSec(3); window.gcGoSec(4);
  window.setGCRepairsYN(true);
  window.riSetQty('gc-repairs', 'broken_tiles', 2);
  window.gcAdvanceFromFinishingUp();
  window.document.getElementById('gc-repairs-timeframe').value = '12 months';
  window.generateGutterQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Works classification: Preventative maintenance/);
  assert.match(quote, /addressed within approximately 12 months/);
});

// ─────────────────────────────────────────────────────────────────
// Make safe works completed
// ─────────────────────────────────────────────────────────────────

test('make safe works are documented and priced as their own section', async () => {
  const window = await loadApp();
  window.openSection('gutter-gc');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.setGCRoof('Metal');
  window.setGCAccess('Single storey');
  window.gcGoSec(3); window.gcGoSec(4);
  window.setGCMakeSafeYN(true);       // auto-adds one item row
  window.document.getElementById('gc-makesafe-notes').value = 'Tree fell on rear roof, 4 tiles flashed.';
  window.generateGutterQuote();

  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Make Safe Works Completed/);
  assert.match(quote, /Tree fell on rear roof, 4 tiles flashed\./);
  assert.match(quote, /Items used:/);
  // make safe labour 2×2×230 = 920 + GST 92 + admin 127 + harness 320 = 1459
  assert.match(quote, /Estimated total: \$1459\.00 inc\. GST/);
});

// ─────────────────────────────────────────────────────────────────
// Validation and saving
// ─────────────────────────────────────────────────────────────────

test('the roof/access step will not advance without both selections', async () => {
  const window = await loadApp();
  window.openSection('gutter-gc');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.gcGoSec(3);                                  // no roof, no access yet
  assert.ok(!window.document.getElementById('gc-sec-2').classList.contains('hidden'), 'should still be on the roof/access step');
  window.setGCRoof('Metal');
  window.gcGoSec(3);                                  // still no access
  assert.ok(!window.document.getElementById('gc-sec-2').classList.contains('hidden'));
  window.setGCAccess('Single storey');
  window.gcGoSec(3);
  assert.ok(window.document.getElementById('gc-sec-2').classList.contains('hidden'), 'should now advance');
});

test('saving a gutter quote stores both options and tags the record type', async () => {
  const window = await loadApp();
  openGutterAtRoofStep(window, 'gutter-gc', 'full-debris');
  window.gcGoSec(3); window.gcGoSec(4);
  window.generateGutterQuote();
  window.saveGutterReport();

  const saved = savedReports(window);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].type, 'gutter');
  assert.match(saved[0].report, /Option 1/);
  assert.match(saved[0].report, /Option 2/);
});
