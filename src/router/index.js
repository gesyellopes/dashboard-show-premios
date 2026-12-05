import { createRouter, createWebHistory } from "vue-router";
import Dashboard from "@/views/dashboard/Dashboard.vue";
import Tables from "../views/Tables.vue";
import Billing from "@/views/billing/Billing.vue";
import VirtualReality from "@/views/virtual-reality/VirtualReality.vue";
import RTL from "@/views/rtl/Rtl.vue";
import Profile from "@/views/profile/Profile.vue";
import Signin from "@/views/auth/Signin.vue";
import store from "@/store";
import MyAccount from "@/views/my-account/MyAccount.vue";

//Componentes
import Tickets from "@/views/cartelas/Cartelas.vue";
import Canhotos from "@/views/canhotos/Canhotos.vue";
import Vendors from "../views/vendors/Vendors.vue";
import VendorDetails from "../views/vendors/VendorDetails.vue";

const isAuthenticated = () => {
  return !!localStorage.getItem("token");
};

const routes = [
  {
    path: "/",
    name: "/",
    redirect: "/dashboard",
  },
  {
    path: "/signin",
    name: "Signin",
    component: Signin,
    meta: { requiresAuth: false }
  },
  // Cadastro público removido: contas são criadas pelo admin em /usuarios
  {
    path: "/signup",
    redirect: "/signin",
  },
  {
    path: "/usuarios",
    name: "Usuarios",
    component: () => import("@/views/usuarios/Usuarios.vue"),
    meta: { requiresAuth: true, adminOnly: true }
  },
  {
    path: "/dashboard",
    name: "Dashboard",
    component: Dashboard,
    meta: { requiresAuth: true }
  },
  {
    path: "/tables",
    name: "Tables",
    component: Tables,
    meta: { requiresAuth: true }
  },
  {
    path: "/billing",
    name: "Billing",
    component: Billing,
    meta: { requiresAuth: true }
  },
  {
    path: "/virtual-reality",
    name: "Virtual Reality",
    component: VirtualReality,
    meta: { requiresAuth: true }
  },
  {
    path: "/rtl-page",
    name: "RTL",
    component: RTL,
    meta: { requiresAuth: true }
  },
  {
    path: "/profile",
    name: "Profile",
    component: Profile,
    meta: { requiresAuth: true }
  },
  {
    path: "/my-account",
    name: "MyAccount",
    component: MyAccount,
    meta: { requiresAuth: true }
  },
  {
    path: "/tickets",
    name: "Cartelas",
    component: Tickets,
    meta: { requiresAuth: true }
  },
  {
    path: "/tickets/relatorio",
    name: "Relatório de Cartelas",
    component: () => import("@/views/cartelas/RelatorioCartelas.vue"),
    meta: { requiresAuth: true }
  },
  {
    path: "/canhotos",
    name: "Canhotos",
    component: Canhotos,
    meta: { requiresAuth: true, adminOnly: true }
  },
  {
    path: "/vendors",
    name: "Vendedores",
    component: Vendors,
    meta: { requiresAuth: true }
  },
  {
    path: "/vendors/:id",
    name: "VendorDetails",
    component: VendorDetails,
    props: true,
    meta: { requiresAuth: true }
  },
  {
    path: "/units",
    name: "Comunidades",
    component: () => import("@/views/comunidades/Comunidades.vue"),
    meta: { requiresAuth: true }
  },
  {
    path: "/sistema",
    name: "Sistema",
    component: () => import("@/views/sistema/SistemaDashboard.vue"),
    meta: { requiresAuth: true, adminOnly: true }
  },
  {
    path: "/sorteios",
    name: "Sorteios",
    component: () => import("../views/sorteio/List.vue"),
    meta: { requiresAuth: true }
  },
  {
    path: "/sorteios/:id",
    name: "Rodadas Sorteio",
    component: () => import("../views/sorteio/Details.vue"),
    props: true,
    meta: { requiresAuth: true }
  },
  {
    path: "/sorteios/:id/rodadas/:roundId",
    name: "Detalhes da Rodada",
    component: () => import("../views/sorteio/RoundDetails.vue"),
    props: true,
    meta: { requiresAuth: true }
  },
  {
    path: "/eventos",
    name: "Eventos",
    component: () => import("../views/eventos/Eventos.vue"),
    meta: { requiresAuth: true }
  },
  {
    path: "/clientes",
    name: "Clientes",
    component: () => import("../views/clientes/Clientes.vue"),
    meta: { requiresAuth: true, adminOnly: true }
  },
  {
    path: "/configuracoes",
    name: "Configurações",
    component: () => import("../views/configuracoes/Configuracoes.vue"),
    meta: { requiresAuth: true, adminOnly: true }
  },
  {
    path: "/sorteios/:id/relatorio",
    name: "Relatório do Sorteio",
    component: () => import("../views/sorteio/RaffleReport.vue"),
    props: true,
    meta: { requiresAuth: true }
  },
  {
    path: "/sorteios/:id/painel-sorteio",
    name: "Painel Sorteio",
    component: () => import("../views/sorteio/PainelSorteio.vue"),
    props: true,
    meta: { requiresAuth: true }
  },
  {
    path: "/logout",
    name: "Logout",
    beforeEnter: (to, from, next) => {
      const store = require("@/store").default;
      store.commit("clearAuth");
      next("/signin");
    },
  }

];

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  routes,
  linkActiveClass: "active",
});

router.beforeEach((to, from, next) => {
  const isAuth = isAuthenticated();
  const requiresAuth = to.meta.requiresAuth !== false;

  if (requiresAuth && !isAuth) {
    next("/signin");
  } else if (to.path === "/signin" && isAuth) {
    next("/dashboard");
  } else if (to.meta.adminOnly && store.state.auth?.user?.role !== "admin") {
    next("/dashboard");
  } else {
    next();
  }
});

export default router;
