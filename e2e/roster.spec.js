// Info: The whole-roster showcase end to end: the index reports the exact
// build progress and every family page draws a cell grid for each of its
// roster rows. The expected counts are computed from the roster data
// itself, not the page code.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { catalog, openPage, waitForFamily } from './helpers/showcase.js';

const roster = JSON.parse(readFileSync(join(process.cwd(), 'hosts/web/node_modules/@superloomdev/rnw-components/data/roster.json'), 'utf8'));


// Family groups in roster order
const GROUPS = [];
for (const row of roster.rows) {
  let group = GROUPS.find(function (candidate) {
    return candidate.family === row.family;
  });
  if (!group) {
    group = { family: row.family, rows: [] };
    GROUPS.push(group);
  }
  group.rows.push(row);
}
const BUILT = catalog.length;
const TOTAL = roster.rows.length;


test('the index reports the exact build progress', async function ({ page }) {
  const errors = await openPage(page, '/');
  await expect(page.getByTestId('showcase-progress')).toContainText(BUILT + ' of ' + TOTAL);
  expect(BUILT).toBe(215);
  expect(TOTAL).toBe(215);
  expect(errors).toEqual([]);
});

for (const group of GROUPS) {
  test(group.family + ': a cell grid for every roster row', async function ({ page }) {
    const errors = await openPage(page, '/showcase/' + group.family + '?profile=carbon');
    await waitForFamily(page, group.family, { textScale: '1' });
    expect(await page.getByTestId('family-title').count()).toBeGreaterThan(0);
    expect(await page.locator('[data-testid^="todo-"]').count()).toBe(0);
    expect(await page.locator('[data-testid="cell-grid"]').count()).toBe(group.rows.length);
    expect(errors).toEqual([]);
  });
}
