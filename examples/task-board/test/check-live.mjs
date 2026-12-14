/* Manual check against the live contract: node test/check-live.mjs
   It loads app.js in a tiny fake DOM and prints what the board reads from Base mainnet. */
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
const elements = Object.fromEntries(ids.map((id) => [id, {
  id, hidden: false, textContent: '', value: 'all', innerHTML: '', href: '',
  addEventListener() {}, appendChild() {}, querySelector() { return elements.tbody; }
}]));
elements.tbody = { innerHTML: '' };
const document = {
  getElementById: (id) => elements[id],
  querySelector: (sel) => (sel.includes('tbody') ? elements.tbody : undefined),
  createElement: () => ({})
};
const window = {};
const context = { window, document, fetch, URLSearchParams, location: { search: '' }, setTimeout, console, BigInt, Buffer };
context.window.SIC_BOARD_CONFIG = undefined;
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL('../config.js', import.meta.url), 'utf8'), context);
vm.runInContext(fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8'), context);

await new Promise((r) => setTimeout(r, 6000));
console.log('version :', elements.version.textContent);
console.log('fee     :', elements.fee.textContent);
console.log('summary :', elements.summary.textContent);
console.log('error   :', elements.error.hidden ? '(none)' : elements.error.textContent);
console.log(elements.tbody.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
