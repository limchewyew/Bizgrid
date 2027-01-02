const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseSheet } = require('../scripts/export-sheet.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const sheet = (labels, rows) => `google.visualization.Query.setResponse(${JSON.stringify({
  table: { cols: labels.map(label => ({ label })), rows: rows.map(row => ({ c: row.map(v => ({ v })) })) }
})});`;

test('export keeps the fields the site uses and rejects bad responses', () => {
  assert.deepEqual(parseSheet(sheet(['Company Name ', 'Coordinates'], [['Acme', '1,2']])), [{ 'Company Name': 'Acme' }]);
  assert.throws(() => parseSheet(sheet(['Company Name'], [])));
  assert.throws(() => parseSheet(sheet(['Other'], [['x']])));
});

test('site uses the saved copy and falls back to the live sheet', async () => {
  const load = async saved => {
    const urls = [];
    const context = vm.createContext({
      document: { addEventListener() {} },
      console: { warn() {}, error() {} },
      fetch: async url => {
        urls.push(url);
        if (url === 'companies.json') return saved;
        return { ok: true, text: async () => sheet(['Company Name'], [['Live']]) };
      }
    });
    vm.runInContext(script, context);
    const rows = await vm.runInContext('fetchDataset()', context);
    return { name: rows[0]['Company Name'], requests: urls.length };
  };

  assert.deepEqual(await load({ ok: true, json: async () => [{ 'Company Name': 'Saved' }] }), { name: 'Saved', requests: 1 });
  assert.deepEqual(await load({ ok: false }), { name: 'Live', requests: 2 });
});
