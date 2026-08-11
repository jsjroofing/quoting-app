import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, savedReports, stubSvgRect } from './helpers.mjs';

// Roof inspection: tile checklist (continuous + blocks), the downpipe
// sub-flow, urgent/preventative split with separate labour, and the metal
// mud map.

function startTileInspection(window) {
  window.openSection('inspection');
  window.setRIRoofType('tile');
  window.riGoSec(2);
  window.setRICondition('roof', 'poor');
  window.setRICondition('gutter', 'average');
  window.riGoSec(3);
}

// ─────────────────────────────────────────────────────────────────
// Continuous mode
// ─────────────────────────────────────────────────────────────────

test('continuous mode lists roof-wide findings with quantities and units', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetQty('continuous', 'broken_tiles', 12);
  window.riSetQty('continuous', 'valley_clips', 4);
  window.riGoSec(4);
  window.generateInspectionReport();

  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /Roof condition: Poor/);
  assert.match(report, /Gutter condition: Average — should monitor/);
  assert.match(report, /── Findings ──/);
  assert.match(report, /Roof-wide findings:/);
  assert.match(report, /- Broken tiles x 12 tiles/);
  assert.match(report, /- Valley clips x 4 clips/);
});

test('items left at zero are omitted from findings', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetQty('continuous', 'broken_tiles', 3);
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /- Broken tiles x 3 tiles/);
  assert.doesNotMatch(report, /Valley clips/);
});

test('colour prompts are appended to the item line', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetQty('continuous', 'repoint_caps', 20);
  window.riSetColour('continuous', 'repoint_caps', 'pointing', 'Charcoal');
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /- Repoint caps x 20 ridge caps \(Pointing colour: Charcoal\)/);
});

test('custom "additional items" appear alongside checklist items', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  const scope = window.riGetScopeData('continuous');
  scope.customItems.push({ label: 'Replace timbers under hip end', qty: 2, unit: 'Each' });
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /- Replace timbers under hip end x 2 Each/);
});

// ─────────────────────────────────────────────────────────────────
// Blocks mode
// ─────────────────────────────────────────────────────────────────

test('blocks mode reports each unit separately under its own name', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('blocks');            // auto-creates block1
  window.riAddBlock();                   // block2
  window.riRenameBlock('block1', 'Unit 1');
  window.riRenameBlock('block2', 'Unit 7');
  window.riSetQty('block1', 'broken_tiles', 6);
  window.riSetQty('block2', 'broken_ridge_caps', 2);
  window.riGoSec(4);
  window.generateInspectionReport();

  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /Unit 1:\n- Broken tiles x 6 tiles/);
  assert.match(report, /Unit 7:\n- Broken ridge caps x 2 ridge caps/);
});

test('a block with nothing entered is reported as having no further defects', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('blocks');
  window.riRenameBlock('block1', 'Unit 3');
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /Unit 3:\n- No further defects identified/);
});

test('block notes are carried into the report', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('blocks');
  window.riRenameBlock('block1', 'Unit 2');
  window.riSetQty('block1', 'broken_tiles', 1);
  window.riGetScopeData('block1').blockNotes = 'Access via rear courtyard only.';
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /Notes: Access via rear courtyard only\./);
});

// ─────────────────────────────────────────────────────────────────
// Urgent / preventative split and its two labour allowances
// ─────────────────────────────────────────────────────────────────

test('flagged urgent items are lifted into a priority section with their own price', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetQty('continuous', 'broken_tiles', 8);
  window.riSetQty('continuous', 'valley_clips', 5);
  window.riGoSec(4);
  window.setRIUrgency(true);
  window.riToggleUrgentItem('continuous', 'broken_tiles', true);
  window.generateInspectionReport();

  const report = window.document.getElementById('inspection-output').value;
  const urgentIdx = report.indexOf('⚠ Priority Items — Urgent Attention Required');
  const preventIdx = report.indexOf('Preventative Maintenance — Remaining Items');
  assert.ok(urgentIdx > -1 && preventIdx > urgentIdx);
  assert.match(report.slice(urgentIdx, preventIdx), /Broken tiles x 8 tiles/);
  assert.match(report.slice(preventIdx), /Valley clips x 5 clips/);
  // Two separate labour lines, each 2 men × 2 hours × $400 + GST + admin + harness
  // = 1600 + 160 + 127 + 320 = $2207
  assert.match(report, /Priority\/urgent works: 2 men × 2 hours — \$2207\.00 inc\. GST/);
  assert.match(report, /Preventative maintenance: 2 men × 2 hours — \$2207\.00 inc\. GST/);
  assert.match(report, /require prompt attention/);
});

