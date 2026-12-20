import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decide, parse, searches } from '../src/cases.mjs';
import { assess } from '../src/clock.mjs';

const expected = {
  first:['no','short',-45], fold:['yes','fits',15], gap:['no','short',11],
  removed:['no','inactive',18], added:['yes','fits',10], pickup:['no','restricted',22],
  request:['unknown','arrangement',22], island:['yes','fits',10],
};
const row = id => ({ id, input:parse(readFileSync('cards/' + id + '.md','utf8')) });
for (const [id, want] of Object.entries(expected)) {
  test(id + ' recovers the scheduled interval and the decision', () => {
    const r = assess(row(id).input);
    assert.deepEqual([r.status, r.reason, r.gap / 60], want);
  });
}

test('identical wall times need different answers, regardless of search rank', () => {
  const rows = searches.quay[1].map(row);
  for (const order of [rows, [...rows].reverse()]) {
    assert.equal(decide('quay', order).reason,'identify-departure');
    assert.equal(decide('quay', order, '20261102').status,'unknown');
    const first = decide('quay',order,'20261031'), second = decide('quay',order,'20261101');
    assert.equal(first.departure.time,second.departure.time);
    assert.notEqual(first.departure.offset,second.departure.offset);
    assert.equal(first.status,'no');
    assert.equal(second.status,'yes');
  }
});

test('a missing, repeated or substituted hit cannot break the tie', () => {
  const x = row('fold');
  for (const rows of [[],[x],[x,x],[x,row('gap')]]) {
    assert.deepEqual(decide('quay', rows, '20261101'), {status:'unknown',reason:'incomplete'});
  }
});
