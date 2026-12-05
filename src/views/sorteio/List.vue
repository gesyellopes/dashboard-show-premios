<script setup>
import { ref, onMounted } from "vue";
import DataTable from "datatables.net-vue3";
import DataTablesCore from "datatables.net-bs5";
import "datatables.net-bs5/css/dataTables.bootstrap5.min.css";

import api from "@/services/api";
import BaseModal from "@/components/common/BaseModal.vue"; // ajuste se seu path for outro
import RaffleCreateModal from "./modals/RaffleCreateModal.vue";
import RaffleEditModal from "./modals/RaffleEditModal.vue";
import { useStore } from "vuex";
import Swal from "sweetalert2";

DataTable.use(DataTablesCore);

// ===== Criar sorteio (com rodadas e premiação) =====
const showCreateModal = ref(false);
const createLoading = ref(false);

async function createRaffle({ requestData }) {
  createLoading.value = true;
  try {
    const { data } = await api.post("/raffle", requestData);
    if (!data?.success) {
      await Swal.fire({ icon: "error", title: "Erro", text: data?.message || "Não foi possível criar o sorteio." });
      return;
    }
    showCreateModal.value = false;
    await Swal.fire({
      icon: "success",
      title: "Sorteio criado",
      text: `${requestData.rounds.length} rodada(s) cadastrada(s).`,
    });
    reloadTable();
  } catch (error) {
    const message = error?.response?.data?.message || "Não foi possível criar o sorteio.";
    await Swal.fire({ icon: "error", title: "Erro", text: message });
  } finally {
    createLoading.value = false;
  }
}

// ===== Editar / excluir sorteio (somente admin) =====
const editRaffleOpen = ref(false);
const editRaffleRow = ref(null);
const editLoading = ref(false);

async function saveRaffleEdit({ id, requestData }) {
  editLoading.value = true;
  try {
    const { data } = await api.put(`/raffle/${id}`, requestData);
    if (!data?.success) {
      await Swal.fire({ icon: "error", title: "Erro", text: data?.message || "Não foi possível salvar o sorteio." });
      return;
    }
    editRaffleOpen.value = false;
    await Swal.fire({ icon: "success", title: "Sorteio atualizado", timer: 1500, showConfirmButton: false });
    reloadTable();
  } catch (error) {
    const message = error?.response?.data?.message || "Não foi possível salvar o sorteio.";
    await Swal.fire({ icon: "error", title: "Erro", text: message });
  } finally {
    editLoading.value = false;
  }
}

async function confirmDeleteRaffle(row) {
  if (!row?.id) return;

  const result = await Swal.fire({
    icon: "warning",
    title: "Excluir sorteio?",
    text: `O sorteio "${row.name}" será excluído. Só é possível excluir sorteios em que nenhuma rodada foi iniciada.`,
    showCancelButton: true,
    confirmButtonText: "Sim, excluir",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#dc3545",
  });
  if (!result.isConfirmed) return;

  try {
    const { data } = await api.delete(`/raffle/${row.id}`);
    if (!data?.success) {
      await Swal.fire({ icon: "error", title: "Erro", text: data?.message || "Não foi possível excluir o sorteio." });
      return;
    }
    await Swal.fire({ icon: "success", title: "Sorteio excluído", timer: 1500, showConfirmButton: false });
    reloadTable();
  } catch (error) {
    const message = error?.response?.data?.message || "Não foi possível excluir o sorteio.";
    await Swal.fire({ icon: "error", title: "Erro", text: message });
  }
}

// linha da tabela a partir de um botão (trata a linha "child" do modo responsivo)
function rowFromElement(el) {
  let tr = el.closest("tr");
  if (tr?.classList.contains("child")) tr = tr.previousElementSibling;
  return dtRef.value?.dt?.row(tr).data() ?? null;
}

// ===== DataTables refs/helpers =====
const dtRef = ref(null);

function reloadTable() {
  const dt = dtRef.value?.dt;
  if (dt) dt.ajax.reload(null, false);
}

function setTableLoading(isLoading) {
  const dt = dtRef.value?.dt;
  if (dt) dt.processing(isLoading);
}

// ===== Modal Canhoto =====
const showMirrorModal = ref(false);
const mirrorUrl = ref("");
const mirrorTicketNumber = ref("");
const mirrorLoadError = ref(false);

const STORAGE_BASE = "https://storage.showdepremios.cloud/file/";

function openMirrorModal(row) {
  if (!row?.mirror) return;

  mirrorLoadError.value = false;
  mirrorTicketNumber.value = row.ticketNumber ?? "";

  const filename = encodeURIComponent(String(row.mirror).trim());
  mirrorUrl.value = `${STORAGE_BASE}${filename}`;

  console.log("mirrorUrl:", mirrorUrl.value);
  showMirrorModal.value = true;
}

