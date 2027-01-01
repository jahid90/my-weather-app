const fs = require('fs');
const path = require('path');

const dockerfile = fs.readFileSync(path.join(__dirname, '..', 'Dockerfile'), 'utf8');
const dockerignore = fs.readFileSync(path.join(__dirname, '..', '.dockerignore'), 'utf8');
const compose = fs.readFileSync(path.join(__dirname, '..', '..', 'docker-compose.yaml'), 'utf8');

describe('Service Dockerfile and container config', () => {
    const stages = dockerfile.split(/(?=^FROM )/m).filter((s) => s.startsWith('FROM '));
    const depsStage = stages[0];
    const finalStage = stages[stages.length - 1];

    it('removes private registry prefixes and node:16', () => {
        expect(dockerfile).not.toContain('registry.jahiduls.mint/');
        expect(dockerfile).not.toContain('node:16');
    });

    it('uses a two-stage node:22-alpine build', () => {
        expect(stages).toHaveLength(2);
        expect(depsStage).toMatch(/^FROM docker\.io\/library\/node:22-alpine AS deps$/m);
        expect(finalStage).toMatch(/^FROM docker\.io\/library\/node:22-alpine$/m);
    });

    it('installs production dependencies with pinned pnpm@7 and frozen lockfile in deps stage', () => {
        expect(depsStage).toMatch(/^RUN npm i -g pnpm@7$/m);
        expect(depsStage).toMatch(/^COPY package\.json pnpm-lock\.yaml \.\/$/m);
        expect(depsStage).toMatch(/^RUN pnpm install --prod --frozen-lockfile$/m);
    });

    it('configures hardened non-root runtime stage without pnpm', () => {
        expect(finalStage).toMatch(/^ENV NODE_ENV=production$/m);
        expect(finalStage).toMatch(/^COPY --from=deps \/usr\/src\/app\/node_modules \.\/node_modules$/m);
        expect(finalStage).toMatch(/^COPY package\.json \.\/$/m);
        expect(finalStage).toMatch(/^COPY bin \.\/bin$/m);
        expect(finalStage).toMatch(/^COPY public \.\/public$/m);
        expect(finalStage).toMatch(/^COPY src \.\/src$/m);
        expect(finalStage).toMatch(/^USER node$/m);
        expect(finalStage).toMatch(/^EXPOSE 3000$/m);
        expect(finalStage).toMatch(/^CMD \["node", "bin\/start-server\.js"\]$/m);
        expect(finalStage).not.toContain('pnpm');
    });

    it('excludes dev, test, git, env, and metadata files in .dockerignore', () => {
        const entries = dockerignore.split('\n').map((line) => line.trim());
        for (const expected of ['node_modules/', '__tests__/', '.git', '.env', 'Dockerfile', '.dockerignore']) {
            expect(entries).toContain(expected);
        }
    });

    it('removes private registry prefix and aligns weather-service port in docker-compose.yaml', () => {
        expect(compose).not.toContain('registry.jahiduls.mint/');
        expect(compose).toMatch(/^\s+image: weather-service:local$/m);
        expect(compose).toMatch(/^\s+- PORT=3000$/m);
        expect(compose).toMatch(/^\s+- traefik\.http\.services\.weather-service\.loadbalancer\.server\.port=3000$/m);
    });
});
