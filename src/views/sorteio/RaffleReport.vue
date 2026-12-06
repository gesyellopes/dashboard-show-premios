<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useStore } from "vuex";
import { DateTime } from "luxon";
import api from "@/services/api";
import { renderCanhotoUpright } from "@/components/canhoto/canhotoOrientation";

// Relatório completo de um sorteio com todas as rodadas encerradas.
// Layout pensado para impressão: "Baixar PDF" abre a caixa de impressão do navegador
// (escolha "Salvar como PDF").

const store = useStore();
const route = useRoute();
const router = useRouter();
const raffleId = route.params.id;

const loading = ref(true);
const loadError = ref("");
const report = ref(null);
const canhotoThumbs = ref({}); // ticketNumber -> miniatura do canhoto já endireitada (data URL)

// Gera as miniaturas dos canhotos dos ganhadores, já rotacionadas pelo QR
async function loadCanhotoThumbs() {
  const winners = (report.value?.rounds ?? []).flatMap((r) => r.winners ?? []);
  await Promise.all(
    winners
      .filter((w) => w.mirror)
      .map(async (w) => {
        const dataUrl = await renderCanhotoUpright(w.mirror);
        canhotoThumbs.value = { ...canhotoThumbs.value, [w.ticketNumber]: dataUrl || "" }; // "" = falhou
      })
  );
}

const prevLayout = { showSidenav: true, showNavbar: true, showFooter: true };
let previousTitle = "";

function fmtDateTime(value) {
  if (!value) return "-";
  const dt = DateTime.fromISO(value);
  return dt.isValid ? dt.toFormat("dd/MM/yyyy HH:mm:ss") : "-";
}

function fmtDate(value) {
  if (!value) return "-";
  const dt = DateTime.fromISO(value);
  return dt.isValid ? dt.toFormat("dd/MM/yyyy") : "-";
}