function closeMirrorModal() {
  showMirrorModal.value = false;
  mirrorUrl.value = "";
  mirrorTicketNumber.value = "";
  mirrorLoadError.value = false;
}

// ===== Filters (Vueform) =====
const filters = ref({});

// options combos
const unitOptions = ref([]);

// carrega comunidades
const loadUnits = async () => {
  try {
    const { data } = await api.get("/units/list");
    const units = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
    unitOptions.value = units.map((u) => ({
      value: u.id,
      label: u.name,
    }));
  } catch (error) {
    console.error("Failed to load units", error);
  }
};

// ===== Columns =====
const store = useStore();
const isAdmin = store.state.auth?.user?.role === "admin";

const baseColumns = [
  {
    data: null,
    title: "Evento",
    name: "eventName",
    defaultContent: "-",
    render: (_d, _t, row) => {
      if (!row?.name || !row?.id) return row?.name ?? "-";
      // Adiciona classe para delegação de clique
      return `<a href='#' class='js-goto-sorteio' data-id='${row.id}' style='text-decoration:underline;color:#3b82f6;'>${row.name}</a>`;
    }, //Link SPA seguro para /sorteios/:id
  },
  {
    data: null,
    title: "Data",
    name: "date",
    defaultContent: "-",
    render: (_d, _t, row) => {
      if (!row?.eventDate) return "-";
      const date = new Date(row.eventDate);
      if (isNaN(date)) return row.eventDate;
      const day = String(date.getDate()).padStart(2, '0');
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const year = date.getFullYear();
      return `${day}/${month}/${year}`;
    },
  }
];

// Ações: somente admin (editar e excluir sorteio)
const actionsColumn = {
  data: null,
  title: "Ações",
  name: "actions",
  orderable: false,
  defaultContent: "-",
  render: (_d, _t, row) =>
    `<button class='btn btn-outline-dark btn-sm mb-0 me-1 js-edit-raffle' data-id='${row?.id}' title='Editar sorteio'><i class='fas fa-pen'></i> Editar</button>` +
    `<button class='btn btn-danger btn-sm mb-0 js-delete-raffle' data-id='${row?.id}' title='Excluir sorteio'><i class='fas fa-trash'></i> Excluir</button>`,
};

// Relatório: disponível para todos quando o sorteio tem todas as rodadas encerradas
const reportColumn = {
  data: null,
  title: "Relatório",
  name: "report",
  orderable: false,
  defaultContent: "-",
  render: (_d, _t, row) =>
    row?.canReport
      ? `<button class='btn btn-outline-dark btn-sm mb-0 js-report-raffle' data-id='${row.id}' title='Baixar relatório do sorteio'><i class='fas fa-file-pdf'></i> Relatório</button>`
      : "<span class='text-muted'>Em andamento</span>",
};

const columns = isAdmin
  ? [...baseColumns, reportColumn, actionsColumn]
  : [...baseColumns, reportColumn];

// ===== DataTables options =====
const options = {
  processing: true,
  serverSide: true,
  searching: false,
  lengthChange: false,
  pageLength: 30,
  ordering: false,
  responsive: true,
  stateSave: false,
};

// ===== server-side ajax =====
async function ajaxTickets(dtRequest, callback) {
  try {
    const length = dtRequest.length || 30;
    const page = Math.floor((dtRequest.start || 0) / length) + 1;

    const endpoint = "/raffle";
    const rawFilters = filters.value || {};

    // limpa params vazios (igual vendors)
    const params = Object.keys(rawFilters).reduce((acc, key) => {
      const value = rawFilters[key];

      // Vueform SelectElement costuma mandar {value,label}
      const normalized =
        value && typeof value === "object" && "value" in value ? value.value : value;

      if (
        normalized === null ||
        normalized === undefined ||
        normalized === "" ||
        normalized === false // toggle desligado não manda
      ) {
        return acc;
      }

      acc[key] = normalized;
      return acc;
    }, {});

    const { data } = await api.get(endpoint, {
      params: {
        page,
        limit: length,
        ...params,
      },
    });

    const meta = data?.meta || {};
    const rows = Array.isArray(data?.data) ? data.data : [];

    callback({
      draw: dtRequest.draw,
      data: rows,
      recordsTotal: meta.total ?? rows.length,
      recordsFiltered: meta.total ?? rows.length,
    });
  } catch (e) {
    console.error("DataTables ajax error:", e);
    callback({
      draw: dtRequest.draw,
      data: [],
      recordsTotal: 0,
      recordsFiltered: 0,
    });
  } finally {
    setTableLoading(false);
  }
}

