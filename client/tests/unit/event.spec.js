import EventBus from '../../src/utils/Event';

describe('EventBus', () => {
    it('registers, emits, and unregisters event handlers', () => {
        const handlerA = jest.fn();
        const handlerB = jest.fn();

        EventBus.on('test:event', handlerA);
        EventBus.on('test:event', handlerB);
        EventBus.emit('test:event', { location: 'Seattle' });

        expect(handlerA).toHaveBeenCalledWith({ location: 'Seattle' });
        expect(handlerB).toHaveBeenCalledWith({ location: 'Seattle' });

        EventBus.off('test:event', handlerA);
        EventBus.emit('test:event', { location: 'Portland' });

        expect(handlerA).toHaveBeenCalledTimes(1);
        expect(handlerB).toHaveBeenCalledTimes(2);

        EventBus.off('test:event', handlerB);
    });

    it('ignores off() calls for unregistered events', () => {
        expect(() => EventBus.off('nonexistent:event', jest.fn())).not.toThrow();
    });
});
