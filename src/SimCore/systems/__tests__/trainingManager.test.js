import { describe, it, expect, beforeEach } from 'vitest';
import {
    TrainingManager,
    TrainingStatus,
    TrainingEvents,
    TRAINING_DURATION,
    calculateOutcome
} from '../TrainingManager.js';
import { EventBus } from '../../runtime/EventBus.js';
import { resetEntityIdCounter } from '../../runtime/IdGenerator.js';
import { resetGlobalRNG } from '../../runtime/SeededRNG.js';

let eventBus;
let manager;

beforeEach(() => {
    resetEntityIdCounter();
    resetGlobalRNG(42);
    eventBus = new EventBus();
    manager = new TrainingManager(eventBus);
});

describe('TrainingManager', () => {
    describe('startTraining', () => {
        it('creates a session with deterministic ID', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                currentLevel: 1.0,
                outcomeSlider: 0.5
            });

            expect(session.id).toBe(1);
            expect(session.unitId).toBe('unit-1');
            expect(session.featureId).toBe('MOVE_ROLL');
            expect(session.playerId).toBe('p1');
            expect(session.currentLevel).toBe(1.0);
            expect(session.outcomeSlider).toBe(0.5);
            expect(session.progress).toBe(0);
            expect(session.totalTicks).toBe(TRAINING_DURATION);
            expect(session.status).toBe(TrainingStatus.ACTIVE);
        });

        it('defaults currentLevel to 1.0 and outcomeSlider to 0', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });

            expect(session.currentLevel).toBe(1.0);
            expect(session.outcomeSlider).toBe(0);
        });

        it('accepts custom totalTicks override', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                totalTicks: 50
            });

            expect(session.totalTicks).toBe(50);
        });

        it('emits TRAINING_STARTED event', () => {
            let emitted = null;
            eventBus.on(TrainingEvents.TRAINING_STARTED, (payload) => { emitted = payload; });

            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });

            expect(emitted).not.toBeNull();
            expect(emitted.session.id).toBe(session.id);
        });

        it('assigns sequential IDs', () => {
            const s1 = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });
            const s2 = manager.startTraining({
                unitId: 'unit-2',
                featureId: 'OPTICAL_VISION',
                playerId: 'p1'
            });

            expect(s1.id).toBe(1);
            expect(s2.id).toBe(2);
        });
    });

    describe('tick progression', () => {
        it('increments progress by 1 each tick', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });

            manager.tick(1);
            expect(manager.getSession(session.id).progress).toBe(1);

            manager.tick(2);
            expect(manager.getSession(session.id).progress).toBe(2);
        });

        it('completes after totalTicks', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                totalTicks: 5
            });

            for (let i = 1; i <= 5; i++) {
                manager.tick(i);
            }

            expect(manager.getSession(session.id).status).toBe(TrainingStatus.COMPLETED);
            expect(manager.getSession(session.id).progress).toBe(5);
        });

        it('emits TRAINING_COMPLETED with outcome on completion', () => {
            let emitted = null;
            eventBus.on(TrainingEvents.TRAINING_COMPLETED, (payload) => { emitted = payload; });

            manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                outcomeSlider: 0.1,
                totalTicks: 3
            });

            for (let i = 1; i <= 3; i++) {
                manager.tick(i);
            }

            expect(emitted).not.toBeNull();
            expect(emitted.session.status).toBe(TrainingStatus.COMPLETED);
            expect(emitted.outcome).toBeDefined();
            expect(typeof emitted.outcome.gain).toBe('number');
            expect(typeof emitted.outcome.regressed).toBe('boolean');
        });

        it('does not increment completed sessions', () => {
            manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                totalTicks: 2
            });

            manager.tick(1);
            manager.tick(2); // completes
            manager.tick(3); // should not increment

            expect(manager.getSession(1).progress).toBe(2);
        });

        it('does not increment cancelled sessions', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });

            manager.tick(1);
            manager.cancelTraining(session.id);
            manager.tick(2);

            expect(manager.getSession(session.id).progress).toBe(1);
        });
    });

    describe('safe outcome (slider < 0.3)', () => {
        it('calculateOutcome returns +0.1 gain, no regression', () => {
            resetGlobalRNG(0);
            const outcome = calculateOutcome(0.0);
            expect(outcome.gain).toBe(0.1);
            expect(outcome.regressed).toBe(false);
        });

        it('is always safe regardless of RNG state', () => {
            for (let seed = 0; seed < 10; seed++) {
                resetGlobalRNG(seed);
                const outcome = calculateOutcome(0.2);
                expect(outcome.gain).toBe(0.1);
                expect(outcome.regressed).toBe(false);
            }
        });
    });

    describe('medium risk outcome (slider 0.3-0.7)', () => {
        it('returns +0.2 gain on success', () => {
            // Find a seed where the roll is >= 0.1 (most seeds)
            resetGlobalRNG(42);
            const outcome = calculateOutcome(0.5);
            // With seed 42, first rng.next() should be >= 0.1
            if (!outcome.regressed) {
                expect(outcome.gain).toBe(0.2);
            } else {
                expect(outcome.gain).toBe(-0.05);
            }
        });

        it('returns -0.05 on regression', () => {
            // Brute-force find a seed that triggers regression (roll < 0.1)
            let regressionOutcome = null;
            for (let seed = 0; seed < 1000; seed++) {
                resetGlobalRNG(seed);
                const outcome = calculateOutcome(0.5);
                if (outcome.regressed) {
                    regressionOutcome = outcome;
                    break;
                }
            }
            expect(regressionOutcome).not.toBeNull();
            expect(regressionOutcome.gain).toBe(-0.05);
            expect(regressionOutcome.regressed).toBe(true);
        });
    });

    describe('high risk outcome (slider > 0.7)', () => {
        it('returns +0.4 gain on success', () => {
            // Find a seed where roll >= 0.3
            resetGlobalRNG(42);
            const outcome = calculateOutcome(0.9);
            if (!outcome.regressed) {
                expect(outcome.gain).toBe(0.4);
            } else {
                expect(outcome.gain).toBe(-0.1);
            }
        });

        it('returns -0.1 on regression', () => {
            // Brute-force find a seed that triggers regression (roll < 0.3)
            let regressionOutcome = null;
            for (let seed = 0; seed < 1000; seed++) {
                resetGlobalRNG(seed);
                const outcome = calculateOutcome(0.9);
                if (outcome.regressed) {
                    regressionOutcome = outcome;
                    break;
                }
            }
            expect(regressionOutcome).not.toBeNull();
            expect(regressionOutcome.gain).toBe(-0.1);
            expect(regressionOutcome.regressed).toBe(true);
        });

        it('regression is more frequent than medium risk', () => {
            let highRiskRegressions = 0;
            let mediumRiskRegressions = 0;
            const trials = 100;

            for (let seed = 0; seed < trials; seed++) {
                resetGlobalRNG(seed);
                if (calculateOutcome(0.9).regressed) highRiskRegressions++;

                resetGlobalRNG(seed);
                if (calculateOutcome(0.5).regressed) mediumRiskRegressions++;
            }

            expect(highRiskRegressions).toBeGreaterThan(mediumRiskRegressions);
        });
    });

    describe('getSession / getActiveSessions', () => {
        it('getSession returns session by ID', () => {
            const created = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });

            const found = manager.getSession(created.id);
            expect(found).toBeDefined();
            expect(found.unitId).toBe('unit-1');
        });

        it('getSession returns undefined for missing ID', () => {
            expect(manager.getSession(999)).toBeUndefined();
        });

        it('getActiveSessions returns only active for player', () => {
            manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });
            manager.startTraining({
                unitId: 'unit-2',
                featureId: 'OPTICAL_VISION',
                playerId: 'p1'
            });
            manager.startTraining({
                unitId: 'unit-3',
                featureId: 'MOVE_ROLL',
                playerId: 'p2'
            });

            const p1Sessions = manager.getActiveSessions('p1');
            expect(p1Sessions.length).toBe(2);
            expect(p1Sessions.every(s => s.playerId === 'p1')).toBe(true);
        });
    });

    describe('cancelTraining', () => {
        it('marks session as CANCELLED', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });

            expect(manager.cancelTraining(session.id)).toBe(true);
            expect(manager.getSession(session.id).status).toBe(TrainingStatus.CANCELLED);
        });

        it('emits TRAINING_CANCELLED event', () => {
            let emitted = null;
            eventBus.on(TrainingEvents.TRAINING_CANCELLED, (payload) => { emitted = payload; });

            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });
            manager.cancelTraining(session.id);

            expect(emitted).not.toBeNull();
            expect(emitted.session.status).toBe(TrainingStatus.CANCELLED);
        });

        it('returns false for non-active session', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });
            manager.cancelTraining(session.id);

            expect(manager.cancelTraining(session.id)).toBe(false);
        });

        it('returns false for unknown ID', () => {
            expect(manager.cancelTraining(999)).toBe(false);
        });

        it('cancelled session excluded from getActiveSessions', () => {
            const session = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1'
            });
            manager.cancelTraining(session.id);

            expect(manager.getActiveSessions('p1').length).toBe(0);
        });
    });

    describe('serialize / deserialize', () => {
        it('round-trips all sessions', () => {
            manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                outcomeSlider: 0.5
            });
            manager.startTraining({
                unitId: 'unit-2',
                featureId: 'OPTICAL_VISION',
                playerId: 'p1',
                outcomeSlider: 0.8
            });

            manager.tick(1);
            manager.tick(2);

            const data = manager.serialize();
            const restored = TrainingManager.deserialize(data, eventBus);

            expect(restored.getActiveSessions('p1').length).toBe(2);
            expect(restored.getSession(1).progress).toBe(2);
            expect(restored.getSession(1).outcomeSlider).toBe(0.5);
            expect(restored.getSession(2).outcomeSlider).toBe(0.8);
        });

        it('preserves completed/cancelled status', () => {
            const s1 = manager.startTraining({
                unitId: 'unit-1',
                featureId: 'MOVE_ROLL',
                playerId: 'p1',
                totalTicks: 2
            });

            manager.tick(1);
            manager.tick(2); // completes

            const data = manager.serialize();
            const restored = TrainingManager.deserialize(data, eventBus);

            expect(restored.getSession(s1.id).status).toBe(TrainingStatus.COMPLETED);
            expect(restored.getActiveSessions('p1').length).toBe(0);
        });
    });

    describe('TRAINING_DURATION constant', () => {
        it('is 150 ticks', () => {
            expect(TRAINING_DURATION).toBe(150);
        });
    });
});
