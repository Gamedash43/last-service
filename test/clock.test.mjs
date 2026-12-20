import assert from 'node:assert/strict';
import test from 'node:test';
import { assess, display, instant } from '../src/clock.mjs';

const zone = 'America/New_York';
const event = (date, time) => ({ date, time, base: true, exception: 0, access: 0 });
const arrival = Object.freeze(event('20261031', '25:55:00'));
const departure = Object.freeze(event('20261101', '1:10:00'));
const trip = Object.freeze({ zone, arrival, departure, minimum: 900 });

function verdict(input, status, reason) {
  const result = assess(input);
  assert.deepEqual([result.status, result.reason], [status, reason], JSON.stringify(input));
  return result;
}

test('fall back makes the second 01:10 later than the first 01:55', () => {
  const r = verdict(trip, 'yes', 'fits');
  assert.equal(r.arrival.utc, '2026-11-01T05:55:00Z');
  assert.equal(r.departure.utc, '2026-11-01T06:10:00Z');
  assert.equal(r.gap, 900);
  const reverse = verdict({ ...trip, arrival: departure, departure: arrival, minimum: 0 }, 'no', 'short');
  assert.equal(reverse.gap, -r.gap);
});

test('spring forward leaves just 15 minutes between 01:55 and 03:10', () => {
  const r = verdict({
    zone, arrival: event('20260307', '25:55:00'), departure: event('20260308', '03:10:00'),
    minimum: 1200,
  }, 'no', 'short');
  assert.equal(r.gap, 900);
  assert.equal(r.margin, -300);
});

test('one elapsed second spans a half-hour jump on Lord Howe Island', () => {
  const tz = 'Australia/Lord_Howe';
  const before = instant('20261004', '02:29:59', tz);
  assert.equal(display(before, tz).time, '01:59:59');
  assert.deepEqual(display(before + 1000, tz), {
    date: '2026-10-04', time: '02:30:00', offset: '+11:00', utc: '2026-10-03T15:30:00Z',
  });
});

test('subsecond inputs truncate without corrupting the offset at a fold', () => {
  const fold = Date.parse('2026-11-01T06:00:00Z');
  assert.deepEqual(display(fold - 1, zone), {
    date: '2026-11-01', time: '01:59:59', offset: '-04:00', utc: '2026-11-01T05:59:59Z',
  });
  assert.deepEqual(display(fold + 123, zone), {
    date: '2026-11-01', time: '01:00:00', offset: '-05:00', utc: '2026-11-01T06:00:00Z',
  });
});

test('a skipped local date cannot silently roll to an adjacent service day', () => {
  const skipped = event('20111230', '12:00:00');
  assert.throws(() => instant(skipped.date, skipped.time, 'Pacific/Apia'));
  verdict({ ...trip, zone: 'Pacific/Apia', arrival: skipped }, 'unknown', 'input');
});

test('a service date keeps its own flags beyond midnight, including leap day', () => {
  const late = event('20240229', '24:00:00');
  const next = event('20240301', '0:00:00');
  const ride = { zone, arrival: late, departure: next, minimum: 0 };
  assert.equal(verdict(ride, 'yes', 'fits').gap, 0);
  verdict({ ...ride, arrival: { ...late, exception: 2 } }, 'no', 'inactive');
  assert.equal(instant('20261231', '47:59:59', 'UTC'), Date.parse('2027-01-01T23:59:59Z'));
});

test('elapsed service seconds stay linear through offset changes', () => {
  for (const date of ['20260307', '20260308', '20261031', '20261101']) {
    const start = instant(date, '00:00:00', zone);
    for (let h = 0; h < 48; h++) {
      assert.equal(instant(date, h + ':00:00', zone) - start, h * 3_600_000);
    }
  }
});

test('the minimum is inclusive and changes margin without changing elapsed time', () => {
  for (const minimum of [0, 899, 900, 901, 86400]) {
    const r = assess({ ...trip, minimum });
    assert.equal(r.status, minimum <= 900 ? 'yes' : 'no');
    assert.equal(r.gap, 900);
    assert.equal(r.margin, 900 - minimum);
  }
});

for (const leg of ['arrival', 'departure']) {
  const change = fields => ({ ...trip, [leg]: { ...trip[leg], ...fields } });

  test(leg + ' calendar additions and removals override the base schedule', () => {
    verdict(change({ base: false }), 'no', 'inactive');
    verdict(change({ base: false, exception: 1 }), 'yes', 'fits');
    verdict(change({ exception: 2 }), 'no', 'inactive');
  });

  test(leg + ' access distinguishes a ban from an arrangement', () => {
    verdict(change({ access: 1 }), 'no', 'restricted');
    for (const access of [2, 3]) verdict(change({ access }), 'unknown', 'arrangement');
  });

  test(leg + ' rejects unsupported flags, extra fields and impossible dates', () => {
    for (const fields of [
      { base: 1 }, { exception: '1' }, { exception: 3 }, { access: -1 }, { access: 4 },
      { date: '20260229' }, { date: '21000101' }, { date: 20261031 }, { realtime: true },
      { time: '48:00:00' }, { time: '1:60:00' }, { time: '01:10:60' }, { time: '1:10' },
    ]) verdict(change(fields), 'unknown', 'input');
  });
}

test('invalid or incomplete requests emit no timing claim', () => {
  for (const input of [
    null, [], { zone, arrival, minimum: 0 }, { ...trip, departure: null }, { ...trip, other: 1 },
    ...['EST', '+05:00', 'Unknown/Zone', null].map(zone => ({ ...trip, zone })),
    ...[-1, 86401, '900', 1.5, NaN, Infinity].map(minimum => ({ ...trip, minimum })),
  ]) assert.equal('gap' in verdict(input, 'unknown', 'input'), false);
});
