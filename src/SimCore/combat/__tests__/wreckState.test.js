import { describe, it, expect, beforeEach } from 'vitest';
import { transitionToWreck, isWreck } from '../WreckState.js';
import { UnitModel } from '../../domain/UnitModel.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';

beforeEach(() => {
    resetEntityIdCounter();
});

describe('WreckState', () => {
    describe('transitionToWreck', () => {
        it('sets unit to disabled state', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.health = 50;
            unit.speed = 5;
            unit.currentSpeed = 3;
            unit.isFollowingPath = true;
            unit.addCommand({ type: 'MOVE', x: 10 });

            transitionToWreck(unit);

            expect(unit.disabled).toBe(true);
            expect(unit.health).toBe(0);
            expect(unit.speed).toBe(0);
            expect(unit.currentSpeed).toBe(0);
            expect(unit.isFollowingPath).toBe(false);
            expect(unit.commands).toEqual([]);
        });

        it('clears all commands', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.addCommand({ type: 'MOVE' });
            unit.addCommand({ type: 'ATTACK' });
            unit.addCommand({ type: 'PATROL' });

            transitionToWreck(unit);

            expect(unit.commands.length).toBe(0);
            expect(unit.currentCommandIndex).toBe(0);
        });
    });

    describe('isWreck', () => {
        it('returns true for disabled unit with zero health', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.disabled = true;
            unit.health = 0;

            expect(isWreck(unit)).toBe(true);
        });

        it('returns false for healthy unit', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.disabled = false;
            unit.health = 100;

            expect(isWreck(unit)).toBe(false);
        });

        it('returns false for disabled but alive unit', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.disabled = true;
            unit.health = 50;

            expect(isWreck(unit)).toBe(false);
        });

        it('returns false for dead but not disabled unit', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.disabled = false;
            unit.health = 0;

            expect(isWreck(unit)).toBe(false);
        });

        it('returns true after transitionToWreck', () => {
            const unit = new UnitModel({ id: 'u1' });
            unit.health = 100;
            unit.disabled = false;

            transitionToWreck(unit);

            expect(isWreck(unit)).toBe(true);
        });
    });
});
