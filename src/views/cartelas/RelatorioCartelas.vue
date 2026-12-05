<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { useRouter } from "vue-router";
import { useStore } from "vuex";
import { DateTime } from "luxon";
import api from "@/services/api";

// Relatório de cartelas (validadas e não validadas) agrupado em blocos de 100.
// Cada cartela aparece como um quadradinho: verde = validada, vermelho = não validada.
// "Baixar PDF" abre a caixa de impressão do navegador (escolha "Salvar como PDF").

const BLOCK_SIZE = 100;
// evento dos sorteios: mesmo event_id usado no CSV antes do sorteio
const EVENT_ID = 4;

const store = useStore();
const router = useRouter();

const loading = ref(true);
const loadError = ref("");
const report = ref(null);

const prevLayout = { showSidenav: true, showNavbar: true, showFooter: true };
let previousTitle = "";

function fmtDateTime(value) {
  if (!value) return "-";
  const dt = DateTime.fromISO(value);
  return dt.isValid ? dt.toFormat("dd/MM/yyyy HH:mm:ss") : "-";
}

function fmtInt(value) {
  return Number(value ?? 0).toLocaleString("pt-BR");
}

function fmtPct(part, total) {
  if (!total) return "0%";
  return `${((part / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

// Agrupa as cartelas em blocos: 1–100, 101–200, 201–300...
const blocks = computed(() => {
  const groups = new Map();

  for (const card of report.value?.cards ?? []) {
    const n = Number(card.ticketNumber);
    const key = Number.isInteger(n) && n >= 1 ? Math.floor((n - 1) / BLOCK_SIZE) : -1;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(card);
  }

  return [...groups.keys()]
    .sort((a, b) => a - b)
    .map((key, index) => {
      const list = groups.get(key).sort((a, b) => Number(a.ticketNumber) - Number(b.ticketNumber));
      const notValidatedList = list.filter((c) => !c.validated).map((c) => c.ticketNumber);
      const hasRange = key >= 0;
      const start = hasRange ? key * BLOCK_SIZE + 1 : null;
      const end = hasRange ? start + BLOCK_SIZE - 1 : null;

      return {
        id: `bloco-${index + 1}`,
        number: index + 1,
        range: hasRange ? `${start} a ${end}` : "outras",
        cards: list,
        total: list.length,
        validated: list.length - notValidatedList.length,
        notValidated: notValidatedList.length,
        notValidatedList,
      };
    });
});

const totals = computed(() => {
  const total = report.value?.total ?? 0;
  const validated = report.value?.validated ?? 0;
  const notValidated = report.value?.notValidated ?? 0;
  return {
    total,
    validated,
    notValidated,
    validatedPct: fmtPct(validated, total),
    notValidatedPct: fmtPct(notValidated, total),
    validatedWidth: total ? `${(validated / total) * 100}%` : "0%",
  };
});

async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    const { data } = await api.get("/tickets/report", { params: { event_id: EVENT_ID } });
    if (!data?.success) {
      loadError.value = data?.message || "Não foi possível gerar o relatório.";
      return;
    }
    report.value = data.data;
  } catch (e) {
    loadError.value = e?.response?.data?.message || "Não foi possível gerar o relatório.";
  } finally {
    loading.value = false;
  }
}

async function downloadCsv() {
  const eventId = report.value?.eventId;
  try {
    const response = await api.get("/tickets/export", {
      responseType: "blob",
      params: eventId ? { event_id: eventId } : {},
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `cartelas_evento_${eventId ?? ""}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (e) {
    alert("Erro ao baixar o CSV.");
  }
}

function downloadPdf() {
  // o nome sugerido ao salvar como PDF vem do título do documento
  previousTitle = document.title;
  document.title = `Relatorio Cartelas - Evento ${report.value?.eventId ?? ""}`.trim();
  window.print();
}

function restoreTitle() {
  if (previousTitle) document.title = previousTitle;
}

