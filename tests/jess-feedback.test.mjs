import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, walkLeakWizardToQuote, TINY_JPEG } from './helpers.mjs';

function leakOutputs(window) {
  return {
    report: window.document.getElementById('report-output').value,
    quote: window.document.getElementById('quote-output').value,
  };
}

// ─────────────────────────────────────────────────────────────────
// 1. Inspection type — "Needs to specify what the inspection was about"
// ─────────────────────────────────────────────────────────────────

test('leak report defaults to Leak investigation as its inspection type', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report } = leakOutputs(window);
  assert.match(report, /^Inspection type: Leak investigation/);
});

test('inspection type can be set to mould and appears in the report wording', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setInspectionReason('mould');
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report } = leakOutputs(window);
  assert.match(report, /^Inspection type: Mould investigation/);
  assert.match(report, /mould/i);
});

test('inspection type offers ventilation and general options plus a custom Other', async () => {
  const window = await loadApp();
  window.openSection('leak');
  // The chips must exist in the UI
  for (const id of ['reason-leak', 'reason-mould', 'reason-ventilation', 'reason-general', 'reason-other']) {
    assert.ok(window.document.getElementById(id), `missing inspection-type chip #${id}`);
  }
  window.setInspectionReason('other');
  window.document.getElementById('reason-other-input').value = 'Solar panel leak check';
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report } = leakOutputs(window);
  assert.match(report, /^Inspection type: Solar panel leak check/);
});

// ─────────────────────────────────────────────────────────────────
// 2. Internal photos — "Where was the leak/mould located? include internal photos"
// ─────────────────────────────────────────────────────────────────

test('leak location step has an internal photo input and photos are counted in the report', async () => {
  const window = await loadApp();
  window.openSection('leak');
  assert.ok(window.document.getElementById('internal-photo-input'), 'missing #internal-photo-input on the leak location step');
  window.setLeakMode('single');
  window.goSec(1); window.goSec(2); window.goSec(3);
  window.addInternalPhoto(TINY_JPEG);
  window.addInternalPhoto(TINY_JPEG);
  window.goSec(4); window.goSec(5); window.goSec(6);
  window.generateReport();
  const { report } = leakOutputs(window);
  assert.match(report, /2 internal photos/i);
  // Photos are rendered on the output page so they can be saved/attached
  const strip = window.document.getElementById('report-photos');
  assert.ok(strip, 'missing #report-photos strip on output page');
  assert.equal(strip.querySelectorAll('img').length, 2);
});

test('report does not claim internal photos when none were taken', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report } = leakOutputs(window);
  assert.doesNotMatch(report, /internal photo/i);
});

// ─────────────────────────────────────────────────────────────────
// 3. Access requirements — someone home? balcony/man-hole? EWP parking + photos
// ─────────────────────────────────────────────────────────────────

test('access requirements (someone home + EWP with parking spot) appear in report and quote', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.toggleAccessReq('leak', 'home', true);
  window.toggleAccessReq('leak', 'ewp', true);
  window.setEwpLocation('leak', 'front driveway');
  window.addEwpPhoto('leak', TINY_JPEG);
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report, quote } = leakOutputs(window);
  assert.match(report, /── Access & Safety Requirements ──/);
  assert.match(report, /Someone needs to be home/);
  assert.match(report, /EWP required/);
  assert.match(report, /EWP parking: front driveway/);
  assert.match(report, /photo/i);
  assert.match(quote, /Access requirements: .*Someone needs to be home/);
  assert.match(quote, /EWP parking: front driveway/);
});

test('balcony and man-hole access requirements are selectable and reported', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.toggleAccessReq('leak', 'balcony', true);
  window.toggleAccessReq('leak', 'manhole', true);
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report } = leakOutputs(window);
  assert.match(report, /Balcony access required/);
  assert.match(report, /Man-hole access required/);
});

test('with no requirements ticked the report says no special access is needed', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report } = leakOutputs(window);
  assert.match(report, /No special access requirements/);
});

// ─────────────────────────────────────────────────────────────────
// 4. Safety requirements — does the job require safety railing?
// ─────────────────────────────────────────────────────────────────

