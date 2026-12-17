jest.mock('axios');

describe('Weather service', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        jest.resetModules();
        jest.clearAllMocks();
        process.env = {
            ...originalEnv,
            DARKSKY_BASE_URL: 'https://weather.example.com/forecast',
            DARKSKY_API_KEY: 'test-weather-key',
        };
    });

    afterAll(() => {
        process.env = originalEnv;
    });

    it('fetches weather forecast using SI units', async () => {
        const axios = require('axios');
        const forecastData = { currently: { summary: 'Cloudy', temperature: 15 } };
        axios.get.mockResolvedValue({ data: forecastData });

        const weatherService = require('../src/service/weather');
        const result = await weatherService.get(47.6062, -122.3321);

        expect(axios.get).toHaveBeenCalledWith(
            'https://weather.example.com/forecast/test-weather-key/47.6062,-122.3321',
            {
                params: {
                    units: 'si',
                },
            }
        );
        expect(result).toEqual({ data: forecastData });
    });

    it('returns an error object when the weather request fails', async () => {
        const axios = require('axios');
        const apiError = new Error('Weather API unavailable');
        axios.get.mockRejectedValue(apiError);

        const weatherService = require('../src/service/weather');
        const result = await weatherService.get(47.6062, -122.3321);

        expect(result).toEqual({ error: apiError });
    });
});
