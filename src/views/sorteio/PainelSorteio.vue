<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useStore } from "vuex";
import Swal from "sweetalert2";
import api from "@/services/api";
import CanhotoViewerModal from "@/components/canhoto/CanhotoViewerModal.vue";

// Painel de exibição do sorteio (tela cheia, pensado para TV/projeção).
// Dados reais da rodada: GET /raffle/round/:id/panel (atualiza a cada poucos segundos).
// Sorteio manual: clique em uma bola. Desfazer remove a última bola sorteada.

const TOTAL = 75;
const NUMBERS_PER_TICKET = 20;
const PER_LETTER = 15;
const LETTERS = ["A", "J", "U", "D", "E"];
const REFRESH_MS = 5000;
// destaque do termômetro: 0 = sem destaque, 1 = máximo (vitória)
const EMPHASIS = { 17: 0.15, 18: 0.45, 19: 0.7, 20: 1 };

const store = useStore();
const route = useRoute();
const router = useRouter();
const raffleId = route.params.id;
const roundId = route.query.round;

const round = ref({ roundNumber: null, description: "", prize: "", status: "scheduled", ticketsCount: 0 });
const calledNumbers = ref([]);
const hitCounts = ref(Array(NUMBERS_PER_TICKET + 1).fill(0));
const busy = ref(false);
const loadError = ref("");

// ===== Vencedores =====
const winners = ref([]);
const celebrating = ref(false);
const mirrorOpen = ref(false);
const mirrorTicket = ref("");
// vencedor aberto no canhoto (validade, contato e arquivo)
const mirrorWinner = computed(() => winners.value.find((w) => w.ticketNumber === mirrorTicket.value) ?? {});
let celebrateTimer = null;

// confete fixo (posições sorteadas uma vez, para não mudar a cada atualização)
const CONFETTI_COLORS = ["#ff5e7e", "#ffb020", "#3ddc97", "#4cc9f0", "#b388ff"];
const confetti = Array.from({ length: 70 }, (_, i) => ({
  left: Math.random() * 100,
  delay: Math.random() * 2.5,
  duration: 2.8 + Math.random() * 2.2,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  size: 6 + Math.round(Math.random() * 8),
}));

function startCelebration() {
  celebrating.value = true;
  clearTimeout(celebrateTimer);
  celebrateTimer = setTimeout(() => (celebrating.value = false), 7000);
}

// ===== X na boca (19 acertos): aviso discreto, sem bloquear a tela =====
const XBOCA_LEVEL = NUMBERS_PER_TICKET - 1;
const XBOCA_MS = 9600; // duração do aviso em tela cheia
const xBoca = ref({ visible: false, key: 0, count: 0 });
let xBocaTimer = null;
let hasLoaded = false;

function startXBoca(count) {
  // a chave muda a cada aviso, para a animação recomeçar mesmo se um novo aviso chegar no meio
  xBoca.value = { visible: true, key: xBoca.value.key + 1, count };
  clearTimeout(xBocaTimer);
  xBocaTimer = setTimeout(() => (xBoca.value.visible = false), XBOCA_MS);
}

function openMirror(ticketNumber) {
  mirrorTicket.value = ticketNumber;
  mirrorOpen.value = true;
}

function closeMirror() {
  mirrorOpen.value = false;
}

function onKeydown(e) {
  if (e.key === "Escape") {
    if (mirrorOpen.value) closeMirror();
    else if (celebrating.value) celebrating.value = false;
  }
}
const now = ref(new Date());

let refreshTimer = null;
let clockTimer = null;

// ===== Estado da rodada =====
const drawnSet = computed(() => new Set(calledNumbers.value.map((c) => c.number)));
const lastCalled = computed(() => calledNumbers.value[calledNumbers.value.length - 1] ?? null);
const drawnCount = computed(() => calledNumbers.value.length);
const progress = computed(() => Math.round((drawnCount.value / TOTAL) * 100));
const isRunning = computed(() => round.value.status === "running");
const canDraw = computed(() => isRunning.value && !busy.value);