test('with nothing flagged urgent there is a single labour line', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetQty('continuous', 'broken_tiles', 2);
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /── Labour & Pricing ──\n2 men × 2 hours — \$2207\.00 inc\. GST/);
  assert.match(report, /No urgent items identified/);
  assert.doesNotMatch(report, /Priority\/urgent works:/);
});

test('priced items produce a marked-up estimated materials line', async () => {
  const window = await loadApp();
  window.setItemPrice('Broken tiles', 15);
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetQty('continuous', 'broken_tiles', 10);
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  // 10 × $15 = $150 → ÷ 0.3 = $500
  assert.match(report, /Estimated materials: \$500\.00/);
});

// ─────────────────────────────────────────────────────────────────
// Downpipe sub-flow (count → same/different sizes → per-pipe L/m)
// ─────────────────────────────────────────────────────────────────

test('same-size downpipes multiply the per-pipe length across the count', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetDownpipeField('continuous', 'downpipe_replacement', 'numDownpipes', 3);
  window.riSetDownpipeField('continuous', 'downpipe_replacement', 'sameSize', true);
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'shared', 'size', '100/75');
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'shared', 'lm', 4);
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'shared', 'colour', 'Monument');
  window.riSetDownpipeField('continuous', 'downpipe_replacement', 'nozzles', true);
  window.riGoSec(4);
  window.generateInspectionReport();

  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /- Downpipe replacement x 3 downpipes, 12 L\/m total/);
  assert.match(report, /all 3 downpipes — 100\/75, Monument, 4 L\/m each/);
  assert.match(report, /new nozzles required/);
});

test('different-size downpipes sum each pipe and list them individually', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetDownpipeField('continuous', 'downpipe_replacement', 'numDownpipes', 2);
  window.riSetDownpipeField('continuous', 'downpipe_replacement', 'sameSize', false);
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'pipe0', 'size', '90mm Round PVC');
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'pipe0', 'lm', 5);
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'pipe0', 'bend90', 2);
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'pipe1', 'size', '100/50');
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'pipe1', 'lm', 3);
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'pipe1', 'location', 'rear right');
  window.riGoSec(4);
  window.generateInspectionReport();

  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /- Downpipe replacement x 2 downpipes, 8 L\/m total/);
  assert.match(report, /downpipe 1 — 90mm Round PVC, 2x 90° bends, 5 L\/m/);
  assert.match(report, /downpipe 2 — 100\/50, location: rear right, 3 L\/m/);
});

test('downpipes are priced on total lineal metres, not pipe count', async () => {
  const window = await loadApp();
  window.setItemPrice('Downpipe replacement', 9);
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetDownpipeField('continuous', 'downpipe_replacement', 'numDownpipes', 2);
  window.riSetDownpipeField('continuous', 'downpipe_replacement', 'sameSize', true);
  window.riSetDownpipePipeField('continuous', 'downpipe_replacement', 'shared', 'lm', 5);
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  // 10 L/m total × $9 = $90 → ÷0.3 = $300 (not 2 × $9)
  assert.match(report, /Estimated materials: \$300\.00/);
});

test('a downpipe entry with zero count is ignored', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riSetDownpipeField('continuous', 'downpipe_replacement', 'numDownpipes', 0);
  window.riSetQty('continuous', 'broken_tiles', 1);
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.doesNotMatch(report, /Downpipe replacement/);
});

// ─────────────────────────────────────────────────────────────────
// Metal roof mud map
// ─────────────────────────────────────────────────────────────────

function drawOutline(window) {
  window.openSection('inspection');
  window.setRIRoofType('metal');
  window.riGoSec(2);
  window.setRICondition('roof', 'average');
  window.setRICondition('gutter', 'average');
  window.riGoSec(3);                       // enters metal UI, calls mmInit
  stubSvgRect(window, 'mm-grid-svg');
  const svg = window.document.getElementById('mm-grid-svg');
  [[0, 0], [128, 0], [128, 128], [0, 128]].forEach(([x, y]) => {
    svg.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
  });
  window.mmFinishOutline();
  stubSvgRect(window, 'mm-areas-svg');
}

function dropPin(window, x, y) {
  const svg = window.document.getElementById('mm-areas-svg');
  svg.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
}

