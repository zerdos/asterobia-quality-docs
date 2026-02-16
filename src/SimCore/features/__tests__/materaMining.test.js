import { describe, it, expect, beforeEach } from 'vitest';
import { MateraMiningModule, MATERA_MINING_ID, MATERA_MINING_LANE } from '../modules/MATERA_MINING.js';
import { DepositRegistry } from '../../economy/DepositRegistry.js';
import { PileManager } from '../../economy/PileManager.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

function makeUnit(x, y, z, speed = 0) {
    return {
        id: 'miner-1',
        position: { x, y, z },
        currentSpeed: speed
    };
}

describe('MATERA_MINING metadata', () => {
    it('exports correct ID and lane', () => {
        expect(MATERA_MINING_ID).toBe('MATERA_MINING');
        expect(MATERA_MINING_LANE).toBe('TOOL');
    });
});

describe('MateraMiningModule', () => {
    let mod;
    let deposits;
    let piles;

    beforeEach(() => {
        mod = new MateraMiningModule();
        deposits = new DepositRegistry();
        piles = new PileManager();
    });

    describe('stationary requirement', () => {
        it('does not mine when unit is moving', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0, 5); // moving at speed 5

            const result = mod.tick(unit, deposits, piles, 10);

            expect(result.extracted).toBe(0);
            expect(piles.size).toBe(0);
        });

        it('mines when unit is stationary', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 2, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0, 0);

            const result = mod.tick(unit, deposits, piles, 10);

            expect(result.extracted).toBe(10);
            expect(result.depositId).toBe('d1');
        });
    });

    describe('deposit extraction', () => {
        it('extracts miningRate per tick', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0);

            mod.tick(unit, deposits, piles, 15);

            expect(deposits.getDeposit('d1').amount).toBe(85);
        });

        it('extracts what remains when deposit is nearly empty', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 3 });
            const unit = makeUnit(0, 0, 0);

            const result = mod.tick(unit, deposits, piles, 10);

            expect(result.extracted).toBe(3);
            expect(deposits.getDeposit('d1').amount).toBe(0);
        });

        it('returns 0 when deposit is exhausted', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 0 });
            const unit = makeUnit(0, 0, 0);

            const result = mod.tick(unit, deposits, piles, 10);

            expect(result.extracted).toBe(0);
        });

        it('returns 0 when no deposits in range', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 100, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0);

            const result = mod.tick(unit, deposits, piles, 10, { miningRange: 5 });

            expect(result.extracted).toBe(0);
        });
    });

    describe('pile creation', () => {
        it('creates a pile at unit position on first extraction', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 2, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0);

            const result = mod.tick(unit, deposits, piles, 10);

            expect(piles.size).toBe(1);
            expect(result.pileId).not.toBeNull();
            const pile = piles.getPile(result.pileId);
            expect(pile.amount).toBe(10);
            expect(pile.position).toEqual({ x: 0, y: 0, z: 0 });
        });

        it('adds to existing pile on subsequent ticks', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 2, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0);

            const r1 = mod.tick(unit, deposits, piles, 10);
            const r2 = mod.tick(unit, deposits, piles, 10);

            expect(piles.size).toBe(1);
            expect(r1.pileId).toBe(r2.pileId);
            expect(piles.getPile(r1.pileId).amount).toBe(20);
        });

        it('creates new pile if old one was removed', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 2, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0);

            const r1 = mod.tick(unit, deposits, piles, 10);
            piles.removePile(r1.pileId);

            const r2 = mod.tick(unit, deposits, piles, 10);

            expect(r2.pileId).not.toBe(r1.pileId);
            expect(piles.size).toBe(1);
        });
    });

    describe('totalExtracted tracking', () => {
        it('accumulates across ticks', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0);

            mod.tick(unit, deposits, piles, 10);
            mod.tick(unit, deposits, piles, 15);
            mod.tick(unit, deposits, piles, 5);

            expect(mod.totalExtracted).toBe(30);
        });
    });

    describe('reset', () => {
        it('clears all module state', () => {
            deposits.addDeposit({ id: 'd1', position: { x: 0, y: 0, z: 0 }, amount: 100 });
            const unit = makeUnit(0, 0, 0);
            mod.tick(unit, deposits, piles, 10);

            mod.reset();

            expect(mod.targetDepositId).toBeNull();
            expect(mod.outputPileId).toBeNull();
            expect(mod.totalExtracted).toBe(0);
        });
    });
});