// Grade da sequência: sempre TOTAL posições, preenchidas na ordem em que as bolas saem
const sequenceSlots = computed(() =>
  Array.from({ length: TOTAL }, (_, i) => {
    const call = calledNumbers.value[i];
    return {
      order: i + 1,
      number: call?.number ?? null,
      last: !!call && i === calledNumbers.value.length - 1,
    };
  })
);

async function load() {
  if (!roundId) {
    loadError.value = "Rodada não informada.";
    return;
  }
  try {
    const { data } = await api.get(`/raffle/round/${roundId}/panel`, { params: { raffle_id: raffleId } });
    if (!data?.success) {
      loadError.value = data?.message || "Não foi possível carregar a rodada.";
      return;
    }
    round.value = data.data.round;
    calledNumbers.value = data.data.calledNumbers;

    const counts = Array(NUMBERS_PER_TICKET + 1).fill(0);
    for (const h of data.data.hitsBreakdown) {
      // hits 0 = cartelas que ainda não acertaram nenhum número (começam todas aqui)
      if (h.hits >= 0 && h.hits <= NUMBERS_PER_TICKET) counts[h.hits] = h.count;
    }
    // "X na boca": aviso discreto sempre que a quantidade de cartelas com 19 acertos muda
    const previousXBoca = hitCounts.value[XBOCA_LEVEL];
    hitCounts.value = counts;
    // com ganhador na rodada, o aviso não aparece (a animação de vencedor tem prioridade)
    const hasWinners = (data.data.winners ?? []).length > 0;
    // só aparece quando há pelo menos 1 cartela com 19 acertos
    const xBocaCount = counts[XBOCA_LEVEL];
    if (hasLoaded && !hasWinners && xBocaCount >= 1 && xBocaCount !== previousXBoca) startXBoca(xBocaCount);
    hasLoaded = true;

    const previousWinners = winners.value.length;
    winners.value = data.data.winners ?? [];
    if (previousWinners === 0 && winners.value.length > 0) startCelebration();
    loadError.value = "";
  } catch (e) {
    loadError.value = e?.response?.data?.message || "Não foi possível carregar a rodada.";
  }
}

async function drawNumber(number) {
  if (!canDraw.value || drawnSet.value.has(number)) return;
  busy.value = true;
  try {
    const { data } = await api.post("/raffle/round/call-number/", {
      raffle_id: Number(raffleId),
      round_id: Number(roundId),
      called_number: number,
    });
    if (!data?.success) throw new Error(data?.message || "Não foi possível sortear o número.");
    await load();
  } catch (e) {
    await Swal.fire({ icon: "error", title: "Erro", text: e?.response?.data?.message || e.message });
  } finally {
    busy.value = false;
  }
}

async function undoLast() {
  const last = lastCalled.value;
  if (!last || !canDraw.value) return;
  busy.value = true;
  try {
    const { data } = await api.post("/raffle/round/remove-call-number/", {
      raffle_id: Number(raffleId),
      round_id: Number(roundId),
      called_number: last.number,
    });
    if (!data?.success) throw new Error(data?.message || "Não foi possível desfazer.");
    await load();
  } catch (e) {
    await Swal.fire({ icon: "error", title: "Erro", text: e?.response?.data?.message || e.message });
  } finally {
    busy.value = false;
  }
}

// ===== Termômetro de acertos =====
const maxHitCount = computed(() => Math.max(1, ...hitCounts.value.slice(1)));

const meterRows = computed(() =>
  // níveis 20 até 0 (inclusive o 0 = cartelas sem nenhum acerto)
  Array.from({ length: NUMBERS_PER_TICKET + 1 }, (_, i) => NUMBERS_PER_TICKET - i).map((level) => ({
    level,
    count: hitCounts.value[level],
    pct: (hitCounts.value[level] / maxHitCount.value) * 100,
    // 0 abaixo de 17, sobe gradualmente até 1 no 20
    emphasis: EMPHASIS[level] ?? 0,
    width: 40 + (60 * level) / NUMBERS_PER_TICKET, // seta cresce do 00 ao 20
  }))
);

