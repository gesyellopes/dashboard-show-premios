<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { useStore } from "vuex";
import { useRouter } from "vue-router";
import DataTable from "datatables.net-vue3";
import DataTablesCore from "datatables.net-bs5";
import "datatables.net-bs5/css/dataTables.bootstrap5.min.css";

import api from "@/services/api";
import BaseModal from "@/components/common/BaseModal.vue"; // ajuste se seu path for outro
import { autoRotateCanhoto } from "@/components/canhoto/canhotoOrientation";
import Swal from "sweetalert2";
import { DateTime } from "luxon";

const store = useStore();
const router = useRouter();
const isAdmin = computed(() => store.state.auth.user?.role === "admin");

DataTable.use(DataTablesCore);

// ===== Estado geral da página =====
const totalRecords = ref(0);
const isLoading = ref(false);
const filtersOpen = ref(true);

const STATUS_OPTIONS = [
  { value: null, label: "Todas", icon: "fas fa-layer-group" },
  { value: 1, label: "Validadas", icon: "fas fa-circle-check" },
  { value: 0, label: "Não validadas", icon: "fas fa-clock" },
];

const FILTER_LABELS = {
  ticket_number: "Cartela",
  group_id: "Distribuidor",
  vendor_name: "Vendedor",
  vendor_whatsapp: "WhatsApp",
};

// ===== Utils =====
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );

const initials = (name) =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

// ===== DataTables refs/helpers =====
const dtRef = ref(null);

// recarrega mantendo a página atual (botão Recarregar)
function reloadTable() {
  const dt = dtRef.value?.dt;
  if (dt) dt.ajax.reload(null, false);
}

// ===== Ações do cabeçalho: relatório e CSV =====
const csvLoading = ref(false);
// evento dos sorteios: mesmo event_id usado no CSV antes do sorteio
const REPORT_EVENT_ID = 4;

// abre o relatório (página para imprimir/salvar em PDF)
function openReport() {
  router.push("/tickets/relatorio");
}

// mesmo CSV usado antes do sorteio: ticket_number,validated (X = validada)
async function downloadCsv() {
  if (csvLoading.value) return;
  csvLoading.value = true;
  try {
    const response = await api.get("/tickets/export", {
      responseType: "blob",
      params: { event_id: REPORT_EVENT_ID },
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "cartelas.csv");
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (e) {
    Swal.fire({ icon: "error", title: "Erro", text: "Não foi possível baixar o CSV." });
  } finally {
    csvLoading.value = false;
  }
}

// aplica filtros: volta para a primeira página, senão a página atual pode não existir mais
function reloadToFirstPage() {
  const dt = dtRef.value?.dt;
  if (dt) dt.ajax.reload(null, true);
}

function setTableLoading(loading) {
  isLoading.value = loading;
  const dt = dtRef.value?.dt;
  if (dt) dt.processing(loading);
}

// ===== Modal Canhoto =====
const showMirrorModal = ref(false);
const mirrorUrl = ref("");
const mirrorTicketNumber = ref("");
const mirrorTicketValidatedDate = ref("");
const mirrorLoadError = ref(false);
const mirrorRowData = ref(null);
const mirrorWhatsappSenderNumber = ref("");
const mirrorWhatsappSenderName = ref("");
const mirrorOriginalUrl = ref("");
const mirrorAttemptedFallback = ref(false);
const mirrorImageLoaded = ref(false);

// Zoom, pan e rotação
const mirrorZoom = ref(1);
const mirrorOffsetX = ref(0);
const mirrorOffsetY = ref(0);
const mirrorRotation = ref(0);
const mirrorDragging = ref(false);
const mirrorDragStartX = ref(0);
const mirrorDragStartY = ref(0);
const mirrorDragStartOffsetX = ref(0);
const mirrorDragStartOffsetY = ref(0);
const mirrorImgRef = ref(null);
const mirrorViewerRef = ref(null);

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const WHEEL_STEP = 0.2;
const PAN_STEP = 40;

const STORAGE_BASE = "https://files.showdepremios.cloud/tickets/";

function formatValidatedDate(dateString) {
  if (!dateString) return "-";
  try {
    const dt = DateTime.fromISO(dateString);
    return dt.toFormat("dd/MM/yyyy 'às' HH:mm");
  } catch {
    return "-";
  }
}

function formatPhoneBR(phone) {
  if (!phone) return "-";
  let cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("55")) cleaned = cleaned.slice(2);
  if (cleaned.length !== 10 && cleaned.length !== 11) return phone;
  if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 6)}-${cleaned.slice(6)}`;
  }
  return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
}

function whatsappLink(phone) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return `https://wa.me/${digits.length >= 12 ? digits : `55${digits}`}`;
}

const mirrorWhatsappLink = computed(() => whatsappLink(mirrorWhatsappSenderNumber.value));

function openMirrorModal(row) {
  if (!row?.mirror) return;

  mirrorLoadError.value = false;
  mirrorAttemptedFallback.value = false;
  mirrorImageLoaded.value = false;
  resetView();
  mirrorTicketNumber.value = row.ticketNumber ?? "";
  mirrorTicketValidatedDate.value = row.validatedOn ?? "";
  mirrorWhatsappSenderNumber.value = row.whatsappSenderNumber ?? "";
  mirrorWhatsappSenderName.value = row.whatsappSenderName ?? "";
  mirrorRowData.value = row;

  const filename = encodeURIComponent(String(row.mirror).trim());
  mirrorOriginalUrl.value = `${STORAGE_BASE}${filename}`;
  mirrorUrl.value = mirrorOriginalUrl.value;

  showMirrorModal.value = true;
}

function onMirrorImageLoad() {
  mirrorImageLoaded.value = true;
  applyMirrorAutoRotation();
}

// Endireita o canhoto pelo QR code (ver components/canhoto/canhotoOrientation.js)
async function applyMirrorAutoRotation() {
  const src = mirrorUrl.value;
  const rotation = await autoRotateCanhoto(src, () => src === mirrorUrl.value);
  if (rotation) {
    mirrorRotation.value = rotation;
    clampOffsets();
  }
}

// ===== Zoom, pan e rotação =====
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function resetZoom() {
  mirrorZoom.value = 1;
  mirrorOffsetX.value = 0;
  mirrorOffsetY.value = 0;
}