test('safety railing requirement adds a scope line and is flagged in report + quote', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.toggleAccessReq('leak', 'railing', true);
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report, quote } = leakOutputs(window);
  assert.match(report, /Safety railing: Required/);
  assert.match(quote, /Safety railing: Required/);
  assert.match(quote, /- .*safety railing.*WHS/i);
});

test('safety railing defaults to Not required', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report, quote } = leakOutputs(window);
  assert.match(report, /Safety railing: Not required/);
  assert.match(quote, /Safety railing: Not required/);
  assert.doesNotMatch(quote, /- .*safety railing/i);
});

// ─────────────────────────────────────────────────────────────────
// 5. Tile profiles — "super important that they include tile profiles in their quotes"
// ─────────────────────────────────────────────────────────────────

test('leak flow: selecting a tile roof reveals the profile picker and profile lands in report + quote', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setLeakRoofType('Tile');
  const wrap = window.document.getElementById('leak-tile-profile-wrap');
  assert.ok(wrap, 'missing #leak-tile-profile-wrap');
  assert.ok(!wrap.classList.contains('hidden'), 'tile profile picker should be visible for tile roofs');
  window.setLeakTileProfile('Concrete — Elabana (rounded semi-pipe)');
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report, quote } = leakOutputs(window);
  assert.match(report, /Roof type: Tile/);
  assert.match(report, /Tile profile: Concrete — Elabana \(rounded semi-pipe\)/);
  assert.match(quote, /Tile profile: Concrete — Elabana \(rounded semi-pipe\)/);
});

test('tile profile list carries the NSW profiles the office actually has to match', async () => {
  const window = await loadApp();
  // top-level `const` isn't a window property in a classic script — read the binding directly
  const profiles = window.eval('TILE_PROFILES');
  // Sydney strata staples — terracotta Marseille is the classic heritage tile,
  // and the concrete Marseille copy is all over the older suburbs.
  assert.ok(profiles.includes('Terracotta — Marseille (French pattern)'));
  assert.ok(profiles.includes('Concrete — Marseille pattern (discontinued)'));
  // Discontinued profiles that have to be sourced second-hand
  for (const p of ['Concrete — Windsor (discontinued)', 'Concrete — Macquarie (Boral, discontinued)', 'Concrete — Bolero (discontinued)']) {
    assert.ok(profiles.includes(p), `expected discontinued profile ${p}`);
  }
  // Current Monier/Bristile ranges
  for (const p of ['Concrete — Elabana (rounded semi-pipe)', 'Concrete — Horizon', 'Concrete — Cambridge (flat)', 'Terracotta — Nouveau', 'Terracotta — Urban Shingle']) {
    assert.ok(profiles.includes(p), `expected current profile ${p}`);
  }
  // The two behavioural options must keep their exact wording — the report
  // formatter keys off these strings.
  assert.ok(profiles.includes('Not sure — photo taken'));
  assert.ok(profiles.includes('Other'));
  // The original generic placeholder names must be gone
  for (const old of ['Concrete — low profile', 'Concrete — high profile / A-line', 'Concrete — flat / shingle', 'Terracotta — French', 'Terracotta — Spanish']) {
    assert.ok(!profiles.includes(old), `generic placeholder "${old}" should be replaced by a real NSW profile name`);
  }
});

test('tile profile dropdown is grouped by material', async () => {
  const window = await loadApp();
  const sel = window.document.getElementById('leak-tile-profile');
  const groups = [...sel.querySelectorAll('optgroup')].map(g => g.label);
  assert.deepEqual(groups, ['Terracotta', 'Concrete', 'Other']);
  // Every profile is reachable from the dropdown
  assert.equal(sel.querySelectorAll('option').length, window.eval('TILE_PROFILES').length + 1); // +1 for the placeholder
});

test('leak flow: unknown tile profile can be covered by a photo instead', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setLeakRoofType('Tile');
  window.setLeakTileProfile('Not sure — photo taken');
  window.setLeakTilePhoto(TINY_JPEG);
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report, quote } = leakOutputs(window);
  assert.match(report, /Tile profile: Not sure — see attached photo/);
  assert.match(quote, /Tile profile: Not sure — see attached photo/);
});

