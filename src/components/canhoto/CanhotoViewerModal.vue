<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { DateTime } from "luxon";
import BaseModal from "@/components/common/BaseModal.vue";
import { autoRotateCanhoto } from "@/components/canhoto/canhotoOrientation";

// Visualizador de canhoto: zoom, arraste, rotação e atalhos.
// Mesmo comportamento do modal da tela de Cartelas, sem a ação de desvalidar.
// Recebe o nome do arquivo do canhoto (mirror) e monta a URL do storage.
// Ao carregar, endireita a foto automaticamente pelo QR code do canhoto (ver canhotoOrientation.js).

const props = defineProps({
  modelValue: { type: Boolean, default: false }, // v-model
  ticketNumber: { type: String, default: "" },
  mirror: { type: String, default: "" }, // nome do arquivo do canhoto
  validatedOn: { type: String, default: "" }, // ISO
  senderName: { type: String, default: "" },
  senderNumber: { type: String, default: "" },
});

function formatValidatedDate(dateString) {
  if (!dateString) return "-";
  const dt = DateTime.fromISO(dateString);
  return dt.isValid ? dt.setZone("America/Sao_Paulo").toFormat("dd/MM/yyyy 'às' HH:mm") : "-";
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

const senderWhatsappLink = computed(() => whatsappLink(props.senderNumber));

const emit = defineEmits(["update:modelValue", "close"]);

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit("update:modelValue", value),
});

const STORAGE_BASE = "https://files.showdepremios.cloud/tickets/";

const mirrorUrl = ref("");
const mirrorOriginalUrl = ref("");
const mirrorLoadError = ref(false);
const mirrorImageLoaded = ref(false);
const mirrorAttemptedFallback = ref(false);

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
  if (!isOpen.value) return;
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


// ===== Carregamento da imagem =====
function loadMirror() {
  mirrorLoadError.value = false;
  mirrorAttemptedFallback.value = false;
  mirrorImageLoaded.value = false;
  resetView();

  if (!props.mirror) {
    mirrorUrl.value = "";
    mirrorOriginalUrl.value = "";
    return;
  }

  mirrorOriginalUrl.value = `${STORAGE_BASE}${encodeURIComponent(String(props.mirror).trim())}`;
  mirrorUrl.value = mirrorOriginalUrl.value;
}

// Canhotos podem estar salvos como .jpeg ou .jpg: se uma falhar, tenta a outra extensão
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

function onMirrorImageLoad() {
  mirrorImageLoaded.value = true;
  applyAutoRotation();
}

// Endireita a foto pelo QR do canhoto. Usa uma imagem separada com CORS só para ler os pixels,
// assim a imagem exibida nunca é afetada. Se falhar (sem QR, sem CORS), fica em 0° e o usuário gira manualmente.
async function applyAutoRotation() {
  const src = mirrorUrl.value;
  const rotation = await autoRotateCanhoto(src, () => src === mirrorUrl.value);
  if (rotation) {
    mirrorRotation.value = rotation;
    clampOffsets();
  }
}

function closeMirror() {
  isOpen.value = false;
  emit("close");
}

watch(
  () => [props.modelValue, props.mirror],
  ([open]) => {
    if (open) loadMirror();
  }
);

</script>

<template>
  <Teleport to="body">
    <BaseModal class="ct-page ct-modal" v-model="isOpen" title="Canhoto" size="xl" @close="closeMirror">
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
              <a :href="mirrorOriginalUrl" target="_blank" rel="noopener">Abrir imagem em nova aba</a>
            </div>
          </div>

          <div v-if="!mirrorUrl && !mirrorLoadError" class="text-muted text-center py-4">Sem imagem.</div>
        </div>

        <!-- Informações da cartela -->
        <aside class="ct-side-col">
          <div class="ct-info-tile">
            <span class="ct-info-label"><i class="fas fa-ticket me-1"></i>Cartela</span>
            <span class="ct-info-value">{{ ticketNumber || "-" }}</span>
          </div>
          <div class="ct-info-tile">
            <span class="ct-info-label"><i class="fas fa-calendar-check me-1"></i>Validada em</span>
            <span class="ct-info-value">{{ formatValidatedDate(validatedOn) }}</span>
          </div>
          <div v-if="senderName || senderNumber" class="ct-info-tile">
            <span class="ct-info-label"><i class="fas fa-user me-1"></i>Contato</span>
            <span class="ct-info-value d-block">{{ senderName || "-" }}</span>
            <a v-if="senderWhatsappLink" :href="senderWhatsappLink" target="_blank" rel="noopener" class="ct-wa-link">
              <i class="fab fa-whatsapp"></i> {{ formatPhoneBR(senderNumber) }}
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
            <button class="btn btn-outline-dark mb-0" type="button" @click="closeMirror">Fechar</button>
          </div>
        </div>
      </template>
    </BaseModal>
  </Teleport>
</template>

<style>
/* Visualizador de canhoto (mesmo visual do modal de Cartelas, sem ações de validação) */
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

</style>