function resetView() {
  resetZoom();
  mirrorRotation.value = 0;
}

// limite de arraste: o quanto da imagem ampliada passa da área visível
function getPanLimits(zoom) {
  const container = mirrorViewerRef.value;
  const img = mirrorImgRef.value;
  if (!container || !img) return { x: 0, y: 0 };

  const quarterTurn = Math.abs(mirrorRotation.value / 90) % 2 === 1;
  const imgW = quarterTurn ? img.offsetHeight : img.offsetWidth;
  const imgH = quarterTurn ? img.offsetWidth : img.offsetHeight;

  return {
    x: Math.max(0, (imgW * zoom - container.clientWidth) / 2),
    y: Math.max(0, (imgH * zoom - container.clientHeight) / 2),
  };
}

function clampOffsets() {
  const limit = getPanLimits(mirrorZoom.value);
  mirrorOffsetX.value = clamp(mirrorOffsetX.value, -limit.x, limit.x);
  mirrorOffsetY.value = clamp(mirrorOffsetY.value, -limit.y, limit.y);
}

// zoom que mantém o ponto sob o cursor parado (sem coordenadas, usa o centro)
function setZoom(value, clientX, clientY) {
  const from = mirrorZoom.value;
  const to = clamp(Number(value.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
  if (to === from) return;

  if (to === MIN_ZOOM) {
    resetZoom();
    return;
  }

  const container = mirrorViewerRef.value;
  if (container) {
    const rect = container.getBoundingClientRect();
    const cx = clientX === undefined ? 0 : clientX - (rect.left + rect.width / 2);
    const cy = clientY === undefined ? 0 : clientY - (rect.top + rect.height / 2);
    const k = to / from;
    mirrorOffsetX.value = cx - (cx - mirrorOffsetX.value) * k;
    mirrorOffsetY.value = cy - (cy - mirrorOffsetY.value) * k;
  }

  mirrorZoom.value = to;
  clampOffsets();
}

function zoomIn() {
  setZoom(mirrorZoom.value + ZOOM_STEP);
}

function zoomOut() {
  setZoom(mirrorZoom.value - ZOOM_STEP);
}

function onZoomSlider(e) {
  setZoom(Number(e.target.value));
}

function panBy(dx, dy) {
  if (mirrorZoom.value <= MIN_ZOOM) return;
  mirrorOffsetX.value += dx;
  mirrorOffsetY.value += dy;
  clampOffsets();
}

function rotate(delta) {
  mirrorRotation.value = (mirrorRotation.value + delta + 360) % 360;
  clampOffsets();
}

function handleImageWheel(e) {
  if (!mirrorImgRef.value) return;
  e.preventDefault();

  const delta = e.deltaY > 0 ? -WHEEL_STEP : WHEEL_STEP;
  setZoom(mirrorZoom.value + delta, e.clientX, e.clientY);
}

function handleImageMouseDown(e) {
  if (mirrorZoom.value === MIN_ZOOM) return;

  mirrorDragging.value = true;
  mirrorDragStartX.value = e.clientX;
  mirrorDragStartY.value = e.clientY;
  mirrorDragStartOffsetX.value = mirrorOffsetX.value;
  mirrorDragStartOffsetY.value = mirrorOffsetY.value;
}

function handleImageMouseMove(e) {
  if (!mirrorDragging.value || !mirrorImgRef.value) return;

  mirrorOffsetX.value = mirrorDragStartOffsetX.value + (e.clientX - mirrorDragStartX.value);
  mirrorOffsetY.value = mirrorDragStartOffsetY.value + (e.clientY - mirrorDragStartY.value);
  clampOffsets();
}

function handleImageMouseUp() {
  mirrorDragging.value = false;
}

function handleImageDoubleClick(e) {
  setZoom(mirrorZoom.value > MIN_ZOOM ? MIN_ZOOM : 2.5, e.clientX, e.clientY);
}

// atalhos de teclado enquanto o modal está aberto (ignorados ao digitar)
function handleGlobalKeydown(e) {
  if (!showMirrorModal.value) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  switch (e.key) {
    case "+":
    case "=":
      zoomIn();
      break;
    case "-":
    case "_":
      zoomOut();
      break;
    case "0":
      resetZoom();
      break;
    case "r":
    case "R":
      rotate(90);
      break;
    case "ArrowLeft":
      panBy(PAN_STEP, 0);
      break;
    case "ArrowRight":
      panBy(-PAN_STEP, 0);
      break;
    case "ArrowUp":
      panBy(0, PAN_STEP);
      break;
    case "ArrowDown":
      panBy(0, -PAN_STEP);
      break;
    default:
      return;
  }
  e.preventDefault();
}

onMounted(() => window.addEventListener("keydown", handleGlobalKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", handleGlobalKeydown));

const mirrorImageStyle = computed(() => ({
  transform: `translate(${mirrorOffsetX.value}px, ${mirrorOffsetY.value}px) scale(${mirrorZoom.value}) rotate(${mirrorRotation.value}deg)`,
  cursor: mirrorZoom.value > MIN_ZOOM ? (mirrorDragging.value ? "grabbing" : "grab") : "zoom-in",
  transition: mirrorDragging.value ? "none" : "transform 0.12s ease-out",
}));

const mirrorZoomPercent = computed(() => Math.round(mirrorZoom.value * 100));

function handleMirrorImageError() {
  if (mirrorAttemptedFallback.value) {
    mirrorLoadError.value = true;
    return;
  }

  const url = mirrorUrl.value;
  let fallbackUrl = "";

  if (url.endsWith(".jpeg")) {
    fallbackUrl = url.slice(0, -5) + ".jpg";
  } else if (url.endsWith(".jpg")) {
    fallbackUrl = url.slice(0, -4) + ".jpeg";
  }

  if (fallbackUrl) {
    mirrorAttemptedFallback.value = true;
    mirrorImageLoaded.value = false;
    mirrorUrl.value = fallbackUrl;
  } else {
    mirrorLoadError.value = true;
  }
}

function closeMirrorModal() {
  showMirrorModal.value = false;
  mirrorUrl.value = "";
  mirrorOriginalUrl.value = "";
  mirrorTicketNumber.value = "";
  mirrorLoadError.value = false;
  mirrorAttemptedFallback.value = false;
  mirrorImageLoaded.value = false;
  resetView();
  mirrorRowData.value = null;
  mirrorWhatsappSenderNumber.value = "";
  mirrorWhatsappSenderName.value = "";
}

async function confirmInvalidate() {
  if (!mirrorRowData.value?.ticketNumber) return;

  const result = await Swal.fire({
    icon: "warning",
    title: "Confirmar Desvalidação",
    text: `Deseja remover a validação da cartela "${mirrorRowData.value.ticketNumber}"?`,
    showCancelButton: true,
    confirmButtonText: "Sim, desvalidar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#dc3545",
  });

  if (result.isConfirmed) {
    await invalidateTicket();
  }
}

async function invalidateTicket() {
  if (!mirrorRowData.value?.ticketNumber) return;

  try {
    const { data } = await api.post("/invalidate", {
      ticket_number: mirrorRowData.value.ticketNumber,
    });

    if (data?.success) {
      await Swal.fire({
        icon: "success",
        title: "Sucesso",
        text: "Cartela desvalidada com sucesso.",
      });

      closeMirrorModal();
      reloadTable();
      return;
    }

    await Swal.fire({
      icon: "error",
      title: "Erro",
      text: data?.message || "Erro ao desvalidar a cartela.",
    });
  } catch (error) {
    const message = error?.response?.data?.message || "Erro ao desvalidar a cartela.";

    await Swal.fire({
      icon: "error",
      title: "Erro",
      text: message,
    });
  }
}

// ===== Filters =====
// `draft` é o que o usuário está digitando; `filters` é o que já foi aplicado na tabela
const draft = ref({ ticket_number: "", group_id: null, vendor_name: "", vendor_whatsapp: "" });
const filters = ref({});
const statusFilter = ref(null); // 1 = validadas, 0 = não validadas, null = todas
const lastApplied = ref("");
let applyTimer = null;

// a busca por texto só começa com 3 caracteres, para não pesar a consulta
const MIN_SEARCH_CHARS = 3;

// opções do distribuidor (o carregamento por paróquia foi removido junto com o select de paróquia oculto)
const groupOptions = ref([]);

// valor normalizado (string/número ou null) — usado pelos chips e pela requisição
const normalizeFilter = (raw) => (raw && typeof raw === "object" && "value" in raw ? raw.value : raw);

// filtros aplicados (chips + contador) — derivados do que já foi aplicado na tabela
const activeChips = computed(() =>
  Object.keys(FILTER_LABELS).reduce((acc, key) => {
    const value = normalizeFilter(filters.value[key]);
    if (value === null || value === undefined || value === "" || value === false) return acc;

    let text = String(value);
    if (key === "group_id") {
      text = groupOptions.value.find((g) => g.value === value)?.label ?? text;
    } else if (key === "vendor_whatsapp") {
      text = formatPhoneInput(text);
    }

    acc.push({ key, label: FILTER_LABELS[key], text });
    return acc;
  }, [])
);

const activeFilterCount = computed(
  () => activeChips.value.length + (statusFilter.value !== null ? 1 : 0)
);

// quantos caracteres ainda faltam para a busca começar (vazio se já pode buscar)
function missingChars(value) {
  const length = value.length;
  return length > 0 && length < MIN_SEARCH_CHARS ? MIN_SEARCH_CHARS - length : 0;
}

const nameMissing = computed(() => missingChars(draft.value.vendor_name.trim()));
const phoneMissing = computed(() => missingChars(draft.value.vendor_whatsapp));

function buildFilters() {
  const name = draft.value.vendor_name.trim();
  const phone = draft.value.vendor_whatsapp; // somente dígitos
  return {
    ticket_number: draft.value.ticket_number.trim() || null,
    group_id: draft.value.group_id ?? null,
    vendor_name: name.length >= MIN_SEARCH_CHARS ? name : null,
    vendor_whatsapp: phone.length >= MIN_SEARCH_CHARS ? phone : null,
    validated: statusFilter.value,
  };
}

// aplica os filtros à tabela; ignora se nada mudou para não recarregar à toa
function applyDraft() {
  clearTimeout(applyTimer);
  const next = buildFilters();
  const serialized = JSON.stringify(next);
  if (serialized === lastApplied.value) return;

  lastApplied.value = serialized;
  filters.value = next;
  setTableLoading(true);
  reloadToFirstPage();
}

// aplica enquanto digita, com um pequeno atraso para não disparar uma requisição por tecla
function scheduleApply() {
  clearTimeout(applyTimer);
  applyTimer = setTimeout(applyDraft, 400);
}

watch(() => draft.value.ticket_number, scheduleApply);
watch(() => draft.value.vendor_name, scheduleApply);
watch(() => draft.value.vendor_whatsapp, scheduleApply);
watch(() => draft.value.group_id, applyDraft);

// formata o telefone enquanto digita: (00) 00000-0000
function formatPhoneInput(digits) {
  const d = digits.slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

const phoneDisplay = computed(() => formatPhoneInput(draft.value.vendor_whatsapp));

function onPhoneInput(e) {
  const digits = e.target.value.replace(/\D/g, "").slice(0, 11);
  draft.value.vendor_whatsapp = digits;
  e.target.value = formatPhoneInput(digits);
}

const handleResetFilters = () => {
  draft.value = { ticket_number: "", group_id: null, vendor_name: "", vendor_whatsapp: "" };
  statusFilter.value = null;
  applyDraft();
};

// clique nos botões de status: aplica na hora
function setStatus(value) {
  if (statusFilter.value === value) return;
  statusFilter.value = value;
  applyDraft();
}

// limpa um campo (botão × do input ou chip da toolbar)
function removeChip(key) {
  draft.value[key] = key === "group_id" ? null : "";
  applyDraft();
}

// ===== Columns =====
const columns = [
  {
    data: "ticketNumber",
    title: "Cartela",
    name: "ticketNumber",
    render: (d) => (d ? `<span class="ct-ticket">${esc(d)}</span>` : `<span class="ct-muted">-</span>`),
  },
  {
    data: null,
    title: "Vendedor",
    name: "vendor",
    defaultContent: "-",
    render: (_d, _t, row) => {
      const name = row?.vendor?.name;
      if (!name) return `<span class="ct-muted">-</span>`;
      return `
        <div class="ct-vendor">
          <span class="ct-avatar">${esc(initials(name))}</span>
          <span>${esc(name)}</span>
        </div>`;
    },
  },
  {
    data: "validatedOn",
    title: "Validada em",
    name: "validatedOn",
    orderable: false,
    defaultContent: "-",
    render: (val) =>
      val
        ? `<span class="ct-date">${esc(formatValidatedDate(val))}</span>`
        : `<span class="ct-muted">-</span>`,
  },
  // Status clicável (só se "Sim" e tiver mirror)
  {
    data: "validated",
    title: "Status",
    name: "validated",
    orderable: false,
    render: (_val, _type, row) => {
      const ok = Number(row?.validated) === 1;

      if (!ok) {
        return `<span class="ct-pill ct-pill-off"><i class="fas fa-circle-xmark"></i> Não</span>`;
      }

      if (!row?.mirror) {
        return `<span class="ct-pill ct-pill-ok is-disabled" title="Sem canhoto"><i class="fas fa-check"></i> Sim</span>`;
      }

      return `
        <button type="button" class="ct-pill ct-pill-ok js-open-mirror" title="Ver canhoto">
          <i class="fas fa-check"></i> Sim
          <i class="fas fa-image ct-pill-action"></i>
        </button>`;
    },
  },
];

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
  language: {
    emptyTable: "Nenhuma cartela cadastrada ainda",
    zeroRecords: "Nenhuma cartela encontrada com esses filtros",
    info: "Exibindo _START_ a _END_ de _TOTAL_ cartelas",
    infoEmpty: "Exibindo 0 a 0 de 0 cartelas",
    processing: "Carregando cartelas...",
    paginate: { previous: "Anterior", next: "Próxima" },
  },
};

// ===== server-side ajax =====
async function ajaxTickets(dtRequest, callback) {
  try {
    const length = dtRequest.length || 30;
    const page = Math.floor((dtRequest.start || 0) / length) + 1;

    const endpoint = "/tickets";
    const rawFilters = filters.value || {};

    // limpa params vazios
    const params = Object.keys(rawFilters).reduce((acc, key) => {
      const value = rawFilters[key];

      // selects podem mandar {value,label}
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
    const total = meta.total ?? rows.length;

    totalRecords.value = total;

    callback({
      draw: dtRequest.draw,
      data: rows,
      recordsTotal: total,
      recordsFiltered: total,
    });
  } catch (e) {
    console.error("DataTables ajax error:", e);
    totalRecords.value = 0;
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
function onTableClick(e) {
  const el = e.target?.closest?.(".js-open-mirror");
  if (!el) return;

  e.preventDefault();

  const dt = dtRef.value?.dt;
  if (!dt) return;

  let tr = el.closest("tr");
  if (!tr) return;

  // responsive mode creates a "child" row; the real data row is the previous sibling
  if (tr.classList.contains("child")) {
    tr = tr.previousElementSibling;
  }

  const rowData = dt.row(tr).data();

  if (!rowData?.mirror) return;
  openMirrorModal(rowData);
}

</script>

<template>
  <div class="py-4 container-fluid ct-page">
    <!-- HERO -->
    <section class="ct-hero mb-4">
      <div class="ct-hero-main">
        <div class="ct-hero-icon"><i class="fas fa-ticket"></i></div>
        <div>
          <h4 class="ct-hero-title">Cartelas</h4>
          <p class="ct-hero-sub mb-0">Pesquise, filtre e confira os canhotos validados</p>
        </div>
      </div>

      <div class="ct-hero-stats">
        <div class="ct-stat">
          <span :key="totalRecords" class="ct-stat-value">{{ totalRecords.toLocaleString("pt-BR") }}</span>
          <span class="ct-stat-label">resultados</span>
        </div>
        <div class="ct-stat">
          <span :key="activeFilterCount" class="ct-stat-value">{{ activeFilterCount }}</span>
          <span class="ct-stat-label">filtros ativos</span>
        </div>
      </div>

      <div class="ct-hero-actions">
        <button type="button" class="ct-action" :disabled="csvLoading" @click="downloadCsv">
          <i class="fas fa-file-csv"></i> {{ csvLoading ? "Baixando…" : "Baixar CSV" }}
        </button>
        <button type="button" class="ct-action ct-action-primary" @click="openReport">
          <i class="fas fa-file-pdf"></i> Gerar relatório
        </button>
        <button type="button" class="ct-refresh" :class="{ 'is-spinning': isLoading }" :disabled="isLoading"
          @click="reloadTable">
          <i class="fas fa-rotate"></i> Recarregar
        </button>
      </div>
    </section>

    <div class="row">
      <!-- FILTROS -->
      <aside class="col-lg-3 mb-4 mb-lg-0">
        <div class="card ct-filters-card" :class="{ 'is-collapsed': !filtersOpen }">
          <button type="button" class="ct-filters-head" :aria-expanded="filtersOpen"
            @click="filtersOpen = !filtersOpen">
            <span class="ct-filters-title">
              <span class="ct-filters-title-icon"><i class="fas fa-sliders"></i></span>
              Filtros
              <span v-if="activeFilterCount" class="ct-filters-badge">{{ activeFilterCount }}</span>
            </span>
            <i class="fas fa-chevron-down ct-chevron"></i>
          </button>

          <div class="ct-filters-body">
            <!-- Cartela -->
            <div class="ct-field">
              <label class="ct-field-label" for="ctTicketNumber">Cartela</label>
              <div class="ct-input-wrap" :class="{ 'has-value': draft.ticket_number }">
                <i class="fas fa-ticket ct-input-icon"></i>
                <input id="ctTicketNumber" v-model="draft.ticket_number" type="text" class="ct-input-field"
                  placeholder="Ex.: 1234" autocomplete="off" @keydown.enter.prevent="applyDraft" />
                <button v-if="draft.ticket_number" type="button" class="ct-input-clear" aria-label="Limpar cartela"
                  @click="removeChip('ticket_number')">
                  <i class="fas fa-xmark"></i>
                </button>
              </div>
            </div>

            <!-- Distribuidor -->
            <div class="ct-field">
              <label class="ct-field-label" for="ctGroup">Distribuidor</label>
              <div class="ct-input-wrap" :class="{ 'has-value': draft.group_id !== null }">
                <i class="fas fa-building ct-input-icon"></i>
                <select id="ctGroup" v-model="draft.group_id" class="ct-input-field ct-input-select"
                  :disabled="groupOptions.length === 0">
                  <option :value="null">Todos</option>
                  <option v-for="g in groupOptions" :key="g.value" :value="g.value">{{ g.label }}</option>
                </select>
                <button v-if="draft.group_id !== null" type="button" class="ct-input-clear"
                  aria-label="Limpar distribuidor" @click="removeChip('group_id')">
                  <i class="fas fa-xmark"></i>
                </button>
              </div>
            </div>

            <!-- Vendedor -->
            <div class="ct-section-title"><i class="fas fa-user-tie me-1"></i> Vendedor</div>

            <!-- Nome -->
            <div class="ct-field">
              <label class="ct-field-label" for="ctVendorName">Nome</label>
              <div class="ct-input-wrap" :class="{ 'has-value': draft.vendor_name }">
                <i class="fas fa-user ct-input-icon"></i>
                <input id="ctVendorName" v-model="draft.vendor_name" type="text" class="ct-input-field"
                  placeholder="Ex.: Maria Silva" autocomplete="off" @keydown.enter.prevent="applyDraft" />
                <button v-if="draft.vendor_name" type="button" class="ct-input-clear" aria-label="Limpar nome"
                  @click="removeChip('vendor_name')">
                  <i class="fas fa-xmark"></i>
                </button>
              </div>
              <small v-if="nameMissing" class="ct-field-hint">
                Digite mais {{ nameMissing }} {{ nameMissing === 1 ? "caractere" : "caracteres" }} para pesquisar
              </small>
            </div>

            <!-- WhatsApp -->
            <div class="ct-field">
              <label class="ct-field-label" for="ctVendorPhone">WhatsApp</label>
              <div class="ct-input-wrap" :class="{ 'has-value': draft.vendor_whatsapp }">
                <i class="fas fa-phone ct-input-icon"></i>
                <input id="ctVendorPhone" :value="phoneDisplay" type="text" inputmode="tel"
                  class="ct-input-field" placeholder="(00) 00000-0000" autocomplete="off"
                  @input="onPhoneInput" @keydown.enter.prevent="applyDraft" />
                <button v-if="draft.vendor_whatsapp" type="button" class="ct-input-clear"
                  aria-label="Limpar WhatsApp" @click="removeChip('vendor_whatsapp')">
                  <i class="fas fa-xmark"></i>
                </button>
              </div>
              <small v-if="phoneMissing" class="ct-field-hint">
                Digite mais {{ phoneMissing }} {{ phoneMissing === 1 ? "dígito" : "dígitos" }} para pesquisar
              </small>
            </div>

            <div class="ct-filters-foot">
              <span class="ct-filters-status"><i class="fas fa-bolt me-1"></i>Atualiza enquanto você digita</span>
              <button type="button" class="ct-clear-filters" :disabled="!activeFilterCount" @click="handleResetFilters">
                <i class="fas fa-eraser me-1"></i>Limpar
              </button>
            </div>
          </div>
        </div>
      </aside>

      <!-- TABELA -->
      <div class="col-lg-9">
        <div class="card ct-card">
          <div class="ct-toolbar">
            <div class="ct-segment" role="group" aria-label="Filtrar por status">
              <button v-for="opt in STATUS_OPTIONS" :key="String(opt.value)" type="button" class="ct-segment-btn"
                :class="{ 'is-active': statusFilter === opt.value }" @click="setStatus(opt.value)">
                <i :class="opt.icon" class="me-1"></i>{{ opt.label }}
              </button>
            </div>

            <div v-if="activeFilterCount" class="ct-chips">
              <span v-for="chip in activeChips" :key="chip.key" class="ct-chip">
                {{ chip.label }}: <strong>{{ chip.text }}</strong>
                <button type="button" class="ct-chip-x" :aria-label="`Remover filtro ${chip.label}`"
                  @click="removeChip(chip.key)">
                  <i class="fas fa-xmark"></i>
                </button>
              </span>
              <button type="button" class="ct-clear-all" @click="handleResetFilters">Limpar tudo</button>
            </div>
          </div>

          <div class="ct-table-wrap" @click="onTableClick">
            <DataTable ref="dtRef" class="table ct-table align-items-center mb-0" :columns="columns"
              :options="options" :ajax="ajaxTickets" />
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL CANHOTO (teleportado para o body para ficar acima do sidebar) -->
    <Teleport to="body">
      <BaseModal class="ct-page ct-modal" v-model="showMirrorModal" title="Canhoto" size="xl"
        @close="closeMirrorModal">
        <div class="ct-layout">
          <!-- Visualizador -->
          <div class="ct-viewer-col">
            <div v-if="mirrorUrl && !mirrorLoadError" class="ct-viewer-wrap">
              <div class="ct-zoom-bar">
                <button class="ct-tool-btn" type="button" @click="zoomOut" :disabled="mirrorZoom <= MIN_ZOOM"
                  title="Diminuir zoom (-)">
                  <i class="fas fa-magnifying-glass-minus"></i>
                </button>

                <input type="range" class="ct-zoom-range" min="1" max="4" step="0.05" :value="mirrorZoom"
                  aria-label="Nível de zoom" @input="onZoomSlider" />

                <button class="ct-tool-btn" type="button" @click="zoomIn" :disabled="mirrorZoom >= MAX_ZOOM"
                  title="Aumentar zoom (+)">
                  <i class="fas fa-magnifying-glass-plus"></i>
                </button>

                <button class="ct-zoom-value" type="button" @click="resetZoom" title="Ajustar à tela (0)">
                  {{ mirrorZoomPercent }}%
                </button>

                <span class="ct-divider"></span>

                <button class="ct-tool-btn" type="button" @click="rotate(-90)" title="Girar à esquerda">
                  <i class="fas fa-rotate-left"></i>
                </button>
                <button class="ct-tool-btn" type="button" @click="rotate(90)" title="Girar à direita (R)">
                  <i class="fas fa-rotate-right"></i>
                </button>
              </div>

              <div ref="mirrorViewerRef" class="ct-image-container" @wheel="handleImageWheel"
                @mousedown="handleImageMouseDown" @mousemove="handleImageMouseMove" @mouseup="handleImageMouseUp"
                @mouseleave="handleImageMouseUp">
                <div v-if="!mirrorImageLoaded" class="ct-viewer-skeleton">
                  <span class="spinner-border spinner-border-sm" role="status"></span>
                  <span>Carregando canhoto…</span>
                </div>
                <img ref="mirrorImgRef" :src="mirrorUrl" alt="Canhoto" class="ct-image"
                  :class="{ 'is-visible': mirrorImageLoaded }" :style="mirrorImageStyle" draggable="false"
                  @load="onMirrorImageLoad" @error="handleMirrorImageError" @dblclick="handleImageDoubleClick" />
              </div>

              <small class="ct-viewer-hint">
                <i class="fas fa-computer-mouse me-1"></i>Scroll: zoom no cursor · Arraste: mover · Setas: navegar ·
                +/−: zoom · 0: ajustar · R: girar
              </small>
            </div>

            <div v-if="mirrorLoadError" class="alert alert-warning mb-0">
              Não foi possível carregar a imagem.
              <div class="mt-2">
                <a :href="mirrorUrl" target="_blank" rel="noopener">Abrir imagem em nova aba</a>
              </div>
            </div>

            <div v-if="!mirrorUrl && !mirrorLoadError" class="text-muted text-center py-4">Sem imagem.</div>
          </div>

          <!-- Informações da cartela -->
          <aside class="ct-side-col">
            <div class="ct-info-tile">
              <span class="ct-info-label"><i class="fas fa-ticket me-1"></i>Cartela</span>
              <span class="ct-info-value">{{ mirrorTicketNumber || "-" }}</span>
            </div>
            <div class="ct-info-tile">
              <span class="ct-info-label"><i class="fas fa-calendar-check me-1"></i>Validada em</span>
              <span class="ct-info-value">{{ formatValidatedDate(mirrorTicketValidatedDate) }}</span>
            </div>
            <div v-if="mirrorWhatsappSenderNumber || mirrorWhatsappSenderName" class="ct-info-tile">
              <span class="ct-info-label"><i class="fas fa-user me-1"></i>Contato</span>
              <span class="ct-info-value d-block">{{ mirrorWhatsappSenderName || "-" }}</span>
              <a v-if="mirrorWhatsappLink" :href="mirrorWhatsappLink" target="_blank" rel="noopener"
                class="ct-wa-link">
                <i class="fab fa-whatsapp"></i> {{ formatPhoneBR(mirrorWhatsappSenderNumber) }}
              </a>
            </div>
          </aside>
        </div>

        <template #footer>
          <div class="ct-modal-footer">
            <a v-if="mirrorOriginalUrl" :href="mirrorOriginalUrl" target="_blank" rel="noopener"
              class="btn btn-outline-primary mb-0">
              <i class="fas fa-up-right-from-square me-1"></i>Abrir original
            </a>
            <div class="ms-auto d-flex gap-2">
              <button v-if="isAdmin" class="btn btn-danger mb-0" type="button" @click="confirmInvalidate">
                <i class="fas fa-trash me-1"></i>Desvalidar
              </button>
              <button class="btn btn-outline-dark mb-0" type="button" @click="closeMirrorModal">
                Fechar
              </button>
            </div>
          </div>
        </template>
      </BaseModal>
    </Teleport>
  </div>
</template>

<style>
/* Estilos não-scoped: o DataTables gera o HTML das células fora do alcance do data-v do Vue */
.ct-page {
  --ct-primary: #5e72e4;
  --ct-primary-2: #825ee4;
  --ct-success: #2dce89;
  --ct-danger: #f5365c;
  --ct-text: #f1f3f9;
  --ct-muted: rgba(255, 255, 255, 0.55);
  --ct-border: rgba(255, 255, 255, 0.08);
  --ct-surface: rgba(255, 255, 255, 0.04);
  --ct-surface-2: rgba(255, 255, 255, 0.08);
}

/* HERO */
.ct-page .ct-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.5rem 1.75rem;
  border-radius: 1rem;
  color: #fff;
  background: linear-gradient(135deg, var(--ct-primary) 0%, var(--ct-primary-2) 100%);
  box-shadow: 0 12px 28px -12px rgba(94, 114, 228, 0.6);
}
.ct-page .ct-hero::before,
.ct-page .ct-hero::after {
  content: "";
  position: absolute;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  pointer-events: none;
}
.ct-page .ct-hero::before {
  width: 280px;
  height: 280px;
  top: -140px;
  right: -60px;
}
.ct-page .ct-hero::after {
  width: 180px;
  height: 180px;
  bottom: -110px;
  left: 35%;
}
.ct-page .ct-hero > * {
  position: relative;
  z-index: 1;
}
.ct-page .ct-hero-main {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.ct-page .ct-hero-icon {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  font-size: 1.5rem;
  background: rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(4px);
}
.ct-page .ct-hero-title {
  margin: 0;
  font-weight: 700;
  color: #fff;
}
.ct-page .ct-hero-sub {
  opacity: 0.85;
  font-size: 0.9rem;
}
.ct-page .ct-hero-stats {
  display: flex;
  gap: 0.75rem;
}
.ct-page .ct-stat {
  min-width: 110px;
  padding: 0.5rem 1rem;
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.15);
  backdrop-filter: blur(6px);
  display: flex;
  flex-direction: column;
}
.ct-page .ct-stat-value {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  animation: ct-pop 0.35s ease;
}
.ct-page .ct-stat-label {
  font-size: 0.75rem;
  opacity: 0.85;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.ct-page .ct-refresh {
  border: 0;
  border-radius: 999px;
  padding: 0.55rem 1.2rem;
  font-weight: 600;
  color: var(--ct-primary);
  background: #fff;
  transition: transform 0.2s, box-shadow 0.2s, opacity 0.2s;
}
.ct-page .ct-refresh:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 8px 18px -6px rgba(0, 0, 0, 0.25);
}
.ct-page .ct-refresh:disabled {
  opacity: 0.8;
}
.ct-page .ct-refresh.is-spinning i {
  animation: ct-spin 0.9s linear infinite;
}
.ct-page .ct-hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.ct-page .ct-action {
  border: 1px solid rgba(255, 255, 255, 0.55);
  border-radius: 999px;
  padding: 0.55rem 1.1rem;
  font-weight: 600;
  color: #fff;
  background: rgba(255, 255, 255, 0.12);
  transition: transform 0.2s, background 0.2s, opacity 0.2s;
}
.ct-page .ct-action:hover:not(:disabled) {
  transform: translateY(-2px);
  background: rgba(255, 255, 255, 0.25);
}
.ct-page .ct-action:disabled {
  opacity: 0.6;
}
.ct-page .ct-action-primary {
  color: var(--ct-primary);
  background: #fff;
  border-color: #fff;
}
.ct-page .ct-action-primary:hover:not(:disabled) {
  background: #f3f4ff;
}

/* FILTROS */
.ct-page .ct-filters-card {
  position: sticky;
  top: 90px;
  overflow: hidden;
  border: 1px solid var(--ct-border);
}
.ct-page .ct-filters-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.9rem 1.1rem;
  border: 0;
  background: linear-gradient(135deg, rgba(94, 114, 228, 0.3), rgba(130, 94, 228, 0.18));
  font-weight: 700;
  color: var(--ct-text);
  text-align: left;
}
.ct-page .ct-filters-title {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.ct-page .ct-filters-title-icon {
  width: 30px;
  height: 30px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 0.8rem;
  color: #fff;
  background: linear-gradient(135deg, var(--ct-primary), var(--ct-primary-2));
}
.ct-page .ct-filters-badge {
  min-width: 22px;
  height: 22px;
  padding: 0 0.45rem;
  border-radius: 999px;
  display: inline-grid;
  place-items: center;
  font-size: 0.72rem;
  color: var(--ct-primary);
  background: #fff;
  animation: ct-pop 0.25s ease;
}
.ct-page .ct-chevron {
  color: var(--ct-muted);
  transition: transform 0.25s;
}
.ct-page .ct-filters-card.is-collapsed .ct-chevron {
  transform: rotate(-180deg);
}
.ct-page .ct-filters-body {
  padding: 1rem 1.1rem 1.1rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.ct-page .ct-filters-card.is-collapsed .ct-filters-body {
  display: none;
}
.ct-page .ct-section-title {
  margin: 0.2rem 0 -0.4rem;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ct-muted);
}

/* Campos */
.ct-page .ct-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.ct-page .ct-field-label {
  margin: 0;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ct-muted);
}
.ct-page .ct-field-hint {
  font-size: 0.72rem;
  color: var(--ct-muted);
}
.ct-page .ct-input-wrap {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.5rem 0.6rem 0.5rem 0.8rem;
  border: 1px solid var(--ct-border);
  border-radius: 0.85rem;
  background: var(--ct-surface);
  transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
}
.ct-page .ct-input-wrap:focus-within {
  border-color: var(--ct-primary);
  box-shadow: 0 0 0 3px rgba(94, 114, 228, 0.25);
  background: rgba(94, 114, 228, 0.06);
}
.ct-page .ct-input-icon {
  width: 14px;
  text-align: center;
  font-size: 0.85rem;
  color: var(--ct-muted);
  transition: color 0.2s;
}
.ct-page .ct-input-wrap.has-value .ct-input-icon,
.ct-page .ct-input-wrap:focus-within .ct-input-icon {
  color: var(--ct-primary);
}
.ct-page .ct-input-field {
  flex: 1;
  min-width: 0;
  padding: 0.2rem 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ct-text);
  font-size: 0.92rem;
}
.ct-page .ct-input-field::placeholder {
  color: rgba(255, 255, 255, 0.35);
}
.ct-page .ct-input-field:disabled {
  opacity: 0.5;
}
.ct-page .ct-input-select {
  color-scheme: dark;
  cursor: pointer;
}
.ct-page .ct-input-clear {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border: 0;
  border-radius: 50%;
  font-size: 0.6rem;
  color: var(--ct-muted);
  background: var(--ct-surface-2);
  display: grid;
  place-items: center;
  transition: background 0.2s, color 0.2s;
}
.ct-page .ct-input-clear:hover {
  color: #fff;
  background: var(--ct-danger);
}

/* Rodapé do painel */
.ct-page .ct-filters-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: 0.2rem;
  padding-top: 0.8rem;
  border-top: 1px dashed var(--ct-border);
}
.ct-page .ct-filters-status {
  font-size: 0.75rem;
  color: var(--ct-muted);
}
.ct-page .ct-filters-status i {
  color: #fbbf24;
}
.ct-page .ct-clear-filters {
  border: 0;
  background: transparent;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--ct-danger);
  transition: opacity 0.2s;
}
.ct-page .ct-clear-filters:disabled {
  opacity: 0.35;
}

/* Desktop: filtros sempre visíveis e fixos ao rolar */
@media (min-width: 992px) {
  .ct-page .ct-filters-head {
    cursor: default;
  }
  .ct-page .ct-chevron {
    display: none;
  }
  .ct-page .ct-filters-body,
  .ct-page .ct-filters-card.is-collapsed .ct-filters-body {
    display: flex;
  }
}

/* TOOLBAR */
.ct-page .ct-card {
  overflow: hidden;
}
.ct-page .ct-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 1rem 1.25rem;
  border-bottom: 1px solid var(--ct-border);
}
.ct-page .ct-segment {
  display: inline-flex;
  padding: 0.25rem;
  border-radius: 0.75rem;
  background: var(--ct-surface-2);
}
.ct-page .ct-segment-btn {
  border: 0;
  padding: 0.4rem 0.9rem;
  border-radius: 0.6rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--ct-muted);
  background: transparent;
  transition: all 0.2s;
}
.ct-page .ct-segment-btn:hover {
  color: var(--ct-text);
}
.ct-page .ct-segment-btn.is-active {
  color: var(--ct-primary);
  background: #fff;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}
.ct-page .ct-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.ct-page .ct-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.25rem 0.3rem 0.25rem 0.75rem;
  border-radius: 999px;
  font-size: 0.8rem;
  color: #c7d2fe;
  background: rgba(94, 114, 228, 0.25);
  animation: ct-pop 0.25s ease;
}
.ct-page .ct-chip-x {
  width: 20px;
  height: 20px;
  border: 0;
  border-radius: 50%;
  font-size: 0.6rem;
  color: #fff;
  background: var(--ct-primary);
  display: inline-grid;
  place-items: center;
}
.ct-page .ct-clear-all {
  border: 0;
  background: transparent;
  font-size: 0.8rem;
  font-weight: 600;
  color: #f5365c;
  text-decoration: underline;
}

/* TABELA */
.ct-page .ct-table-wrap {
  position: relative;
  padding: 0.5rem 1rem 1rem;
}
.ct-page .ct-table thead th {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ct-muted);
  background: var(--ct-surface);
  border-bottom: 1px solid var(--ct-border) !important;
}
.ct-page .ct-table td {
  vertical-align: middle;
  font-size: 0.9rem;
  color: var(--ct-text);
}
.ct-page .ct-table tbody tr {
  transition: background 0.15s, box-shadow 0.15s;
  animation: ct-row-in 0.3s ease both;
}
.ct-page .ct-table tbody tr:hover {
  background: rgba(255, 255, 255, 0.05);
  box-shadow: inset 3px 0 0 var(--ct-primary);
}
.ct-page .ct-table-wrap .dt-processing {
  background: rgba(15, 23, 41, 0.6);
  backdrop-filter: blur(2px);
  border-radius: 0.75rem;
}
.ct-page .ct-ticket {
  padding: 0.2rem 0.55rem;
  border-radius: 0.5rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #fff;
  background: var(--ct-surface-2);
}
.ct-page .ct-date {
  font-variant-numeric: tabular-nums;
  color: var(--ct-muted);
}
.ct-page .ct-muted {
  color: var(--ct-muted);
}
.ct-page .ct-vendor {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.ct-page .ct-avatar {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 0.72rem;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, var(--ct-primary), var(--ct-primary-2));
}
.ct-page .ct-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.75rem;
  border: 0;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  transition: transform 0.15s, box-shadow 0.15s;
}
.ct-page .ct-pill-ok {
  color: #1a9f6b;
  background: rgba(45, 206, 137, 0.15);
}
.ct-page .ct-pill-off {
  color: var(--ct-muted);
  background: var(--ct-surface-2);
}
.ct-page button.ct-pill-ok:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 10px rgba(45, 206, 137, 0.3);
}
.ct-page .ct-pill-ok.is-disabled {
  opacity: 0.6;
}
.ct-page .ct-pill-action {
  opacity: 0.7;
}

