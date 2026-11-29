// Cálculo das datas das épocas. Todas as datas são "de calendário" (meia-noite UTC desse dia), já no
// fuso horário do país escolhido, por isso compará-las é só comparar números.
//
// Regras possíveis de uma época (data/seasons.js e data/countries.js):
//   { fixed: ['11-15', '12-25'] }                 de 15 nov a 25 dez (pode atravessar o ano: ['12-26', '01-06'])
//   { easter: [-7, 1] }                           do Domingo de Ramos à Segunda de Páscoa (dias em relação à Páscoa)
//   { nth: [5, 0, 2], before: 7, after: 0 }       2.º domingo de maio, desde 7 dias antes (dia da semana: 0 = domingo)
//   { nth: [5, 0, -1], ... }                      último domingo de maio
//   { fri13: true }                               só nas sextas-feiras 13
//   { custom: 'oktoberfest' | 'fete-meres' | 'advent' }

const DAY = 86400000;

const addDays = (date, n) => new Date(date.getTime() + n * DAY);
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));

// Páscoa (domingo), pelo algoritmo de Computus para o calendário gregoriano.
function easter(y) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, month, day);
}

// n-ésimo dia da semana do mês (n = -1: o último).
function nthWeekday(y, month, weekday, n) {
  if (n > 0) {
    const first = utc(y, month, 1);
    const offset = (weekday - first.getUTCDay() + 7) % 7;
    return addDays(first, offset + (n - 1) * 7);
  }
  const last = utc(y, month + 1, 0);
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return addDays(last, -offset);
}

const CUSTOM = {
  // A Oktoberfest acaba no 1.º domingo de outubro (ou a 3 de outubro, se for depois) e dura 16 a 18 dias.
  oktoberfest(y) {
    let end = nthWeekday(y, 10, 0, 1);
    if (end < utc(y, 10, 3)) end = utc(y, 10, 3);
    return [addDays(end, -16), end];
  },
  // Fête des Mères: último domingo de maio, ou o 1.º de junho se calhar no Pentecostes (Páscoa + 49).
  'fete-meres'(y) {
    let day = nthWeekday(y, 5, 0, -1);
    if (day.getTime() === addDays(easter(y), 49).getTime()) day = addDays(day, 7);
    return [addDays(day, -7), day];
  },
  // Advento: do 4.º domingo antes do Natal até à véspera de Natal.
  advent(y) {
    const christmas = utc(y, 12, 25);
    const lastSunday = addDays(christmas, -(christmas.getUTCDay() || 7));
    return [addDays(lastSunday, -21), utc(y, 12, 24)];
  },
};

function parseMD(text) {
  const [m, d] = text.split('-').map(Number);
  return [m, d];
}

// Intervalos [início, fim] (inclusive) da regra num ano. Uma regra fixa que atravessa o ano dá dois
// intervalos: o que acaba nesse ano e o que começa nele.
function ranges(rule, y) {
  if (rule.fixed) {
    const [sm, sd] = parseMD(rule.fixed[0]);
    const [em, ed] = parseMD(rule.fixed[1]);
    if (sm * 100 + sd <= em * 100 + ed) return [[utc(y, sm, sd), utc(y, em, ed)]];
    return [
      [utc(y - 1, sm, sd), utc(y, em, ed)],
      [utc(y, sm, sd), utc(y + 1, em, ed)],
    ];
  }
  if (rule.easter) {
    const e = easter(y);
    return [[addDays(e, rule.easter[0]), addDays(e, rule.easter[1])]];
  }
  if (rule.nth) {
    const [month, weekday, n] = rule.nth;
    const day = nthWeekday(y, month, weekday, n);
    return [[addDays(day, -(rule.before || 0)), addDays(day, rule.after || 0)]];
  }
  if (rule.easterDay !== undefined) {
    const day = addDays(easter(y), rule.easterDay);
    return [[addDays(day, -(rule.before || 0)), addDays(day, rule.after || 0)]];
  }
  if (rule.custom) return [CUSTOM[rule.custom](y)];
  return [];
}

function isActive(rule, date) {
  if (rule.fri13) return date.getUTCDate() === 13 && date.getUTCDay() === 5;
  return ranges(rule, date.getUTCFullYear()).some(([a, b]) => date >= a && date <= b);
}

// Intervalo da regra que contém `date`, ou o próximo que começa depois dela.
function currentOrNext(rule, date) {
  if (rule.fri13) {
    for (let d = date, i = 0; i < 800; i++, d = addDays(d, 1)) {
      if (d.getUTCDate() === 13 && d.getUTCDay() === 5) return [d, d];
    }
    return null;
  }
  const y = date.getUTCFullYear();
  const all = [...ranges(rule, y - 1), ...ranges(rule, y), ...ranges(rule, y + 1)].sort((a, b) => a[0] - b[0]);
  return all.find(([, b]) => b >= date) || null;
}

// Último intervalo da regra que acabou antes de `date`.
function previous(rule, date) {
  if (rule.fri13) return null;
  const y = date.getUTCFullYear();
  const all = [...ranges(rule, y - 2), ...ranges(rule, y - 1), ...ranges(rule, y)].sort((a, b) => a[1] - b[1]);
  return all.filter(([, b]) => b < date).pop() || null;
}

// "Hoje" no fuso horário do país.
const TODAY_FORMATS = new Map();
function today(timeZone, now = new Date()) {
  if (!TODAY_FORMATS.has(timeZone)) {
    TODAY_FORMATS.set(timeZone, new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }));
  }
  const [y, m, d] = TODAY_FORMATS.get(timeZone).format(now).split('-').map(Number);
  return utc(y, m, d);
}

// Segundos até à próxima meia-noite no fuso do país (para a cache mudar no próprio dia da época).
function secondsToMidnight(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .format(now)
    .split(':')
    .map(Number);
  return Math.max(60, 86400 - (parts[0] * 3600 + parts[1] * 60 + parts[2]));
}

const daysBetween = (a, b) => Math.round((b - a) / DAY);

module.exports = { easter, nthWeekday, ranges, isActive, currentOrNext, previous, today, secondsToMidnight, daysBetween, addDays, utc };
