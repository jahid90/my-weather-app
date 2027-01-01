# Build stage
FROM docker.io/library/node:26-alpine AS builder

RUN npm i -g pnpm@7

WORKDIR /assets

COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . ./
RUN pnpm run build

# Production server
FROM docker.io/nginxinc/nginx-unprivileged:alpine

COPY --from=builder /assets/dist/ /usr/share/nginx/html/

USER 101

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
