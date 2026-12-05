// Roles reais do sistema (valores vindos da API em user.role)
export const ROLE_LABELS = {
  admin: "Administrador",
  manager: "Gerente",
  vendor: "Vendedor",
};

// Roles que o painel de usuários pode atribuir (espelha PANEL_ROLES na API)
export const PANEL_ROLE_OPTIONS = [
  { value: "admin", label: "Administrador" },
  { value: "manager", label: "Gerente" },
];

// Permissões descritivas exibidas na página "Minha Conta"
export const ROLE_PERMISSIONS = {
  admin: ["read", "write", "delete", "manage_users"],
  manager: ["read", "write", "manage_vendors"],
};
