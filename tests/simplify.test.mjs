import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, walkLeakWizardToQuote, savedReports, TINY_JPEG } from './helpers.mjs';

/**
 * Covers the work done to make the forms faster to fill out.
 *
 * The theme throughout: a shortcut must produce exactly what the long way
 * round produces. A resumed draft, a suggested quote line and a copied
 * inspection block are all only worth having if the output is identical to
 * doing it by hand — otherwise they trade the app's accuracy for speed.
 */

/** Ticks labels in a check grid by their visible text. */
function tick(window, gridId, labels) {
  [...window.document.getElementById(gridId).querySelectorAll('.check-item')]
    .filter((el) => labels.includes(el.querySelector('.check-label').textContent.trim()))
    .forEach((el) => el.classList.add('checked'));
}

function leakOutputs(window) {
  return {
    report: window.document.getElementById('report-output').value,
    quote: window.document.getElementById('quote-output').value,
  };
}

// ─────────────────────────────────────────────────────────────────
// Drafts — autosave and resume
// ─────────────────────────────────────────────────────────────────

test('a leak report interrupted and resumed generates identical text to one filled straight through', async () => {
  const fill = (window) => {
    const d = window.document;
    window.confirm = () => true;
    window.openSection('leak');
    window.setLeakMode('single');
    window.goSec(1);
    window.goSec(2);
    d.getElementById('access-type').value = 'double storey';
    window.setLeakRoofType('Tile');
    window.setLeakTileProfile('Concrete — Horizon');
    window.toggleAccessReq('leak', 'home', true);
    window.goSec(3);
    tick(window, 'location-checks', ['Bathroom']);
    window.goSec(4);
    tick(window, 'obs-checks', ['Broken roof tile']);
    d.getElementById('obs-other').value = 'debris under valley';
    window.goSec(5);
    tick(window, 'works-checks', ['Replaced broken tile']);
    window.goSec(6);
    window.addQuoteItem();
    d.getElementById('qi-type-1').value = 'Replace broken tiles';
    d.getElementById('qi-qty-1').value = '4';
    d.getElementById('labour-tradesmen').value = '3';
    d.getElementById('labour-time').value = '4 hours';
  };

  const straightThrough = await loadApp();
  fill(straightThrough);
  straightThrough.generateReport();
  const expected = leakOutputs(straightThrough);

  const interrupted = await loadApp();
  fill(interrupted);
  interrupted.goSec(6); // step change → autosave
  const draft = interrupted.localStorage.getItem('jsj_draft');
  assert.ok(draft, 'a draft should have been written');

  const reloaded = await loadApp({ seedStorage: { jsj_draft: draft } });
  reloaded.confirm = () => true;
  reloaded.resumeDraft();
  reloaded.generateReport();

  assert.deepEqual(leakOutputs(reloaded), expected);
});

test('the resume card appears only when a draft exists, and generating clears it', async () => {
  const window = await loadApp();
  window.confirm = () => true;
  const card = window.document.getElementById('resume-draft-card');
  assert.ok(card.classList.contains('hidden'), 'no draft on a fresh device');

  window.openSection('leak');
  walkLeakWizardToQuote(window);
  assert.ok(window.localStorage.getItem('jsj_draft'), 'stepping through saves a draft');

  window.generateReport();
  assert.equal(window.localStorage.getItem('jsj_draft'), null, 'generating clears the draft');
});

test('drafts carry no photos, and say how many need retaking', async () => {
  const window = await loadApp();
  window.confirm = () => true;
  window.openSection('leak');
  window.addInternalPhoto(TINY_JPEG);
  window.addInternalPhoto(TINY_JPEG);
  window.setLeakTilePhoto(TINY_JPEG);
  window.goSec(1);

  const raw = window.localStorage.getItem('jsj_draft');
  assert.doesNotMatch(raw, /base64/, 'no image data in a draft');
  assert.equal(JSON.parse(raw).photosDropped, 3);

  const reloaded = await loadApp({ seedStorage: { jsj_draft: raw } });
  assert.match(
    reloaded.document.getElementById('resume-draft-card').innerHTML,
    /need retaking/,
    'the resume card warns rather than dropping photos silently',
  );
});

