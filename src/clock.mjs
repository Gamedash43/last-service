// All inputs describe a normalized, synthetic, single-station transfer.
// Only the agency's zone is used. The process time zone is irrelevant.
const hour = 3600000;
const formats = new Map();

function parts(ms, zone) {
  if (typeof zone !== 'string' || !/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+)$/.test(zone))
    throw new Error('Expected a named agency time zone');
  if (!formats.has(zone)) {
    formats.set(zone, new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
  }
  return Object.fromEntries(formats.get(zone).formatToParts(ms).map(x => [x.type, x.value]));
}

function wallMs(ms, zone) {
  const p = parts(ms, zone);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
}

function noon(date, zone) {
  if (typeof date !== 'string' || !/^20\d{6}$/.test(date)) throw new Error('Expected YYYYMMDD in 2000–2099');
  const target = Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6), 12);
  if (new Date(target).toISOString().slice(0, 10).replaceAll('-', '') !== date)
    throw new Error('Invalid service date');
  // Try nearby offsets, then round-trip. A skipped day or a fold at local
  // noon has no unique anchor. Never normalize it to a different date.
  const offsets = new Set([-24, 0, 24].map(h => {
    const ms = target + h * hour;
    return wallMs(ms, zone) - ms;
  }));
  const matches = [...offsets].map(o => target - o).filter(ms => wallMs(ms, zone) === target);
  if (matches.length !== 1) throw new Error('No unique local noon');
  return matches[0];
}

export function instant(date, time, zone) {
  if (typeof time !== 'string' || !/^(?:[0-9]|[0-3][0-9]|4[0-7]):[0-5]\d:[0-5]\d$/.test(time))
    throw new Error('Expected service time from 0:00:00 through 47:59:59');
  const [h, m, s] = time.split(':').map(Number);
  return noon(date, zone) + (h - 12) * hour + (60 * m + s) * 1000;
}

export function display(ms, zone) {
  ms = Math.floor(ms / 1000) * 1000;
  const p = parts(ms, zone);
  const offset = (wallMs(ms, zone) - ms) / 60000;
  const hh = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const mm = String(Math.abs(offset) % 60).padStart(2, '0');
  return {
    date: [p.year, p.month, p.day].join('-'),
    time: [p.hour, p.minute, p.second].join(':'),
    offset: (offset < 0 ? '-' : '+') + hh + ':' + mm,
    utc: new Date(ms).toISOString().replace('.000Z','Z'),
  };
}

function exactly(obj, keys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
      Object.keys(obj).sort().join(' ') !== keys.slice().sort().join(' ') ||
      !keys.every(k => Object.hasOwn(obj, k))) throw new Error('Unsupported or missing fields');
}

function event(row, zone) {
  exactly(row, ['date','time','base','exception','access']);
  const ms = instant(row.date, row.time, zone);
  if (typeof row.base !== 'boolean' || ![0,1,2].includes(row.exception) ||
      ![0,1,2,3].includes(row.access)) throw new Error('Unsupported service or access flag');
  return { ms, ...display(ms, zone), active: row.exception === 0 ? row.base : row.exception === 1 };
}

// A yes is limited to the supplied static timetable and minimum transfer.
// Unknowns stay unknown, even if two perfectly valid clocks are available.
export function assess(input) {
  try {
    exactly(input, ['zone','arrival','departure','minimum']);
    const {zone, arrival, departure, minimum} = input;
    if (!Number.isSafeInteger(minimum) || minimum < 0 || minimum > 86400)
      throw new Error('Minimum must be 0–86400 whole seconds');
    const a = event(arrival, zone), d = event(departure, zone);
    const gap = (d.ms - a.ms) / 1000;
    const result = { arrival:a, departure:d, gap, margin:gap - minimum };
    const verdict = (status, reason) => ({ ...result, status, reason });
    if (!a.active || !d.active) return verdict('no', 'inactive');
    if (arrival.access === 1 || departure.access === 1) return verdict('no', 'restricted');
    if (arrival.access > 1 || departure.access > 1) return verdict('unknown', 'arrangement');
    return gap >= minimum ? verdict('yes', 'fits') : verdict('no', 'short');
  } catch (error) {
    return { status:'unknown', reason:'input', detail:error.message };
  }
}
