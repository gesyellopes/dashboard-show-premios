import axios from "axios";
import store from "@/store";

const baseURL = process.env.VUE_APP_API_BASE_URL;

const api = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
});

const getToken = () =>
  store.state.auth?.token || localStorage.getItem("token") || sessionStorage.getItem("token");

const getRefreshToken = () =>
  store.state.auth?.refreshToken ||
  localStorage.getItem("refreshToken") ||
  sessionStorage.getItem("refreshToken");

// anexa o access token automaticamente
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function forceLogout() {
  store.commit("clearAuth");
  if (window.location.pathname !== "/signin") window.location.assign("/signin");
}

// Usa o refresh token para obter um novo par (a API rotaciona os tokens)
async function refreshTokens() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error("Sem refresh token");

  // axios puro: não passa pelo interceptor, evita loop
  const { data } = await axios.post(`${baseURL}/auth/refresh`, null, {
    headers: { Authorization: `Bearer ${refreshToken}` },
  });

  const remember = !!localStorage.getItem("token");
  store.commit("setAuth", {
    token: data.accessToken.token,
    refreshToken: data.refreshToken.token,
    user: store.state.auth.user,
    remember,
  });

  return data.accessToken.token;
}

let refreshing = null;

// Access token expirado: tenta renovar uma vez e repete a requisição
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (status !== 401 || !original || original._retry || original.url?.includes("/auth/")) {
      return Promise.reject(error);
    }

    original._retry = true;

    try {
      refreshing = refreshing || refreshTokens().finally(() => (refreshing = null));
      const newToken = await refreshing;
      original.headers.Authorization = `Bearer ${newToken}`;
      return api(original);
    } catch (refreshError) {
      forceLogout();
      return Promise.reject(refreshError);
    }
  }
);

export default api;