test('every flow round-trips through a draft', async () => {
  const flows = [
    ['gc', (w) => {
      w.openSection('gutter-gc');
      w.setGCScreen('full');
      w.gcGoSec(2);
      w.setGCRoof('Tile');
      w.setGCAccess('Double storey');
      w.gcGoSec(3);
    }],
    ['ri', (w) => {
      w.openSection('inspection');
      w.setRIRoofType('tile');
      w.riGoSec(2);
      w.setRICondition('roof', 'poor');
      w.setRICondition('gutter', 'average');
      w.riGoSec(3);
    }],
    ['gr', (w) => {
      w.openSection('gutterreport-gc');
      w.setGRAccess('Triple storey');
      w.setGRCondition('roof', 'average');
      w.setGRCondition('gutter', 'poor');
      w.grGoSec(1);
    }],
  ];

  for (const [name, fill] of flows) {
    const window = await loadApp();
    window.confirm = () => true;
    fill(window);
    const raw = window.localStorage.getItem('jsj_draft');
    assert.ok(raw, `${name}: draft written`);
    assert.equal(JSON.parse(raw).flow, name);

    const reloaded = await loadApp({ seedStorage: { jsj_draft: raw } });
    reloaded.confirm = () => true;
    assert.doesNotThrow(() => reloaded.resumeDraft(), `${name}: resume should not throw`);
  }
});

test('roof inspection quantities and conditions come back after a resume', async () => {
  const window = await loadApp();
  window.confirm = () => true;
  window.openSection('inspection');
  window.setRIRoofType('tile');
  window.riGoSec(2);
  window.setRICondition('roof', 'poor');
  window.setRICondition('gutter', 'poor');
  window.riGoSec(3);
  window.setRIMode('continuous');
  const item = window.riGetItemListFor('tile')[0];
  window.riSetQty('continuous', item.id, 6);
  window.riGoSec(3);

  const reloaded = await loadApp({
    seedStorage: { jsj_draft: window.localStorage.getItem('jsj_draft') },
  });
  reloaded.confirm = () => true;
  reloaded.resumeDraft();

  assert.equal(
    reloaded.document.getElementById(`ri-qty-continuous-${item.id}`).value,
    '6',
    'entered quantities are redrawn, not just held in state',
  );
  assert.match(reloaded.document.getElementById('ri-roofcond-poor').className, /selected-poor/);
});

// ─────────────────────────────────────────────────────────────────
// Reopening a finished report
// ─────────────────────────────────────────────────────────────────

test('a saved report can be reopened, corrected and regenerated', async () => {
  const window = await loadApp();
  const d = window.document;
  window.confirm = () => true;
  window.openSection('leak');
  walkLeakWizardToQuote(window);
  window.addQuoteItem();
  d.getElementById('qi-type-1').value = 'Repoint ridge caps';
  d.getElementById('qi-qty-1').value = '5';
  window.generateReport();

  assert.ok(savedReports(window)[0].resume, 'the report carries a reopen snapshot');

  window.resumeSavedReport(0);
  assert.equal(d.getElementById('qi-type-1').value, 'Repoint ridge caps');
  assert.equal(d.getElementById('qi-qty-1').value, '5');

  d.getElementById('qi-qty-1').value = '8';
  window.generateReport();
  assert.match(d.getElementById('quote-output').value, /Repoint ridge caps x 8/);
  assert.equal(savedReports(window).length, 2, 'the correction is saved as a new report');
});

test('reopen snapshots never carry photo data into storage', async () => {
  const window = await loadApp();
  window.confirm = () => true;
  window.openSection('leak');
  window.addInternalPhoto(TINY_JPEG);
  walkLeakWizardToQuote(window);
  window.generateReport();

  assert.doesNotMatch(
    window.localStorage.getItem('jsj_reports'),
    /base64/,
    'the snapshot must not undo the photo stripping saved reports rely on',
  );
});

// ─────────────────────────────────────────────────────────────────
// Quote suggestions derived from observations
// ─────────────────────────────────────────────────────────────────

async function leakAtQuoteStep(observations) {
  const window = await loadApp();
  window.confirm = () => true;
  window.openSection('leak');
  window.goSec(1);
  window.goSec(2);
  window.goSec(3);
  window.goSec(4);
  tick(window, 'obs-checks', observations);
  window.goSec(5);
  window.goSec(6);
  return window;
}

