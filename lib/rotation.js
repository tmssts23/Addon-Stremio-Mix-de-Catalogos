// Rotação diária das filas do ecrã inicial: a 1.ª página de um catálogo (sem género) mostra só 10
// títulos do dia, escolhidos entre os primeiros da lista (a "pool": 40 ou 100).
//
// Como se escolhe: a pool é baralhada de forma fixa por ciclo e mostrada em blocos de 10, um por dia.
// Um ciclo dura pool/10 dias (4 dias com 40, 10 dias com 100): nesse tempo nenhum título se repete.
// Na mudança de ciclo também não se repetem títulos de um dia para o seguinte (com 30 ou mais títulos
// na pool; com menos não há títulos que cheguem). A escolha é a mesma durante o dia todo.
//
// As páginas seguintes continuam a lista inteira sem repetir esses 10. Com uma pool de P títulos:
//   skip 0      → os 10 do dia
//   skip 10     → os P primeiros, menos os 10 do dia (a app fica com P títulos no total)
//   skip ≥ P    → a lista normal a partir de skip
// Assim o ecrã inicial (que só pede a 1.ª página) mostra 10 títulos e o Descobrir mostra tudo.
const SIZE = 10;
const DAY = 86400000;

// Gerador pseudoaleatório a partir de um texto (o mesmo texto dá sempre a mesma sequência).
function seeded(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function shuffle(ids, seed) {
  const rand = seeded(seed);
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Ordem do ciclo `cycle`: a pool baralhada. Os títulos do 1.º dia que também saíram no último dia do
// ciclo anterior trocam de lugar com títulos do 2.º dia. Como estas trocas nunca mexem no último dia de
// um ciclo (com 3 ou mais dias por ciclo), o último dia de cada ciclo é sempre o do baralhar.
function cycleOrder(ids, name, cycle, cycleDays) {
  const order = shuffle(ids, `${name}|${cycle}`);
  if (cycleDays < 2) return order;
  const lastDay = new Set(shuffle(ids, `${name}|${cycle - 1}`).slice((cycleDays - 1) * SIZE, cycleDays * SIZE));
  for (let i = 0; i < SIZE; i++) {
    if (!lastDay.has(order[i])) continue;
    for (let j = SIZE; j < Math.min(order.length, 2 * SIZE); j++) {
      if (!lastDay.has(order[j])) {
        [order[i], order[j]] = [order[j], order[i]];
        break;
      }
    }
  }
  return order;
}

// Os 10 ids do dia `day` ("AAAA-MM-DD") para o catálogo `name`.
function dailyPick(ids, name, day) {
  if (ids.length <= SIZE) return [...ids];
  const cycleDays = Math.max(1, Math.floor(ids.length / SIZE));
  const dayNumber = Math.floor(Date.parse(`${day}T12:00:00Z`) / DAY);
  const cycle = Math.floor(dayNumber / cycleDays);
  const pos = dayNumber % cycleDays;
  return cycleOrder(ids, name, cycle, cycleDays).slice(pos * SIZE, pos * SIZE + SIZE);
}

// Aplica a rotação a uma lista completa (`items` com `.id`), para um pedido com `skip`.
// `pool`: quantos dos primeiros entram na escolha. `pageSize`: tamanho das páginas seguintes.
function rotate(items, { name, day, skip, pool, pageSize }) {
  const first = items.slice(0, pool);
  if (first.length <= SIZE) return skip ? items.slice(skip, skip + pageSize) : items.slice(0, pageSize);
  const picked = dailyPick(first.map((x) => x.id), name, day);
  const set = new Set(picked);
  if (skip === 0) return picked.map((id) => first.find((x) => x.id === id));
  if (skip === SIZE) return first.filter((x) => !set.has(x.id));
  return items.slice(skip, skip + pageSize);
}

module.exports = { SIZE, dailyPick, rotate };