function fmtPhone(phone) {
  if (!phone) return "-";
  let cleaned = String(phone).replace(/\D/g, "");
  if (cleaned.startsWith("55")) cleaned = cleaned.slice(2);
  if (cleaned.length === 11) return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
  if (cleaned.length === 10) return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 6)}-${cleaned.slice(6)}`;
  return phone;
}

function durationBetween(start, end) {
  const a = DateTime.fromISO(start ?? "");
  const b = DateTime.fromISO(end ?? "");
  if (!a.isValid || !b.isValid) return "-";
  const total = Math.max(0, Math.round(b.diff(a, "seconds").seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

const rounds = computed(() =>
  (report.value?.rounds ?? []).map((r) => ({
    ...r,
    duration: durationBetween(r.startAt, r.decidedAt),
    winnersCount: r.winners?.length ?? 0,
    drawsCount: r.calledNumbers?.length ?? 0,
  }))
);

const summary = computed(() => {
  const list = rounds.value;
  const firstStart = list.map((r) => r.startAt).filter(Boolean).sort()[0];
  const lastEnd = list.map((r) => r.decidedAt).filter(Boolean).sort().slice(-1)[0];
  return {
    rounds: list.length,
    tickets: Math.max(0, ...list.map((r) => Number(r.ticketsCount ?? 0))),
    draws: list.reduce((acc, r) => acc + r.drawsCount, 0),
    winners: list.reduce((acc, r) => acc + r.winnersCount, 0),
    span: firstStart && lastEnd ? durationBetween(firstStart, lastEnd) : "-",
  };
});

async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    const { data } = await api.get(`/raffle/${raffleId}/report`);
    if (!data?.success) {
      loadError.value = data?.message || "Não foi possível gerar o relatório.";
      return;
    }
    report.value = data.data;
    loadCanhotoThumbs(); // não bloqueia a tela: as miniaturas aparecem conforme ficam prontas
  } catch (e) {
    loadError.value = e?.response?.data?.message || "Não foi possível gerar o relatório.";
  } finally {
    loading.value = false;
  }
}

function downloadPdf() {
  // o nome sugerido ao salvar como PDF vem do título do documento
  const name = report.value?.raffle?.name ?? "sorteio";
  previousTitle = document.title;
  document.title = `Relatorio - ${name}`.replace(/[\\/:*?"<>|]/g, "-");
  window.print();
}

function restoreTitle() {
  if (previousTitle) document.title = previousTitle;
}

function back() {
  router.push(`/sorteios`);
}

onMounted(() => {
  prevLayout.showSidenav = store.state.showSidenav;
  prevLayout.showNavbar = store.state.showNavbar;
  prevLayout.showFooter = store.state.showFooter;
  store.state.showSidenav = false;
  store.state.showNavbar = false;
  store.state.showFooter = false;
  window.addEventListener("afterprint", restoreTitle);
  load();
});

onBeforeUnmount(() => {
  window.removeEventListener("afterprint", restoreTitle);
  store.state.showSidenav = prevLayout.showSidenav;
  store.state.showNavbar = prevLayout.showNavbar;
  store.state.showFooter = prevLayout.showFooter;
});
</script>

<template>
  <div class="rpt">
    <!-- Barra de ações (não sai na impressão) -->
    <div class="rpt-toolbar no-print">
      <button type="button" class="rpt-btn rpt-btn-ghost" @click="back">
        <i class="fas fa-arrow-left"></i>&nbsp; Voltar
      </button>
      <button type="button" class="rpt-btn rpt-btn-primary" :disabled="!report" @click="downloadPdf">
        <i class="fas fa-file-pdf"></i>&nbsp; Baixar PDF
      </button>
    </div>

    <div v-if="loading" class="rpt-state">Gerando relatório…</div>
    <div v-else-if="loadError" class="rpt-state rpt-error">{{ loadError }}</div>

    <main v-else-if="report" class="rpt-doc">
      <!-- Capa -->
      <header class="rpt-cover">
        <div class="rpt-cover-top">
          <span class="rpt-brand">Show de Prêmios</span>
          <span class="rpt-kind">Relatório do sorteio</span>
        </div>
        <h1 class="rpt-title">{{ report.raffle.name }}</h1>
        <div class="rpt-meta">
          <span><i class="fas fa-calendar"></i>&nbsp; Evento em {{ fmtDate(report.raffle.eventDate) }}</span>
          <span><i class="fas fa-hashtag"></i>&nbsp; Evento {{ report.raffle.eventId }}</span>
          <span><i class="fas fa-clock"></i>&nbsp; Gerado em {{ fmtDateTime(report.generatedAt) }}</span>
        </div>
      </header>

      <!-- Resumo -->
      <section class="rpt-summary">
        <div class="rpt-stat">
          <span class="rpt-stat-label">Rodadas</span>
          <span class="rpt-stat-value">{{ summary.rounds }}</span>
        </div>
        <div class="rpt-stat">
          <span class="rpt-stat-label">Cartelas concorrentes</span>
          <span class="rpt-stat-value">{{ summary.tickets.toLocaleString("pt-BR") }}</span>
        </div>
        <div class="rpt-stat">
          <span class="rpt-stat-label">Bolas sorteadas</span>
          <span class="rpt-stat-value">{{ summary.draws }}</span>
        </div>
        <div class="rpt-stat">
          <span class="rpt-stat-label">Ganhadores</span>
          <span class="rpt-stat-value">{{ summary.winners }}</span>
        </div>
        <div class="rpt-stat">
          <span class="rpt-stat-label">Duração total</span>
          <span class="rpt-stat-value rpt-stat-small">{{ summary.span }}</span>
        </div>
      </section>

      <!-- Rodadas -->
      <section v-for="r in rounds" :key="r.id" class="rpt-round">
        <div class="rpt-round-head">
          <span class="rpt-round-num">Rodada {{ r.roundNumber }}</span>
          <h2 class="rpt-round-title">{{ r.description || "Sem descrição" }}</h2>
          <p class="rpt-prize"><strong>Prêmio:</strong> {{ r.prize || "-" }}</p>
        </div>

        <div class="rpt-grid">
          <div class="rpt-cell">
            <span class="rpt-cell-label">Início</span>
            <span class="rpt-cell-value">{{ fmtDateTime(r.startAt) }}</span>
          </div>
          <div class="rpt-cell">
            <span class="rpt-cell-label">Término</span>
            <span class="rpt-cell-value">{{ fmtDateTime(r.decidedAt) }}</span>
          </div>
          <div class="rpt-cell">
            <span class="rpt-cell-label">Duração</span>
            <span class="rpt-cell-value">{{ r.duration }}</span>
          </div>
          <div class="rpt-cell">
            <span class="rpt-cell-label">Concorrentes</span>
            <span class="rpt-cell-value">{{ Number(r.ticketsCount ?? 0).toLocaleString("pt-BR") }} cartelas</span>
          </div>
          <div class="rpt-cell">
            <span class="rpt-cell-label">Bolas sorteadas</span>
            <span class="rpt-cell-value">{{ r.drawsCount }}</span>
          </div>
          <div class="rpt-cell">
            <span class="rpt-cell-label">Ganhadores</span>
            <span class="rpt-cell-value">{{ r.winnersCount }}</span>
          </div>
        </div>

        <h3 class="rpt-h3">Ganhadores</h3>
        <p v-if="!r.winners.length" class="rpt-muted">Esta rodada não teve ganhadores.</p>
        <table v-else class="rpt-table">
          <thead>
            <tr>
              <th>Cartela</th>
              <th>Validada em</th>
              <th>Contato</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="w in r.winners" :key="w.ticketNumber">
              <td class="rpt-ticket">{{ w.ticketNumber }}</td>
              <td>{{ fmtDateTime(w.validatedOn) }}</td>
              <td>
                {{ w.whatsappSenderName || "-" }}
                <span v-if="w.whatsappSenderNumber" class="rpt-muted"> · {{ fmtPhone(w.whatsappSenderNumber) }}</span>
              </td>
            </tr>
          </tbody>
        </table>

        <div v-if="r.winners.length" class="rpt-canhotos">
          <figure v-for="w in r.winners" :key="`c-${w.ticketNumber}`" class="rpt-canhoto-box">
            <figcaption>
              <span class="rpt-ticket">Cartela {{ w.ticketNumber }}</span>
              <span class="rpt-muted">{{ fmtDateTime(w.validatedOn) }}</span>
            </figcaption>
            <img v-if="canhotoThumbs[w.ticketNumber]" :src="canhotoThumbs[w.ticketNumber]" :alt="`Canhoto ${w.ticketNumber}`" class="rpt-canhoto" />
            <div v-else class="rpt-canhoto-empty">
              <span v-if="!w.mirror">Sem canhoto</span>
              <span v-else-if="w.ticketNumber in canhotoThumbs">Canhoto não carregou</span>
              <span v-else>Carregando canhoto…</span>
            </div>
          </figure>
        </div>

        <h3 class="rpt-h3">Ordem dos sorteios</h3>
        <p v-if="!r.calledNumbers.length" class="rpt-muted">Nenhum número foi sorteado.</p>
        <div v-else class="rpt-balls">
          <span v-for="c in r.calledNumbers" :key="c.drawOrder" class="rpt-ball">
            <small>{{ c.drawOrder }}º</small>{{ c.number }}
          </span>
        </div>
      </section>

      <footer class="rpt-footer">
        Show de Prêmios · Relatório do sorteio "{{ report.raffle.name }}" · {{ fmtDateTime(report.generatedAt) }}
      </footer>
    </main>
  </div>
</template>

<style scoped>
.rpt {
  position: fixed;
  inset: 0;
  z-index: 1050;
  overflow-y: auto;
  background: #eef1f7;
  color: #1f2937;
  font-family: "Inter", "Segoe UI", Roboto, Arial, sans-serif;
}

.rpt-toolbar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 1.5rem;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(6px);
  border-bottom: 1px solid #dfe4ee;
}

.rpt-btn {
  border: 0;
  border-radius: 10px;
  padding: 0.55rem 1.1rem;
  font-weight: 600;
  cursor: pointer;
}
.rpt-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.rpt-btn-primary {
  color: #fff;
  background: linear-gradient(135deg, #5e72e4, #825ee4);
  box-shadow: 0 6px 16px rgba(94, 114, 228, 0.35);
}
.rpt-btn-ghost {
  color: #374151;
  background: #f3f4f6;
}

.rpt-state {
  padding: 4rem 1rem;
  text-align: center;
  color: #6b7280;
}
.rpt-error {
  color: #b91c1c;
}

.rpt-doc {
  max-width: 980px;
  margin: 1.5rem auto 3rem;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 12px 40px rgba(15, 23, 42, 0.08);
  overflow: hidden;
}

/* Capa */
.rpt-cover {
  padding: 2rem 2.25rem 1.75rem;
  color: #fff;
  background: linear-gradient(135deg, #5e72e4 0%, #825ee4 55%, #f5365c 130%);
}
.rpt-cover-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.8rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  opacity: 0.9;
}
.rpt-brand {
  font-weight: 800;
}
.rpt-title {
  margin: 0.9rem 0 0.6rem;
  font-size: 2rem;
  font-weight: 800;
  line-height: 1.15;
}
.rpt-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 1.1rem;
  font-size: 0.92rem;
  opacity: 0.95;
}

/* Resumo */
.rpt-summary {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.75rem;
  padding: 1.25rem 2rem;
  background: #f8f9fc;
  border-bottom: 1px solid #e5e9f2;
}
.rpt-stat {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.8rem 0.9rem;
  background: #fff;
  border: 1px solid #e5e9f2;
  border-radius: 12px;
}
.rpt-stat-label {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #6b7280;
}
.rpt-stat-value {
  font-size: 1.5rem;
  font-weight: 800;
  color: #1f2937;
}
.rpt-stat-small {
  font-size: 1.05rem;
}

/* Rodadas */
.rpt-round {
  padding: 1.75rem 2.25rem;
  border-top: 1px solid #eef1f7;
  break-inside: avoid;
  page-break-inside: avoid;
}
.rpt-round-num {
  display: inline-block;
  padding: 0.2rem 0.65rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #5e72e4;
  background: #eef0fd;
}
.rpt-round-title {
  margin: 0.55rem 0 0.2rem;
  font-size: 1.35rem;
  font-weight: 800;
}
.rpt-prize {
  margin: 0 0 1rem;
  color: #374151;
}

.rpt-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
  margin-bottom: 1.1rem;
}
.rpt-cell {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.65rem 0.8rem;
  border-radius: 10px;
  background: #f8f9fc;
}
.rpt-cell-label {
  font-size: 0.68rem;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: #6b7280;
}
.rpt-cell-value {
  font-weight: 700;
  color: #1f2937;
}

.rpt-h3 {
  margin: 1.1rem 0 0.5rem;
  font-size: 0.95rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #374151;
}
.rpt-muted {
  color: #6b7280;
  font-size: 0.9rem;
}

.rpt-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.9rem;
}
.rpt-table th {
  text-align: left;
  padding: 0.5rem 0.7rem;
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: #6b7280;
  background: #f8f9fc;
  border-bottom: 1px solid #e5e9f2;
}
.rpt-table td {
  padding: 0.55rem 0.7rem;
  border-bottom: 1px solid #eef1f7;
}
.rpt-canhotos {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
  margin-top: 0.75rem;
}

.rpt-canhoto-box {
  margin: 0;
  padding: 0.75rem;
  border: 1px solid #d9d9d9;
  border-radius: 8px;
  background: #fafafa;
  break-inside: avoid;
}

.rpt-canhoto-box figcaption {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-bottom: 0.5rem;
  font-size: 0.85rem;
}

.rpt-canhoto {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 4px;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.rpt-canhoto-empty {
  padding: 2rem 0;
  text-align: center;
  color: #888;
  border: 1px dashed #ccc;
  border-radius: 4px;
}

.rpt-ticket {
  font-family: ui-monospace, "Consolas", monospace;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.rpt-balls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.rpt-ball {
  display: inline-flex;
  align-items: baseline;
  gap: 0.25rem;
  min-width: 2.4rem;
  justify-content: center;
  padding: 0.35rem 0.5rem;
  border-radius: 8px;
  background: linear-gradient(135deg, #5e72e4, #825ee4);
  color: #fff;
  font-weight: 800;
  font-size: 0.95rem;
}
.rpt-ball small {
  font-size: 0.62rem;
  font-weight: 600;
  opacity: 0.8;
}

.rpt-footer {
  padding: 1rem 2.25rem;
  font-size: 0.78rem;
  color: #6b7280;
  text-align: center;
  border-top: 1px solid #eef1f7;
}

@media (max-width: 760px) {
  .rpt-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .rpt-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* Impressão / PDF */
@media print {
  .rpt {
    position: static;
    background: #fff;
    overflow: visible;
  }
  .no-print {
    display: none !important;
  }
  .rpt-doc {
    max-width: none;
    margin: 0;
    border-radius: 0;
    box-shadow: none;
  }
  .rpt-cover,
  .rpt-ball,
  .rpt-btn-primary,
  .rpt-stat,
  .rpt-cell,
  .rpt-summary,
  .rpt-table th {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .rpt-round {
    padding: 1.25rem 1.5rem;
  }
  .rpt-cover {
    padding: 1.5rem 1.75rem;
  }
  @page {
    size: A4;
    margin: 12mm;
  }
}
</style>