const suggestionLabels = (window) =>
  [...window.document.querySelectorAll('.suggest-chip-add')].map((b) => b.textContent.trim());

test('observations suggest their usual repair, collapsing duplicates', async () => {
  const window = await leakAtQuoteStep(['Broken roof tile', 'Cracked roof tile', 'Cracked pointing']);
  assert.deepEqual(suggestionLabels(window), ['+ Replace broken tiles', '+ Repoint ridge caps']);
});

test('observations with no single obvious repair suggest nothing', async () => {
  const window = await leakAtQuoteStep(['Blocked gutter', 'Skylight issue', 'No obvious leak found']);
  assert.deepEqual(suggestionLabels(window), []);
  assert.ok(window.document.getElementById('quote-suggestions').classList.contains('hidden'));
});

test('a line added from a suggestion quotes identically to one picked by hand', async () => {
  const viaSuggestion = await leakAtQuoteStep(['Broken roof tile']);
  viaSuggestion.acceptQuoteSuggestion('Replace broken tiles');
  viaSuggestion.document.getElementById('qi-qty-1').value = '4';
  viaSuggestion.generateReport();

  const viaPicker = await leakAtQuoteStep(['Broken roof tile']);
  viaPicker.addQuoteItem();
  viaPicker.document.getElementById('qi-type-1').value = 'Replace broken tiles';
  viaPicker.document.getElementById('qi-qty-1').value = '4';
  viaPicker.generateReport();

  assert.equal(
    viaSuggestion.document.getElementById('quote-output').value,
    viaPicker.document.getElementById('quote-output').value,
  );
});

test('suggestions clear as they are used, and return if the row is deleted', async () => {
  const window = await leakAtQuoteStep(['Broken roof tile', 'Cracked pointing']);
  window.acceptQuoteSuggestion('Replace broken tiles');
  assert.deepEqual(suggestionLabels(window), ['+ Repoint ridge caps']);

  window.dismissQuoteSuggestion('Repoint ridge caps');
  assert.deepEqual(suggestionLabels(window), []);

  window.removeQI('1');
  assert.deepEqual(suggestionLabels(window), ['+ Replace broken tiles']);
});

test('a repair deleted in Admin is never suggested', async () => {
  const window = await loadApp({
    seedStorage: { jsj_deleted_repairs: ['Replace broken tiles'] },
  });
  window.confirm = () => true;
  window.openSection('leak');
  window.goSec(1); window.goSec(2); window.goSec(3); window.goSec(4);
  tick(window, 'obs-checks', ['Broken roof tile']);
  window.goSec(5); window.goSec(6);
  assert.deepEqual(suggestionLabels(window), []);
});

// ─────────────────────────────────────────────────────────────────
// The repair picker
// ─────────────────────────────────────────────────────────────────

test('the repair picker is grouped and still defaults to Replace broken tiles', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.addQuoteItem();
  const select = window.document.getElementById('qi-type-1');

  assert.equal(select.value, 'Replace broken tiles');
  assert.ok(select.querySelectorAll('optgroup').length > 1, 'options are grouped');
  assert.equal(
    select.options[select.options.length - 1].value,
    'Other (manual entry)',
    'manual entry stays last',
  );
});

test('filtering narrows the list but never changes what the row is quoting', async () => {
  const window = await loadApp();
  window.openSection('leak');
  window.addQuoteItem();
  const select = window.document.getElementById('qi-type-1');
  select.value = 'Replace broken tiles';

  window.filterRepairOptions('1', 'gutter');
  assert.ok(select.options.length < 10, 'the list is narrowed');
  assert.equal(select.value, 'Replace broken tiles', 'the current selection survives the filter');

  window.filterRepairOptions('1', 'zzzz');
  assert.ok(
    [...select.options].some((o) => o.value === 'Other (manual entry)'),
    'a filter matching nothing still offers manual entry',
  );
});

test('a repair added through Admin appears in the picker under its own group', async () => {
  const window = await loadApp();
  window.saveCustom('repairs', ['Bespoke widget swap']);
  window.openSection('leak');
  window.addQuoteItem();
  const select = window.document.getElementById('qi-type-1');

  assert.ok([...select.options].some((o) => o.value === 'Bespoke widget swap'));
  assert.ok(
    [...select.querySelectorAll('optgroup')].some((g) => g.label === 'Added on this device'),
    'the grouping cannot hide an option it does not know about',
  );
});

