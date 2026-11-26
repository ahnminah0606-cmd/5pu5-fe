FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_PRICE_DATA_MODE=api
ARG VITE_PRICE_API_BASE_URL=/api/v1/prices
ARG VITE_AGENT_MODE=api
ARG VITE_AGENT_ENDPOINT=/api/v1/chat/stream
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 8080
