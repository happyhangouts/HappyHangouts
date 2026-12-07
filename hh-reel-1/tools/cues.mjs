// Write the subtitle cues exactly as the page shows them: node tools/cues.mjs <project> <out.json>
import fs from 'fs';
import { openDemo, closeServer } from '/root/lemo-opuscar/core/render/page.mjs';
const [dir, out] = process.argv.slice(2);
const { browser, page } = await openDemo(dir, { w: 1080, h: 1920, q: '', gl: false });
const cues = await page.evaluate(() => window.SUBBOX().map(b => ({ t0: b.t0, t1: b.t1 })));
const text = await page.evaluate(async () => (await import('./film.js')).CUE_LIST.map(c => c.text));
fs.writeFileSync(out, JSON.stringify(cues.map((c, i) => ({ ...c, text: text[i] })), null, 1));
await browser.close(); closeServer(); console.log('cues', cues.length, '→', out);