// ─────────────────────────────────────────────────────────────────
// Roof inspection blocks
// ─────────────────────────────────────────────────────────────────

test('a block can be copied from the previous one, and stays independent after', async () => {
  const window = await loadApp();
  const d = window.document;
  window.confirm = () => true;
  window.openSection('inspection');
  window.setRIRoofType('tile');
  window.riGoSec(2);
  window.setRICondition('roof', 'poor');
  window.setRICondition('gutter', 'poor');
  window.riGoSec(3);
  window.setRIMode('blocks'); // creates block1

  const items = window.riGetItemListFor('tile');
  window.riSetQty('block1', items[0].id, 5);
  window.riSetQty('block1', items[2].id, 2);
  window.riAddBlock();

  assert.match(
    d.getElementById('ri-block-block2').innerHTML,
    /Same as/,
    'the copy shortcut is offered once there is something to copy',
  );

  window.riCopyPreviousBlock('block2');
  assert.equal(d.getElementById(`ri-qty-block2-${items[0].id}`).value, '5');
  assert.equal(d.getElementById(`ri-qty-block2-${items[2].id}`).value, '2');

  window.riSetQty('block2', items[0].id, 9);
  // Redraw from state before checking: riSetQty only updates the input it was
  // given, so reading block 1's stale DOM value would pass even if the two
  // blocks were sharing one object.
  window.riRenderBlocks();
  assert.equal(
    d.getElementById(`ri-qty-block1-${items[0].id}`).value,
    '5',
    'the copy is deep — editing one block must not touch the other',
  );
  assert.equal(d.getElementById(`ri-qty-block2-${items[0].id}`).value, '9');
});

// ─────────────────────────────────────────────────────────────────
// Downpipe defaults
// ─────────────────────────────────────────────────────────────────

async function downpipeRow(seedStorage) {
  const window = await loadApp({ seedStorage });
  window.confirm = () => true;
  window.openSection('inspection');
  window.setRIRoofType('tile');
  window.riGoSec(2);
  window.setRICondition('roof', 'poor');
  window.setRICondition('gutter', 'poor');
  window.riGoSec(3);
  window.setRIMode('continuous');
  const item = window.riGetItemListFor('tile').find((i) => i.downpipe);
  window.riSetDownpipeField('continuous', item.id, 'numDownpipes', 2);
  return { window, item };
}

test('entering a downpipe count assumes they are the same size', async () => {
  const { window, item } = await downpipeRow({});
  const sizeRow = window.document.getElementById(`ri-dp-size-continuous-${item.id}-shared`);
  assert.ok(sizeRow, 'the shared size row is shown without having to answer first');
});

test('the admin default downpipe size pre-fills new rows, and a bad value is ignored', async () => {
  const set = await downpipeRow({ jsj_default_downpipe_size: '90mm Round PVC' });
  assert.equal(
    set.window.document.getElementById(`ri-dp-size-continuous-${set.item.id}-shared`).value,
    '90mm Round PVC',
  );

  const unset = await downpipeRow({});
  assert.equal(
    unset.window.document.getElementById(`ri-dp-size-continuous-${unset.item.id}-shared`).value,
    '',
    'with no default set, the app does not invent a size',
  );

  const bogus = await downpipeRow({ jsj_default_downpipe_size: 'nonsense' });
  assert.equal(
    bogus.window.document.getElementById(`ri-dp-size-continuous-${bogus.item.id}-shared`).value,
    '',
    'an unrecognised stored value must not reach a quote',
  );
});

// ─────────────────────────────────────────────────────────────────
// Most-used checklist items
// ─────────────────────────────────────────────────────────────────

const usageSeed = {
  jsj_checklist_use: JSON.stringify({
    observations: {
      'Broken roof tile': 9,
      'Cracked pointing': 5,
      'Gutter overflow': 4,
      'Skylight issue': 2,
    },
  }),
};

