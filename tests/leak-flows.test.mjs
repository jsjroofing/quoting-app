import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, walkLeakWizardToQuote, savedReports, TINY_JPEG } from './helpers.mjs';

// The leak wizard's multi-leak and multi-unit modes, the "unrelated items"
// second scope, and what actually lands in localStorage.

function tickChecklistItem(window, gridId, label) {
  const items = [...window.document.getElementById(gridId).querySelectorAll('.check-item')];
  const match = items.find(el => el.querySelector('.check-label').textContent.trim() === label);
  assert.ok(match, `no "${label}" option in #${gridId}`);
  match.classList.add('checked');
}

// ─────────────────────────────────────────────────────────────────
// Multi-leak
// ─────────────────────────────────────────────────────────────────

test('two leaks produce two labelled sections in both report and scope', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setLeakMode('multiple');
  window.goSec(1); window.goSec(2); window.goSec(3);
  window.document.getElementById('location-other').value = 'front bedroom';
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.saveLeakAndContinue();          // saves leak 1, jumps back to step 3
  window.document.getElementById('location-other').value = 'rear bathroom';
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.generateReport();

  const report = window.document.getElementById('report-output').value;
  const quote = window.document.getElementById('quote-output').value;
  assert.match(report, /── Leak 1 ──/);
  assert.match(report, /── Leak 2 ──/);
  assert.match(report, /front bedroom/);
  assert.match(report, /rear bathroom/);
  assert.match(quote, /── Leak 1 — Scope of Works ──/);
  assert.match(quote, /── Leak 2 — Scope of Works ──/);
});

test('multiple-units mode carries a unit number into each leak label', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setLeakMode('multiple-units');
  window.goSec(1); window.goSec(2); window.goSec(3);
  window.document.getElementById('leak-unit-number').value = 'Unit 4';
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.saveLeakAndContinue();
  window.document.getElementById('leak-unit-number').value = 'Unit 11';
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.generateReport();

  const report = window.document.getElementById('report-output').value;
  assert.match(report, /── Leak 1 — Unit 4 ──/);
  assert.match(report, /── Leak 2 — Unit 11 ──/);
});

test('the unit number field is only shown in multiple-units mode', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setLeakMode('single');
  window.goSec(1); window.goSec(2); window.goSec(3);
  assert.ok(window.document.getElementById('sec-3-unit-wrap').classList.contains('hidden'));

  window.openSection('leak');
  window.setLeakMode('multiple-units');
  window.goSec(1); window.goSec(2); window.goSec(3);
  assert.ok(!window.document.getElementById('sec-3-unit-wrap').classList.contains('hidden'));
});

test('access details and inspection type carry across leaks; internal photos do not', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setInspectionReason('mould');
  window.setLeakMode('multiple');
  window.goSec(1);
  window.goSec(2);
  window.document.getElementById('access-type').value = 'triple storey';
  window.goSec(3);
  window.addInternalPhoto(TINY_JPEG);   // belongs to leak 1 only
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.saveLeakAndContinue();

  // Leak 2 starts with no photos but the same access + inspection type
  assert.equal(window.document.getElementById('internal-photo-thumbs').innerHTML, '');
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.generateReport();

  const report = window.document.getElementById('report-output').value;
  assert.match(report, /^Inspection type: Mould investigation/);
  assert.equal((report.match(/triple storey/g) || []).length, 2, 'access carries to both leaks');
  assert.equal((report.match(/internal photo/gi) || []).length, 1, 'only leak 1 has internal photos');
});

test('access & safety requirements appear once per job, not once per leak', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.toggleAccessReq('leak', 'home', true);
  window.setLeakMode('multiple');
  window.goSec(1); window.goSec(2); window.goSec(3);
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.saveLeakAndContinue();
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.generateReport();

  const report = window.document.getElementById('report-output').value;
  assert.equal((report.match(/── Access & Safety Requirements ──/g) || []).length, 1);
});

// ─────────────────────────────────────────────────────────────────
// Unrelated items — the second, separate scope of works
// ─────────────────────────────────────────────────────────────────

test('unrelated items produce a separate scope with their own classification', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.setUnrelatedYN(true);            // auto-adds one item
  window.setUnrelatedUrgency(false);
  window.document.getElementById('unrelated-reason').value = 'Exhaust fan ducting detached in the roof void.';
  window.document.getElementById('unrelated-timeframe').value = '3 months';
  window.generateReport();

  const report = window.document.getElementById('report-output').value;
  const quote = window.document.getElementById('quote-output').value;
  assert.match(report, /items unrelated to the reported leak/);
  assert.match(report, /Exhaust fan ducting detached/);
  assert.match(quote, /Scope of Works — Additional Items Noticed/);
  assert.match(quote, /Works classification: Preventative maintenance/);
  assert.match(quote, /addressed within approximately 3 months/);
});

test('no unrelated section is emitted when the toggle is off', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.generateReport();
  const quote = window.document.getElementById('quote-output').value;
  assert.doesNotMatch(quote, /Additional Items Noticed/);
});

// ─────────────────────────────────────────────────────────────────
// Report wording driven by "works completed"
// ─────────────────────────────────────────────────────────────────

test('a wet roof produces the "no works completed" wording', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setLeakMode('single');
  window.goSec(1); window.goSec(2); window.goSec(3); window.goSec(4);
  tickChecklistItem(window, 'works-checks', 'No works — roof too wet');
  window.goSec(5); window.goSec(6);
  window.generateReport();
  const report = window.document.getElementById('report-output').value;
  assert.match(report, /roof being too wet/);
  assert.match(report, /arrange to return once conditions are suitable/);
});

test('urgent leak works change the recommendation wording', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.setLeakUrgency(true);
  window.generateReport();
  const report = window.document.getElementById('report-output').value;
  const quote = window.document.getElementById('quote-output').value;
  assert.match(report, /considered urgent/);
  assert.match(quote, /Works classification: Urgent works required/);
});

test('declining a quote gives the "no further works" closing paragraph', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.setQuoteYN('no');
  window.generateReport();
  const report = window.document.getElementById('report-output').value;
  assert.match(report, /No further works are recommended at this stage/);
});

// ─────────────────────────────────────────────────────────────────
// Saved reports / storage
// ─────────────────────────────────────────────────────────────────

test('generating a report saves it, and photos are stripped from storage', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setLeakMode('single');
  window.goSec(1); window.goSec(2); window.goSec(3);
  window.addInternalPhoto(TINY_JPEG);
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.generateReport();

  const saved = savedReports(window);
  assert.equal(saved.length, 1);
  assert.match(saved[0].report, /Inspection type:/);
  assert.deepEqual(saved[0].state.internalPhotos, [], 'base64 photos must not be persisted');
  assert.ok(!JSON.stringify(saved[0]).includes('data:image'), 'no image data anywhere in the saved record');
});

test('saved reports are capped at 50, newest first', async () => {
  const seeded = Array.from({ length: 50 }, (_, i) => ({
    id: i, date: '01/01/2026', location: 'old ' + i, status: 'complete',
    report: 'r', quote: 'q', adminBreakdown: '', state: {},
  }));
  const window = await loadApp({ seedStorage: { jsj_reports: seeded } });
  window.openSection('leak');
  window.setLeakMode('single');
  window.goSec(1); window.goSec(2); window.goSec(3);
  window.document.getElementById('location-other').value = 'brand new leak';
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.generateReport();

  const saved = savedReports(window);
  assert.equal(saved.length, 50);
  assert.equal(saved[0].location, 'brand new leak');
  assert.equal(saved[49].location, 'old 48', 'oldest report is dropped');
});
