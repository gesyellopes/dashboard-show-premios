<script setup>
import { ref, onMounted } from "vue";
import Swal from "sweetalert2";
import api from "@/services/api";

// Configurações gerais. Por enquanto: regras do sorteio.
const autoCloseOnWinner = ref(false);
const loading = ref(true);
const saving = ref(false);

async function load() {
  loading.value = true;
  try {
    const { data } = await api.get("/settings/raffle");
    autoCloseOnWinner.value = !!data?.data?.autoCloseOnWinner;
  } catch (e) {
    await Swal.fire({ icon: "error", title: "Erro", text: "Não foi possível carregar as configurações." });
  } finally {
    loading.value = false;
  }
}

async function save() {
  saving.value = true;
  try {
    const { data } = await api.put("/settings/raffle", { auto_close_on_winner: autoCloseOnWinner.value });
    if (!data?.success) {
      await Swal.fire({ icon: "error", title: "Erro", text: data?.message || "Não foi possível salvar." });
      return;
    }
    autoCloseOnWinner.value = !!data.data.autoCloseOnWinner;
    await Swal.fire({ icon: "success", title: "Configuração salva", timer: 1500, showConfirmButton: false });
  } catch (e) {
    const message = e?.response?.data?.message || "Não foi possível salvar.";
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
      <div class="col-lg-8">
        <div class="card">
          <div class="card-header pb-0">
            <h6 class="mb-0">Sorteios</h6>
          </div>
          <div class="card-body">
            <div class="form-check form-switch mb-2">
              <input id="autoCloseOnWinner" v-model="autoCloseOnWinner" class="form-check-input" type="checkbox"
                :disabled="loading || saving" />
              <label class="form-check-label" for="autoCloseOnWinner">
                Encerrar rodada automaticamente ao ter ganhador
              </label>
            </div>
            <p class="text-sm text-secondary mb-4">
              Marcado: ao aparecer o primeiro ganhador, a rodada é encerrada sozinha.
              Desmarcado: a rodada continua aberta até o encerramento manual.
            </p>
            <button class="btn bg-gradient-dark mb-0" type="button" :disabled="loading || saving" @click="save">
              <i v-if="saving" class="fas fa-spinner fa-spin me-1"></i>
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
