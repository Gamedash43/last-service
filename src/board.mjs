import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parse } from './cases.mjs';
import { assess } from './clock.mjs';

const read = file => readFileSync(file, 'utf8');
const emit = (name, data) => process.argv.includes('--check')
  ? assert.equal(read(name), data, 'Rebuild ' + name + ' with node src/board.mjs')
  : writeFileSync(name, data);

const cards = ['first','fold'].map(id => parse(read('cards/' + id + '.md')));
const [early,late] = cards.map(assess);
const min = x => x / 60;
const short = row => row.time.slice(0,5);
const utc = row => row.utc.slice(11,16);
const events = [early.departure,late.arrival,late.departure];
const x = ms => 100 + (ms - events[0].ms) / (events[2].ms - events[0].ms) * 960;
const labels = ['FIRST TRAIN','YOU ARRIVE','SECOND TRAIN'];
const colors = ['#ffa686','#f8fbff','#92f4ce'];
const graphic = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1160 398" role="img" aria-labelledby="title desc">
<title id="title">Two departures at 01:10</title>
<desc id="desc">At Quay the first train leaves 45 minutes before you arrive. The second train leaves 15 minutes after you arrive. Times on the lower row are UTC.</desc>
<rect width="1160" height="398" rx="16" fill="#101c2c"/>
<g font-family="Arial,Helvetica,sans-serif" font-size="18" fill="#cedaea">
<rect x="40" y="28" width="58" height="33" rx="6" fill="#ffce50"/>
<text x="69" y="51" text-anchor="middle" fill="#101c2c" font-weight="bold">Q1</text>
<text x="114" y="52" font-weight="bold" font-size="22" fill="#ffffff">Quay</text>
<text x="1117" y="51" text-anchor="end" letter-spacing="1.2">01 NOV 2026 · NEW YORK TIME</text>
<path d="M40 87H1120" stroke="#3a4960"/>
<g text-anchor="middle">
<path d="M100 237H1060" stroke="#445971" stroke-width="9" stroke-linecap="round"/>
<path d="M820 237H1060" stroke="#92f4ce" stroke-width="9"/>
${Array.from({length:59},(_,i) => {
  const u=116+i*16;
  return '<path d="M' + u + ' 253v' + ((i+1)%5 ? 4 : 10) + '" stroke="#8298ab"/>';
}).join('')}
<path d="M900 109V263" stroke="#ffce50" stroke-width="2" stroke-dasharray="4 6"/>
<text x="460" y="221" font-size="20">${-min(early.gap)} min before arrival</text>
${events.map((event,i) => `<g transform="translate(${x(event.ms)} 0)">
<text y="132" fill="${colors[i]}" font-size="16" font-weight="bold" letter-spacing="1">${labels[i]}</text>
<text y="187" fill="${colors[i]}" font-family="monospace" font-size="48" font-weight="bold">${short(event)}</text>
<circle cy="237" r="14" fill="#101c2c" stroke="${colors[i]}" stroke-width="7"/>
<text y="296" font-family="monospace" font-size="21">${utc(event)}Z</text>
</g>`).join('')}
</g>
<rect x="40" y="328" width="1080" height="47" rx="7" fill="#1e3045"/>
<text x="60" y="359" font-size="20" fill="#ffce50">At 06:00 UTC, the clock rolls back to 01:00.</text>
<text x="1100" y="359" font-size="20" fill="#92f4ce" text-anchor="end" font-weight="bold">Second train · ${min(late.gap)} min after arrival</text>
</g></svg>\n`;
emit('quay.svg', graphic);

// Bundle only the two public cards and the same clock implementation as the CLI.
const template = read('src/board.html');
const payload = JSON.stringify(cards).replaceAll('<', '\\u003c');
emit('quay.html',template.replace('<!-- diagram -->', () => graphic)
  .replace('/* engine */', () => read('src/clock.mjs').replace(/^export /gm,''))
  .replace('/* input */', () => payload));
