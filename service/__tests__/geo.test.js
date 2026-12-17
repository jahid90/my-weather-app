jest.mock('axios');

describe('Geo service', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        jest.resetModules();
        jest.clearAllMocks();
        process.env = {
            ...originalEnv,
            MAP_QUEST_BASE_URL: 'https://geo.example.com/address',
            MAP_QUEST_API_KEY: 'test-geo-key',
        };
    });

    afterAll(() => {
        process.env = originalEnv;
    });

    it('returns the first matching geo result', async () => {
        const axios = require('axios');
        const expectedResult = {
            providedLocation: { location: 'Seattle' },
            locations: [{ adminArea1: 'US', latLng: { lat: 47.6062, lng: -122.3321 } }],
        };
        axios.get.mockResolvedValue({ data: { results: [expectedResult] } });

        const geoService = require('../src/service/geo');
        const result = await geoService.get('Seattle');

        expect(axios.get).toHaveBeenCalledWith('https://geo.example.com/address', {
            params: {
                key: 'test-geo-key',
                location: 'Seattle',
            },
        });
        expect(result).toEqual({ data: expectedResult });
    });

    it('returns an error object when the geo request fails', async () => {
        const axios = require('axios');
        const networkError = new Error('Geo timeout');
        axios.get.mockRejectedValue(networkError);

        const geoService = require('../src/service/geo');
        const result = await geoService.get('Seattle');

        expect(result).toEqual({ error: networkError });
    });
});
