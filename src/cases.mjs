import { assess } from './clock.mjs';

export const searches = {
  quay: ['Quay transfer', ['first','fold']],
  birch: ['Birch interchange', ['gap']],
  market: ['Market shuttle', ['removed']],
  museum: ['Museum express', ['added']],
  fieldstone: ['Fieldstone local', ['pickup']],
  harbor: ['Harbor loop', ['request']],
  island: ['Island junction', ['island']],
};

export function parse(text) {
  const chunks = text.trim().split(/\n\x60\x60\x60json\r?\n/);
  if (chunks.length !== 2 || !chunks[1].endsWith('\x60\x60\x60')) throw new Error('Expected one JSON block');
  return JSON.parse(chunks[1].slice(0, -3));
}

// Never choose by search rank. Require the complete known result set for
// this small, closed pack, even if a caller supplies a service date.
export function decide(place, rows, serviceDate) {
  const wanted = searches[place]?.[1];
  if (!Array.isArray(wanted) || rows.length !== wanted.length ||
      wanted.some(id => rows.filter(r => r.id === id).length !== 1)) {
    return { status: 'unknown', reason: 'incomplete' };
  }
  const matches = rows.filter(r => !serviceDate || r.input.departure.date === serviceDate);
  if (matches.length !== 1) return { status:'unknown', reason:'identify-departure' };
  return { id:matches[0].id, ...assess(matches[0].input) };
}