// do verde (20 = vitória) ao vermelho (00), como no termômetro do print
function levelColor(level) {
  const hue = (level / NUMBERS_PER_TICKET) * 120;
  return `hsl(${hue}, 90%, 50%)`;
}

// ===== Cartela (75 bolas) =====
const board = computed(() =>
  LETTERS.map((letter, i) => ({
    letter,
    cells: Array.from({ length: PER_LETTER }, (_, j) => {
      const n = i * PER_LETTER + j + 1;
      return { n, drawn: drawnSet.value.has(n), last: lastCalled.value?.number === n };
    }),
  }))
);

// ===== Textos =====
const statusLabel = computed(() => {
  if (round.value.status === "closed") return "Encerrado";
  if (round.value.status === "running") return drawnCount.value === 0 ? "Aguardando" : "Em andamento";
  return "Não iniciado";
});

const statusClass = computed(() => {
  if (round.value.status === "closed") return "st-closed";
  if (round.value.status === "running") return drawnCount.value === 0 ? "st-scheduled" : "st-running";
  return "st-scheduled";
});

const clockText = computed(() =>
  now.value.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
);

function exit() {
  router.push(`/sorteios/${raffleId}`);
}

// ===== Sidebar / navbar / footer (página em tela cheia) =====
const prevLayout = { showSidenav: true, showNavbar: true, showFooter: true };

// ===== Ciclo de vida =====
onMounted(async () => {
  prevLayout.showSidenav = store.state.showSidenav;
  prevLayout.showNavbar = store.state.showNavbar;
  prevLayout.showFooter = store.state.showFooter;
  store.state.showSidenav = false;
  store.state.showNavbar = false;
  store.state.showFooter = false;

  clockTimer = setInterval(() => (now.value = new Date()), 1000);
  window.addEventListener("keydown", onKeydown);
  await load();
  refreshTimer = setInterval(() => {
    if (!busy.value) load();
  }, REFRESH_MS);
});

onBeforeUnmount(() => {
  clearInterval(clockTimer);
  clearInterval(refreshTimer);
  clearTimeout(celebrateTimer);
  clearTimeout(xBocaTimer);
  window.removeEventListener("keydown", onKeydown);
  store.state.showSidenav = prevLayout.showSidenav;
  store.state.showNavbar = prevLayout.showNavbar;
  store.state.showFooter = prevLayout.showFooter;
});
</script>

