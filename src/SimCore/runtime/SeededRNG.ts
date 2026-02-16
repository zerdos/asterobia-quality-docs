/**
 * SeededRNG - Deterministic pseudo-random number generator for SimCore.
 *
 * R004: All authoritative random values must come from this seeded PRNG.
 * Math.random() is only allowed for visuals/particles.
 *
 * Algorithm: Mulberry32 (fast, good distribution, 32-bit state)
 */

export interface RNGState {
    seed: number;
    state: number;
    callCount: number;
}

export class SeededRNG {
    private _seed: number;
    private _state: number;
    private _callCount: number;

    constructor(seed = 0) {
        this._seed = seed >>> 0;
        this._state = this._seed;
        this._callCount = 0;
    }

    get seed(): number {
        return this._seed;
    }

    get callCount(): number {
        return this._callCount;
    }

    reset(): void {
        this._state = this._seed;
        this._callCount = 0;
    }

    reseed(seed: number): void {
        this._seed = seed >>> 0;
        this._state = this._seed;
        this._callCount = 0;
    }

    next(): number {
        this._callCount++;
        // Mulberry32 algorithm
        // R011: Wrap state to 32-bit for correct save/load serialization
        this._state = (this._state + 0x6D2B79F5) >>> 0;
        let t = this._state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    nextInt(max: number): number {
        return Math.floor(this.next() * max);
    }

    nextIntRange(min: number, max: number): number {
        return min + Math.floor(this.next() * (max - min + 1));
    }

    nextFloat(min: number, max: number): number {
        return min + this.next() * (max - min);
    }

    nextBool(probability = 0.5): boolean {
        return this.next() < probability;
    }

    pick<T>(array: T[]): T {
        return array[this.nextInt(array.length)];
    }

    shuffle<T>(array: T[]): T[] {
        for (let i = array.length - 1; i > 0; i--) {
            const j = this.nextInt(i + 1);
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }

    getState(): RNGState {
        return {
            seed: this._seed,
            state: this._state,
            callCount: this._callCount,
        };
    }

    setState(state: RNGState): void {
        this._seed = state.seed >>> 0;
        this._state = state.state >>> 0;
        this._callCount = state.callCount;
    }
}

export function createRNG(seed = 0): SeededRNG {
    return new SeededRNG(seed);
}

// ============ Global Singleton for SimCore ============

let _globalRNG = new SeededRNG(0);

export function getGlobalRNG(): SeededRNG {
    return _globalRNG;
}

export function resetGlobalRNG(seed: number): void {
    _globalRNG.reseed(seed);
}

export function rngNext(): number {
    return _globalRNG.next();
}

export function rngNextInt(max: number): number {
    return _globalRNG.nextInt(max);
}

export { _globalRNG as globalRNG };
