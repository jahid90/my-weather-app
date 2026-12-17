const supertest = require('supertest');

jest.mock('../src/service/geo');
jest.mock('../src/service/weather');

const geoService = require('../src/service/geo');
const weatherService = require('../src/service/weather');
const server = require('../src/app');

const requestWithSupertest = supertest(server);

describe('Weather service endpoints', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('GET /ping returns OK', async () => {
        const res = await requestWithSupertest.get('/ping');

        expect(res.status).toEqual(200);
        expect(res.text).toBe('"OK"');
    });

    it('GET / renders the index page', async () => {
        const res = await requestWithSupertest.get('/');

        expect(res.status).toEqual(200);
        expect(res.text).toContain('Weather');
    });

    it('GET /about renders the about page', async () => {
        const res = await requestWithSupertest.get('/about');

        expect(res.status).toEqual(200);
        expect(res.text).toContain('About');
    });

    it('GET /weather without location returns an error', async () => {
        const res = await requestWithSupertest.get('/weather');

        expect(res.status).toEqual(200);
        expect(res.body).toEqual({
            error: 'Required query param: [location] missing.',
        });
    });

    it('GET /weather returns weather data for a valid location', async () => {
        geoService.get.mockResolvedValue({
            data: {
                providedLocation: { location: 'Boston' },
                locations: [
                    {
                        adminArea1: 'US',
                        latLng: { lat: 42.3601, lng: -71.0589 },
                    },
                ],
            },
        });
        weatherService.get.mockResolvedValue({
            data: {
                currently: {
                    summary: 'Clear',
                    temperature: 20,
                },
            },
        });

        const res = await requestWithSupertest.get('/weather?location=Boston');

        expect(res.status).toEqual(200);
        expect(geoService.get).toHaveBeenCalledWith('Boston');
        expect(weatherService.get).toHaveBeenCalledWith(42.3601, -71.0589);
        expect(res.body).toEqual({
            data: {
                query: 'Boston',
                country: 'US',
                coordinates: {
                    latitude: 42.3601,
                    longitude: -71.0589,
                },
                weather: {
                    summary: 'Clear',
                    temperature: 20,
                },
            },
        });
    });

    it('GET /weather handles geoService errors', async () => {
        geoService.get.mockResolvedValue({ error: new Error('Geo failed') });

        const res = await requestWithSupertest.get('/weather?location=Unknown');

        expect(res.status).toEqual(200);
        expect(res.body).toHaveProperty('error');
        expect(weatherService.get).not.toHaveBeenCalled();
    });

    it('GET /weather handles weatherService errors', async () => {
        geoService.get.mockResolvedValue({
            data: {
                providedLocation: { location: 'Boston' },
                locations: [
                    {
                        adminArea1: 'US',
                        latLng: { lat: 42.3601, lng: -71.0589 },
                    },
                ],
            },
        });
        weatherService.get.mockResolvedValue({ error: new Error('Weather failed') });

        const res = await requestWithSupertest.get('/weather?location=Boston');

        expect(res.status).toEqual(200);
        expect(res.body).toHaveProperty('error');
    });

    it('GET /weather handles unexpected exceptions', async () => {
        geoService.get.mockRejectedValue(new Error('Network down'));

        const res = await requestWithSupertest.get('/weather?location=Boston');

        expect(res.status).toEqual(200);
        expect(res.body).toHaveProperty('error');
    });
});