<template>
  <div class="painel">
    <div class="painel-bg" aria-hidden="true"></div>

    <div class="painel-main">
    <!-- HEADER (ocupa só a coluna da cartela; a sidebar sobe até o topo) -->
    <header class="painel-header">
      <div class="brand">
        <div class="brand-badge">
          <span class="brand-top">Show de Prêmios</span>
          <span class="brand-sub">Painel do Sorteio</span>
        </div>
      </div>

      <div class="round-info">
        <span class="round-kicker">Rodada {{ round.roundNumber }}</span>
        <h1 class="round-title">{{ round.description }}</h1>
        <div class="round-meta">
          <span class="round-prize" v-if="round.prize">Prêmio: {{ round.prize }}</span>
          <span class="round-prize">Cartelas concorrendo: {{ Number(round.ticketsCount ?? 0).toLocaleString("pt-BR") }}</span>
          <span class="round-prize" v-if="loadError">{{ loadError }}</span>
        </div>
      </div>

      <div class="header-right">
        <span class="status-pill" :class="statusClass">
          <span class="dot"></span>{{ statusLabel }}
        </span>
        <span class="clock">{{ clockText }}</span>
        <button type="button" class="ctrl-btn" :disabled="!calledNumbers.length || !canDraw" @click="undoLast">
          <i class="fas fa-rotate-left"></i>&nbsp; Desfazer
        </button>
        <button class="exit-btn" type="button" title="Voltar para a rodada" @click="exit">
          <i class="fas fa-arrow-left"></i>
        </button>
      </div>
    </header>

      <!-- ESQUERDA: cartela + sequência -->
      <section class="board-card">
        <div class="board-wrap">
          <div class="board">
            <div v-for="col in board" :key="col.letter" class="board-row">
              <div class="letter">{{ col.letter }}</div>
              <div class="cells">
                <button
                  v-for="c in col.cells"
                  :key="c.n"
                  type="button"
                  class="ball"
                  :class="{ drawn: c.drawn, last: c.last }"
                  :disabled="c.drawn || !canDraw"
                  :title="c.drawn ? 'Já sorteado' : `Sortear ${c.n}`"
                  @click="drawNumber(c.n)"
                >
                  <span class="ball-letter">{{ col.letter }}</span>
                  <span class="ball-number">{{ c.n }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="sequence">
          <div class="seq-head">
            <span class="now-label">Sequência sorteada</span>
            <span class="seq-count">{{ drawnCount }} de {{ TOTAL }}</span>
          </div>
          <div class="seq-wrap">
            <div class="seq-grid">
              <span
                v-for="s in sequenceSlots"
                :key="s.order"
                class="seq-ball"
                :class="{ filled: s.number !== null, last: s.last }"
              >
                {{ s.number ?? s.order }}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- DIREITA: bola da vez e termômetro, do topo ao fim da tela -->
      <aside class="side">
        <div class="now-card">
          <span class="now-label">Última bola</span>
          <transition name="pop" mode="out-in">
            <div v-if="lastCalled" :key="lastCalled.number + '-' + lastCalled.drawOrder" class="now-ball"
              :style="{ '--ball': '#b8223f' }">
              {{ lastCalled.number }}
            </div>
            <div v-else key="empty" class="now-ball empty">--</div>
          </transition>
          <div class="now-count">
            <strong>{{ drawnCount }}</strong> de {{ TOTAL }}
          </div>
          <div class="progress-track">
            <div class="progress-fill" :style="{ width: progress + '%' }"></div>
          </div>
        </div>

        <div v-if="winners.length" class="winners-card">
          <div class="card-head">
            <span class="now-label">Vencedores</span>
            <span class="meter-hint">{{ winners.length }} cartela(s)</span>
          </div>
          <div class="winners-list">
            <button v-for="w in winners" :key="w.ticketNumber" type="button" class="winner-item"
              :title="'Ver canhoto da cartela ' + w.ticketNumber" @click="openMirror(w.ticketNumber)">
              {{ w.ticketNumber }}
            </button>
          </div>
        </div>

        <div v-else class="meter-card">
          <div class="card-head">
            <span class="now-label">Termômetro de acertos</span>
            <span class="meter-hint">{{ NUMBERS_PER_TICKET }} = vitória</span>
          </div>
          <ul class="meter">
            <li
              v-for="row in meterRows"
              :key="row.level"
              class="meter-row"
              :class="{ win: row.level === NUMBERS_PER_TICKET, active: row.count > 0, top: row.level >= 18 }"
              :style="{ '--hl': row.emphasis, '--c': levelColor(row.level), '--w': row.width + '%' }"
            >
              <span class="meter-level">{{ String(row.level).padStart(2, "0") }}</span>
              <div class="meter-slot">
                <div class="meter-arrow">{{ row.count }}</div>
              </div>
            </li>
          </ul>
        </div>
      </aside>

    <!-- ANIMAÇÃO DE VENCEDOR -->
    <transition name="fade">
      <div v-if="celebrating" class="celebrate" @click="celebrating = false">
        <span
          v-for="(c, i) in confetti"
          :key="i"
          class="confetti"
          :style="{
            left: c.left + '%',
            animationDelay: c.delay + 's',
            animationDuration: c.duration + 's',
            background: c.color,
            width: c.size + 'px',
            height: c.size * 0.4 + 'px',
          }"
        ></span>
        <div class="celebrate-box">
          <div class="celebrate-kicker">Temos {{ winners.length === 1 ? "um vencedor" : winners.length + " vencedores" }}!</div>
          <div class="celebrate-title">PREMIADO!</div>
          <div class="celebrate-sub">{{ round.prize }}</div>
        </div>
      </div>
    </transition>

    <!-- AVISO X NA BOCA (19 acertos): tela cheia, mas sem bloquear cliques -->
    <div v-if="xBoca.visible" :key="xBoca.key" class="xboca" role="status" aria-live="polite">
      <div class="xboca-glow"></div>
      <div class="xboca-box">
        <span class="xboca-title">{{ xBoca.count }} NA BOA</span>
        <span class="xboca-sub">{{ xBoca.count === 1 ? "cartela" : "cartelas" }} com {{ XBOCA_LEVEL }} acertos, falta 1 número</span>
      </div>
    </div>

    <!-- CANHOTO DA CARTELA VENCEDORA (mesmo modal da tela de Cartelas, sem desvalidar) -->
    <CanhotoViewerModal v-model="mirrorOpen" :ticket-number="mirrorTicket" :mirror="mirrorWinner.mirror ?? ''"
      :validated-on="mirrorWinner.validatedOn ?? ''" :sender-name="mirrorWinner.whatsappSenderName ?? ''"
      :sender-number="mirrorWinner.whatsappSenderNumber ?? ''" />
  </div>
