# Install production dependencies
FROM docker.io/library/node:22-alpine AS deps

RUN npm i -g pnpm@7

WORKDIR /usr/src/app

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile

# Production runtime
FROM docker.io/library/node:22-alpine

WORKDIR /usr/src/app

ENV NODE_ENV=production

COPY --from=deps /usr/src/app/node_modules ./node_modules
COPY package.json ./
COPY bin ./bin
COPY public ./public
COPY src ./src

USER node

EXPOSE 3000

CMD ["node", "bin/start-server.js"]
