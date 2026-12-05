import api from "@/services/api";

const onlyDigits = (value) => String(value ?? "").replace(/\D/g, "");

const avatarFor = (name) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(name || "Usuario")}&background=0D8ABC&color=fff`;

// Converte o usuário da API (whatsapp com DDI 55) para o formato usado no front
export function mapUser(u) {
  const local = onlyDigits(u.whatsapp).replace(/^55/, "");
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    phone: local,
    whatsapp: u.whatsapp,
    avatar: avatarFor(u.name),
  };
}

export const authService = {
  async login(phone, password) {
    try {
      const { data } = await api.post("/auth/login", {
        whatsapp: onlyDigits(phone),
        password,
      });

      return {
        success: true,
        token: data.accessToken.token,
        refreshToken: data.refreshToken.token,
        user: mapUser(data.user),
      };
    } catch (err) {
      const status = err.response?.status;
      if (status === 400 || status === 401) {
        return { success: false, message: "Telefone ou senha inválidos" };
      }
      throw err;
    }
  },

  async getCurrentUser() {
    const { data } = await api.get("/auth/me");
    return mapUser(data);
  },

  async logout() {
    try {
      await api.post("/auth/logout");
    } catch (_) {
      // mesmo se a API falhar, o front limpa a sessão local
    }
    return { success: true };
  },
};