test('leak flow: metal roofs get no tile profile line', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.setLeakRoofType('Metal');
  walkLeakWizardToQuote(window);
  window.generateReport();
  const { report, quote } = leakOutputs(window);
  assert.match(report, /Roof type: Metal/);
  assert.doesNotMatch(report, /Tile profile:/);
  assert.doesNotMatch(quote, /Tile profile:/);
});

test('gutter clean quote includes tile profile, access requirements and railing in scheduling details', async () => {
  const window = await loadApp();
  window.openSection('gutter-gc');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.setGCRoof('Tile');
  const wrap = window.document.getElementById('gc-tile-profile-wrap');
  assert.ok(wrap, 'missing #gc-tile-profile-wrap');
  assert.ok(!wrap.classList.contains('hidden'), 'tile profile picker should show for Tile roofs');
  window.gcSetTileProfile('Terracotta — Marseille (French pattern)');
  window.toggleAccessReq('gc', 'home', true);
  window.toggleAccessReq('gc', 'railing', true);
  window.setGCAccess('Double storey');
  window.gcGoSec(3);
  window.gcGoSec(4);
  window.generateGutterQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Tile profile: Terracotta — Marseille \(French pattern\)/);
  assert.match(quote, /Access requirements: .*Someone needs to be home/);
  assert.match(quote, /Safety railing: Required/);
  assert.match(quote, /- .*safety railing.*WHS/i);
});

test('roof report quote includes tile profile and EWP parking details', async () => {
  const window = await loadApp();
  window.openSection('gutter-rr');
  window.setGCRRRoof('Tile');
  const wrap = window.document.getElementById('gc-rr-tile-profile-wrap');
  assert.ok(wrap, 'missing #gc-rr-tile-profile-wrap');
  assert.ok(!wrap.classList.contains('hidden'));
  window.gcSetTileProfile('Concrete — Macquarie (Boral, discontinued)');
  window.toggleAccessReq('gc-rr', 'ewp', true);
  window.setEwpLocation('gc-rr', 'visitor bay 2');
  window.setGCRRAccess('Double storey');
  window.gcGoSec('r2');
  window.generateRoofReportQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Tile profile: Concrete — Macquarie \(Boral, discontinued\)/);
  assert.match(quote, /EWP required/);
  assert.match(quote, /EWP parking: visitor bay 2/);
  assert.match(quote, /Safety railing: Not required/);
});

test('roof inspection report includes the tile profile for tile roofs', async () => {
  const window = await loadApp();
  window.openSection('inspection');
  window.setRIRoofType('tile');
  const wrap = window.document.getElementById('ri-tile-profile-wrap');
  assert.ok(wrap, 'missing #ri-tile-profile-wrap');
  assert.ok(!wrap.classList.contains('hidden'));
  window.riSetTileProfile('Terracotta — Swiss / flat shingle');
  window.riGoSec(2);
  window.setRICondition('roof', 'average');
  window.setRICondition('gutter', 'satisfactory');
  window.riGoSec(3);
  window.setRIMode('continuous');
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /Roof type: Tile/);
  assert.match(report, /Tile profile: Terracotta — Swiss \/ flat shingle/);
});

// ─────────────────────────────────────────────────────────────────
// Regression — the pre-existing flow still works end to end
// ─────────────────────────────────────────────────────────────────

test('regression: default single-leak flow still produces a report and scope of works', async () => {
  const window = await loadApp();
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.addQuoteItem();
  window.generateReport();
  const { report, quote } = leakOutputs(window);
  assert.match(report, /we proceeded to the roof to investigate further/);
  assert.match(quote, /Scope of Works/);
  assert.match(quote, /Labour Allowance:/);
  assert.match(quote, /Estimated total: \$/);
});

test('regression: gutter clean quote still prices and includes scheduling details', async () => {
  const window = await loadApp();
  window.openSection('gutter-gc');
  window.setGCScreen('none');
  window.gcGoSec(2);
  window.setGCRoof('Metal');
  window.setGCAccess('Single storey');
  window.gcGoSec(3);
  window.gcGoSec(4);
  window.generateGutterQuote();
  const quote = window.document.getElementById('gutter-output').value;
  assert.match(quote, /Scope of Works — Gutter Clean/);
  assert.match(quote, /Estimated total: \$/);
  assert.match(quote, /── Scheduling Details ──/);
  assert.doesNotMatch(quote, /Tile profile:/);
});