// ===== capture click inside DataTables (supports responsive child rows) =====
import { useRouter } from "vue-router";
const router = useRouter();

function onTableClick(e) {
  // SPA: navegação segura para sorteio
  const gotoEl = e.target?.closest?.(".js-goto-sorteio");
  if (gotoEl) {
    e.preventDefault();
    const id = gotoEl.getAttribute("data-id");
    if (id) router.push(`/sorteios/${id}`);
    return;
  }

  // Relatório do sorteio (todas as rodadas encerradas)
  const reportEl = e.target?.closest?.(".js-report-raffle");
  if (reportEl) {
    e.preventDefault();
    const id = reportEl.getAttribute("data-id");
    if (id) router.push(`/sorteios/${id}/relatorio`);
    return;
  }

  // Admin: editar / excluir sorteio
  const editEl = e.target?.closest?.(".js-edit-raffle");
  if (editEl && isAdmin) {
    e.preventDefault();
    editRaffleRow.value = rowFromElement(editEl);
    if (editRaffleRow.value) editRaffleOpen.value = true;
    return;
  }

  const deleteEl = e.target?.closest?.(".js-delete-raffle");
  if (deleteEl && isAdmin) {
    e.preventDefault();
    confirmDeleteRaffle(rowFromElement(deleteEl));
    return;
  }

  // Modal canhoto (mantém funcionalidade existente)
  const el = e.target?.closest?.(".js-open-mirror");
  if (!el) return;

  e.preventDefault();

  const dt = dtRef.value?.dt;
  if (!dt) return;

  let tr = el.closest("tr");
  if (!tr) return;

  // ✅ responsive mode creates a "child" row; the real data row is the previous sibling
  if (tr.classList.contains("child")) {
    tr = tr.previousElementSibling;
  }

  const rowData = dt.row(tr).data();

  console.log("rowData click:", rowData);

  if (!rowData?.mirror) return;
  openMirrorModal(rowData);
}

onMounted(loadUnits);
</script>

<template>
  <div class="py-4 container-fluid">
    <div class="row">
      <div class="col-md-12 mb-lg-0 mb-4">
        <div class="card">
          <div class="card-header pb-0">
            <div class="row">
              <div class="col-6 d-flex align-items-center">
                <h6 class="mb-0">Sorteios</h6>
              </div>
              <div class="col-6 text-end">
                <button class="btn bg-gradient-dark mb-0 me-2" type="button" @click="showCreateModal = true">
                  <i class="fas fa-plus"></i>&nbsp;&nbsp;Novo Sorteio
                </button>
                <button class="btn bg-gradient-dark mb-0" type="button" @click="reloadTable">
                  <i class="fas fa-rotate"></i>&nbsp;&nbsp;Recarregar
                </button>
              </div>
            </div>
          </div>

          <div class="card-body">
            <div class="row">
              <!-- ✅ TABELA -->
              <div class="col-12 tickets-table">
                <!-- wrapper captura clique nos badges -->
                <div @click="onTableClick">
                  <DataTable ref="dtRef" class="table table-striped table-hover align-items-center mb-0"
                    :columns="columns" :options="options" :ajax="ajaxTickets" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ✅ MODAL NOVO SORTEIO -->
    <RaffleCreateModal v-model="showCreateModal" :submitLoading="createLoading" @submit="createRaffle" />
    <RaffleEditModal v-if="isAdmin" v-model="editRaffleOpen" :raffle="editRaffleRow" :submitLoading="editLoading"
      @submit="saveRaffleEdit" />

    <!-- ✅ MODAL CANHOTO -->
    <BaseModal v-model="showMirrorModal" title="Canhoto" @close="closeMirrorModal">
      <div class="mb-2">
        <strong>Cartela:</strong> {{ mirrorTicketNumber || "-" }}
      </div>

      <div v-if="mirrorUrl" class="text-center">
        <img :src="mirrorUrl" alt="Canhoto" class="img-fluid rounded" style="max-height: 70vh;"
          @error="mirrorLoadError = true" v-show="!mirrorLoadError" />

        <div v-if="mirrorLoadError" class="alert alert-warning text-start mt-3">
          Não foi possível carregar a imagem.
          <div class="mt-2">
            <a :href="mirrorUrl" target="_blank" rel="noopener">Abrir imagem em nova aba</a>
          </div>
        </div>
      </div>

      <div v-else class="text-muted">Sem imagem.</div>

      <template #footer>
        <button class="btn btn-outline-dark mb-0" type="button" @click="closeMirrorModal">
          Fechar
        </button>
      </template>
    </BaseModal>
  </div>
</template>