import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './helpers.mjs';

// prices.json is the single source of truth for rates and item prices.
// Precedence on each device: admin override (localStorage) → prices.json →
// hardcoded fallback. A one-time migration clears device copies whenever the
// central file changes, but only per-value: a rate/item is only cleared when
// the central file can actually supply it.

const CENTRAL = {
  updated: '2026-08-01',
  rates: { labour_rate: 450, gc_rate: 240, admin_cost_rate: 130, harness_cost_rate: 170, rubbish_cost: 66 },
  item_prices: { 'Replace broken tiles': 40, 'Repoint ridge caps': null },
};

test('hardcoded fallbacks apply when offline with nothing stored', async () => {
  const window = await loadApp(); // fetch rejects
  assert.equal(window.getLabourRate(), 400);
  assert.equal(window.getGCRate(), 230);
  assert.equal(window.getAdminCostRate(), 127);
  assert.equal(window.getHarnessCostRate(), 160);
  assert.equal(window.getItemPrice('Replace broken tiles'), null);
});

test('central rates and item prices apply when prices.json loads', async () => {
  const window = await loadApp({ prices: CENTRAL });
  assert.equal(window.getLabourRate(), 450);
  assert.equal(window.getGCRate(), 240);
  assert.equal(window.getAdminCostRate(), 130);
  assert.equal(window.getHarnessCostRate(), 170);
  assert.equal(window.getItemPrice('Replace broken tiles'), 40);
  assert.equal(window.getItemPrice('Repoint ridge caps'), null); // null centrally = unpriced
});

test('migration clears a pre-existing device rate so the central rate wins', async () => {
  const window = await loadApp({
    seedStorage: { jsj_labour_rate: '999' },
    prices: CENTRAL,
  });
  assert.equal(window.localStorage.getItem('jsj_labour_rate'), null, 'device rate should be cleared by migration');
  assert.equal(window.getLabourRate(), 450);
});

test('migration clears a device item price only when the central file prices that item', async () => {
  const window = await loadApp({
    seedStorage: { jsj_prices: { 'Replace broken tiles': 25, 'Repoint ridge caps': 33 } },
    prices: CENTRAL,
  });
  // Priced centrally ($40) → device copy cleared, central applies
  assert.equal(window.getItemPrice('Replace broken tiles'), 40);
  assert.equal(window.loadPrices()['Replace broken tiles'], undefined);
  // null centrally → device price kept (never silently unpriced)
  assert.equal(window.getItemPrice('Repoint ridge caps'), 33);
});

test('a deliberate override set after migration wins until the next publish', async () => {
  const window = await loadApp({ prices: CENTRAL });
  assert.equal(window.getLabourRate(), 450);
  window.localStorage.setItem('jsj_labour_rate', '500');
  assert.equal(window.getLabourRate(), 500);
});

test('migration does not re-run for an unchanged prices.json', async () => {
  const window = await loadApp({ prices: CENTRAL });
  // Signature already recorded for CENTRAL; a later override must survive a
  // re-check against the same file content.
  window.localStorage.setItem('jsj_labour_rate', '500');
  window.maybeMigrateToCentralPrices();
  assert.equal(window.getLabourRate(), 500, 'override should survive when central prices are unchanged');
});

test('exportPricesJson round-trips rates, item prices and rubbish_cost', async () => {
  const window = await loadApp({
    seedStorage: { jsj_labour_rate: '500' },
  });
  window.setItemPrice('Replace broken tiles', 33);
  window.exportPricesJson(); // no clipboard in jsdom → falls back to prompt(), captured by helper
  const out = JSON.parse(window.__promptCapture);
  assert.equal(out.rates.labour_rate, 500);
  assert.equal(out.rates.gc_rate, 230);
  assert.equal(out.rates.admin_cost_rate, 127);
  assert.equal(out.rates.harness_cost_rate, 160);
  assert.equal(out.rates.rubbish_cost, 66, 'rubbish_cost must pass through even though this app never uses it');
  assert.equal(out.item_prices['Replace broken tiles'], 33);
  assert.equal(out.item_prices['Repoint ridge caps'], null, 'unpriced items export as null, not 0');
  assert.match(out.updated, /^\d{4}-\d{2}-\d{2}$/);
});
