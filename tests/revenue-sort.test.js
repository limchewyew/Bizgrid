const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('revenue header sorts the requested ranges in both directions, with unknown values last', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const context = vm.createContext({
    document: {
      addEventListener() {},
      getElementById() { return { value: '' }; }
    }
  });
  vm.runInContext(script, context);
  vm.runInContext(`
    getYearRange = () => ({ min: null, max: null, error: '' });
    updateSortHeaders = () => {};
    updateFilterBadge = () => {};
    renderCurrentPage = () => {};
  `, context);

  const ranges = [
    'Less than $1M', '$1M to $10M', '$10M to $50M',
    '$50M to $100M', '$100M to $500M', '$500M to $1B',
    '$1B to $10B', '$10B to $50B', '$50B+'
  ];
  context.companies = [
    ...ranges.slice().reverse().map((range, i) => ({ 'Company Name': `Company ${i}`, 'Revenue range': range })),
    { 'Company Name': 'Unknown B', 'Revenue range': '-' },
    { 'Company Name': 'Unknown A', 'Revenue range': '' }
  ];
  vm.runInContext('allCompanies = companies; toggleSort("Revenue range")', context);
  const sortedRanges = () => Array.from(vm.runInContext('filteredCompanies.map(item => item["Revenue range"])', context));
  assert.deepEqual(sortedRanges(), [...ranges, '', '-']);

  vm.runInContext('toggleSort("Revenue range")', context);
  assert.deepEqual(sortedRanges(), [...ranges.slice().reverse(), '', '-']);

  vm.runInContext('toggleSort("Company Name"); toggleSort("Revenue range")', context);
  assert.deepEqual(sortedRanges(), [...ranges, '', '-']);
});

test('navigation menu opens and closes, while Tierlist Maker remains disabled', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const documentListeners = {};
  const toggleListeners = {};
  const attributes = {};
  const panel = { hidden: true };
  const toggle = {
    addEventListener(type, listener) { toggleListeners[type] = listener; },
    setAttribute(name, value) { attributes[name] = value; }
  };
  const wrap = { contains(target) { return target === 'inside'; } };
  const context = vm.createContext({
    document: {
      querySelector() { return wrap; },
      getElementById() { return panel; },
      addEventListener(type, listener) { documentListeners[type] = listener; }
    }
  });
  context.document.getElementById = id => id === 'navigation-menu' ? panel : toggle;
  vm.runInContext(script, context);
  vm.runInContext('setupNavigationMenu()', context);

  toggleListeners.click();
  assert.equal(panel.hidden, false);
  assert.equal(attributes['aria-expanded'], 'true');
  assert.equal(attributes['aria-label'], 'Close navigation menu');

  documentListeners.keydown({ key: 'Escape' });
  assert.equal(panel.hidden, true);
  assert.equal(attributes['aria-expanded'], 'false');
  assert.equal(attributes['aria-label'], 'Open navigation menu');

  toggleListeners.click();
  documentListeners.click({ target: 'outside' });
  assert.equal(panel.hidden, true);
  assert.match(html, /<button[^>]*class="menu-option"[^>]*disabled[^>]*>Tierlist Maker/);
});
