<script setup>
import { computed, onMounted, ref } from "vue";
import { useStore } from "vuex";
import Swal from "sweetalert2";
import { DateTime } from "luxon";

import api from "@/services/api";
import { PANEL_ROLE_OPTIONS, ROLE_LABELS } from "@/constants/roles";

const store = useStore();
const currentUserId = computed(() => store.state.auth.user?.id);

const users = ref([]);
const loading = ref(false);
const saving = ref(false);
const errorMsg = ref("");

const editingId = ref(null);
const isEditing = computed(() => editingId.value !== null);

const emptyForm = () => ({ name: "", whatsapp: "", password: "", role: "manager" });
const form = ref(emptyForm());

const onlyDigits = (v) => String(v ?? "").replace(/\D/g, "");

// Máscara de exibição: (XX) XXXXX-XXXX
const formatPhone = (value) => {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

// Remove o DDI 55 que a API guarda, para mostrar só o número local
const localPhone = (whatsapp) => {
  const d = onlyDigits(whatsapp);
  return formatPhone(d.length === 13 && d.startsWith("55") ? d.slice(2) : d);
};

const roleLabel = (role) => ROLE_LABELS[role] || role || "-";

const createdAt = (value) => {
  if (!value) return "-";
  const dt = DateTime.fromISO(String(value));
  return dt.isValid ? dt.setLocale("pt-BR").toFormat("dd/MM/yyyy") : "-";
};

const errorFrom = (err, fallback) => err.response?.data?.message || err.response?.data?.errors?.[0]?.message || fallback;

async function loadUsers() {
  loading.value = true;
  errorMsg.value = "";
  try {
    const { data } = await api.get("/users", { params: { limit: 500 } });
    users.value = data.data ?? [];
  } catch (err) {
    errorMsg.value = errorFrom(err, "Erro ao carregar usuários.");
  } finally {
    loading.value = false;
  }
}

function resetForm() {
  editingId.value = null;
  form.value = emptyForm();
}

function startEdit(user) {
  editingId.value = user.id;
  form.value = {
    name: user.name || "",
    whatsapp: localPhone(user.whatsapp),
    password: "",
    role: user.role || "manager",
  };
  errorMsg.value = "";
}

async function saveUser() {
  errorMsg.value = "";

  const name = form.value.name.trim();
  const whatsapp = onlyDigits(form.value.whatsapp);
  const password = form.value.password;

  if (!name) return (errorMsg.value = "Informe o nome.");
  if (whatsapp.length < 10) return (errorMsg.value = "Informe um WhatsApp válido com DDD.");
  if (!isEditing.value && password.length < 6) return (errorMsg.value = "A senha deve ter ao menos 6 caracteres.");
  if (isEditing.value && password && password.length < 6) return (errorMsg.value = "A nova senha deve ter ao menos 6 caracteres.");

  const payload = { name, whatsapp, role: form.value.role };

  saving.value = true;
  try {
    if (isEditing.value) {
      if (password) payload.password = password;
      await api.put(`/users/${editingId.value}`, payload);
    } else {
      payload.password = password;
      await api.post("/users", payload);
    }
    resetForm();
    await loadUsers();
    Swal.fire({ icon: "success", title: "Usuário salvo", timer: 1500, showConfirmButton: false });
  } catch (err) {
    errorMsg.value = errorFrom(err, "Erro ao salvar usuário.");
  } finally {
    saving.value = false;
  }
}

async function removeUser(user) {
  const result = await Swal.fire({
    icon: "warning",
    title: `Remover ${user.name}?`,
    text: "O usuário perderá o acesso ao painel.",
    showCancelButton: true,
    confirmButtonText: "Remover",
    cancelButtonText: "Cancelar",
  });
  if (!result.isConfirmed) return;

  try {
    await api.delete(`/users/${user.id}`);
    if (editingId.value === user.id) resetForm();
    await loadUsers();
  } catch (err) {
    Swal.fire({ icon: "error", title: "Erro", text: errorFrom(err, "Não foi possível remover.") });
  }
}

const isSelf = (user) => user.id === currentUserId.value;

onMounted(loadUsers);
</script>

<template>
  <div class="container-fluid py-4">
    <div class="row">
      <div class="col-12">
        <div class="card mb-4">
          <div class="card-header pb-0">
            <h6 class="mb-0">{{ isEditing ? "Editar usuário" : "Novo usuário" }}</h6>
            <p class="text-sm text-secondary mb-2">
              Usuários com role <strong>Administrador</strong> acessam todo o painel, incluindo esta tela.
            </p>
          </div>
          <div class="card-body">
            <form @submit.prevent="saveUser" class="row g-3">
              <div class="col-md-4">
                <label class="form-label">Nome</label>
                <input v-model="form.name" type="text" class="form-control" placeholder="Nome completo" />
              </div>
              <div class="col-md-2">
                <label class="form-label">WhatsApp</label>
                <input
                  :value="form.whatsapp"
                  @input="form.whatsapp = formatPhone($event.target.value)"
                  type="tel"
                  class="form-control"
                  placeholder="(XX) XXXXX-XXXX"
                />
              </div>
              <div class="col-md-2">
                <label class="form-label">Role</label>
                <select v-model="form.role" class="form-select">
                  <option v-for="opt in PANEL_ROLE_OPTIONS" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </select>
              </div>
              <div class="col-md-4">
                <label class="form-label">
                  {{ isEditing ? "Nova senha (opcional)" : "Senha" }}
                </label>
                <input
                  v-model="form.password"
                  type="password"
                  class="form-control"
                  autocomplete="new-password"
                  :placeholder="isEditing ? 'Deixe em branco para manter' : 'Mínimo 6 caracteres'"
                />
              </div>

              <div class="col-12 d-flex align-items-center gap-2">
                <button type="submit" class="btn btn-success mb-0" :disabled="saving">
                  {{ saving ? "Salvando..." : isEditing ? "Salvar alterações" : "Criar usuário" }}
                </button>
                <button v-if="isEditing" type="button" class="btn btn-outline-secondary mb-0" @click="resetForm">
                  Cancelar edição
                </button>
                <span v-if="errorMsg" class="text-danger text-sm ms-2">{{ errorMsg }}</span>
              </div>
            </form>
          </div>
        </div>

        <div class="card">
          <div class="card-header pb-0 d-flex justify-content-between align-items-center">
            <h6 class="mb-0">Usuários do painel</h6>
            <span class="text-sm text-secondary">{{ users.length }} cadastrado(s)</span>
          </div>
          <div class="card-body px-0 pt-0 pb-2">
            <div class="table-responsive">
              <table class="table align-items-center mb-0">
                <thead>
                  <tr>
                    <th class="text-uppercase text-secondary text-xxs font-weight-bolder opacity-7 ps-4">Nome</th>
                    <th class="text-uppercase text-secondary text-xxs font-weight-bolder opacity-7">WhatsApp</th>
                    <th class="text-uppercase text-secondary text-xxs font-weight-bolder opacity-7">Role</th>
                    <th class="text-uppercase text-secondary text-xxs font-weight-bolder opacity-7">Criado em</th>
                    <th class="text-secondary opacity-7"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="loading">
                    <td colspan="5" class="text-center text-sm py-4">Carregando...</td>
                  </tr>
                  <tr v-else-if="!users.length">
                    <td colspan="5" class="text-center text-sm py-4">Nenhum usuário cadastrado.</td>
                  </tr>
                  <tr v-for="u in users" :key="u.id" :class="{ 'table-active': editingId === u.id }">
                    <td class="ps-4">
                      <p class="text-sm font-weight-bold mb-0">
                        {{ u.name }}
                        <span v-if="isSelf(u)" class="badge bg-gradient-info ms-1">você</span>
                      </p>
                    </td>
                    <td><span class="text-sm">{{ localPhone(u.whatsapp) }}</span></td>
                    <td>
                      <span class="badge badge-sm" :class="u.role === 'admin' ? 'bg-gradient-success' : 'bg-gradient-secondary'">
                        {{ roleLabel(u.role) }}
                      </span>
                    </td>
                    <td><span class="text-sm">{{ createdAt(u.created_at || u.createdAt) }}</span></td>
                    <td class="text-end pe-4">
                      <button class="btn btn-link text-dark px-2 mb-0" @click="startEdit(u)">Editar</button>
                      <button
                        class="btn btn-link text-danger px-2 mb-0"
                        :disabled="isSelf(u)"
                        :title="isSelf(u) ? 'Você não pode remover a própria conta' : 'Remover'"
                        @click="removeUser(u)"
                      >
                        Remover
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
