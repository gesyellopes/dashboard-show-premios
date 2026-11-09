export const MOCK_USERS = [
  {
    id: 1,
    phone: "38988447177",
    password: "admin123",
    name: "Thiago Ribeiro",
    role: "admin",
    avatar: "https://ui-avatars.com/api/?name=Thiago+Ribeiro&background=0D8ABC&color=fff",
    department: "Gestão",
    email: "admin@example.com",
    location: "São Paulo, SP"
  },
  {
    id: 2,
    phone: "38988272189",
    password: "sec456",
    name: "Secretaria Paroquial",
    role: "manager",
    avatar: "https://ui-avatars.com/api/?name=Secretaria+Paroquial&background=06D6A0&color=fff",
    department: "Vendas",
    email: "gerente@example.com",
    location: "Buritizeiro, MG"
  },
  {
    id: 3,
    phone: "38998277335",
    password: "pr987",
    name: "Padre Matusalém",
    role: "manager",
    avatar: "https://ui-avatars.com/api/?name=Padre+Matusalem&background=06D6A0&color=fff",
    department: "Vendas",
    email: "gerente@example.com",
    location: "Buritizeiro, MG"
  }
];

export const ROLE_PERMISSIONS = {
  admin: ["read", "write", "delete", "manage_users"],
  manager: ["read", "write", "manage_vendors"]
};
