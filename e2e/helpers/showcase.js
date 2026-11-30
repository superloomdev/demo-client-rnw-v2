// Info: Shared e2e helpers: the library catalog as the host installed it,
// page opening with error collection, and the accessibility-tree serializer
// the identity test compares across profiles.
import { expect } from '@playwright/test';

import { catalog } from '../../hosts/web/node_modules/@superloomdev/rnw-components/catalog.js';

export { catalog };

export const PROFILES = ['default', 'carbon'];

// Families in catalog order
export const FAMILIES = catalog.reduce(function (out, entry) {
  if (!out.includes(entry.family)) {
    out.push(entry.family);
  }
  return out;
}, []);


/********************************************************************
Open a path and collect every page error, console error, failed
request and 4xx/5xx response while it loads.

@param {Object} page - Playwright page
@param {String} path - Path with query

@return {Promise<Array>} - The collected errors (live array)
*********************************************************************/
export async function openPage (page, path) {

  const errors = [];
  page.on('pageerror', function (error) {
    errors.push('pageerror: ' + error.message);
  });
  page.on('console', function (message) {
    if (message.type() === 'error') {
      errors.push('console: ' + message.text());
    }
  });
  page.on('requestfailed', function (request) {
    errors.push('requestfailed: ' + request.url() + ' ' + (request.failure() ? request.failure().errorText : ''));
  });
  page.on('response', function (response) {
    if (response.status() >= 400) {
      errors.push('http ' + response.status() + ': ' + response.url());
    }
  });
  await page.goto(path);

  return errors;

}


/********************************************************************
Wait until a family page has rendered every cell it should, and its
cells have settled: a component that fits its content by measuring it
(a breadcrumb trail gathering items behind its overflow, a dialog sized
from its layer) draws a first pass before that measure lands.

@param {Object} page   - Playwright page
@param {String} family - Family name

@return {Promise<Number>} - The expected cell count
*********************************************************************/
export async function waitForFamily (page, family, build) {

  const expected = catalog.filter(function (entry) {
    return entry.family === family;
  }).reduce(function (sum, entry) {
    return sum + entry.sample.filter(function (state) {
      return state.cell !== false;
    }).length;
  }, 0);
  await expect(page.locator('[data-cell="true"]')).toHaveCount(expected, { timeout: 20000 });
  if (build !== undefined) {
    await waitForBuild(page, '[data-testid="family-' + family + '"]', build);
  }
  await waitForSettled(page);

  return expected;

}


/********************************************************************
Wait until the cells' text and the layout boxes of their controls stay
unchanged for a quiet interval. Layout boxes (offset sizes) ignore
transforms, so a spinning or sliding animation does not count as a change.

@param {Object} page - Playwright page

@return {Promise<void>}
*********************************************************************/
export async function waitForSettled (page) {

  const QUIET_MS = 600;
  const LIMIT_MS = 10000;
  const start = Date.now();
  let previous = null;
  let since = Date.now();
  // Sample the signature until it holds for the quiet interval
  while (Date.now() - start < LIMIT_MS) {
    const signature = await page.evaluate(function () {
      return Array.from(document.querySelectorAll('[data-cell="true"]')).map(function (cell) {
        const boxes = Array.from(cell.querySelectorAll('[role], input, a')).map(function (node) {
          return node.offsetWidth + 'x' + node.offsetHeight;
        }).join(',');
        return cell.innerText + '|' + boxes;
      }).join('\n');
    });
    if (signature !== previous) {
      previous = signature;
      since = Date.now();
    } else if (Date.now() - since >= QUIET_MS) {
      return;
    }
    await page.waitForTimeout(150);
  }
  // A page that never holds still is a failure, not a pass
  throw new Error('the family cells did not settle within ' + LIMIT_MS + ' ms');

}


/********************************************************************
Wait until the element matching a selector reports the expected build:
its data-form, data-adaptive, data-textScale or data-dir attribute reads
the given value. The page renders once before the window-derived form
class and the provider's options rebuild settle, so a measurement that
skips this wait can read the first paint. Playwright's attribute
expectation names the actual value when it fails.

@param {Object} page     - Playwright page
@param {String} selector - Selector of the build-reporting element
@param {Object} build    - Expected values: form, adaptive, textScale, dir

@return {Promise<void>}
*********************************************************************/
export async function waitForBuild (page, selector, build) {

  for (const key of Object.keys(build)) {
    // react-native-web renders dataSet keys kebab-cased (textScale -> data-text-scale)
    const attribute = 'data-' + key.replace(/[A-Z]/g, function (letter) {
      return '-' + letter.toLowerCase();
    });
    await expect(page.locator(selector)).toHaveAttribute(attribute, String(build[key]), { timeout: 20000 });
  }

}


/********************************************************************
Serialize the accessibility tree of every cell body: tag, role, aria-*,
tabindex, disabled and text per element; an svg is one leaf; an aria-hidden
subtree is not in the tree.

@param {Object} page - Playwright page

@return {Promise<Object>} - "Component/state" -> lines
*********************************************************************/
export async function getA11yTrees (page) {

  return page.evaluate(function () {
    const out = {};
    for (const cell of document.querySelectorAll('[data-cell="true"]')) {
      const lines = [];
      const walk = function (node, depth) {
        // A node hidden from assistive technology takes its subtree with it
        if (node.getAttribute('aria-hidden') === 'true') {
          return;
        }
        const parts = [node.tagName.toLowerCase()];
        const names = Array.from(node.attributes).map(function (attribute) {
          return attribute.name;
        }).filter(function (name) {
          return name === 'role' || name.indexOf('aria-') === 0 || name === 'tabindex' || name === 'disabled';
        }).sort();
        for (const name of names) {
          parts.push(name + '=' + node.getAttribute(name));
        }
        const text = Array.from(node.childNodes).filter(function (child) {
          return child.nodeType === 3;
        }).map(function (child) {
          return child.textContent.trim();
        }).filter(Boolean).join(' ');
        if (text) {
          // Whitespace is compared empty-handed: a theme's format choice
          // may space a run without changing what it says
          parts.push('text=' + JSON.stringify(text.replace(/\s/g, '')));
        }
        lines.push('  '.repeat(depth) + parts.join(' '));
        // An svg or an img-role node is one accessible node; its children
        // are drawing (ARIA marks an img's descendants presentational), and
        // a theme may draw the same picture with a different construction
        if (node.tagName.toLowerCase() === 'svg' || node.getAttribute('role') === 'img') {
          return;
        }
        for (const child of node.children) {
          walk(child, depth + 1);
        }
      };
      for (const child of cell.querySelector('[data-part="body"]').children) {
        walk(child, 0);
      }
      out[cell.getAttribute('data-component') + '/' + cell.getAttribute('data-state')] = lines;
    }
    return out;
  });

}
