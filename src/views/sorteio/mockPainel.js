// Dados mockados para o Painel do Sorteio.
// Substituir por chamadas reais à API quando os endpoints existirem.

export const TOTAL = 75;
export const NUMBERS_PER_TICKET = 20;
const TICKET_COUNT = 600;

// Gerador pseudoaleatório determinístico: a mesma cartela/sequência a cada recarga.
function makeRng(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s;
  };
}

function shuffle(list, seed) {
  const arr = [...list];
  const rng = makeRng(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng() % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Ordem "sorteada" fixa, usada apenas pelo teste automático.
export const MOCK_SEQUENCE = shuffle(
  Array.from({ length: TOTAL }, (_, i) => i + 1),
  2026
);

// Cartelas mockadas: cada uma tem NUMBERS_PER_TICKET números distintos entre 1 e 75.
const ticketRng = makeRng(7);
export const MOCK_TICKETS = Array.from({ length: TICKET_COUNT }, (_, i) => {
  const pool = Array.from({ length: TOTAL }, (_, k) => k + 1);
  const numbers = [];
  for (let j = 0; j < NUMBERS_PER_TICKET; j++) {
    const idx = ticketRng() % pool.length;
    numbers.push(pool.splice(idx, 1)[0]);
  }
  return { number: i + 1, numbers: numbers.sort((a, b) => a - b) };
});

export const MOCK_ROUND = {
  id: 1,
  roundNumber: 1,
  description: "Rodada Especial - Arraial dos Buritis",
  prize: "R$ 1.000,00 (um mil reais)",
  status: "running",
  ticketsCount: TICKET_COUNT,
};