</template>

<style scoped>
.painel {
  position: fixed;
  inset: 0;
  z-index: 1050;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  grid-template-rows: minmax(0, 1fr);
  gap: 1rem;
  padding: 1.25rem 1.5rem;
  color: #f1f3ff;
  overflow: hidden;
  background: #0b0e1a;
}

.painel-bg {
  position: absolute;
  inset: 0;
  z-index: -1;
  background:
    radial-gradient(900px 500px at 10% -10%, rgba(94, 114, 228, 0.35), transparent 60%),
    radial-gradient(800px 500px at 110% 110%, rgba(130, 94, 228, 0.3), transparent 60%),
    linear-gradient(160deg, #0b0e1a 0%, #111629 100%);
}

/* coluna esquerda: header + cartela */
.painel-main {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* ===== HEADER ===== */
.painel-header {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 1rem;
  padding: 0.45rem 0.9rem;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.brand-badge {
  display: flex;
  flex-direction: column;
  padding: 0.3rem 0.8rem;
  border-radius: 10px;
  background: linear-gradient(135deg, #ffb020, #ff5e7e);
  color: #14101f;
  line-height: 1.1;
}
.brand-top {
  font-weight: 800;
  font-size: 1.05rem;
}
.brand-sub {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  opacity: 0.8;
}

.round-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.round-kicker {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: #ffb020;
  font-weight: 700;
}
.round-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 1rem;
}
.round-title {
  margin: 0;
  font-size: clamp(1.1rem, 1.8vw, 1.5rem);
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.round-prize {
  font-size: 0.9rem;
  color: #3ddc97;
  font-weight: 600;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.4rem 0.9rem;
  border-radius: 999px;
  font-weight: 700;
  font-size: 0.85rem;
  background: rgba(255, 255, 255, 0.08);
  white-space: nowrap;
}
.status-pill .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}
.st-running { color: #3ddc97; background: rgba(61, 220, 151, 0.14); }
.st-scheduled { color: #4cc9f0; background: rgba(76, 201, 240, 0.14); }
.st-closed { color: #b0b6cf; }

.clock {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  font-size: 1.05rem;
  opacity: 0.85;
  margin: 0 0.4rem;
}

.exit-btn {
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: transparent;
  color: #f1f3ff;
  cursor: pointer;
}
.exit-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.ctrl-btn {
  padding: 0.5rem 0.9rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0.06);
  color: #f1f3ff;
  font-weight: 600;
  font-size: 0.85rem;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s ease;
}
.ctrl-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.12);
}
.ctrl-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.ctrl-auto {
  border-color: rgba(61, 220, 151, 0.4);
  color: #3ddc97;
}
.ctrl-auto.is-on {
  background: rgba(255, 94, 126, 0.15);
  border-color: rgba(255, 94, 126, 0.5);
  color: #ff5e7e;
}

/* ===== CARTELA ===== */
.board-card {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.9rem;
  border-radius: 18px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

/* A cartela ocupa o espaço disponível; o tamanho das bolas é calculado a partir dele */
.board-wrap {
  container-type: size;
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
  align-items: center;
}

.board {
  --gap: calc(var(--ball) * 0.12);
  --ball: min(calc((100cqw - 90px) / 16.8), calc((100cqh - 8px) / 5.7));
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--gap);
}

.board-row {
  display: flex;
  align-items: center;
  gap: var(--gap);
}

.letter {
  width: 72px;
  height: var(--ball);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: calc(var(--ball) * 0.95);
  font-weight: 900;
  line-height: 1;
  color: #ffd166;
  text-shadow: 0 0 10px rgba(255, 176, 32, 0.6), 0 3px 0 #8a5a00;
}

.cells {
  display: flex;
  gap: var(--gap);
}

/* Bola sem sorteio: branca e clara, como no print */
.ball {
  width: var(--ball);
  height: var(--ball);
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #14101f;
  background: radial-gradient(circle at 35% 28%, #ffffff 0%, #f7f9ff 50%, #d9deea 100%);
  box-shadow: inset 0 -4px 8px rgba(0, 0, 0, 0.15), 0 3px 8px rgba(0, 0, 0, 0.45);
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.ball:not(:disabled):hover {
  transform: scale(1.08);
  box-shadow: inset 0 -4px 8px rgba(0, 0, 0, 0.15), 0 0 14px rgba(255, 255, 255, 0.7);
}
.ball:disabled {
  cursor: default;
}

.ball-letter {
  font-size: calc(var(--ball) * 0.17);
  font-weight: 700;
  line-height: 1;
  color: #4a4f66;
  margin-bottom: calc(var(--ball) * -0.02);
}
.ball-number {
  font-size: calc(var(--ball) * 0.42);
  font-weight: 900;
  line-height: 1;
}

/* Bola já sorteada: cor uniforme e mais escura */
.ball.drawn {
  color: rgba(255, 255, 255, 0.55);
  background: radial-gradient(circle at 35% 28%, #b8223f 0%, #8a1630 55%, #4f0b1c 100%);
  box-shadow: inset 0 -4px 8px rgba(0, 0, 0, 0.35), 0 2px 4px rgba(0, 0, 0, 0.5);
}
.ball.drawn .ball-letter {
  color: rgba(255, 255, 255, 0.4);
}

/* Última bola sorteada: destaque com anel */
.ball.drawn.last {
  color: #fff;
  box-shadow: 0 0 0 3px #ffd166, 0 0 18px rgba(255, 209, 102, 0.8);
}
.ball.drawn.last .ball-letter {
  color: #ffd166;
}

/* ===== SEQUÊNCIA (grade fixa de 75 posições, sem rolagem) ===== */
.sequence {
  flex-shrink: 0;
  height: 158px;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.6rem 0.8rem;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.seq-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.seq-head .now-label {
  margin-bottom: 0;
}
.seq-count {
  font-size: 0.8rem;
  font-weight: 700;
  color: #ffb020;
  font-variant-numeric: tabular-nums;
}

.seq-wrap {
  flex: 1;
  min-height: 0;
  container-type: size;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 25 colunas x 3 linhas = 75 posições; o tamanho das bolas se ajusta ao espaço */
.seq-grid {
  --sgap: 5px;
  --sb: min(calc((100cqw - 24 * var(--sgap)) / 25), calc((100cqh - 2 * var(--sgap)) / 3));
  display: grid;
  grid-template-columns: repeat(25, var(--sb));
  grid-template-rows: repeat(3, var(--sb));
  gap: var(--sgap);
  justify-content: center;
}

.seq-ball {
  width: var(--sb);
  height: var(--sb);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: calc(var(--sb) * 0.4);
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.05);
}
.seq-ball.filled {
  color: rgba(255, 255, 255, 0.9);
  background: radial-gradient(circle at 35% 28%, #b8223f 0%, #8a1630 55%, #4f0b1c 100%);
  box-shadow: inset 0 -2px 4px rgba(0, 0, 0, 0.35);
}
.seq-ball.last {
  color: #fff;
  box-shadow: 0 0 0 2px #ffd166, 0 0 10px rgba(255, 209, 102, 0.7);
}

/* ===== SIDE ===== */
.side {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.now-card,
.meter-card {
  padding: 0.9rem 1rem;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.now-card {
  flex-shrink: 0;
}
.meter-card {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.now-label {
  display: block;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  font-weight: 700;
  opacity: 0.6;
  margin-bottom: 0.5rem;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.4rem;
}
.card-head .now-label {
  margin-bottom: 0;
}

.now-ball {
  width: min(110px, 13vh);
  height: min(110px, 13vh);
  margin: 0.2rem auto 0.5rem;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: min(3.4rem, 6vh);
  font-weight: 900;
  color: #fff;
  background: radial-gradient(circle at 30% 25%, #fff 0%, var(--ball, #5e72e4) 42%, #161b30 120%);
  box-shadow: 0 0 36px var(--ball, #5e72e4), inset 0 -10px 18px rgba(0, 0, 0, 0.3);
  text-shadow: 0 3px 8px rgba(0, 0, 0, 0.45);
}
.now-ball.empty {
  background: rgba(255, 255, 255, 0.06);
  box-shadow: none;
  color: rgba(255, 255, 255, 0.3);
}

.pop-enter-active {
  transition: transform 0.45s cubic-bezier(0.2, 1.4, 0.4, 1), opacity 0.3s ease;
}
.pop-enter-from {
  transform: scale(0.4) rotate(-20deg);
  opacity: 0;
}
.pop-leave-active {
  transition: opacity 0.15s ease;
}
.pop-leave-to {
  opacity: 0;
}

.now-count {
  text-align: center;
  font-size: 1rem;
  opacity: 0.8;
}
.now-count strong {
  font-size: 1.7rem;
  color: #ffb020;
}

.progress-track {
  margin-top: 0.5rem;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #3ddc97, #4cc9f0);
  transition: width 0.6s ease;
}

/* ===== TERMÔMETRO (setas empilhadas do 20 ao 00, como no print) ===== */
.meter-hint {
  font-size: 0.7rem;
  font-weight: 700;
  color: #ffd700;
  opacity: 0.85;
}

.meter {
  flex: 1;
  min-height: 0;
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.meter-row {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 30px 1fr;
  align-items: stretch;
  gap: 0.5rem;
  font-variant-numeric: tabular-nums;
  opacity: 0.4;
  transition: opacity 0.3s ease;
}
.meter-row.active {
  opacity: 1;
}

/* 18, 19 e 20: linhas mais altas e separadas do resto */
.meter-row.top {
  flex-grow: 1.35;
  margin-bottom: 6px;
}

/* número do nível: cresce a partir do 17 (--hl vai de 0 a 1) */
.meter-level {
  align-self: center;
  text-align: right;
  font-weight: 700;
  font-size: calc(0.7rem + var(--hl) * 0.4rem);
  color: color-mix(in srgb, #ffffff calc(100% - var(--hl) * 100%), #ffd700 calc(var(--hl) * 100%));
}

/* tamanho da seta em degradê (--w): menor no 00, maior no 20.
   O wrapper existe só para o brilho, já que drop-shadow não pode ser cortado pelo clip-path. */
.meter-slot {
  justify-self: end;
  width: var(--w);
  min-height: 14px;
  filter: drop-shadow(0 0 calc(var(--hl) * 10px) var(--c));
}

/* seta no formato do print, apontando para a esquerda */
.meter-arrow {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: 0 0.6rem 0 1.2rem;
  background: var(--c);
  color: #14101f;
  font-weight: 800;
  font-size: calc(0.7rem + var(--hl) * 0.4rem);
  clip-path: polygon(0 50%, 14px 0, 100% 0, 100% 100%, 14px 100%);
  filter: brightness(calc(1 + var(--hl) * 0.3));
}
.meter-row:not(.active) .meter-arrow {
  color: rgba(20, 16, 31, 0.55);
}

/* vitória (20): texto mais forte */
.meter-row.win .meter-level,
.meter-row.win .meter-arrow {
  font-weight: 900;
}

/* ===== RESPONSIVO ===== */
@media (max-width: 1100px) {
  .painel {
    overflow: auto;
    grid-template-columns: 1fr;
    grid-template-rows: auto;
  }
  .painel-main {
    flex: none;
  }
  .board-card {
    flex: none;
    height: 70vh;
  }
  .side {
    flex-direction: row;
  }
  .now-card,
  .meter-card {
    flex: 1 1 0;
  }
  .meter-row {
    min-height: 26px;
  }
}

/* ===== Vencedores ===== */
.winners-card {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 14px;
  padding: 1rem 1.1rem;
  overflow: hidden;
}
.winners-list {
  flex: 1 1 auto;
  overflow-y: auto;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 0.5rem;
  padding-top: 0.5rem;
}
.winner-item {
  font-family: inherit;
  font-size: 1.35rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #0b0e1a;
  background: linear-gradient(135deg, #ffd166, #3ddc97);
  border: 0;
  border-radius: 10px;
  padding: 0.5rem 0.9rem;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(61, 220, 151, 0.25);
  transition: transform 0.15s ease;
}
.winner-item:hover {
  transform: translateY(-2px) scale(1.04);
}

/* ===== Aviso X na boca (tela cheia, mas diferente da animação de vencedor: borda dourada
   pulsando e um cartão pequeno no centro, sem overlay escuro nem confete) ===== */
.xboca {
  position: fixed;
  inset: 0;
  z-index: 1060;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  animation: xboca-life 9.6s ease both;
}
.xboca-glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 45%, rgba(255, 215, 0, 0.22) 78%, rgba(255, 176, 32, 0.42) 100%);
  box-shadow: inset 0 0 120px rgba(255, 215, 0, 0.3);
  animation: xboca-pulse 1.2s ease-in-out infinite alternate;
}
.xboca-box {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
  padding: 1.1rem 2.6rem;
  border-radius: 16px;
  background: #0d0a16; /* sólido: sem transparência, para o texto ficar nítido */
  border: 2px solid #ffd700;
  animation: xboca-scale 0.6s cubic-bezier(0.2, 1.2, 0.4, 1) both;
}
.xboca-title {
  font-size: clamp(2.4rem, 5vw, 3.6rem);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #ffd700;
}
.xboca-sub {
  font-size: 1.05rem;
  font-weight: 600;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}
@keyframes xboca-life {
  0% {
    opacity: 0;
  }
  8%,
  84% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
@keyframes xboca-pulse {
  from {
    opacity: 0.55;
  }
  to {
    opacity: 1;
  }
}
@keyframes xboca-scale {
  from {
    opacity: 0;
    transform: scale(0.85);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

/* ===== Animação de vencedor ===== */
.celebrate {
  position: fixed;
  inset: 0;
  z-index: 1080;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(5, 7, 14, 0.82);
  overflow: hidden;
  cursor: pointer;
}
.confetti {
  position: absolute;
  top: -20px;
  border-radius: 2px;
  opacity: 0.95;
  animation-name: confetti-fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}
@keyframes confetti-fall {
  0% {
    transform: translateY(0) rotate(0deg);
  }
  100% {
    transform: translateY(110vh) rotate(720deg);
  }
}
.celebrate-box {
  position: relative;
  text-align: center;
  animation: celebrate-pop 0.7s cubic-bezier(0.2, 1.4, 0.4, 1) both;
}
.celebrate-kicker {
  font-size: 1.6rem;
  font-weight: 700;
  color: #ffd166;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.celebrate-title {
  font-size: clamp(4rem, 13vw, 10rem);
  font-weight: 900;
  line-height: 1;
  color: #fff;
  text-shadow: 0 0 40px rgba(255, 209, 102, 0.7), 0 0 80px rgba(61, 220, 151, 0.5);
  animation: celebrate-glow 1.2s ease-in-out infinite alternate;
}
.celebrate-sub {
  margin-top: 0.75rem;
  font-size: 1.5rem;
  color: #f1f3ff;
  opacity: 0.9;
}
@keyframes celebrate-pop {
  0% {
    transform: scale(0.3);
    opacity: 0;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}
@keyframes celebrate-glow {
  from {
    transform: scale(1);
  }
  to {
    transform: scale(1.06);
  }
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.4s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 720px) {
  .painel-header {
    grid-template-columns: 1fr;
    justify-items: start;
  }
  .header-right {
    flex-wrap: wrap;
  }
}
</style>
