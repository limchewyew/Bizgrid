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
