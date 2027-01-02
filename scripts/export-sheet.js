// Saves the Google Sheet as companies.json so visitors don't wait on Google.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// Read the URL from index.html so there is only one place to change it.
const sheetUrl = vm.runInNewContext(html.match(/const SHEET_URL=('[^']+')/)[1]);

function parseSheet(text) {
  const json = JSON.parse(text.substring(text.indexOf('{'), text.lastIndexOf('}') + 1));
  if (json.status === 'error') throw new Error('Google Sheets returned an error');
  const headers = json.table.cols.map(col => col.label ? col.label.trim() : '');
  const rows = json.table.rows.map(row => {
    const entry = {};
    row.c.forEach((cell, index) => {
      const key = headers[index];
      if (key && key !== 'Coordinates') entry[key] = cell && cell.v != null ? cell.v : '';
    });
    return entry;
  });
  // Never replace a good copy with an empty or unexpected response.
  if (!rows.length || !headers.includes('Company Name')) throw new Error('Sheet data is empty or missing "Company Name"');
  return rows;
}

async function main() {
  const response = await fetch(sheetUrl, { signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const rows = parseSheet(await response.text());
  fs.writeFileSync(path.join(root, 'companies.json'), `[\n${rows.map(row => JSON.stringify(row)).join(',\n')}\n]\n`);
  console.log(`Saved ${rows.length} records`);
}

if (require.main === module) {
  main().catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = { parseSheet };
