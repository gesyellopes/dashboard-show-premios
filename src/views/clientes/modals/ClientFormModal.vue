<script setup>
import { computed, ref, watch } from "vue";
import BaseModal from "@/components/common/BaseModal.vue";

// Criar/editar cliente (somente admin). Recebe o cliente para edição; sem cliente = novo.
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  client: { type: Object, default: null },
  submitLoading: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "submit", "close"]);

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const isEdit = computed(() => !!props.client?.id);
const form = ref(emptyForm());
const errors = ref({});

function emptyForm() {
  return { name: "", document: "", email: "", phone: "", city: "", state: "", active: true };
}

function fill() {
  const c = props.client;
  form.value = c
    ? {
        name: c.name ?? "",
        document: c.document ?? "",
        email: c.email ?? "",
        phone: c.phone ?? "",
        city: c.city ?? "",
        state: c.state ?? "",
        active: c.active ?? true,
      }
    : emptyForm();
  errors.value = {};
}

function validate() {
  const next = {};
  if (!form.value.name.trim()) next.name = "Informe o nome do cliente";

  const doc = form.value.document.replace(/\D/g, "");
  if (doc && doc.length !== 11 && doc.length !== 14) next.document = "Informe um CPF (11 dígitos) ou CNPJ (14 dígitos)";

  const email = form.value.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "E-mail inválido";

  const state = form.value.state.trim();
  if (state && !/^[A-Za-z]{2}$/.test(state)) next.state = "Use a sigla do estado (2 letras)";

  errors.value = next;
  return Object.keys(next).length === 0;
}

function submit() {
  if (props.submitLoading || !validate()) return;

  const f = form.value;
  const requestData = {
    name: f.name.trim(),
    document: f.document.replace(/\D/g, "") || null,
    email: f.email.trim() || null,
    phone: f.phone.replace(/\D/g, "") || null,
    city: f.city.trim() || null,
    state: f.state.trim().toUpperCase() || null,
  };
  if (isEdit.value) requestData.active = !!f.active;

  emit("submit", { id: props.client?.id ?? null, requestData });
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
  <BaseModal v-model="isOpen" :title="isEdit ? 'Editar Cliente' : 'Novo Cliente'" size="lg" hideFooter @close="close">
    <form novalidate @submit.prevent="submit">
      <div class="row g-3 mb-4">
        <div class="col-md-8">
          <label class="form-label" for="clientName">Nome</label>
          <input id="clientName" v-model="form.name" type="text" maxlength="150" class="form-control"
            :class="{ 'is-invalid': errors.name }" autocomplete="off" />
          <div v-if="errors.name" class="invalid-feedback">{{ errors.name }}</div>
        </div>

        <div class="col-md-4">
          <label class="form-label" for="clientDocument">CPF/CNPJ</label>
          <input id="clientDocument" v-model="form.document" type="text" maxlength="18" class="form-control"
            :class="{ 'is-invalid': errors.document }" autocomplete="off" />
          <div v-if="errors.document" class="invalid-feedback">{{ errors.document }}</div>
        </div>

        <div class="col-md-6">
          <label class="form-label" for="clientEmail">E-mail</label>
          <input id="clientEmail" v-model="form.email" type="email" maxlength="150" class="form-control"
            :class="{ 'is-invalid': errors.email }" autocomplete="off" />
          <div v-if="errors.email" class="invalid-feedback">{{ errors.email }}</div>
        </div>

        <div class="col-md-6">
          <label class="form-label" for="clientPhone">Telefone</label>
          <input id="clientPhone" v-model="form.phone" type="text" maxlength="30" class="form-control"
            autocomplete="off" />
        </div>

        <div class="col-md-8">
          <label class="form-label" for="clientCity">Cidade</label>
          <input id="clientCity" v-model="form.city" type="text" maxlength="100" class="form-control"
            autocomplete="off" />
        </div>

        <div class="col-md-4">
          <label class="form-label" for="clientState">UF</label>
          <input id="clientState" v-model="form.state" type="text" maxlength="2" class="form-control text-uppercase"
            :class="{ 'is-invalid': errors.state }" autocomplete="off" />
          <div v-if="errors.state" class="invalid-feedback">{{ errors.state }}</div>
        </div>

        <div v-if="isEdit" class="col-12">
          <div class="form-check form-switch">
            <input id="clientActive" v-model="form.active" class="form-check-input" type="checkbox" />
            <label class="form-check-label" for="clientActive">Cliente ativo</label>
          </div>
        </div>
      </div>

      <div class="d-flex justify-content-end gap-2">
        <button class="btn btn-outline-dark mb-0" type="button" @click="close">Cancelar</button>
        <button class="btn bg-gradient-dark mb-0" type="submit" :disabled="submitLoading">
          <i v-if="submitLoading" class="fas fa-spinner fa-spin me-1"></i>
          {{ isEdit ? "Salvar" : "Criar cliente" }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>