test('mud map areas are numbered and described in the report', async () => {
  const window = await loadApp();
  drawOutline(window);
  dropPin(window, 40, 40);
  window.document.getElementById('mm-area-notes').value = 'Rusted sheet at ridge';
  window.mmSaveArea();
  dropPin(window, 90, 60);
  window.document.getElementById('mm-area-notes').value = 'Failed sealant at penetration';
  window.mmSaveArea();
  window.riGoSec(4);
  window.generateInspectionReport();

  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /── Mud Map Findings ──/);
  assert.match(report, /- Area 1: Rusted sheet at ridge/);
  assert.match(report, /- Area 2: Failed sealant at penetration/);
});

test('"same as another area" reuses the number instead of consuming a new one', async () => {
  const window = await loadApp();
  drawOutline(window);
  dropPin(window, 40, 40);
  window.document.getElementById('mm-area-notes').value = 'Loose screw fixings';
  window.mmSaveArea();
  // Second pin, linked to the first
  dropPin(window, 96, 96);
  window.mmSetSameAsMode(true);
  const select = window.document.getElementById('mm-sameas-select');
  select.value = select.options[0].value;
  window.document.getElementById('mm-area-notes').value = '';
  window.mmSaveArea();
  // A genuinely new issue must then be Area 2, not Area 3
  dropPin(window, 40, 96);
  window.mmSetSameAsMode(false);
  window.document.getElementById('mm-area-notes').value = 'Corroded valley';
  window.mmSaveArea();
  window.riGoSec(4);
  window.generateInspectionReport();

  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /- Area 1 \(×2 locations on roof\): Loose screw fixings/);
  assert.match(report, /- Area 2: Corroded valley/);
  assert.doesNotMatch(report, /Area 3/);
});

test('the metal path refuses to advance without a finished outline', async () => {
  const window = await loadApp();
  window.openSection('inspection');
  window.setRIRoofType('metal');
  window.riGoSec(2);
  window.setRICondition('roof', 'average');
  window.setRICondition('gutter', 'average');
  window.riGoSec(3);
  window.riGoSec(4);                        // nothing drawn yet
  assert.ok(!window.document.getElementById('ri-sec-3').classList.contains('hidden'), 'should stay on the mud map step');
});

test('metal roofs get no estimated materials line (mud map carries no quantities)', async () => {
  const window = await loadApp();
  window.setItemPrice('Corroded/rusted roof sheet', 50);
  drawOutline(window);
  dropPin(window, 40, 40);
  window.document.getElementById('mm-area-notes').value = 'Rust';
  window.mmSaveArea();
  window.riGoSec(4);
  window.generateInspectionReport();
  const report = window.document.getElementById('inspection-output').value;
  assert.doesNotMatch(report, /Estimated materials/);
});

// ─────────────────────────────────────────────────────────────────
// Hand-off from the gutter clean report, and saving
// ─────────────────────────────────────────────────────────────────

test('gutter clean + roof report hands off condition and access into the inspection', async () => {
  const window = await loadApp();
  window.openSection('gutterreport-both');
  window.setGRAccess('Triple storey');
  window.setGRCondition('roof', 'poor');
  window.setGRCondition('gutter', 'average');
  window.grAdvanceFromConditions();       // hands off to roof inspection

  window.setRIRoofType('tile');
  window.riGoSec(2);                      // condition step is skipped
  assert.ok(!window.document.getElementById('ri-sec-3').classList.contains('hidden'), 'should land on the items step');
  window.setRIMode('continuous');
  window.riSetQty('continuous', 'broken_tiles', 4);
  window.riGoSec(4);
  window.generateInspectionReport();

  const report = window.document.getElementById('inspection-output').value;
  assert.match(report, /^Gutter Clean Report/);
  assert.match(report, /roof to be in poor condition/);
  assert.match(report, /gutters to be in average — should be monitored condition/);
  assert.match(report, /Access: Triple storey/);
  assert.match(report, /Roof Inspection Report/);
});

test('saving an inspection tags the record and names the roof type', async () => {
  const window = await loadApp();
  startTileInspection(window);
  window.setRIMode('continuous');
  window.riGoSec(4);
  window.generateInspectionReport();
  window.saveInspectionReport();
  const saved = savedReports(window);
  assert.equal(saved[0].type, 'inspection');
  assert.equal(saved[0].location, 'Roof Inspection — Tile');
});
