/**
 * SimLoop - Fixed-timestep simulation loop with accumulator pattern.
 *
 * Provides deterministic simulation by running sim ticks at a fixed interval (50ms default),
 * while allowing render updates at variable frame rates with interpolation alpha.
 */

export interface SimLoopOptions {
    fixedDtMs?: number;
    maxFrameMs?: number;
}

export interface SimLoopState {
    tickCount: number;
    accumulatorMs: number;
}

export class SimLoop {
    fixedDtMs: number;
    fixedDtSec: number;
    maxFrameMs: number;
    accumulatorMs: number;
    tickCount: number;
    lastFrameMs: number;
    onSimTick: ((fixedDtSec: number, tickCount: number) => void) | null;
    onRender: ((alpha: number) => void) | null;

    constructor(options: SimLoopOptions = {}) {
        this.fixedDtMs = options.fixedDtMs ?? 50;
        this.fixedDtSec = this.fixedDtMs / 1000;
        this.maxFrameMs = options.maxFrameMs ?? 250;

        this.accumulatorMs = 0;
        this.tickCount = 0;
        this.lastFrameMs = 0;

        this.onSimTick = null;
        this.onRender = null;
    }

    step(frameMs: number): void {
        // First frame initialization - just record time and return
        if (this.lastFrameMs === 0) {
            this.lastFrameMs = frameMs;
            return;
        }

        // Calculate delta, capped to prevent spiral of death
        const rawDelta = frameMs - this.lastFrameMs;
        const delta = Math.min(rawDelta, this.maxFrameMs);
        this.lastFrameMs = frameMs;

        // Accumulate time
        this.accumulatorMs += delta;

        // Run fixed-timestep simulation ticks
        while (this.accumulatorMs >= this.fixedDtMs) {
            const nextTickCount = this.tickCount + 1;

            if (this.onSimTick) {
                this.onSimTick(this.fixedDtSec, nextTickCount);
            }

            this.tickCount = nextTickCount;
            this.accumulatorMs -= this.fixedDtMs;
        }

        // Calculate interpolation alpha for rendering
        const alpha = this.accumulatorMs / this.fixedDtMs;

        if (this.onRender) {
            this.onRender(alpha);
        }
    }

    reset(): void {
        this.accumulatorMs = 0;
        this.tickCount = 0;
        this.lastFrameMs = 0;
    }

    getTickCount(): number {
        return this.tickCount;
    }

    setTickCount(tick: number): void {
        this.tickCount = tick;
    }

    getState(): SimLoopState {
        return {
            tickCount: this.tickCount,
            accumulatorMs: this.accumulatorMs,
        };
    }

    setState(state: SimLoopState): void {
        this.tickCount = state.tickCount;
        this.accumulatorMs = state.accumulatorMs ?? 0;
        // Reset lastFrameMs to prevent large delta on next step()
        this.lastFrameMs = 0;
    }

    getSimTimeSec(): number {
        return this.tickCount * this.fixedDtSec;
    }
}
