<script setup>
import { ref, computed, onBeforeUnmount, onBeforeMount } from "vue";
import { useStore } from "vuex";
import { useRouter } from "vue-router";

import logo from "@/assets/img/logo-showpremios.png";
import { authService } from "@/services/authService";

const body = document.getElementsByTagName("body")[0];

const store = useStore();
const router = useRouter();

const phone = ref("");
const password = ref("");
const showPassword = ref(false);

const loading = ref(false);
const success = ref(false);
const errorMsg = ref("");
// muda a cada erro para reiniciar a animação
const errorTick = ref(0);

// telefone completo: DDD + 8 ou 9 dígitos
const phoneComplete = computed(
  () => phone.value.replace(/\D/g, "").length >= 10
);

// Formata telefone para (XX) X XXXX-XXXX
const formatPhone = (value) => {
  const cleaned = value.replace(/\D/g, "");
  if (cleaned.length <= 2) return cleaned;
  if (cleaned.length <= 7) return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2)}`;
  return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7, 11)}`;
};

const handlePhoneInput = (e) => {
  phone.value = formatPhone(e.target.value);
  // reflete o valor formatado (letras digitadas são removidas)
  e.target.value = phone.value;
};

const setError = (msg) => {
  errorMsg.value = msg;
  errorTick.value++;
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

onBeforeMount(() => {
  store.state.hideConfigButton = true;
  store.state.showNavbar = false;
  store.state.showSidenav = false;
  store.state.showFooter = false;
  body.classList.remove("bg-gray-100");
});

onBeforeUnmount(() => {
  store.state.hideConfigButton = false;
  store.state.showNavbar = true;
  store.state.showSidenav = true;
  store.state.showFooter = true;
  body.classList.add("bg-gray-100");
});

async function handleLogin() {
  errorMsg.value = "";

  if (!phone.value || !password.value) {
    setError("Informe telefone e senha.");
    return;
  }

  loading.value = true;

  try {
    const response = await authService.login(phone.value, password.value);

    if (!response.success) {
      setError(response.message || "Credenciais inválidas");
      return;
    }

    store.commit("setAuth", {
      token: response.token,
      refreshToken: response.refreshToken,
      user: response.user,
      remember: true,
    });

    loading.value = false;
    success.value = true;
    // deixa a animação de sucesso aparecer antes de trocar de tela
    await wait(700);
    router.push("/dashboard");
  } catch (err) {
    setError("Erro ao autenticar. Tente novamente.");
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="sp-login" :class="{ 'is-success': success }">
    <!-- manchas de luz de fundo -->
    <div class="sp-bg" aria-hidden="true">
      <span class="sp-blob sp-blob-green"></span>
      <span class="sp-blob sp-blob-gold"></span>
    </div>

    <div class="sp-shell">
      <div class="sp-card">
        <!-- marca + ilustração -->
        <aside class="sp-art">
          <img :src="logo" alt="Show de Prêmios" class="sp-logo" />

          <svg class="sp-illus" viewBox="0 0 400 300" aria-hidden="true">
            <defs>
              <linearGradient id="sp-gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#b9c6ff" />
                <stop offset="1" stop-color="#5e72e4" />
              </linearGradient>
              <linearGradient id="sp-green" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#5e72e4" />
                <stop offset="1" stop-color="#825ee4" />
              </linearGradient>
            </defs>

            <ellipse cx="200" cy="160" rx="165" ry="125" fill="#15255c" />

            <!-- pódio -->
            <rect x="104" y="196" width="88" height="62" rx="10" fill="#2b3f9e" />
            <rect x="156" y="152" width="88" height="106" rx="10" fill="url(#sp-green)" />
            <rect x="208" y="214" width="88" height="44" rx="10" fill="#11cdef" />
            <text x="200" y="214" text-anchor="middle" class="sp-podium-num">1</text>

            <!-- troféu (estrela) -->
            <g class="sp-star">
              <polygon
                transform="translate(132.8 32.8) scale(2.1)"
                fill="#000000"
                fill-opacity="0.25"
                points="32,12 37.29,24.72 52.92,25.2 40.56,34.78 44.93,49.8 32,41 19.07,49.8 23.44,34.78 11.08,25.2 26.71,24.72"
              />
              <polygon
                transform="translate(132.8 32.8) scale(2.1)"
                fill="url(#sp-gold)"
                points="32,10 37.29,24.72 52.92,25.2 40.56,34.78 44.93,49.8 32,41 19.07,49.8 23.44,34.78 11.08,25.2 26.71,24.72"
              />
            </g>

            <!-- ingressos flutuando -->
            <g class="sp-float sp-float-a">
              <rect x="40" y="70" width="86" height="42" rx="8" fill="#111c44" stroke="#8fa3ff" stroke-width="2.5" transform="rotate(-10 83 91)" />
              <line x1="82" y1="74" x2="82" y2="108" stroke="#8fa3ff" stroke-dasharray="3 3" transform="rotate(-10 83 91)" />
              <circle cx="60" cy="91" r="4" fill="#5e72e4" transform="rotate(-10 83 91)" />
            </g>
            <g class="sp-float sp-float-b">
              <rect x="290" y="60" width="78" height="38" rx="8" fill="#111c44" stroke="#5e72e4" stroke-width="2.5" transform="rotate(12 329 79)" />
              <line x1="326" y1="64" x2="326" y2="94" stroke="#5e72e4" stroke-dasharray="3 3" transform="rotate(12 329 79)" />
              <circle cx="306" cy="79" r="4" fill="#8fa3ff" transform="rotate(12 329 79)" />
            </g>

            <!-- confete -->
            <circle class="sp-spark" cx="90" cy="180" r="5" fill="#8fa3ff" />
            <circle class="sp-spark sp-spark-2" cx="320" cy="150" r="4" fill="#5e72e4" />
            <rect class="sp-spark sp-spark-3" x="260" y="110" width="8" height="8" rx="2" fill="#8fa3ff" />
            <rect class="sp-spark sp-spark-4" x="60" y="130" width="7" height="7" rx="2" fill="#5e72e4" />
          </svg>

          <p class="sp-art-text">
            Sorteios, cartelas e vendedores em um só painel.
          </p>
        </aside>

        <!-- formulário -->
        <section class="sp-form-col">
          <header class="sp-head">
            <h1>Bem-vindo de volta!</h1>
            <p>Digite seu telefone e senha para acessar o Painel de Gerenciamento.</p>
          </header>

          <form class="sp-form" novalidate @submit.prevent="handleLogin">
            <div class="sp-field" style="--d: 0.15s">
              <i class="fas fa-phone sp-icon" aria-hidden="true"></i>
              <div class="sp-input-box">
                <label for="phone">Telefone</label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputmode="numeric"
                  autocomplete="tel"
                  placeholder="(XX) X XXXX-XXXX"
                  :value="phone"
                  @input="handlePhoneInput"
                />
              </div>
              <i
                v-if="phoneComplete"
                class="fas fa-circle-check sp-valid"
                aria-hidden="true"
              ></i>
            </div>

            <div class="sp-field" style="--d: 0.25s">
              <i class="fas fa-lock sp-icon" aria-hidden="true"></i>
              <div class="sp-input-box">
                <label for="password">Senha</label>
                <input
                  id="password"
                  name="password"
                  :type="showPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  placeholder="Sua senha"
                  v-model="password"
                />
              </div>
              <button
                type="button"
                class="sp-toggle"
                :aria-label="showPassword ? 'Ocultar senha' : 'Mostrar senha'"
                @click="showPassword = !showPassword"
              >
                <i :class="showPassword ? 'fas fa-eye-slash' : 'fas fa-eye'"></i>
              </button>
            </div>

            <transition name="sp-error">
              <p v-if="errorMsg" :key="errorTick" class="sp-error" role="alert">
                <i class="fas fa-circle-exclamation" aria-hidden="true"></i>
                {{ errorMsg }}
              </p>
            </transition>

            <button
              type="submit"
              class="sp-btn"
              :class="{ 'is-success': success }"
              :disabled="loading || success"
            >
              <span v-if="!loading && !success">
                Acessar <i class="fas fa-arrow-right" aria-hidden="true"></i>
              </span>
              <span v-else-if="loading" class="sp-spinner" aria-label="Acessando"></span>
              <span v-else class="sp-check">
                <i class="fas fa-check" aria-hidden="true"></i> Tudo certo!
              </span>
            </button>
          </form>

          <p class="sp-foot">© Show de Prêmios · Acesso restrito</p>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ============================================================
   Tema escuro (padrão): verde Argon "success" + dourado da marca
   ============================================================ */
.sp-login {
  --sp-green: #5e72e4;
  --sp-green-dark: #825ee4;
  --sp-gold: #8fa3ff;
  --sp-gold-2: #b9c6ff;
  --sp-text: #eafff6;
  --sp-muted: rgba(234, 255, 246, 0.62);
  --sp-placeholder: rgba(234, 255, 246, 0.35);
  --sp-field: rgba(255, 255, 255, 0.06);
  --sp-ease: cubic-bezier(0.2, 0.8, 0.2, 1);

  position: fixed;
  inset: 0;
  z-index: 1100;
  overflow-x: hidden;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  color: var(--sp-text);
  background:
    radial-gradient(900px 500px at 15% -10%, #1d3a8a 0%, transparent 60%),
    linear-gradient(165deg, #051139 0%, #111c44 55%, #1a2f6b 100%);
  font-family: inherit;
}

/* ============================================================
   Fundo
   ============================================================ */
.sp-bg {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}
.sp-blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(70px);
  opacity: 0.5;
  animation: sp-drift 18s ease-in-out infinite alternate;
}
.sp-blob-green {
  width: 520px;
  height: 520px;
  bottom: -220px;
  left: -180px;
  background: radial-gradient(circle, #5e72e4 0%, transparent 70%);
  animation-duration: 22s;
}
.sp-blob-gold {
  width: 380px;
  height: 380px;
  top: -140px;
  right: -120px;
  background: radial-gradient(circle, #8fa3ff 0%, transparent 70%);
}

/* ============================================================
   Layout: cartão centralizado na tela (mobile first)
   ============================================================ */
.sp-shell {
  position: relative;
  z-index: 1;
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
}

.sp-card {
  width: 100%;
  max-width: 1080px;
  margin: auto;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 28px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(17, 28, 68, 0.6);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  box-shadow: 0 30px 80px -20px rgba(0, 0, 0, 0.6);
  animation: sp-rise 0.7s var(--sp-ease) backwards;
}

/* painel da marca: mobile = faixa no topo, centralizada */
.sp-art {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 1.75rem 1.25rem 0.5rem;
  background: linear-gradient(180deg, rgba(94, 114, 228, 0.18) 0%, rgba(0, 0, 0, 0) 100%);
}
.sp-logo {
  width: 230px;
  height: auto;
  filter: drop-shadow(0 12px 28px rgba(0, 0, 0, 0.4));
  animation: sp-logo-in 0.9s var(--sp-ease) backwards;
}
.sp-illus {
  width: 100%;
  max-width: 300px;
  height: auto;
  margin-top: 0.25rem;
}
.sp-art-text {
  display: none;
}

/* animações da ilustração */
.sp-float {
  animation: sp-float 5s ease-in-out infinite;
}
.sp-float-b {
  animation-delay: -2.5s;
}
.sp-star {
  transform-origin: 200px 110px;
  animation: sp-pulse 3.2s ease-in-out infinite;
}
.sp-spark {
  transform-box: fill-box;
  transform-origin: center;
  animation: sp-twinkle 2.4s ease-in-out infinite;
}
.sp-spark-2 {
  animation-delay: -0.8s;
}
.sp-spark-3 {
  animation-delay: -1.5s;
}
.sp-spark-4 {
  animation-delay: -2s;
}
.sp-podium-num {
  fill: #ffffff;
  font-size: 30px;
  font-weight: 900;
  font-family: inherit;
}

/* formulário */
.sp-form-col {
  padding: 1.75rem 1.5rem 1.5rem;
}
.sp-head h1 {
  margin: 0;
  color: #ffffff;
  font-size: 1.75rem;
  font-weight: 900;
  letter-spacing: -0.02em;
  line-height: 1.2;
  animation: sp-rise 0.6s 0.1s var(--sp-ease) backwards;
}
.sp-head p {
  margin: 0.5rem 0 0;
  color: var(--sp-muted);
  font-size: 0.98rem;
  line-height: 1.5;
  animation: sp-rise 0.6s 0.18s var(--sp-ease) backwards;
}

.sp-form {
  margin-top: 1.5rem;
}

/* campo: caixa escura com rótulo pequeno e valor embaixo */
.sp-field {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.9rem;
  padding: 0.7rem 1rem;
  border: 1.5px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  background: var(--sp-field);
  transition: border-color 0.25s, background-color 0.25s, box-shadow 0.25s;
  animation: sp-rise 0.6s var(--d, 0s) var(--sp-ease) backwards;
}
.sp-field:focus-within {
  border-color: var(--sp-gold);
  background: rgba(255, 255, 255, 0.1);
  box-shadow: 0 0 0 4px rgba(143, 163, 255, 0.18);
}
.sp-field:focus-within .sp-icon {
  color: var(--sp-gold-2);
}

.sp-icon {
  flex: 0 0 auto;
  width: 1.1rem;
  color: rgba(234, 255, 246, 0.45);
  text-align: center;
  transition: color 0.25s;
}

.sp-input-box {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.sp-input-box label {
  margin: 0;
  color: var(--sp-muted);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.sp-input-box input {
  width: 100%;
  min-width: 0;
  margin: 0;
  padding: 0.1rem 0 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: #ffffff;
  /* 16px evita zoom automático no iOS */
  font-size: 16px;
  font-weight: 700;
  box-shadow: none;
}
.sp-input-box input::placeholder {
  color: var(--sp-placeholder);
  font-weight: 600;
}
.sp-input-box input:-webkit-autofill {
  -webkit-text-fill-color: #ffffff;
  box-shadow: 0 0 0 1000px #111c44 inset;
  caret-color: #ffffff;
}

.sp-valid {
  color: var(--sp-green);
  animation: sp-pop 0.4s cubic-bezier(0.3, 1.6, 0.5, 1) backwards;
}

.sp-toggle {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  margin-right: -0.4rem;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: rgba(234, 255, 246, 0.5);
  transition: color 0.2s, background-color 0.2s;
}
.sp-toggle:hover,
.sp-toggle:focus-visible {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.08);
  outline: none;
}

/* erro */
.sp-error {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0.25rem 0 0.75rem;
  padding: 0.6rem 0.85rem;
  border-radius: 12px;
  background: rgba(255, 107, 107, 0.12);
  color: #ffb4b4;
  font-size: 0.92rem;
  font-weight: 700;
  animation: sp-shake 0.5s var(--sp-ease) both;
}
.sp-error-enter-active,
.sp-error-leave-active {
  transition: opacity 0.25s;
}
.sp-error-enter-from,
.sp-error-leave-to {
  opacity: 0;
}

/* botão */
.sp-btn {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  width: 100%;
  height: 3.3rem;
  margin-top: 0.75rem;
  border: 0;
  border-radius: 16px;
  background: linear-gradient(135deg, #11cdef 0%, #5e72e4 55%, #825ee4 100%);
  color: #ffffff;
  font-size: 1.05rem;
  font-weight: 800;
  letter-spacing: 0.02em;
  box-shadow: 0 12px 30px -10px rgba(94, 114, 228, 0.7);
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.25s, background 0.4s;
  animation: sp-rise 0.6s 0.32s var(--sp-ease) backwards;
}
.sp-btn::after {
  content: "";
  position: absolute;
  top: 0;
  left: -60%;
  width: 40%;
  height: 100%;
  background: linear-gradient(120deg, transparent, rgba(255, 255, 255, 0.55), transparent);
  transform: skewX(-20deg);
  animation: sp-shine 3.4s ease-in-out infinite;
}
.sp-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 18px 36px -12px rgba(143, 163, 255, 0.8);
}
.sp-btn:active:not(:disabled) {
  transform: scale(0.98);
}
.sp-btn:focus-visible {
  outline: 3px solid rgba(185, 198, 255, 0.6);
  outline-offset: 3px;
}
.sp-btn:disabled {
  cursor: progress;
  filter: saturate(0.8);
}
.sp-btn.is-success {
  background: linear-gradient(135deg, #11cdef, var(--sp-green));
  color: #ffffff;
  box-shadow: 0 12px 30px -10px rgba(94, 114, 228, 0.7);
}
.sp-btn .fa-arrow-right {
  transition: transform 0.3s var(--sp-ease);
}
.sp-btn:hover:not(:disabled) .fa-arrow-right {
  transform: translateX(4px);
}
.sp-check {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  animation: sp-pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) backwards;
}
.sp-spinner {
  display: inline-block;
  width: 1.3rem;
  height: 1.3rem;
  border: 3px solid rgba(255, 255, 255, 0.35);
  border-top-color: #ffffff;
  border-radius: 50%;
  animation: sp-spin 0.8s linear infinite;
}

.sp-login.is-success .sp-card {
  transform: scale(0.985);
  transition: transform 0.5s var(--sp-ease);
}

.sp-foot {
  margin: 1.5rem 0 0;
  text-align: center;
  color: rgba(234, 255, 246, 0.42);
  font-size: 0.8rem;
}

/* ============================================================
   Tablet / desktop: duas colunas, logo grande à esquerda
   ============================================================ */
@media (min-width: 768px) {
  .sp-art {
    padding: 2.25rem 2rem 1.75rem;
  }
  .sp-logo {
    width: 300px;
  }
  .sp-illus {
    max-width: 340px;
  }
  .sp-form-col {
    padding: 2.5rem 2.75rem;
  }
}

@media (min-width: 992px) {
  .sp-card {
    flex-direction: row;
    min-height: 620px;
  }

  .sp-art {
    flex: 1 1 52%;
    justify-content: center;
    padding: 3rem 3.5rem;
    background:
      radial-gradient(420px 320px at 30% 25%, rgba(143, 163, 255, 0.14), transparent 70%),
      linear-gradient(160deg, rgba(94, 114, 228, 0.28) 0%, rgba(4, 20, 15, 0) 75%);
    border-right: 1px solid rgba(255, 255, 255, 0.06);
  }
  .sp-logo {
    width: 380px;
  }
  .sp-illus {
    max-width: 400px;
    margin-top: 1.5rem;
  }
  .sp-art-text {
    display: block;
    margin: 1.25rem 0 0;
    max-width: 22rem;
    text-align: center;
    color: var(--sp-muted);
    font-size: 1rem;
    line-height: 1.5;
  }

  .sp-form-col {
    flex: 1 1 48%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 3rem 4rem;
  }
  .sp-head h1 {
    font-size: 2.3rem;
  }
  .sp-foot {
    text-align: left;
  }
}

/* ============================================================
   Acessibilidade: respeita "reduzir movimento"
   ============================================================ */
@media (prefers-reduced-motion: reduce) {
  .sp-login *,
  .sp-login *::before,
  .sp-login *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
  }
}

/* ============================================================
   Keyframes
   ============================================================ */
@keyframes sp-rise {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes sp-logo-in {
  from {
    opacity: 0;
    transform: translateY(-12px) scale(0.92);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes sp-shake {
  0%,
  100% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-8px);
  }
  40% {
    transform: translateX(7px);
  }
  60% {
    transform: translateX(-5px);
  }
  80% {
    transform: translateX(3px);
  }
}
@keyframes sp-spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes sp-pop {
  from {
    opacity: 0;
    transform: scale(0.6);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes sp-shine {
  0%,
  60% {
    left: -60%;
  }
  100% {
    left: 130%;
  }
}
@keyframes sp-drift {
  from {
    transform: translate3d(0, 0, 0) scale(1);
  }
  to {
    transform: translate3d(40px, -30px, 0) scale(1.12);
  }
}
@keyframes sp-float {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-10px);
  }
}
@keyframes sp-pulse {
  0%,
  100% {
    transform: scale(1) rotate(-3deg);
  }
  50% {
    transform: scale(1.06) rotate(3deg);
  }
}
@keyframes sp-twinkle {
  0%,
  100% {
    opacity: 0.25;
    transform: scale(0.8);
  }
  50% {
    opacity: 1;
    transform: scale(1.2);
  }
}
</style>
