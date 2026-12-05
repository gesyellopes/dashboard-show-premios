FROM node:20-alpine AS build
WORKDIR /app

# Limite de heap do Node para o build do Vue CLI/webpack
ENV NODE_OPTIONS=--max-old-space-size=3072

# Variáveis de build (configurar como "build variable" no Coolify).
# O .env é excluído pelo .dockerignore, então a API URL vem daqui.
ARG VUE_APP_API_BASE_URL
ARG VUE_APP_TICKET_VALUE
ENV VUE_APP_API_BASE_URL=$VUE_APP_API_BASE_URL
ENV VUE_APP_TICKET_VALUE=$VUE_APP_TICKET_VALUE

# O projeto usa pnpm (pnpm-lock.yaml, lockfileVersion 9.0 => pnpm 10)
RUN npm install -g pnpm@10

# Instala dependências a partir do lockfile, com cache do store entre builds
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .
RUN pnpm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
