const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const serviceDir = path.join(__dirname, '..');
const startServerPath = path.join(serviceDir, 'bin', 'start-server.js');
const startServer = (handler) => new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
});
const closeServer = (s) => new Promise((resolve) => (s ? s.close(() => resolve()) : resolve()));
const httpGet = (url) => new Promise((resolve, reject) => {
    http.get(url, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject);
});
const waitForPort = (child, timeoutMs = 10000) => new Promise((resolve, reject) => {
    let out = ''; let err = '';
    const timer = setTimeout(() => reject(new Error(`Start timeout. stdout=${out} stderr=${err}`)), timeoutMs);
    timer.unref();
    const done = (fn, val) => { clearTimeout(timer); fn(val); };
    child.stdout.on('data', (c) => {
        out += c.toString('utf8');
        const m = /Server listening on port (\d+)\./.exec(out);
        if (m) done(resolve, Number(m[1]));
    });
    child.stderr.on('data', (c) => { err += c.toString('utf8'); });
    child.once('error', (e) => done(reject, e));
    child.once('exit', (code, sig) => done(reject, new Error(`Exited (${code}/${sig}): ${err || out}`)));
});
const stopChild = (child) => new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) return resolve();
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
    timer.unref();
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.kill('SIGTERM');
});

describe('Weather service hermetic E2E', () => {
    let geoSrv; let weatherSrv; let child; let baseUrl;
    const geoCalls = [];
    const weatherCalls = [];

    beforeAll(async () => {
        geoSrv = await startServer((req, res) => {
            const url = new URL(req.url, 'http://127.0.0.1');
            const loc = url.searchParams.get('location');
            geoCalls.push({ path: url.pathname, key: url.searchParams.get('key'), location: loc });
            res.setHeader('Content-Type', 'application/json');
            if (loc === 'FailGeo') return res.writeHead(500).end(JSON.stringify({ message: 'geo down' }));
            if (loc === 'EmptyGeo') return res.writeHead(200).end(JSON.stringify({ results: [] }));
            const latLng = loc === 'FailWeather' ? { lat: 10.5, lng: 20.5 } : { lat: 42.3601, lng: -71.0589 };
            res.writeHead(200).end(JSON.stringify({
                results: [{ providedLocation: { location: loc }, locations: [{ adminArea1: 'US', latLng }] }],
            }));
        });
        weatherSrv = await startServer((req, res) => {
            const url = new URL(req.url, 'http://127.0.0.1');
            weatherCalls.push({ path: url.pathname, units: url.searchParams.get('units') });
            res.setHeader('Content-Type', 'application/json');
            if (url.pathname.endsWith('/10.5,20.5')) {
                return res.writeHead(502).end(JSON.stringify({ message: 'weather down' }));
            }
            res.writeHead(200).end(JSON.stringify({
                currently: { summary: 'Clear', temperature: 20, icon: 'clear-day' },
            }));
        });
        child = spawn(process.execPath, [startServerPath], {
            cwd: serviceDir,
            env: {
                PATH: process.env.PATH,
                NODE_ENV: 'production',
                PORT: '0',
                MAP_QUEST_BASE_URL: `http://127.0.0.1:${geoSrv.port}/geocoding/v1/address`,
                MAP_QUEST_API_KEY: 'test-mq-key',
                DARKSKY_BASE_URL: `http://127.0.0.1:${weatherSrv.port}/forecast`,
                DARKSKY_API_KEY: 'test-ds-key',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        baseUrl = `http://127.0.0.1:${await waitForPort(child)}`;
    });

    beforeEach(() => { geoCalls.length = 0; weatherCalls.length = 0; });
    afterAll(async () => {
        await stopChild(child);
        await Promise.all([closeServer(geoSrv && geoSrv.server), closeServer(weatherSrv && weatherSrv.server)]);
    });

    it('serves ping, rendered views with partials, and static assets over HTTP', async () => {
        const ping = await httpGet(`${baseUrl}/ping`);
        expect(ping.status).toBe(200);
        expect(ping.headers['access-control-allow-origin']).toBe('*');
        expect(ping.body).toBe('"OK"');
        const index = await httpGet(`${baseUrl}/`);
        expect(index.status).toBe(200);
        expect(index.body).toContain('Weather');
        expect(index.body).toContain('/weather');
        expect(index.body).toContain('/about');
        expect(index.body).toContain('Created by Jahidul');
        const about = await httpGet(`${baseUrl}/about`);
        expect(about.status).toBe(200);
        expect(about.body).toContain('About');
        expect(about.body).toContain('Created by Jahidul');
        const css = await httpGet(`${baseUrl}/css/style.css`);
        expect(css.status).toBe(200);
        expect(css.body).toContain('font-family');
        const js = await httpGet(`${baseUrl}/js/app.js`);
        expect(js.status).toBe(200);
        expect(js.body).toContain('JS is loaded.');
    });

    it('proxies /weather through real axios clients to loopback upstreams', async () => {
        const res = await httpGet(`${baseUrl}/weather?location=Boston`);
        expect(res.status).toBe(200);
        expect(JSON.parse(res.body)).toEqual({
            data: {
                query: 'Boston',
                country: 'US',
                coordinates: { latitude: 42.3601, longitude: -71.0589 },
                weather: { summary: 'Clear', temperature: 20, icon: 'clear-day' },
            },
        });
        expect(geoCalls).toEqual([{ path: '/geocoding/v1/address', key: 'test-mq-key', location: 'Boston' }]);
        expect(weatherCalls).toEqual([{ path: '/forecast/test-ds-key/42.3601,-71.0589', units: 'si' }]);
    });

    it('handles missing location and upstream failure paths cleanly', async () => {
        const missing = await httpGet(`${baseUrl}/weather`);
        expect(missing.status).toBe(200);
        expect(JSON.parse(missing.body)).toEqual({ error: 'Required query param: [location] missing.' });
        expect(geoCalls).toHaveLength(0);
        expect(weatherCalls).toHaveLength(0);
        for (const loc of ['FailGeo', 'EmptyGeo']) {
            const res = await httpGet(`${baseUrl}/weather?location=${loc}`);
            expect(res.status).toBe(200);
            expect(JSON.parse(res.body)).toHaveProperty('error');
            expect(weatherCalls).toHaveLength(0);
        }
        const failWeather = await httpGet(`${baseUrl}/weather?location=FailWeather`);
        expect(failWeather.status).toBe(200);
        expect(JSON.parse(failWeather.body)).toHaveProperty('error');
        expect(weatherCalls).toEqual([{ path: '/forecast/test-ds-key/10.5,20.5', units: 'si' }]);
    });
});
