import router from '../../src/router';
import WeatherPage from '../../src/pages/WeatherPage.vue';
import AboutPage from '../../src/pages/AboutPage.vue';

describe('Client router', () => {
    it('defines Weather and About routes', () => {
        const routes = router.getRoutes();
        const weatherRoute = routes.find((r) => r.path === '/');
        const aboutRoute = routes.find((r) => r.path === '/about');

        expect(weatherRoute).toBeDefined();
        expect(weatherRoute.name).toBe('Weather');
        expect(weatherRoute.components.default).toBe(WeatherPage);

        expect(aboutRoute).toBeDefined();
        expect(aboutRoute.name).toBe('About');
        expect(aboutRoute.components.default).toBe(AboutPage);
    });
});
