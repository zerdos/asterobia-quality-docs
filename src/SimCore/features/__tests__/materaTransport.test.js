import { describe, it, expect, beforeEach } from 'vitest';
import { MateraTransportModule, MATERA_TRANSPORT_ID, MATERA_TRANSPORT_LANE, TransportState } from '../modules/MATERA_TRANSPORT.js';
import { PileManager } from '../../economy/PileManager.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

function makeUnit(x, y, z) {
    return {
        id: 'transport-1',
        position: { x, y, z },
        speed: 10,
        waterSlowdownFactor: 1.0
    };
}

const BASE_POS = { x: 100, y: 0, z: 0 };

describe('MATERA_TRANSPORT metadata', () => {
    it('exports correct ID and lane', () => {
        expect(MATERA_TRANSPORT_ID).toBe('MATERA_TRANSPORT');
        expect(MATERA_TRANSPORT_LANE).toBe('TOOL');
    });

    it('exports TransportState constants', () => {
        expect(TransportState.IDLE).toBe('IDLE');
        expect(TransportState.COLLECTING).toBe('COLLECTING');
        expect(TransportState.DELIVERING).toBe('DELIVERING');
    });
});

describe('MateraTransportModule', () => {
    let mod;
    let piles;

    beforeEach(() => {
        mod = new MateraTransportModule({ cargoCapacity: 50 });
        piles = new PileManager();
    });

    describe('initial state', () => {
        it('starts IDLE with no cargo', () => {
            expect(mod.getState()).toBe('IDLE');
            expect(mod.cargo).toBe(0);
            expect(mod.cargoCapacity).toBe(50);
        });
    });

    describe('IDLE state', () => {
        it('does nothing when idle', () => {
            const unit = makeUnit(0, 0, 0);
            const result = mod.tick(unit, piles, BASE_POS);

            expect(result.state).toBe('IDLE');
            expect(result.collected).toBe(0);
            expect(result.delivered).toBe(0);
        });
    });

    describe('COLLECTING', () => {
        it('collects from nearby pile', () => {
            piles.createPile({ id: 'p1', position: { x: 2, y: 0, z: 0 }, amount: 30, maxAmount: 100 });
            const unit = makeUnit(0, 0, 0);

            mod.startCollecting();
            const result = mod.tick(unit, piles, BASE_POS, { collectRange: 5 });

            expect(result.collected).toBe(30);
            expect(mod.cargo).toBe(30);
            expect(piles.getPile('p1').amount).toBe(0);
        });

        it('collects up to cargo capacity', () => {
            piles.createPile({ id: 'p1', position: { x: 2, y: 0, z: 0 }, amount: 200, maxAmount: 200 });
            const unit = makeUnit(0, 0, 0);

            mod.startCollecting();
            const result = mod.tick(unit, piles, BASE_POS, { collectRange: 5 });

            expect(result.collected).toBe(50); // cargoCapacity = 50
            expect(mod.cargo).toBe(50);
            expect(piles.getPile('p1').amount).toBe(150);
        });

        it('switches to DELIVERING when full', () => {
            piles.createPile({ id: 'p1', position: { x: 2, y: 0, z: 0 }, amount: 200, maxAmount: 200 });
            const unit = makeUnit(0, 0, 0);

            mod.startCollecting();
            mod.tick(unit, piles, BASE_POS, { collectRange: 5 });

            expect(mod.getState()).toBe('DELIVERING');
        });

        it('does nothing when no piles in range', () => {
            piles.createPile({ id: 'p1', position: { x: 100, y: 0, z: 0 }, amount: 50 });
            const unit = makeUnit(0, 0, 0);

            mod.startCollecting();
            const result = mod.tick(unit, piles, BASE_POS, { collectRange: 5 });

            expect(result.collected).toBe(0);
            expect(mod.cargo).toBe(0);
        });

        it('skips empty piles', () => {
            piles.createPile({ id: 'p1', position: { x: 2, y: 0, z: 0 }, amount: 0 });
            const unit = makeUnit(0, 0, 0);

            mod.startCollecting();
            const result = mod.tick(unit, piles, BASE_POS, { collectRange: 5 });

            expect(result.collected).toBe(0);
        });
    });

    describe('DELIVERING', () => {
        it('delivers cargo when at base', () => {
            const unit = makeUnit(100, 0, 0); // at base position
            mod.cargo = 40;
            mod.state = TransportState.DELIVERING;

            const result = mod.tick(unit, piles, BASE_POS, { deliverRange: 5 });

            expect(result.delivered).toBe(40);
            expect(mod.cargo).toBe(0);
            expect(mod.totalDelivered).toBe(40);
        });

        it('switches to COLLECTING after delivery', () => {
            const unit = makeUnit(100, 0, 0);
            mod.cargo = 40;
            mod.state = TransportState.DELIVERING;

            mod.tick(unit, piles, BASE_POS, { deliverRange: 5 });

            expect(mod.getState()).toBe('COLLECTING');
        });

        it('does not deliver when not at base', () => {
            const unit = makeUnit(0, 0, 0); // far from base
            mod.cargo = 40;
            mod.state = TransportState.DELIVERING;

            const result = mod.tick(unit, piles, BASE_POS, { deliverRange: 5 });

            expect(result.delivered).toBe(0);
            expect(mod.cargo).toBe(40);
            expect(mod.getState()).toBe('DELIVERING');
        });
    });

    describe('speed penalty', () => {
        it('applies 50% speed penalty when carrying cargo', () => {
            const unit = makeUnit(0, 0, 0);
            mod.cargo = 10;
            mod.state = TransportState.COLLECTING;

            mod.tick(unit, piles, BASE_POS);

            expect(unit.waterSlowdownFactor).toBe(0.5);
        });

        it('removes penalty when cargo is empty', () => {
            const unit = makeUnit(0, 0, 0);
            unit.waterSlowdownFactor = 0.5;
            mod.cargo = 0;
            mod.state = TransportState.COLLECTING;

            mod.tick(unit, piles, BASE_POS);

            expect(unit.waterSlowdownFactor).toBe(1.0);
        });

        it('removes penalty after delivery', () => {
            const unit = makeUnit(100, 0, 0);
            mod.cargo = 40;
            mod.state = TransportState.DELIVERING;

            mod.tick(unit, piles, BASE_POS, { deliverRange: 5 });

            expect(unit.waterSlowdownFactor).toBe(1.0);
        });
    });

    describe('full cycle: collect → deliver → collect', () => {
        it('completes a full transport cycle', () => {
            piles.createPile({ id: 'p1', position: { x: 2, y: 0, z: 0 }, amount: 50 });

            // Phase 1: Collect at pile location
            const unit = makeUnit(0, 0, 0);
            mod.startCollecting();
            mod.tick(unit, piles, BASE_POS, { collectRange: 5 });

            expect(mod.cargo).toBe(50);
            expect(mod.getState()).toBe('DELIVERING');
            expect(unit.waterSlowdownFactor).toBe(0.5);

            // Phase 2: Move to base and deliver
            unit.position.x = 100;
            mod.tick(unit, piles, BASE_POS, { deliverRange: 5 });

            expect(mod.cargo).toBe(0);
            expect(mod.getState()).toBe('COLLECTING');
            expect(mod.totalDelivered).toBe(50);
            expect(unit.waterSlowdownFactor).toBe(1.0);
        });
    });

    describe('startDelivering', () => {
        it('switches to DELIVERING when carrying cargo', () => {
            mod.cargo = 10;
            mod.startDelivering();
            expect(mod.getState()).toBe('DELIVERING');
        });

        it('stays in current state when no cargo', () => {
            mod.cargo = 0;
            mod.state = TransportState.IDLE;
            mod.startDelivering();
            expect(mod.getState()).toBe('IDLE');
        });
    });

    describe('reset', () => {
        it('resets all state', () => {
            mod.state = TransportState.DELIVERING;
            mod.cargo = 30;
            mod.totalDelivered = 100;

            mod.reset();

            expect(mod.getState()).toBe('IDLE');
            expect(mod.cargo).toBe(0);
            expect(mod.totalDelivered).toBe(0);
        });
    });
});
