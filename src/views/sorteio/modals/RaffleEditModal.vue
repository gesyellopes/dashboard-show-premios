<script setup>
import { computed, ref, watch } from "vue";
import BaseModal from "@/components/common/BaseModal.vue";
import api from "@/services/api";

// Edição de sorteio (somente admin). Recebe o sorteio da linha da tabela.
const props = defineProps({
  modelValue: { type: Boolean, default: false }, // v-model do pai
  raffle: { type: Object, default: null },
  submitLoading: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "submit", "close"]);

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const form = ref({ name: "", event_id: "", event_date: "" });
const errors = ref({});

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

function fillForm() {
  form.value = {
    name: props.raffle?.name ?? "",
    event_id: props.raffle?.eventId ?? "",
    event_date: toDateInput(props.raffle?.eventDate),
  };
  errors.value = {};
}

function validate() {
  const next = {};
  if (!form.value.name.trim()) next.name = "Informe o nome do sorteio";
  if (!String(form.value.event_id).trim() || Number(form.value.event_id) <= 0) {
    next.event_id = "Informe o ID do evento";
  }
  if (!form.value.event_date) next.event_date = "Informe a data do evento";
  errors.value = next;
  return Object.keys(next).length === 0;
}

function submit() {
  if (props.submitLoading || !validate()) return;

  emit("submit", {
    id: props.raffle?.id,
    requestData: {
      name: form.value.name.trim(),
      event_id: Number(form.value.event_id),
      event_date: form.value.event_date,
    },
  });
}

function close() {
  isOpen.value = false;
  emit("close");
}

// ao abrir, carrega os dados do sorteio selecionado
watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      fillForm();
      loadEvents();
    }
  }
);
</script>

<template>
  <BaseModal v-model="isOpen" title="Editar Sorteio" size="lg" hideFooter @close="close">
    <form novalidate @submit.prevent="submit">
      <div class="row g-3 mb-4">
        <div class="col-md-6">
          <label class="form-label" for="editRaffleName">Nome do sorteio</label>
          <input id="editRaffleName" v-model="form.name" type="text" class="form-control"
            :class="{ 'is-invalid': errors.name }" autocomplete="off" />
          <div v-if="errors.name" class="invalid-feedback">{{ errors.name }}</div>
        </div>

        <div class="col-md-3">
          <label class="form-label" for="editRaffleEventId">Evento</label>
          <select id="editRaffleEventId" v-model="form.event_id" class="form-select"
            :class="{ 'is-invalid': errors.event_id }" @change="onEventChange">
            <option value="" disabled>Selecione o evento</option>
            <option v-for="ev in events" :key="ev.id" :value="ev.id">#{{ ev.id }} - {{ ev.name }}</option>
          </select>
          <div v-if="errors.event_id" class="invalid-feedback">{{ errors.event_id }}</div>
        </div>

        <div class="col-md-3">
          <label class="form-label" for="editRaffleEventDate">Data do evento</label>
          <input id="editRaffleEventDate" v-model="form.event_date" type="date" class="form-control"
            :class="{ 'is-invalid': errors.event_date }" />
          <div v-if="errors.event_date" class="invalid-feedback">{{ errors.event_date }}</div>
        </div>
      </div>

      <div class="d-flex justify-content-end gap-2">
        <button class="btn btn-outline-dark mb-0" type="button" @click="close">Cancelar</button>
        <button class="btn bg-gradient-dark mb-0" type="submit" :disabled="submitLoading">
          <i v-if="submitLoading" class="fas fa-spinner fa-spin me-1"></i>
          Salvar
        </button>
      </div>
    </form>
  </BaseModal>
</template>
