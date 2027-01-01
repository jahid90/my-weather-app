const fs = require('fs');
const path = require('path');

const dockerfile = fs.readFileSync(path.join(__dirname, '..', '..', 'Dockerfile'), 'utf8');
const dockerignore = fs.readFileSync(path.join(__dirname, '..', '..', '.dockerignore'), 'utf8');
const compose = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docker-compose.yaml'), 'utf8');

describe('Client Dockerfile and container config', () => {
    const stages = dockerfile.split(/(?=^FROM )/m).filter((s) => s.startsWith('FROM '));
    const builderStage = stages[0];
    const finalStage = stages[stages.length - 1];

    it('removes private registry prefixes and node:16', () => {
        expect(dockerfile).not.toContain('registry.jahiduls.mint/');
        expect(dockerfile).not.toContain('node:16');
    });

    it('builds the SPA with node:22-alpine, pnpm@7, .npmrc, and frozen lockfile', () => {
        expect(stages).toHaveLength(2);
        expect(builderStage).toMatch(/^FROM docker\.io\/library\/node:22-alpine AS builder$/m);
        expect(builderStage).toMatch(/^RUN npm i -g pnpm@7$/m);
        expect(builderStage).toMatch(/^COPY package\.json pnpm-lock\.yaml \.npmrc \.\/$/m);
        expect(builderStage).toMatch(/^RUN pnpm install --frozen-lockfile$/m);
        expect(builderStage).toMatch(/^RUN pnpm run build$/m);
    });

    it('serves built assets with unprivileged nginx non-root user on port 8080', () => {
        expect(finalStage).toMatch(/^FROM docker\.io\/nginxinc\/nginx-unprivileged:alpine$/m);
        expect(finalStage).toMatch(/^COPY --from=builder \/assets\/dist\/ \/usr\/share\/nginx\/html\/$/m);
        expect(finalStage).toMatch(/^USER 101$/m);
        expect(finalStage).toMatch(/^EXPOSE 8080$/m);
        expect(finalStage).toMatch(/^CMD \["nginx", "-g", "daemon off;"\]$/m);
    });

    it('excludes build artifacts, tests, git, env, and metadata files in .dockerignore', () => {
        const entries = dockerignore.split('\n').map((line) => line.trim());
        for (const expected of ['node_modules/', 'dist/', 'tests/', '.git', '.env', 'Dockerfile*', '.dockerignore']) {
            expect(entries).toContain(expected);
        }
    });

    it('removes private registry prefix and aligns weather port in docker-compose.yaml', () => {
        expect(compose).not.toContain('registry.jahiduls.mint/');
        expect(compose).toMatch(/^\s+image: weather-app:local$/m);
        expect(compose).toMatch(/^\s+- PORT=8080$/m);
        expect(compose).toMatch(/^\s+- traefik\.http\.services\.weather-app\.loadbalancer\.server\.port=8080$/m);
    });
});
