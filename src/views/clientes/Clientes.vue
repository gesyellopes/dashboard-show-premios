<script setup>
import { ref, computed, onMounted } from "vue";
import { useStore } from "vuex";
import Swal from "sweetalert2";
import api from "@/services/api";
import ClientFormModal from "./modals/ClientFormModal.vue";

// Cadastro de clientes (organizadores dos shows). Cada cliente tem um tenant vinculado.
// Leitura para todos os usuários logados; criar e editar só admin.
const store = useStore();
const isAdmin = computed(() => store.state.auth?.user?.role === "admin");

const clients = ref([]);
const loading = ref(false);
const loadError = ref("");
const search = ref("");

const showModal = ref(false);
const editing = ref(null);
const saving = ref(false);

const filteredClients = computed(() => {
  const term = search.value.trim().toLowerCase();
  if (!term) return clients.value;
  const digits = term.replace(/\D/g, "");
  return clients.value.filter(
    (c) =>
      (c.name ?? "").toLowerCase().includes(term) ||
      (digits && (c.document ?? "").includes(digits))
  );
});

function fmtDocument(value) {
  if (!value) return "-";
  const d = String(value);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return d;
}

async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    const { data } = await api.get("/clients");
    if (!data?.success) {
      loadError.value = data?.message || "Não foi possível carregar os clientes.";
      return;
    }
    clients.value = data.data ?? [];
  } catch (e) {
    loadError.value = e?.response?.data?.message || "Não foi possível carregar os clientes.";
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editing.value = null;
  showModal.value = true;
}

function openEdit(client) {
  editing.value = client;
  showModal.value = true;
}

async function save({ id, requestData }) {
  saving.value = true;
  try {
    const { data } = id
      ? await api.put(`/clients/${id}`, requestData)
      : await api.post("/clients", requestData);
    if (!data?.success) {
      await Swal.fire({ icon: "error", title: "Erro", text: data?.message || "Não foi possível salvar o cliente." });
      return;
    }
    showModal.value = false;
    await Swal.fire({ icon: "success", title: "Cliente salvo", timer: 1500, showConfirmButton: false });
    await load();
  } catch (e) {
    const message = e?.response?.data?.message || "Não foi possível salvar o cliente.";
    await Swal.fire({ icon: "error", title: "Erro", text: message });
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="py-4 container-fluid">
    <div class="row">
      <div class="col-12">
        <div class="card">
          <div class="card-header pb-0">
            <div class="row align-items-center">
              <div class="col-md-4">
                <h6 class="mb-0">Clientes</h6>
              </div>
              <div class="col-md-8 text-end">
                <input v-model="search" type="text" class="form-control d-inline-block w-auto me-2 mb-0"
                  placeholder="Buscar por nome ou documento" />
                <button v-if="isAdmin" class="btn bg-gradient-dark mb-0 me-2" type="button" @click="openCreate">
                  <i class="fas fa-plus"></i>&nbsp;&nbsp;Novo Cliente
                </button>
                <button class="btn bg-gradient-dark mb-0" type="button" @click="load">
                  <i class="fas fa-rotate"></i>&nbsp;&nbsp;Recarregar
                </button>
              </div>
            </div>
          </div>

          <div class="card-body">
            <div v-if="loading" class="text-center py-4 text-secondary">Carregando clientes…</div>
            <div v-else-if="loadError" class="alert alert-danger mb-0">{{ loadError }}</div>
            <div v-else-if="!clients.length" class="text-center py-4 text-secondary">Nenhum cliente cadastrado.</div>
            <div v-else-if="!filteredClients.length" class="text-center py-4 text-secondary">
              Nenhum cliente encontrado para a busca.
            </div>

            <div v-else class="table-responsive">
              <table class="table table-hover align-items-center mb-0">
                <thead>
                  <tr>
                    <th class="text-uppercase text-xxs font-weight-bolder">ID</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">Nome</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">CPF/CNPJ</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">E-mail</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">Telefone</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">Cidade/UF</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">Status</th>
                    <th v-if="isAdmin" class="text-uppercase text-xxs font-weight-bolder">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="c in filteredClients" :key="c.id">
                    <td class="fw-bold">{{ c.id }}</td>
                    <td>{{ c.name }}</td>
                    <td>{{ fmtDocument(c.document) }}</td>
                    <td>{{ c.email || "-" }}</td>
                    <td>{{ c.phone || "-" }}</td>
                    <td>{{ [c.city, c.state].filter(Boolean).join("/") || "-" }}</td>
                    <td>
                      <span class="badge badge-sm" :class="c.active ? 'bg-gradient-success' : 'bg-gradient-secondary'">
                        {{ c.active ? "Ativo" : "Inativo" }}
                      </span>
                    </td>
                    <td v-if="isAdmin">
                      <button class="btn btn-outline-dark btn-sm mb-0" type="button" @click="openEdit(c)">
                        <i class="fas fa-pen"></i>&nbsp; Editar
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

    <ClientFormModal v-if="isAdmin" v-model="showModal" :client="editing" :submitLoading="saving" @submit="save" />
  </div>
</template>
