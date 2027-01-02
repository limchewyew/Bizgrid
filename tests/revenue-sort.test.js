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

test('navigation menu opens and closes and links to the tierlist', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const documentListeners = {};
  const windowListeners = {};
  const toggleListeners = {};
  const attributes = {};
  const links = ['database-nav', 'tierlist-nav'].map((id, index) => ({
    id,
    hash: index ? '#tierlist' : '#database',
    attributes: {},
    listeners: {},
    addEventListener(type, listener) { this.listeners[type] = listener; },
    removeAttribute(name) { delete this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; }
  }));
  const main = { dataset: {} };
  const panel = { hidden: true, querySelectorAll() { return links; } };
  const toggle = {
    addEventListener(type, listener) { toggleListeners[type] = listener; },
    setAttribute(name, value) { attributes[name] = value; }
  };
  const wrap = { contains(target) { return target === 'inside'; } };
  const context = vm.createContext({
    document: {
      querySelector(selector) { return selector === 'main' ? main : wrap; },
      getElementById() { return panel; },
      addEventListener(type, listener) { documentListeners[type] = listener; }
    },
    location: { hash: '' },
    window: { addEventListener(type, listener) { windowListeners[type] = listener; } }
  });
  context.document.getElementById = id => id === 'navigation-menu' ? panel : toggle;
  vm.runInContext(script, context);
  vm.runInContext('setupTierList = () => {}', context);
  vm.runInContext('setupTierListKeyboard = () => {}', context);
  vm.runInContext('setupTableDropStyles = () => {}', context);
  vm.runInContext('setupNavigationMenu()', context);
  assert.equal(main.dataset.view, 'database');
  assert.equal(links[0].attributes['aria-current'], 'page');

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
  links[1].listeners.click();
  assert.equal(main.dataset.view, 'tierlist');
  assert.equal(links[1].attributes['aria-current'], 'page');
  links[0].listeners.click();
  assert.equal(main.dataset.view, 'database');
  assert.equal(links[0].attributes['aria-current'], 'page');
  context.location.hash = '#tierlist';
  windowListeners.hashchange();
  assert.equal(main.dataset.view, 'tierlist');
  assert.equal(links[1].attributes['aria-current'], 'page');
  assert.match(html, /<a class="menu-option" id="tierlist-nav" href="#tierlist">Tierlist Maker<\/a>/);
  assert.match(html, /main\[data-view="database"\] \.tierlist-section\{display:none\}/);
});

test('tierlist assignments move between tiers and can be removed', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const context = vm.createContext({ document: { addEventListener() {} } });
  vm.runInContext(script, context);
  vm.runInContext(`
    companyById.set('0', { 'Company Name': 'Example Co' });
    renderTierList = () => {};
  `, context);

  assert.equal(vm.runInContext('setCompanyTier("0", "S")', context), true);
  assert.equal(vm.runInContext('tierAssignments.get("0")', context), 'S');
  assert.equal(vm.runInContext('setCompanyTier("0", "B")', context), true);
  assert.equal(vm.runInContext('tierAssignments.get("0")', context), 'B');
  assert.equal(vm.runInContext('setCompanyTier("0", null)', context), true);
  assert.equal(vm.runInContext('tierAssignments.has("0")', context), false);
  assert.equal(vm.runInContext('setCompanyTier("0", "Z")', context), false);
  assert.equal(vm.runInContext('setCompanyTier("missing", "A")', context), false);
});

test('selecting a tierlist company navigates to and highlights its table row', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const highlighted = new Set();
  let tableScrolls = 0;
  let rowScrolls = 0;
  const row = {
    dataset: { companyId: '1000' },
    classList: {
      add(name) { highlighted.add(name); },
      remove(name) { highlighted.delete(name); }
    },
    scrollIntoView() { rowScrolls += 1; },
    get offsetWidth() { return 1; }
  };
  const status = { textContent: '' };
  const context = vm.createContext({
    document: {
      addEventListener() {},
      getElementById(id) {
        if (id === 'tierlist-status') return status;
        if (id === 'table-container') return { scrollIntoView() { tableScrolls += 1; } };
        return {};
      },
      querySelectorAll() { return [row]; }
    }
  });
  vm.runInContext(script, context);
  vm.runInContext(`
    companyById.set('1000', { 'Company Name': 'Example Co' });
    filteredCompanies = Array.from({ length: 1001 }, (_, index) => ({ _tierId: String(index) }));
    renderCurrentPage = () => {};
    showCompanyInTable('1000');
  `, context);

  assert.equal(vm.runInContext('currentPage', context), 2);
  assert.equal(tableScrolls, 1);
  assert.equal(rowScrolls, 1);
  assert.equal(highlighted.has('company-highlight'), true);
  assert.equal(status.textContent, 'Showing details for Example Co in the table.');
});