function goToBlock(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function back() {
  router.push("/tickets");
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
  <div class="cr">
    <!-- Barra de ações (não sai na impressão) -->
    <div class="cr-toolbar no-print">
      <button type="button" class="cr-btn cr-btn-ghost" @click="back">
        <i class="fas fa-arrow-left"></i>&nbsp; Voltar
      </button>
      <div class="cr-toolbar-actions">
        <button type="button" class="cr-btn cr-btn-ghost" :disabled="!report" @click="downloadCsv">
          <i class="fas fa-file-csv"></i>&nbsp; Baixar CSV
        </button>
        <button type="button" class="cr-btn cr-btn-primary" :disabled="!report" @click="downloadPdf">
          <i class="fas fa-file-pdf"></i>&nbsp; Baixar PDF
        </button>
      </div>
    </div>

    <div v-if="loading" class="cr-state">Gerando relatório…</div>
    <div v-else-if="loadError" class="cr-state cr-error">{{ loadError }}</div>

    <main v-else-if="report" class="cr-doc">
      <!-- Capa -->
      <header class="cr-cover">
        <div class="cr-cover-top">
          <span class="cr-brand">Show de Prêmios</span>
          <span class="cr-kind">Relatório de cartelas</span>
        </div>
        <h1 class="cr-title">Cartelas validadas e não validadas</h1>
        <div class="cr-meta">
          <span><i class="fas fa-hashtag"></i>&nbsp; Evento {{ report.eventId }}</span>
          <span><i class="fas fa-clock"></i>&nbsp; Gerado em {{ fmtDateTime(report.generatedAt) }}</span>
        </div>
      </header>

      <!-- Resumo -->
      <section class="cr-summary">
        <div class="cr-stat">
          <span class="cr-stat-label">Total de cartelas</span>
          <span class="cr-stat-value">{{ fmtInt(totals.total) }}</span>
          <span class="cr-stat-sub">em {{ blocks.length }} blocos</span>
        </div>
        <div class="cr-stat cr-stat-ok">
          <span class="cr-stat-label">Validadas</span>
          <span class="cr-stat-value">{{ fmtInt(totals.validated) }}</span>
          <span class="cr-stat-sub">{{ totals.validatedPct }} do total</span>
        </div>
        <div class="cr-stat cr-stat-off">
          <span class="cr-stat-label">Não validadas</span>
          <span class="cr-stat-value">{{ fmtInt(totals.notValidated) }}</span>
          <span class="cr-stat-sub">{{ totals.notValidatedPct }} do total</span>
        </div>
      </section>
      <div class="cr-progress-wrap">
        <div class="cr-progress">
          <div class="cr-progress-bar" :style="{ width: totals.validatedWidth }"></div>
        </div>
        <span class="cr-progress-text">{{ totals.validatedPct }} validadas</span>
      </div>

      <!-- Legenda -->
      <section class="cr-legend">
        <span class="cr-legend-item"><span class="cr-swatch cr-swatch-ok"></span> Validada</span>
        <span class="cr-legend-item"><span class="cr-swatch cr-swatch-off"></span> Não validada</span>
        <span class="cr-legend-hint">Cada quadradinho é uma cartela. O número dela aparece dentro.</span>
      </section>

      <p v-if="!totals.total" class="cr-empty">Nenhuma cartela cadastrada para este evento.</p>

      <!-- Índice por bloco -->
      <section v-if="blocks.length" class="cr-index">
        <h2 class="cr-h2">Resumo por bloco</h2>
        <table class="cr-table">
          <thead>
            <tr>
              <th>Bloco</th>
              <th>Intervalo</th>
              <th class="cr-num">Cartelas</th>
              <th class="cr-num">Validadas</th>
              <th class="cr-num">Não validadas</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in blocks" :key="b.id">
              <td>
                <a href="#" class="cr-link" @click.prevent="goToBlock(b.id)">Bloco {{ b.number }}</a>
              </td>
              <td>{{ b.range }}</td>
              <td class="cr-num">{{ fmtInt(b.total) }}</td>
              <td class="cr-num cr-text-ok">{{ fmtInt(b.validated) }}</td>
              <td class="cr-num cr-text-off">{{ fmtInt(b.notValidated) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Blocos -->
      <section v-for="b in blocks" :id="b.id" :key="b.id" class="cr-block">
        <header class="cr-block-head">
          <h2 class="cr-block-title">Bloco {{ b.number }} <span class="cr-block-range">· Cartelas {{ b.range }}</span></h2>
          <div class="cr-block-counts">
            <span class="cr-count cr-count-ok"><i class="fas fa-circle-check"></i> {{ b.validated }} validadas</span>
            <span class="cr-count cr-count-off"><i class="fas fa-circle-xmark"></i> {{ b.notValidated }} não validadas</span>
          </div>
        </header>

        <div class="cr-grid">
          <div
            v-for="c in b.cards"
            :key="c.ticketNumber"
            class="cr-cell"
            :class="c.validated ? 'is-ok' : 'is-off'"
            :title="c.validated ? `${c.ticketNumber} · validada` : `${c.ticketNumber} · não validada`"
          >
            {{ c.ticketNumber }}
          </div>
        </div>

        <p class="cr-off-list">
          <strong>Não validadas neste bloco:</strong>
          <span v-if="!b.notValidated" class="cr-text-ok"> nenhuma, todas validadas</span>
          <span v-else class="cr-mono"> {{ b.notValidatedList.join(", ") }}</span>
        </p>
      </section>

      <footer class="cr-footer">
        Show de Prêmios · Relatório de cartelas · Evento {{ report.eventId }} · {{ fmtDateTime(report.generatedAt) }}
      </footer>
    </main>
  </div>
</template>

<style scoped>
.cr {
  position: fixed;
  inset: 0;
  z-index: 1050;
  overflow-y: auto;
  background: #eef1f7;
  color: #1f2937;
  font-family: "Inter", "Segoe UI", Roboto, Arial, sans-serif;
}

/* Barra de ações */
.cr-toolbar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1.5rem;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(6px);
  border-bottom: 1px solid #dfe4ee;
}
.cr-toolbar-actions {
  display: flex;
  gap: 0.5rem;
}
.cr-btn {
  border: 0;
  border-radius: 10px;
  padding: 0.55rem 1.1rem;
  font-weight: 600;
  cursor: pointer;
}
.cr-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.cr-btn-primary {
  color: #fff;
  background: linear-gradient(135deg, #5e72e4, #825ee4);
  box-shadow: 0 6px 16px rgba(94, 114, 228, 0.35);
}
.cr-btn-ghost {
  color: #374151;
  background: #f3f4f6;
}

.cr-state {
  padding: 4rem 1rem;
  text-align: center;
  color: #6b7280;
}
.cr-error {
  color: #b91c1c;
}

/* Documento */
.cr-doc {
  max-width: 1000px;
  margin: 1.5rem auto 3rem;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 12px 40px rgba(15, 23, 42, 0.08);
  overflow: hidden;
}

/* Capa */
.cr-cover {
  padding: 2rem 2.25rem 1.75rem;
  color: #fff;
  background: linear-gradient(135deg, #5e72e4 0%, #825ee4 55%, #f5365c 130%);
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.cr-cover-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.8rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  opacity: 0.9;
}
.cr-brand {
  font-weight: 800;
}
.cr-title {
  margin: 0.9rem 0 0.6rem;
  font-size: 1.9rem;
  font-weight: 800;
  line-height: 1.15;
}
.cr-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 1.1rem;
  font-size: 0.92rem;
  opacity: 0.95;
}

/* Resumo */
.cr-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
  padding: 1.25rem 2rem 0.75rem;
  background: #f8f9fc;
}
.cr-stat {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.85rem 1rem;
  background: #fff;
  border: 1px solid #e5e9f2;
  border-left: 5px solid #5e72e4;
  border-radius: 12px;
}
.cr-stat-ok {
  border-left-color: #2dce89;
}
.cr-stat-off {
  border-left-color: #f5365c;
}
.cr-stat-label {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #6b7280;
}
.cr-stat-value {
  font-size: 1.7rem;
  font-weight: 800;
  color: #1f2937;
  font-variant-numeric: tabular-nums;
}
.cr-stat-sub {
  font-size: 0.8rem;
  color: #6b7280;
}

.cr-progress-wrap {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 2rem 1rem;
  background: #f8f9fc;
  border-bottom: 1px solid #e5e9f2;
}
.cr-progress {
  flex: 1;
  height: 12px;
  border-radius: 999px;
  background: #fbd3db;
  overflow: hidden;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.cr-progress-bar {
  height: 100%;
  background: #2dce89;
  border-radius: 999px;
}
.cr-progress-text {
  font-size: 0.85rem;
  font-weight: 700;
  color: #374151;
  white-space: nowrap;
}

/* Legenda */
.cr-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1.25rem;
  padding: 0.9rem 2rem;
  border-bottom: 1px solid #eef1f7;
  font-size: 0.9rem;
}
.cr-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-weight: 600;
}
.cr-swatch {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.cr-swatch-ok {
  background: #2dce89;
}
.cr-swatch-off {
  background: #ffe1e6;
  border: 1.5px solid #f5365c;
}
.cr-legend-hint {
  color: #6b7280;
  font-size: 0.85rem;
}
.cr-empty {
  padding: 2rem;
  text-align: center;
  color: #6b7280;
}

/* Índice */
.cr-index {
  padding: 1.5rem 2rem 1rem;
}
.cr-h2 {
  margin: 0 0 0.6rem;
  font-size: 1.05rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #374151;
}
.cr-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.88rem;
}
.cr-table th {
  text-align: left;
  padding: 0.5rem 0.7rem;
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: #6b7280;
  background: #f8f9fc;
  border-bottom: 1px solid #e5e9f2;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.cr-table td {
  padding: 0.4rem 0.7rem;
  border-bottom: 1px solid #eef1f7;
}
.cr-table tr {
  break-inside: avoid;
}
.cr-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.cr-link {
  font-weight: 700;
  color: #5e72e4;
  text-decoration: none;
}
.cr-link:hover {
  text-decoration: underline;
}

/* Blocos */
.cr-block {
  padding: 1.5rem 2rem 1.25rem;
  border-top: 1px solid #eef1f7;
  break-inside: avoid;
  page-break-inside: avoid;
}
.cr-block-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-bottom: 0.8rem;
}
.cr-block-title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 800;
}
.cr-block-range {
  font-weight: 600;
  color: #6b7280;
}
.cr-block-counts {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.cr-count {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 700;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.cr-count-ok {
  color: #13744c;
  background: #d9f7ea;
}
.cr-count-off {
  color: #b91c3c;
  background: #ffe1e6;
}

/* Grade de cartelas: 10 colunas = 100 quadradinhos por bloco */
.cr-grid {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 5px;
}
.cr-cell {
  aspect-ratio: 1.6 / 1;
  display: grid;
  place-items: center;
  border-radius: 6px;
  font-size: 0.74rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  line-height: 1;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.cr-cell.is-ok {
  color: #fff;
  background: #2dce89;
}
.cr-cell.is-off {
  color: #b91c3c;
  background: #ffe1e6;
  border: 1.5px solid #f5365c;
}

.cr-off-list {
  margin: 0.8rem 0 0;
  font-size: 0.88rem;
  color: #374151;
  line-height: 1.5;
}
.cr-mono {
  font-family: ui-monospace, "Consolas", monospace;
  font-weight: 600;
  color: #b91c3c;
  word-break: break-word;
}
.cr-text-ok {
  color: #13744c;
  font-weight: 700;
}
.cr-text-off {
  color: #b91c3c;
  font-weight: 700;
}

.cr-footer {
  padding: 1rem 2rem;
  font-size: 0.78rem;
  color: #6b7280;
  text-align: center;
  border-top: 1px solid #eef1f7;
}

@media (max-width: 760px) {
  .cr-summary {
    grid-template-columns: 1fr;
  }
  .cr-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
  .cr-block,
  .cr-index {
    padding-left: 1.1rem;
    padding-right: 1.1rem;
  }
}

/* Impressão / PDF */
@media print {
  .cr {
    position: static;
    background: #fff;
    overflow: visible;
  }
  .no-print {
    display: none !important;
  }
  .cr-doc {
    max-width: none;
    margin: 0;
    border-radius: 0;
    box-shadow: none;
  }
  .cr-cover {
    padding: 1.4rem 1.75rem;
  }
  .cr-block {
    padding: 1rem 1.25rem;
  }
  .cr-index {
    padding: 1rem 1.25rem;
  }
  /* impressão: só o texto, sem caixas coloridas e com menos espaço vazio */
  .cr-grid {
    max-width: 100%;
    gap: 2px 4px;
  }
  .cr-cell {
    aspect-ratio: auto;
    padding: 1px 0;
    font-size: 0.6rem;
    line-height: 1.25;
    border-radius: 0;
    background: none !important;
    border: 0 !important;
    color: #1f2937;
    font-weight: 600;
  }
  .cr-cell.is-ok {
    background: none !important;
    color: #1f2937;
    font-weight: 600;
  }
  .cr-cell.is-off {
    background: none !important;
    border: 0 !important;
    color: #b91c3c;
    font-weight: 800;
  }
  /* a regra de tela (até 760px) também vale na impressão: força 10 colunas */
  .cr-grid {
    grid-template-columns: repeat(10, minmax(0, 1fr)) !important;
  }
  .cr-progress-wrap,
  .cr-swatch {
    display: none !important;
  }
  .cr-count,
  .cr-stat,
  .cr-summary {
    background: none !important;
    border: 0 !important;
    padding: 0 !important;
  }
  .cr-summary {
    padding-top: 0.4rem !important;
    padding-bottom: 0.4rem !important;
  }
  .cr-block {
    padding: 0.7rem 1.25rem;
  }
  .cr-block-head {
    margin-bottom: 0.4rem;
  }
  .cr-legend {
    padding: 0.4rem 1.25rem;
  }
  .cr-table td {
    padding: 0.15rem 0.5rem;
  }
  @page {
    size: A4;
    margin: 10mm;
  }
}
</style>
