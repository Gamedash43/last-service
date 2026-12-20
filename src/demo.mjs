import { readFileSync } from 'node:fs';
import { decide, searches, parse } from './cases.mjs';
import { assess } from './clock.mjs';

const [, , place = 'quay', serviceDate] = process.argv;
const read = path => readFileSync(path, 'utf8');
if (place === '--json') {
  console.log(JSON.stringify(assess(JSON.parse(read(0))), null, 2));
} else if (Object.hasOwn(searches, place)) {
  const rows = searches[place][1].map(id => ({ id, input:parse(read('cards/' + id + '.md')) }));
  const result = decide(place, rows, serviceDate);
  console.log(JSON.stringify(result, null, 2));
  if (result.reason === 'identify-departure')
    console.log('Which outbound service date? ' + rows.map(r => r.input.departure.date).join(' or '));
} else {
  console.error('Use one of ' + Object.keys(searches).join(', ') + ' or --json on stdin.');
  process.exitCode = 1;
}
