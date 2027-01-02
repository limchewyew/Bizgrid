const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('country and activity searches narrow options without changing selections', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = {};
  function element() {
    return {
      children: [], listeners: {}, value: '', hidden: false,
      addEventListener(type, handler) { this.listeners[type] = handler; },
      setAttribute() {},
      replaceChildren() { this.children = []; },
      append(...children) { this.children.push(...children); },
      appendChild(child) { this.children.push(child); },
      get textContent() { return this.children.map(child => child.textContent || '').join(''); },
      set textContent(value) { this.children = [{ textContent: value }]; }
    };
  }
  for (const id of ['filter-wrap', 'filter-panel', 'filter-toggle', 'filter-close', 'clear-filters',
    ...['country', 'region', 'employees', 'revenue', 'activity'].flatMap(key => [`filter-${key}`, `summary-${key}`]),
    ...['country', 'activity'].flatMap(key => [`search-${key}`, `no-results-${key}`])]) elements[id] = element();
  const document = {
    addEventListener() {},
    getElementById(id) { return elements[id]; },
    createElement() { return element(); },
    createTextNode(textContent) { return { textContent }; },
    querySelectorAll(selector) {
      if (selector === '.year-range input') return [];
      const match = selector.match(/^#filter-(\w+) (.+)$/);
      if (!match) return [];
      const labels = elements[`filter-${match[1]}`].children;
      return match[2] === '.filter-option' ? labels : labels.map(label => label.children[0]);
    }
  };
  const context = vm.createContext({ document });
  vm.runInContext(script, context);
  vm.runInContext(`
    applyFiltersAndSort = () => {};
    allCompanies = [
      { Country: 'Malaysia', Activity: 'Manufacturing' },
      { Country: 'Singapore', Activity: 'Consulting' }
    ];
    setupFilterMenu();
    populateFilterOptions();
  `, context);
  const search = (key, value) => {
    elements[`search-${key}`].value = value;
    elements[`search-${key}`].listeners.input();
  };
  const options = key => elements[`filter-${key}`].children;
  const visible = key => options(key).filter(option => !option.hidden).map(option => option.textContent);

  search('country', '  MALAY  ');
  assert.deepEqual(visible('country'), ['Malaysia']);
  const malaysia = options('country').find(option => option.textContent === 'Malaysia').children[0];
  malaysia.checked = true;
  elements['filter-country'].listeners.change({ target: malaysia });
  search('country', 'sing');
  assert.deepEqual(visible('country'), ['Singapore']);
  assert.equal(malaysia.checked, true);
  assert.equal(vm.runInContext('filters.country.has("malaysia")', context), true);

  search('activity', 'FACTUR');
  assert.deepEqual(visible('activity'), ['Manufacturing']);
  search('activity', 'not found');
  assert.deepEqual(visible('activity'), []);
  assert.equal(elements['no-results-activity'].hidden, false);
  assert.deepEqual(visible('country'), ['Singapore']);
  search('activity', '');
  assert.equal(elements['no-results-activity'].hidden, true);
  assert.deepEqual(visible('activity'), ['Consulting', 'Manufacturing']);

  elements['clear-filters'].listeners.click();
  assert.equal(elements['search-country'].value, '');
  assert.deepEqual(visible('country'), ['Malaysia', 'Singapore']);
  assert.equal(malaysia.checked, false);
  assert.equal(vm.runInContext('filters.country.size', context), 0);
});
