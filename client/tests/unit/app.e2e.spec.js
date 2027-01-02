import http from 'http';
import { mount, flushPromises } from '@vue/test-utils';
import axios from 'axios';
import App from '../../src/App.vue';
import router from '../../src/router';

const fixtures = {
    Boston: { status: 200, body: { data: { query: 'Boston', country: 'US', weather: { temperature: 20, summary: 'Clear', icon: 'clear-day' } } } },
    Seattle: { status: 200, body: { data: { query: 'Seattle', country: 'US', weather: { temperature: 14, summary: 'Partly Cloudy', icon: 'partly-cloudy-day' } } } },
    Nowhere: { status: 200, body: { error: 'Location not found' } },
    Crash: { status: 500, body: { error: 'Internal Server Error' } },
};

const waitFor = async (check, timeoutMs = 5000) => {
    const deadline = Date.now() + timeoutMs;
    let lastError;
    while (Date.now() < deadline) {
        await flushPromises();
        try {
            check();
            return;
        } catch (err) {
            lastError = err;
            await new Promise((resolve) => setTimeout(resolve, 15));
        }
    }
    throw lastError;
};

describe('Weather client hermetic SPA E2E', () => {
    let server; let requests; let originalEnv; let originalAdapter; let consoleErrorSpy; let wrapper;

    beforeAll(async () => {
        originalEnv = window.env;
        originalAdapter = axios.defaults.adapter;
        axios.defaults.adapter = 'http';
        requests = [];
        server = http.createServer((req, res) => {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Content-Type', 'application/json');
            if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
            const url = new URL(req.url, 'http://127.0.0.1');
            const location = url.searchParams.get('location');
            requests.push({ path: url.pathname, location });
            const entry = fixtures[location] || { status: 404, body: { error: 'Unknown location' } };
            res.writeHead(entry.status).end(JSON.stringify(entry.body));
        });
        await new Promise((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolve);
        });
        window.env = { SERVICE_ENDPOINT: `http://127.0.0.1:${server.address().port}/weather` };
    });

    beforeEach(async () => {
        requests.length = 0;
        consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        await router.push('/');
        await router.isReady();
    });

    afterEach(() => {
        if (wrapper) { wrapper.unmount(); wrapper = undefined; }
        consoleErrorSpy.mockRestore();
    });

    afterAll(async () => {
        axios.defaults.adapter = originalAdapter;
        if (originalEnv === undefined) delete window.env; else window.env = originalEnv;
        await new Promise((resolve) => (server ? server.close(() => resolve()) : resolve()));
    });

    const mountApp = () => { wrapper = mount(App, { global: { plugins: [router] } }); return wrapper; };
    const submitLocation = async (w, loc) => {
        await w.find('input#search-field').setValue(loc);
        await w.find('form').trigger('submit.prevent');
    };

    it('runs stateful multi-step queries over loopback HTTP without mocks', async () => {
        const w = mountApp();
        expect(w.text()).toContain('WeatherApp');
        await submitLocation(w, 'Boston');
        await waitFor(() => {
            expect(w.text()).toContain('Boston');
            expect(w.text()).toContain('US');
            expect(w.text()).toContain('20');
            expect(w.text()).toContain('Clear');
            expect(w.find('.icon i').classes()).toContain('wi-day-sunny');
        });
        expect(w.find('input#search-field').element.value).toBe('');
        await submitLocation(w, 'Seattle');
        await waitFor(() => {
            expect(w.text()).toContain('Seattle');
            expect(w.text()).toContain('14');
            expect(w.text()).toContain('Partly Cloudy');
            expect(w.find('.icon i').classes()).toContain('wi-day-cloudy');
        });
        expect(requests).toEqual([{ path: '/weather', location: 'Boston' }, { path: '/weather', location: 'Seattle' }]);
    });

    it('routes between / and /about without leaking EventBus listeners', async () => {
        const w = mountApp();
        await router.push('/about');
        await flushPromises();
        expect(w.text()).toContain('This is the about page.');
        await router.push('/');
        await flushPromises();
        await submitLocation(w, 'Boston');
        await waitFor(() => expect(w.text()).toContain('Boston'));
        expect(requests).toEqual([{ path: '/weather', location: 'Boston' }]);
    });

    it('renders API error payloads and HTTP 500 responses cleanly', async () => {
        const w = mountApp();
        await submitLocation(w, 'Nowhere');
        await waitFor(() => {
            expect(w.text()).toContain('An error occurred while fetching the data.');
            expect(w.text()).toContain('Location not found');
        });
        await submitLocation(w, 'Crash');
        await waitFor(() => {
            expect(w.text()).toContain('An error occurred while fetching the data.');
            expect(w.find('.error').text()).toContain('500');
        });
    });
});
