<script setup>
import { computed, ref, watch } from "vue";
import BaseModal from "@/components/common/BaseModal.vue";

// Criar/editar evento (somente admin). Recebe o evento para edição; sem evento = novo.
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  event: { type: Object, default: null },
  submitLoading: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "submit", "close"]);

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const isEdit = computed(() => !!props.event?.id);
const form = ref({ name: "", date: "", prefix: "AD", quantity_tickets: 0 });
const errors = ref({});

function toDateInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d)) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fill() {
  form.value = {
    name: props.event?.name ?? "",
    date: toDateInput(props.event?.date),
    prefix: props.event?.prefix ?? "AD",
    quantity_tickets: props.event?.quantityTickets ?? 0,
  };
  errors.value = {};
}

function validate() {
  const next = {};
  if (!form.value.name.trim()) next.name = "Informe o nome do evento";
  if (!String(form.value.prefix).trim()) next.prefix = "Informe o prefixo";
  const qty = Number(form.value.quantity_tickets);
  if (!Number.isInteger(qty) || qty < 0) next.quantity_tickets = "Informe uma quantidade válida";
  errors.value = next;
  return Object.keys(next).length === 0;
}

function submit() {
  if (props.submitLoading || !validate()) return;

  emit("submit", {
    id: props.event?.id ?? null,
    requestData: {
      name: form.value.name.trim(),
      date: form.value.date || null,
      prefix: String(form.value.prefix).trim().toUpperCase(),
      quantity_tickets: Number(form.value.quantity_tickets),
    },
  });
}

function close() {
  isOpen.value = false;
  emit("close");
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) fill();
  }
);
</script>

<template>
  <BaseModal v-model="isOpen" :title="isEdit ? 'Editar Evento' : 'Novo Evento'" size="lg" hideFooter @close="close">
    <form novalidate @submit.prevent="submit">
      <div class="row g-3 mb-4">
        <div class="col-md-8">
          <label class="form-label" for="eventName">Nome</label>
          <input id="eventName" v-model="form.name" type="text" class="form-control"
            :class="{ 'is-invalid': errors.name }" autocomplete="off" />
          <div v-if="errors.name" class="invalid-feedback">{{ errors.name }}</div>
        </div>

        <div class="col-md-4">
          <label class="form-label" for="eventDate">Data</label>
          <input id="eventDate" v-model="form.date" type="date" class="form-control" />
        </div>

        <div class="col-md-4">
          <label class="form-label" for="eventPrefix">Prefixo</label>
          <input id="eventPrefix" v-model="form.prefix" type="text" maxlength="50" class="form-control"
            :class="{ 'is-invalid': errors.prefix }" />
          <div v-if="errors.prefix" class="invalid-feedback">{{ errors.prefix }}</div>
        </div>

        <div class="col-md-4">
          <label class="form-label" for="eventQty">Cartelas</label>
          <input id="eventQty" v-model="form.quantity_tickets" type="number" min="0" class="form-control"
            :class="{ 'is-invalid': errors.quantity_tickets }" />
          <div v-if="errors.quantity_tickets" class="invalid-feedback">{{ errors.quantity_tickets }}</div>
        </div>
      </div>

      <div class="d-flex justify-content-end gap-2">
        <button class="btn btn-outline-dark mb-0" type="button" @click="close">Cancelar</button>
        <button class="btn bg-gradient-dark mb-0" type="submit" :disabled="submitLoading">
          <i v-if="submitLoading" class="fas fa-spinner fa-spin me-1"></i>
          {{ isEdit ? "Salvar" : "Criar evento" }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>
