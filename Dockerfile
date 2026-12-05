FROM node:20-alpine AS build
WORKDIR /app

# Variáveis de build (configurar como "build variable" no Coolify).
# O .env é excluído pelo .dockerignore, então a API URL vem daqui.
ARG VUE_APP_API_BASE_URL
ARG VUE_APP_TICKET_VALUE
ENV VUE_APP_API_BASE_URL=$VUE_APP_API_BASE_URL
ENV VUE_APP_TICKET_VALUE=$VUE_APP_TICKET_VALUE

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
