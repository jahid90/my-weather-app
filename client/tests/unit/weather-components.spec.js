import { mount, flushPromises } from '@vue/test-utils';
import axios from 'axios';

import WeatherFormComponent from '../../src/components/WeatherFormComponent.vue';
import WeatherDetailsComponent from '../../src/components/WeatherDetailsComponent.vue';
import WeatherPage from '../../src/pages/WeatherPage.vue';
import EventBus from '../../src/utils/Event';

jest.mock('axios');

describe('WeatherFormComponent', () => {
    it('ignores empty submissions and emits weather:location:change on valid submit', async () => {
        const emitSpy = jest.spyOn(EventBus, 'emit').mockImplementation(() => {});
        const wrapper = mount(WeatherFormComponent);

        await wrapper.find('form').trigger('submit.prevent');
        expect(emitSpy).not.toHaveBeenCalled();

        await wrapper.find('input#search-field').setValue('Boston');
        await wrapper.find('form').trigger('submit.prevent');

        expect(emitSpy).toHaveBeenCalledWith('weather:location:change', { location: 'Boston' });
        expect(wrapper.find('input#search-field').element.value).toBe('');
        emitSpy.mockRestore();
    });
});

describe('WeatherDetailsComponent', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('renders weather data and computes weatherIcon on successful fetch', async () => {
        axios.get.mockResolvedValue({
            data: {
                data: {
                    query: 'Seattle',
                    country: 'US',
                    weather: {
                        temperature: 14,
                        summary: 'Partly Cloudy',
                        icon: 'partly-cloudy-day',
                    },
                },
            },
        });

        const wrapper = mount(WeatherDetailsComponent);
        expect(wrapper.vm.weatherIcon).toBe('wi wi-na');

        EventBus.emit('weather:location:change', { location: 'Seattle' });
        await flushPromises();

        expect(axios.get).toHaveBeenCalledWith('http://localhost:3000/weather', {
            params: { location: 'Seattle' },
        });
        expect(wrapper.text()).toContain('Seattle');
        expect(wrapper.text()).toContain('14');
        expect(wrapper.text()).toContain('Partly Cloudy');
        expect(wrapper.find('.icon i').classes()).toContain('wi-day-cloudy');
        wrapper.unmount();
    });

    it('renders API error payload and network errors cleanly', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = mount(WeatherDetailsComponent);

        axios.get.mockResolvedValueOnce({ data: { error: 'Location not found' } });
        EventBus.emit('weather:location:change', { location: 'Nowhere' });
        await flushPromises();
        expect(wrapper.find('p.error').text()).toBe('Location not found');

        axios.get.mockRejectedValueOnce(new Error('Network down'));
        EventBus.emit('weather:location:change', { location: 'Seattle' });
        await flushPromises();
        expect(wrapper.find('p.error').text()).toContain('Network down');

        wrapper.unmount();
        errorSpy.mockRestore();
    });

    it('uses window.env.SERVICE_ENDPOINT when configured', async () => {
        const previousEnv = window.env;
        let wrapper;
        try {
            window.env = { SERVICE_ENDPOINT: 'https://weather.example.com/api/weather' };
            axios.get.mockResolvedValueOnce({
                data: {
                    data: {
                        query: 'Denver',
                        country: 'US',
                        weather: {
                            temperature: 10,
                            summary: 'Windy',
                            icon: 'wind',
                        },
                    },
                },
            });

            wrapper = mount(WeatherDetailsComponent);
            EventBus.emit('weather:location:change', { location: 'Denver' });
            await flushPromises();

            expect(axios.get).toHaveBeenCalledWith('https://weather.example.com/api/weather', {
                params: { location: 'Denver' },
            });
            expect(wrapper.text()).toContain('Denver');
            expect(wrapper.find('.icon i').classes()).toContain('wi-day-windy');
        } finally {
            if (wrapper) {
                wrapper.unmount();
            }
            if (previousEnv === undefined) {
                delete window.env;
            } else {
                window.env = previousEnv;
            }
        }
    });
});

describe('WeatherPage integration', () => {
    it('wires WeatherFormComponent submission to WeatherDetailsComponent fetch', async () => {
        axios.get.mockResolvedValueOnce({
            data: {
                data: {
                    query: 'Austin',
                    country: 'US',
                    weather: { temperature: 25, summary: 'Clear', icon: 'clear-day' },
                },
            },
        });

        const wrapper = mount(WeatherPage);
        await wrapper.find('input#search-field').setValue('Austin');
        await wrapper.find('form').trigger('submit.prevent');
        await flushPromises();

        expect(wrapper.text()).toContain('Austin');
        expect(wrapper.text()).toContain('25');
        wrapper.unmount();
    });
});