/* ===== MODAL CANHOTO (tela cheia, sem scroll) ===== */
.ct-page.ct-modal .modal {
  overflow: hidden;
  z-index: 10000;
}
.ct-page.ct-modal .modal-backdrop {
  z-index: 9999;
}
/* Alertas do SweetAlert2 (enviados ao body) precisam ficar acima do modal */
.swal2-container {
  z-index: 10100 !important;
}
.ct-page.ct-modal .modal-dialog {
  height: 100vh;
  height: 100dvh;
  max-width: min(1400px, 100vw);
  margin: 0 auto;
}
.ct-page.ct-modal .modal-content {
  height: 100%;
  border: 0;
  border-radius: 0;
}
.ct-page.ct-modal .modal-header,
.ct-page.ct-modal .modal-footer {
  padding: 0.75rem 1.25rem;
}
.ct-page.ct-modal .modal-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 0.75rem 1.25rem;
}

.ct-page .ct-layout {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 260px;
  gap: 1rem;
}
.ct-page .ct-viewer-col {
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.ct-page .ct-viewer-wrap {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.ct-page .ct-side-col {
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.ct-page .ct-info-tile {
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--ct-border);
  border-radius: 0.75rem;
  background: var(--ct-surface);
}
.ct-page .ct-info-label {
  display: block;
  margin-bottom: 0.15rem;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ct-muted);
}
.ct-page .ct-info-value {
  display: block;
  font-weight: 600;
  color: var(--ct-text);
}
.ct-page .ct-wa-link {
  display: inline-block;
  margin-top: 0.15rem;
  font-size: 0.85rem;
  color: #1a9f6b;
  text-decoration: none;
}
.ct-page .ct-wa-link:hover {
  text-decoration: underline;
}

/* Barra de ferramentas do visualizador */
.ct-page .ct-zoom-bar {
  align-self: center;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.35rem 0.6rem;
  border-radius: 999px;
  background: var(--ct-surface-2);
}
.ct-page .ct-tool-btn {
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 50%;
  color: var(--ct-text);
  background: rgba(255, 255, 255, 0.1);
  display: grid;
  place-items: center;
  transition: background 0.2s, opacity 0.2s;
}
.ct-page .ct-tool-btn:hover:not(:disabled) {
  background: var(--ct-primary);
}
.ct-page .ct-tool-btn:disabled {
  opacity: 0.35;
}
.ct-page .ct-zoom-range {
  width: 150px;
  accent-color: var(--ct-primary);
  cursor: pointer;
}
.ct-page .ct-zoom-value {
  min-width: 60px;
  padding: 0.25rem 0.5rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ct-text);
  font-size: 0.85rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  transition: background 0.2s;
}
.ct-page .ct-zoom-value:hover {
  background: rgba(255, 255, 255, 0.1);
}
.ct-page .ct-divider {
  width: 1px;
  height: 22px;
  margin: 0 0.25rem;
  background: var(--ct-border);
}

/* Imagem ocupa o espaço disponível, sem altura fixa */
.ct-page .ct-image-container {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  border-radius: 0.75rem;
  background: #0f1729;
  user-select: none;
  display: flex;
  align-items: center;
  justify-content: center;
}
.ct-page .ct-image {
  display: block;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  transform-origin: center;
  will-change: transform;
  opacity: 0;
  transition: opacity 0.4s ease;
}
.ct-page .ct-image.is-visible {
  opacity: 1;
}
.ct-page .ct-viewer-skeleton {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: #fff;
  opacity: 0.8;
}
.ct-page .ct-viewer-hint {
  text-align: center;
  color: var(--ct-muted);
  font-size: 0.8rem;
}
.ct-page .ct-modal-footer {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

@media (max-width: 991px) {
  .ct-page .ct-layout {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(0, 1fr) auto;
  }
  .ct-page .ct-side-col {
    overflow-y: visible;
  }
}

/* ANIMAÇÕES */
@keyframes ct-row-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes ct-pop {
  0% {
    opacity: 0.4;
    transform: scale(0.85);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes ct-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ct-page *,
  .ct-page *::before,
  .ct-page *::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>
