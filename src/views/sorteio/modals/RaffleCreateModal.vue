<script setup>
import { computed, ref, watch } from "vue";
import BaseModal from "@/components/common/BaseModal.vue";
import api from "@/services/api";

const props = defineProps({
  modelValue: { type: Boolean, default: false }, // v-model do pai
  submitLoading: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "submit", "close"]);

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

// ===== Eventos (select) =====
const events = ref([]);

async function loadEvents() {
  try {
    const { data } = await api.get("/events");
    events.value = data?.data ?? [];
  } catch (e) {
    events.value = [];
  }
}

function toDateInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d)) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ao escolher o evento, preenche a data do sorteio com a data do evento (se estiver vazia)
function onEventChange() {
  const ev = events.value.find((e) => e.id === Number(form.value.event_id));
  if (ev?.date && !form.value.event_date) form.value.event_date = toDateInput(ev.date);
}

const EMPTY_ROUND = () => ({ description: "", prize: "" });
const EMPTY_FORM = () => ({ name: "", event_id: "", event_date: "" });

const form = ref(EMPTY_FORM());
const rounds = ref([EMPTY_ROUND()]);
const errors = ref({});
const roundErrors = ref([]);

function addRound() {
  rounds.value.push(EMPTY_ROUND());
}

function removeRound(index) {
  if (rounds.value.length === 1) return;
  rounds.value.splice(index, 1);
  roundErrors.value.splice(index, 1);
}

function validate() {
  const next = {};
  if (!form.value.name.trim()) next.name = "Informe o nome do sorteio";
  if (!String(form.value.event_id).trim() || Number(form.value.event_id) <= 0) {
    next.event_id = "Informe o ID do evento";
  }
  if (!form.value.event_date) next.event_date = "Informe a data do evento";
  errors.value = next;

  roundErrors.value = rounds.value.map((r) =>
    r.prize.trim() ? "" : "Informe a premiação desta rodada"
  );

  return Object.keys(next).length === 0 && roundErrors.value.every((e) => !e);
}

function submit() {
  if (props.submitLoading || !validate()) return;

  emit("submit", {
    requestData: {
      name: form.value.name.trim(),
      event_id: Number(form.value.event_id),
      event_date: form.value.event_date,
      rounds: rounds.value.map((r) => ({
        description: r.description.trim() || null,
        prize: r.prize.trim(),
      })),
    },
  });
}

function resetForm() {
  form.value = EMPTY_FORM();
  rounds.value = [EMPTY_ROUND()];
  errors.value = {};
  roundErrors.value = [];
}

function close() {
  isOpen.value = false;
  emit("close");
}

// ao abrir, sempre começa com formulário limpo
watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      resetForm();
      loadEvents();
    }
  }
);
</script>

<template>
  <BaseModal v-model="isOpen" title="Novo Sorteio" size="lg" hideFooter @close="close">
    <form novalidate @submit.prevent="submit">
      <h6 class="text-uppercase text-xs font-weight-bolder mb-2">Dados do sorteio</h6>
      <div class="row g-3 mb-4">
        <div class="col-md-6">
          <label class="form-label" for="raffleName">Nome do sorteio</label>
          <input id="raffleName" v-model="form.name" type="text" class="form-control"
            :class="{ 'is-invalid': errors.name }" placeholder="Ex.: Sorteio Sagrado Coração" autocomplete="off" />
          <div v-if="errors.name" class="invalid-feedback">{{ errors.name }}</div>
        </div>

        <div class="col-md-3">
          <label class="form-label" for="raffleEventId">Evento</label>
          <select id="raffleEventId" v-model="form.event_id" class="form-select"
            :class="{ 'is-invalid': errors.event_id }" @change="onEventChange">
            <option value="" disabled>Selecione o evento</option>
            <option v-for="ev in events" :key="ev.id" :value="ev.id">#{{ ev.id }} - {{ ev.name }}</option>
          </select>
          <div v-if="errors.event_id" class="invalid-feedback">{{ errors.event_id }}</div>
        </div>

        <div class="col-md-3">
          <label class="form-label" for="raffleEventDate">Data do evento</label>
          <input id="raffleEventDate" v-model="form.event_date" type="date" class="form-control"
            :class="{ 'is-invalid': errors.event_date }" />
          <div v-if="errors.event_date" class="invalid-feedback">{{ errors.event_date }}</div>
        </div>
      </div>

      <div class="d-flex justify-content-between align-items-center mb-2">
        <h6 class="text-uppercase text-xs font-weight-bolder mb-0">Rodadas e premiação</h6>
        <button class="btn btn-sm btn-outline-dark mb-0" type="button" @click="addRound">
          <i class="fas fa-plus me-1"></i>Adicionar rodada
        </button>
      </div>

      <div v-for="(round, index) in rounds" :key="index" class="border rounded p-3 mb-3">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <strong>Rodada {{ index + 1 }}</strong>
          <button v-if="rounds.length > 1" class="btn btn-sm btn-link text-danger p-0 mb-0" type="button"
            @click="removeRound(index)">
            <i class="fas fa-trash me-1"></i>Remover
          </button>
        </div>
        <div class="row g-3">
          <div class="col-md-5">
            <label class="form-label" :for="`roundDescription${index}`">Descrição</label>
            <input :id="`roundDescription${index}`" v-model="round.description" type="text" class="form-control"
              placeholder="Ex.: Cartela cheia" autocomplete="off" />
          </div>
          <div class="col-md-7">
            <label class="form-label" :for="`roundPrize${index}`">Premiação</label>
            <input :id="`roundPrize${index}`" v-model="round.prize" type="text" class="form-control"
              :class="{ 'is-invalid': roundErrors[index] }" placeholder="Ex.: Televisão 55 polegadas"
              autocomplete="off" />
            <div v-if="roundErrors[index]" class="invalid-feedback">{{ roundErrors[index] }}</div>
          </div>
        </div>
      </div>

      <div class="d-flex justify-content-end gap-2">
        <button class="btn btn-outline-dark mb-0" type="button" @click="close">Cancelar</button>
        <button class="btn bg-gradient-dark mb-0" type="submit" :disabled="submitLoading">
          <i v-if="submitLoading" class="fas fa-spinner fa-spin me-1"></i>
          Criar sorteio
        </button>
      </div>
    </form>
  </BaseModal>
</template>
