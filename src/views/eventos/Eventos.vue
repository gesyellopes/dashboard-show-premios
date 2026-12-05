<script setup>
import { ref, computed, onMounted } from "vue";
import { useStore } from "vuex";
import { DateTime } from "luxon";
import Swal from "sweetalert2";
import api from "@/services/api";
import EventFormModal from "./modals/EventFormModal.vue";

// Aba de eventos. Leitura para todos os usuários logados; criar e editar só admin.
const store = useStore();
const isAdmin = computed(() => store.state.auth?.user?.role === "admin");

const events = ref([]);
const loading = ref(false);
const loadError = ref("");

const showModal = ref(false);
const editing = ref(null);
const saving = ref(false);

function fmtDate(value) {
  if (!value) return "-";
  const dt = DateTime.fromISO(value);
  return dt.isValid ? dt.toFormat("dd/MM/yyyy") : "-";
}

async function load() {
  loading.value = true;
  loadError.value = "";
  try {
    const { data } = await api.get("/events");
    if (!data?.success) {
      loadError.value = data?.message || "Não foi possível carregar os eventos.";
      return;
    }
    events.value = data.data ?? [];
  } catch (e) {
    loadError.value = e?.response?.data?.message || "Não foi possível carregar os eventos.";
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editing.value = null;
  showModal.value = true;
}

function openEdit(ev) {
  editing.value = ev;
  showModal.value = true;
}

async function save({ id, requestData }) {
  saving.value = true;
  try {
    const { data } = id
      ? await api.put(`/events/${id}`, requestData)
      : await api.post("/events", requestData);
    if (!data?.success) {
      await Swal.fire({ icon: "error", title: "Erro", text: data?.message || "Não foi possível salvar o evento." });
      return;
    }
    showModal.value = false;
    await Swal.fire({ icon: "success", title: "Evento salvo", timer: 1500, showConfirmButton: false });
    await load();
  } catch (e) {
    const message = e?.response?.data?.message || "Não foi possível salvar o evento.";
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
              <div class="col-6">
                <h6 class="mb-0">Eventos</h6>
              </div>
              <div class="col-6 text-end">
                <button v-if="isAdmin" class="btn bg-gradient-dark mb-0 me-2" type="button" @click="openCreate">
                  <i class="fas fa-plus"></i>&nbsp;&nbsp;Novo Evento
                </button>
                <button class="btn bg-gradient-dark mb-0" type="button" @click="load">
                  <i class="fas fa-rotate"></i>&nbsp;&nbsp;Recarregar
                </button>
              </div>
            </div>
          </div>

          <div class="card-body">
            <div v-if="loading" class="text-center py-4 text-secondary">Carregando eventos…</div>
            <div v-else-if="loadError" class="alert alert-danger mb-0">{{ loadError }}</div>
            <div v-else-if="!events.length" class="text-center py-4 text-secondary">Nenhum evento cadastrado.</div>

            <div v-else class="table-responsive">
              <table class="table table-hover align-items-center mb-0">
                <thead>
                  <tr>
                    <th class="text-uppercase text-xxs font-weight-bolder">ID</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">Nome</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">Data</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">Prefixo</th>
                    <th class="text-uppercase text-xxs font-weight-bolder">Cartelas</th>
                    <th v-if="isAdmin" class="text-uppercase text-xxs font-weight-bolder">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="ev in events" :key="ev.id">
                    <td class="fw-bold">{{ ev.id }}</td>
                    <td>{{ ev.name }}</td>
                    <td>{{ fmtDate(ev.date) }}</td>
                    <td>{{ ev.prefix || "-" }}</td>
                    <td>{{ Number(ev.quantityTickets ?? 0).toLocaleString("pt-BR") }}</td>
                    <td v-if="isAdmin">
                      <button class="btn btn-outline-dark btn-sm mb-0" type="button" @click="openEdit(ev)">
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

    <EventFormModal v-if="isAdmin" v-model="showModal" :event="editing" :submitLoading="saving" @submit="save" />
  </div>
</template>
