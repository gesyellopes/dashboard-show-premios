<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { DateTime } from "luxon";
import api from "@/services/api";
import CanhotoViewerModal from "@/components/canhoto/CanhotoViewerModal.vue";

// Resumo de uma rodada encerrada: ganhadores, início/término, concorrentes e ordem das bolas.
const route = useRoute();
const router = useRouter();
const raffleId = route.params.id;
const roundId = route.params.roundId;

const loading = ref(true);
const loadError = ref("");
const round = ref(null);
const calledNumbers = ref([]);
const winners = ref([]);

const isClosed = computed(() => round.value?.status === "closed");

function formatDateTime(value) {
  if (!value) return "-";
  const dt = DateTime.fromISO(value);
  return dt.isValid ? dt.toFormat("dd/MM/yyyy HH:mm:ss") : "-";
}

const startedAt = computed(() => (round.value?.startAt ? DateTime.fromISO(round.value.startAt) : null));
const endedAt = computed(() => (round.value?.decidedAt ? DateTime.fromISO(round.value.decidedAt) : null));

const duration = computed(() => {
  if (!startedAt.value?.isValid || !endedAt.value?.isValid) return "-";
  const totalSeconds = Math.max(0, Math.round(endedAt.value.diff(startedAt.value, "seconds").seconds));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
});

async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    const { data } = await api.get(`/raffle/round/${roundId}/panel`, { params: { raffle_id: raffleId } });
    if (!data?.success) {
      loadError.value = data?.message || "Não foi possível carregar a rodada.";
      return;
    }
    round.value = data.data.round;
    calledNumbers.value = data.data.calledNumbers;
    winners.value = data.data.winners ?? [];
  } catch (e) {
    loadError.value = e?.response?.data?.message || "Não foi possível carregar a rodada.";
  } finally {
    loading.value = false;
  }
}

// ===== Canhoto do ganhador (mesmo modal da tela do sorteio) =====
const mirrorOpen = ref(false);
const mirrorTicket = ref("");
const mirrorWinner = computed(() => winners.value.find((w) => w.ticketNumber === mirrorTicket.value) ?? {});

function openMirror(ticketNumber) {
  mirrorTicket.value = ticketNumber;
  mirrorOpen.value = true;
}

function backToRounds() {
  router.push(`/sorteios/${raffleId}`);
}

onMounted(load);
</script>

<template>
  <div class="py-4 container-fluid">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <button class="btn btn-outline-dark mb-0" type="button" @click="backToRounds">
        <i class="fas fa-arrow-left me-1"></i>Voltar às rodadas
      </button>
    </div>

    <div v-if="loading" class="card"><div class="card-body text-center py-5">Carregando rodada…</div></div>

    <div v-else-if="loadError" class="alert alert-danger">{{ loadError }}</div>

    <div v-else-if="!isClosed" class="card">
      <div class="card-body text-center py-5">
        <h6 class="mb-2">Esta rodada ainda não foi encerrada.</h6>
        <p class="text-sm text-secondary mb-0">O resumo fica disponível após o encerramento.</p>
      </div>
    </div>

    <template v-else>
      <!-- Cabeçalho da rodada -->
      <div class="card mb-4">
        <div class="card-body">
          <span class="text-uppercase text-xs font-weight-bolder text-secondary">Rodada {{ round.roundNumber }}</span>
          <h4 class="mb-1">{{ round.description || "Rodada" }}</h4>
          <p class="mb-0"><strong>Prêmio:</strong> {{ round.prize || "-" }}</p>
        </div>
      </div>

      <!-- Indicadores -->
      <div class="row g-3 mb-4">
        <div class="col-md-3 col-6">
          <div class="card h-100"><div class="card-body">
            <span class="text-xs text-secondary text-uppercase font-weight-bolder">Início</span>
            <div class="fw-bold">{{ formatDateTime(round.startAt) }}</div>
          </div></div>
        </div>
        <div class="col-md-3 col-6">
          <div class="card h-100"><div class="card-body">
            <span class="text-xs text-secondary text-uppercase font-weight-bolder">Término</span>
            <div class="fw-bold">{{ formatDateTime(round.decidedAt) }}</div>
          </div></div>
        </div>
        <div class="col-md-3 col-6">
          <div class="card h-100"><div class="card-body">
            <span class="text-xs text-secondary text-uppercase font-weight-bolder">Concorrentes</span>
            <div class="fw-bold">{{ Number(round.ticketsCount ?? 0).toLocaleString("pt-BR") }} cartelas</div>
          </div></div>
        </div>
        <div class="col-md-3 col-6">
          <div class="card h-100"><div class="card-body">
            <span class="text-xs text-secondary text-uppercase font-weight-bolder">Duração</span>
            <div class="fw-bold">{{ duration }}</div>
            <small class="text-secondary">{{ calledNumbers.length }} números sorteados</small>
          </div></div>
        </div>
      </div>

      <!-- Ganhadores -->
      <div class="card mb-4">
        <div class="card-header pb-0">
          <h6 class="mb-0">Ganhadores ({{ winners.length }})</h6>
        </div>
        <div class="card-body">
          <p v-if="!winners.length" class="text-secondary mb-0">Esta rodada não teve ganhadores.</p>
          <div v-else class="d-flex flex-wrap gap-2">
            <button v-for="w in winners" :key="w.ticketNumber" type="button" class="btn btn-success mb-0"
              :title="'Ver canhoto da cartela ' + w.ticketNumber" @click="openMirror(w.ticketNumber)">
              {{ w.ticketNumber }}
            </button>
          </div>
        </div>
      </div>

      <!-- Ordem dos números sorteados -->
      <div class="card mb-4">
        <div class="card-header pb-0">
          <h6 class="mb-0">Ordem dos sorteios</h6>
        </div>
        <div class="card-body">
          <p v-if="!calledNumbers.length" class="text-secondary mb-0">Nenhum número foi sorteado.</p>
          <div v-else class="d-flex flex-wrap gap-2">
            <span v-for="c in calledNumbers" :key="c.drawOrder" class="badge bg-gradient-dark text-sm px-3 py-2"
              :title="formatDateTime(c.drawnAt)">
              <small class="me-1 opacity-7">{{ c.drawOrder }}º</small>{{ c.number }}
            </span>
          </div>
        </div>
      </div>
    </template>

    <CanhotoViewerModal v-model="mirrorOpen" :ticket-number="mirrorTicket" :mirror="mirrorWinner.mirror ?? ''"
      :validated-on="mirrorWinner.validatedOn ?? ''" :sender-name="mirrorWinner.whatsappSenderName ?? ''"
      :sender-number="mirrorWinner.whatsappSenderNumber ?? ''" />
  </div>
</template>