test('a fresh device shows no most-used row', async () => {
  const window = await loadApp();
  window.confirm = () => true;
  window.openSection('leak');
  assert.equal(window.document.getElementById('obs-checks').querySelector('.check-common'), null);
});

test('frequently used items are pinned above the full list, which keeps its order', async () => {
  const window = await loadApp({ seedStorage: usageSeed });
  window.confirm = () => true;
  window.openSection('leak');
  const grid = window.document.getElementById('obs-checks');

  const pinned = [...grid.querySelectorAll('.check-common .check-label')].map((e) => e.textContent.trim());
  assert.deepEqual(pinned, ['Broken roof tile', 'Cracked pointing', 'Gutter overflow'],
    'ordered by use, and "Skylight issue" is below the threshold');

  const full = [...grid.querySelectorAll('.check-common ~ .check-grid .check-label')].map((e) => e.textContent.trim());
  assert.equal(full.length, 21, 'the full list is untouched');
  assert.deepEqual(full.slice(0, 3), ['Broken roof tile', 'Cracked roof tile', 'Dislodged roof tile'],
    'and keeps its original order');
});

test('a pinned item and its twin are one choice, not two', async () => {
  const window = await loadApp({ seedStorage: usageSeed });
  window.confirm = () => true;
  window.openSection('leak');
  const grid = window.document.getElementById('obs-checks');

  // getChecked builds its array inside the jsdom realm, so copy it into this
  // one before comparing — strict deepEqual also checks the prototype.
  const collected = () => [...window.getChecked('obs-checks')];

  window.toggleCheck(grid.querySelector('.check-common .check-item'));
  assert.equal(grid.querySelectorAll('.check-item.checked').length, 2, 'both copies show as ticked');
  assert.deepEqual(collected(), ['Broken roof tile'], 'but it collects once');

  const twin = [...grid.querySelectorAll('.check-common ~ .check-grid .check-item')]
    .find((el) => el.querySelector('.check-label').textContent.trim() === 'Broken roof tile');
  window.toggleCheck(twin);
  assert.deepEqual(collected(), [], 'unticking either clears both');
});

test('usage is counted from generated reports, not from every tap', async () => {
  const window = await loadApp();
  window.confirm = () => true;
  window.openSection('leak');
  window.goSec(1); window.goSec(2); window.goSec(3);
  tick(window, 'location-checks', ['Bathroom']);
  window.goSec(4);
  tick(window, 'obs-checks', ['Cracked pointing']);
  // Ticked then unticked while deciding — must not be counted.
  tick(window, 'obs-checks', ['Skylight issue']);
  [...window.document.getElementById('obs-checks').querySelectorAll('.check-item')]
    .filter((el) => el.querySelector('.check-label').textContent.trim() === 'Skylight issue')
    .forEach((el) => el.classList.remove('checked'));
  window.goSec(5); window.goSec(6);

  assert.equal(window.localStorage.getItem('jsj_checklist_use'), null, 'nothing recorded before generating');
  window.generateReport();

  const use = JSON.parse(window.localStorage.getItem('jsj_checklist_use'));
  assert.deepEqual(use.locations, { Bathroom: 1 });
  assert.deepEqual(use.observations, { 'Cracked pointing': 1 });
});

// ─────────────────────────────────────────────────────────────────
// Step timing
// ─────────────────────────────────────────────────────────────────

test('step timings record medians and discard implausibly long steps', async () => {
  const window = await loadApp();
  window.confirm = () => true;
  const realNow = Date.now;
  let clock = 1_000_000;
  window.Date.now = () => clock;
  Date.now = () => clock;

  try {
    window.openSection('leak');
    clock += 12_000; window.goSec(1);
    clock += 45_000; window.goSec(2);
    clock += 20 * 60 * 1000; window.goSec(3); // phone in a pocket
    clock += 8_000; window.goSec(4);
  } finally {
    Date.now = realNow;
  }

  const timings = JSON.parse(window.localStorage.getItem('jsj_step_timings'));
  assert.deepEqual(timings['leak:1'], [45]);
  assert.equal(timings['leak:2'], undefined, 'a 20 minute step is not a real measurement');
  assert.deepEqual(timings['leak:3'], [8]);

  window.showPage('admin');
  assert.match(window.document.getElementById('step-timing-summary').innerHTML, /leak:1/);
});
